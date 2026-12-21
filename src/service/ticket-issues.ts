import type { Selectable } from 'kysely'
import type { DB, TicketDeliveryMode } from '@/database/types'
import type { PreparedAuthorization } from '@/service/authorization.types'
import type { InferredMode } from '@/types/admission'
import { randomUUID } from 'node:crypto'
import { db } from '@/database'
import { registerMissingThreads } from '@/service/admission'
import { authorization } from '@/service/authorization'
import { issueRefs } from '@/service/issue-refs'
import { ticketMedia } from '@/service/ticket-media'
import { defineService } from '@/utils/service'

type Models = Parameters<Parameters<typeof db.ticket.withThreads>[0]>[0]
type Prepared = Awaited<ReturnType<typeof issueRefs.prepare>>
interface IssueError { issueRef?: number, reason: string }

function numbers(threads: Selectable<DB['thread']>[]) {
  return [...new Set(threads.filter(row => row.kind === 'issue' && ['github', 'gitlab'].includes(row.channelId))
    .map(row => Number(row.refId.split(':').at(-1)))
    .filter(n => Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b)
}

async function linked(models: Pick<Models, 'links' | 'thread'>, ticketId: string) {
  const links = await models.links.listByTicket(ticketId)
  const rows = await Promise.all(links.map(link => models.thread.findById(link.threadId)))
  return rows.filter(row => row !== undefined)
}

function changes(before: number[], after: number[], requested: number[], errors: IssueError[] = []) {
  const added = after.filter(n => !before.includes(n))
  const removed = before.filter(n => !after.includes(n))
  const unchanged = [...new Set(requested)].filter(n => !added.includes(n) && !removed.includes(n))
  return { issueRefs: after, added, removed, unchanged, errors }
}

async function validate(models: Models, projectId: string, batch: Prepared, unlink = false) {
  if (!batch.issues.length)
    return
  const project = await models.project.findById(projectId)
  const repos = await models.repository.listEnabledByProject(projectId)
  if (!project?.enabled || !repos.some(repo => repo.remoteUrl === batch.remoteUrl))
    throw new Error('项目已停用或仓库已更改，请重新核实')
  for (const { number, thread, state } of batch.issues) {
    const current = await models.thread.findById(thread.id)
    if (current && (current.kind !== 'issue' || current.refId !== thread.refId || current.channelId !== thread.channelId || (current.projectId && current.projectId !== projectId)))
      throw new Error(`#${number} 话题类型或项目归属不符`)
    if (unlink)
      continue
    if (!current || state)
      await models.thread.record(thread)
    await models.thread.bindProject(thread.id, projectId)
    if (state)
      await models.state.set(thread.channelId, `issue-state:${thread.id}`, JSON.stringify(state), new Date().toISOString())
  }
}

function failure(error: unknown, refs?: number[]) {
  if (!refs?.length || !(error instanceof Error))
    throw error
  return [{ reason: error.message }]
}

export const ticketIssues = defineService({
  async create(input: { projectId: string, title: string, threadIds: string[], description?: string, issueRefs?: number[], repositoryIds?: string[], deliveryMode?: TicketDeliveryMode, inferred?: InferredMode, authorization?: PreparedAuthorization, mainAgentId?: string | null }): Promise<ReturnType<typeof changes> | (ReturnType<typeof changes> & Selectable<DB['ticket']> & { ticketId: string })> {
    const { projectId, title, threadIds, description, issueRefs: refs = [], repositoryIds, deliveryMode = 'code' } = input
    if (!threadIds.length)
      throw new Error('至少需要一条来源话题')
    const batch = await issueRefs.prepare(projectId, refs)
    if (batch.errors.length)
      return changes([], [], [], batch.errors)
    const sourceThread = await db.thread.findById(threadIds[0]!)
    const prepared = input.authorization ?? await authorization.prepareGrant({
      channelId: sourceThread?.channelId ?? threadIds[0]!.split(':')[0] ?? '',
      basis: 'manual',
      projectId,
      threadIds,
      triggerId: null,
      threadId: threadIds[0] ?? null,
      actorName: null,
      actorId: null,
    })
    try {
      const created = await db.ticket.withThreads(async (models) => {
        await validate(models, projectId, batch)
        const enabledRepos = await models.repository.listEnabledByProject(projectId)
        let effectiveRepoIds = repositoryIds?.length ? [...new Set(repositoryIds)] : undefined
        if (effectiveRepoIds?.length) {
          const validIds = new Set((await models.repository.listByProject(projectId)).map(repo => repo.id))
          const unknown = effectiveRepoIds.filter(id => !validIds.has(id))
          if (unknown.length)
            throw new Error(`仓库不属于该项目：${unknown.join(', ')}`)
        }
        else if (enabledRepos.length === 1) {
          effectiveRepoIds = [enabledRepos[0]!.id]
        }
        else if (enabledRepos.length > 1) {
          throw new Error('该项目绑定了多个仓库，创建工单时必须显式传入 repositoryIds 指定目标仓库')
        }
        await registerMissingThreads(threadIds, input.inferred ?? 'off', models.thread)
        const ids = [...threadIds, ...batch.issues.map(issue => issue.thread.id)]
        const ticket = await models.ticket.createWithThreads(projectId, title, ids, description, input.mainAgentId ?? sourceThread?.mainAgentId ?? null, effectiveRepoIds, deliveryMode)
        await models.authorization.append({
          id: randomUUID(),
          ticketId: ticket.id,
          ...prepared,
          createdAt: new Date().toISOString(),
          recheckedAt: null,
          recheckResult: null,
          recheckReason: null,
          revokedAt: null,
        })
        return { ...ticket, ticketId: ticket.id, ...changes([], numbers(await linked(models, ticket.id)), refs) }
      })
      if ('id' in created)
        await ticketMedia.ingestFromTriggers(created.id, threadIds).catch(() => undefined)
      return created
    }
    catch (error) {
      return changes([], [], [], failure(error, refs))
    }
  },

  async change(ticketId: string, action: 'attach' | 'unlink', refs: number[] = [], threadId?: string, message?: string, relation: 'followed' | 'context' = 'followed') {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('工单不存在')
    if (!threadId && !refs.length)
      throw new Error('请提供 threadId 或 issueRefs')
    const batch = await issueRefs.prepare(ticket.projectId, refs)
    const failed = async (errors: IssueError[]) => {
      const current = numbers(await linked({ links: db.ticketThread, thread: db.thread }, ticketId))
      return { ticketId, ...changes(current, current, [], errors) }
    }
    if (batch.errors.length)
      return failed(batch.errors)
    const unlink = action === 'unlink'
    try {
      return await db.ticket.withThreads(async (models) => {
        const target = await models.ticket.findById(ticketId)
        if (!target || (!unlink && target.status === 'cancelled'))
          throw new Error('工单不存在或已 cancelled')
        const before = await linked(models, ticketId)
        await validate(models, target.projectId, batch, unlink)
        const ids = new Set(batch.issues.map(issue => issue.thread.id))
        if (threadId)
          ids.add(threadId)
        const at = new Date(Math.max(Date.now(), Date.parse(target.createdAt) + 1)).toISOString()
        let changed = false
        for (const id of ids) {
          const existing = before.find(row => row.id === id)
          const existingRelation = existing ? await models.links.findRelation(ticketId, id) : undefined
          const topic = existing ?? await models.thread.findById(id)
          if (unlink) {
            if (existingRelation === 'source')
              throw new Error('不能摘掉触发来源话题：那是这张票从哪来的唯一记录。要在同一话题上重新开工，另开一张票即可。')
            if (!existing && id === threadId)
              throw new Error('订阅不存在')
            if (!existing)
              continue
            await models.links.unlink(ticketId, id)
          }
          else {
            if (existing) {
              if (existingRelation === 'context' && relation !== 'context') {
                await models.links.setRelation(ticketId, id, relation)
                changed = true
              }
              continue
            }
            if (!topic)
              throw new Error('话题不存在')
            if (topic.kind === 'pull' && topic.url && relation !== 'context') {
              const claim = await models.ticket.claimPullRequest(ticketId, id, topic.url, at)
              if (!claim.ok) {
                if (claim.reason === 'owned')
                  throw new Error(`这条变更请求已经绑定在 ${claim.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`)
                throw new Error('工单已结束')
              }
            }
            else {
              await models.links.link(ticketId, id, at, relation)
            }
          }
          changed = true
          await models.inbox.enqueue({ type: 'manager', projectId: target.projectId, origin: 'orchestrator', kind: unlink ? 'notice' : 'ticket', ticketId, threadId: id, message: message ?? (unlink ? `解除关联：${topic?.title}` : topic?.title ?? id) })
        }
        const result = changes(numbers(before), numbers(await linked(models, ticketId)), refs)
        return { ticketId, ...result, ...unlink ? { unlinked: true } : { linked: true, existing: !changed } }
      })
    }
    catch (error) {
      return failed(failure(error, refs))
    }
  },
})
