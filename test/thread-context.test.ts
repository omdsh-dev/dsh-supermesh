import type { ThreadRow } from '@/channel/_shared/types'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { H3 } from 'h3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { filterContextThreadsForRole, isThreadSubscribedForTrigger } from '@/ai/_shared/tools/channel.utils'
import { db } from '@/database'
import { migrations } from '@/database/migrations'
import ticketDetail from '@/server/routes/ticket.[id].get'
import triggerRoute from '@/server/routes/trigger.get'
import { threadContext } from '@/service/thread-context'
import { triggerRouting } from '@/service/trigger-routing'

const at = '2026-01-01T00:00:00.000Z'
const later = '2026-01-01T00:00:05.000Z'

describe('trigger_thread 迁移', () => {
  it('把既有触发来源回填为 primary，删除旧列，并在删除触发器时级联清理', () => {
    const native = new DatabaseSync(':memory:')
    const names = Object.keys(migrations)
    const latest = names.find(name => name.includes('trigger_thread_links'))!
    for (const name of names.filter(name => name < latest))
      native.exec(migrations[name])
    native.exec(`
      INSERT INTO "channel" ("id", "name", "enabled", "host", "createdAt") VALUES ('github', 'GitHub', 1, NULL, '${at}');
      INSERT INTO "thread" ("id", "channelId", "projectId", "refId", "kind", "title", "url", "createdAt", "updatedAt", "triage", "triagedAt") VALUES ('github:legacy/repo:1', 'github', NULL, 'legacy/repo:1', 'issue', 'Legacy issue', 'https://github.com/legacy/repo/issues/1', '${at}', '${at}', 'pending', NULL);
      INSERT INTO "trigger" ("id", "channelId", "threadId", "kind", "actorName", "human", "mentioned", "text", "url", "at", "ref") VALUES ('legacy-trigger', 'github', 'github:legacy/repo:1', 'open', 'alice', 1, 0, 'old trigger', 'https://github.com/legacy/repo/issues/1', '${at}', NULL);
    `)
    native.exec(migrations[latest])
    const columns = native.prepare('PRAGMA table_info("trigger")').all() as { name: string }[]
    expect(columns.map(column => column.name)).not.toContain('threadId')
    expect(native.prepare('SELECT "triggerId", "threadId", "relation", "createdAt" FROM "trigger_thread"').all()).toEqual([
      { triggerId: 'legacy-trigger', threadId: 'github:legacy/repo:1', relation: 'primary', createdAt: at },
    ])
    native.exec('PRAGMA foreign_keys=ON')
    native.exec('DELETE FROM "trigger" WHERE "id" = \'legacy-trigger\'')
    expect(native.prepare('SELECT count(*) as count FROM "trigger_thread"').get()).toEqual({ count: 0 })
    native.close()
  })
})

describe('多话题关联只作上下文', () => {
  let suffix: string
  let projectId: string
  let otherProjectId: string
  let source: ThreadRow
  let pr: ThreadRow
  let issue: ThreadRow
  let chat: ThreadRow
  let privateChat: ThreadRow
  let ticketId: string
  let triggerId: string
  const triggerIds: string[] = []
  const threadIds: string[] = []

  async function seedThread(id: string, channelId: string, kind: ThreadRow['kind'], refId: string, title: string, url: string): Promise<ThreadRow> {
    threadIds.push(id)
    return db.thread.record({ id, channelId, projectId, refId, kind, title, url, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at })
  }

  async function seedTrigger(id: string, thread: ThreadRow, text = `消息 ${id}`, mention = 1): Promise<string> {
    triggerIds.push(id)
    await db.trigger.ingest({ id, channelId: thread.channelId, threadId: thread.id, kind: 'comment', actorName: 'alice', human: 1, mentioned: mention, text, url: thread.url, at: new Date().toISOString(), ref: null })
    return id
  }

  beforeEach(async () => {
    suffix = randomUUID().slice(0, 8)
    projectId = `ctx-project-${suffix}`
    otherProjectId = `ctx-other-${suffix}`
    triggerIds.length = 0
    threadIds.length = 0
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: `ws-${suffix}`, directory: `/ctx/${suffix}`, remoteUrl: `https://github.com/org/${suffix}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    await db.insertInto('project').values({ id: otherProjectId, name: otherProjectId, workspaceId: `ws-other-${suffix}`, directory: `/ctx-other/${suffix}`, remoteUrl: `https://github.com/other/${suffix}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    const repo = `org/${suffix}`
    source = await seedThread(`github:${repo}:1`, 'github', 'issue', `${repo}:1`, `来源 Issue ${suffix}`, `https://github.com/${repo}/issues/1`)
    pr = await seedThread(`github:${repo}:2`, 'github', 'pull', `${repo}:2`, `关联 PR ${suffix}`, `https://github.com/${repo}/pull/2`)
    issue = await seedThread(`github:${repo}:3`, 'github', 'issue', `${repo}:3`, `关联 Issue ${suffix}`, `https://github.com/${repo}/issues/3`)
    chat = await seedThread(`ds-bot:group:ctx-${suffix}`, 'ds-bot', 'chat', `group:ctx-${suffix}`, `关联群聊 ${suffix}`, `thread/ds-bot:group:ctx-${suffix}`)
    privateChat = await seedThread(`ds-bot:dm:ctx-${suffix}`, 'ds-bot', 'chat', `dm:ctx-${suffix}`, `关联私聊 ${suffix}`, `thread/ds-bot:dm:ctx-${suffix}`)
    const ticket = await db.ticket.createWithThreads(projectId, `原任务 ${suffix}`, [source.id])
    ticketId = ticket.id
    triggerId = await seedTrigger(`${source.id}:tr-${suffix}`, source, '来源消息')
  })

  afterEach(async () => {
    await db.deleteFrom('inbox').where('threadId', 'in', threadIds.length ? threadIds : ['__none__']).execute()
    await db.deleteFrom('trigger').where('id', 'in', triggerIds.length ? triggerIds : ['__none__']).execute()
    await db.deleteFrom('ticket').where('projectId', 'in', [projectId, otherProjectId]).execute()
    await db.deleteFrom('thread').where('id', 'in', threadIds.length ? threadIds : ['__none__']).execute()
    await db.deleteFrom('project').where('id', 'in', [projectId, otherProjectId]).execute()
  })

  it('关联与解除幂等，不改来源订阅、路由、授权或票状态，也不产生重复投递', async () => {
    const inboxCount = async () => Number((await db.selectFrom('inbox').select(db.fn.countAll<number>().as('count')).executeTakeFirst())?.count ?? 0)
    const trigger = (await db.trigger.findById(triggerId))!
    expect(trigger.threadId).toBe(source.id)

    const firstTriggerLink = await threadContext.linkTrigger({ role: 'orchestrator' }, trigger.id, pr.id)
    expect(firstTriggerLink).toMatchObject({ linked: true, existing: false, relation: 'correlation' })
    const duplicateTriggerLink = await threadContext.linkTrigger({ role: 'orchestrator' }, trigger.id, pr.id)
    expect(duplicateTriggerLink).toMatchObject({ linked: false, existing: true, relation: 'correlation' })
    expect((await db.triggerThread.listByTrigger(trigger.id)).map(link => [link.threadId, link.relation])).toEqual([[source.id, 'primary'], [pr.id, 'correlation']])
    expect((await db.trigger.findById(trigger.id))?.threadId).toBe(source.id)

    const firstTicketLink = await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    expect(firstTicketLink).toMatchObject({ linked: true, existing: false, relation: 'context' })
    const duplicateTicketLink = await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    expect(duplicateTicketLink).toMatchObject({ linked: false, existing: true, relation: 'context' })
    const sourceAsContext = await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, source.id)
    expect(sourceAsContext).toMatchObject({ linked: false, existing: true, relation: 'source' })
    expect((await db.ticketContextThread.listByTicket(ticketId)).map(link => link.threadId)).toEqual([pr.id])

    expect((await db.ticketThread.listByTicket(ticketId)).map(link => link.threadId)).toEqual([source.id])
    expect(await db.ticketThread.listFollowers(pr.id)).toEqual([])
    expect(await db.ticketThread.listTicketIds(pr.id)).toEqual([])
    expect(await isThreadSubscribedForTrigger(pr.id, new Date().toISOString())).toBe(false)
    const prTrigger = await seedTrigger(`${pr.id}:tr-${suffix}`, pr, 'PR 上的新评论', 0)
    expect(await triggerRouting.owners(prTrigger)).toEqual([])
    expect((await db.ticket.findById(ticketId))?.status).toBe('queued')

    const before = await inboxCount()
    await threadContext.linkTrigger({ role: 'orchestrator' }, trigger.id, pr.id)
    await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    expect(await inboxCount()).toBe(before)

    await db.ticket.finish(ticketId, 'done', later, later)
    const chatLink = await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, chat.id)
    expect(chatLink).toMatchObject({ linked: true })
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'done', endedAt: later })

    const removedTrigger = await threadContext.unlinkTrigger({ role: 'orchestrator' }, trigger.id, pr.id)
    expect(removedTrigger).toMatchObject({ unlinked: true })
    expect(await threadContext.unlinkTrigger({ role: 'orchestrator' }, trigger.id, pr.id)).toMatchObject({ unlinked: false, existing: false })
    expect(await db.triggerThread.listContextThreads(trigger.id)).toEqual([])
    expect((await db.trigger.findById(trigger.id))?.threadId).toBe(source.id)
    await expect(threadContext.unlinkTrigger({ role: 'orchestrator' }, trigger.id, source.id)).rejects.toThrow('不能解除触发来源话题')

    const removedTicket = await threadContext.unlinkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    expect(removedTicket).toMatchObject({ unlinked: true })
    expect(await threadContext.unlinkTicket({ role: 'orchestrator' }, ticketId, pr.id)).toMatchObject({ unlinked: false, existing: false })
    const sourceUnlink = await threadContext.unlinkTicket({ role: 'orchestrator' }, ticketId, source.id)
    expect(sourceUnlink).toMatchObject({ unlinked: false, existing: false })
    expect((await db.ticketThread.listByTicket(ticketId)).map(link => link.threadId)).toEqual([source.id])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'done', endedAt: later })
  })

  it('上下文关联合法性受角色与项目权限约束', async () => {
    await expect(threadContext.linkTicket({ role: 'worker' }, ticketId, pr.id)).rejects.toThrow('仅主编排或项目编排')
    await expect(threadContext.linkTrigger({ role: 'supervisor' }, triggerId, pr.id)).rejects.toThrow('仅主编排或项目编排')
    await expect(threadContext.linkTicket({ role: 'manager', projectId: otherProjectId }, ticketId, pr.id)).rejects.toThrow('工单不属于当前项目')
    await expect(threadContext.linkTrigger({ role: 'manager', projectId: otherProjectId }, triggerId, pr.id)).rejects.toThrow('触发不属于当前项目')
    await expect(threadContext.unlinkTicket({ role: 'manager', projectId: otherProjectId }, ticketId, pr.id)).rejects.toThrow('工单不属于当前项目')
    await expect(threadContext.linkTicket({ role: 'orchestrator' }, ticketId, 'github:missing')).rejects.toThrow('话题不存在')

    expect(await threadContext.linkTicket({ role: 'manager', projectId }, ticketId, issue.id)).toMatchObject({ linked: true, relation: 'context' })
    expect(await threadContext.linkTrigger({ role: 'manager', projectId }, triggerId, chat.id)).toMatchObject({ linked: true, relation: 'correlation' })
    expect(await threadContext.unlinkTicket({ role: 'manager', projectId }, ticketId, issue.id)).toMatchObject({ unlinked: true })
    expect(await threadContext.unlinkTrigger({ role: 'manager', projectId }, triggerId, chat.id)).toMatchObject({ unlinked: true })
  })

  it('仅上下文订阅不授予跨项目的上下文管理权限', async () => {
    const otherSource = await db.thread.record({
      id: `github:other/${suffix}:1`,
      channelId: 'github',
      projectId: otherProjectId,
      refId: `other/${suffix}:1`,
      kind: 'issue',
      title: `其他项目来源 ${suffix}`,
      url: `https://github.com/other/${suffix}/issues/1`,
      createdAt: at,
      updatedAt: at,
      triage: 'claimed',
      triagedAt: at,
    })
    threadIds.push(otherSource.id)
    const otherTicket = await db.ticket.createWithThreads(otherProjectId, `其他项目任务 ${suffix}`, [otherSource.id])
    await db.ticketThread.link(otherTicket.id, source.id, at, 'context')
    await expect(threadContext.linkTrigger({ role: 'manager', projectId: otherProjectId }, triggerId, pr.id)).rejects.toThrow('触发不属于当前项目')
    expect(await db.ticketContextThread.listByTicket(otherTicket.id)).toEqual([])
  })

  it('pR 只是上下文时不认领归属、不订阅、不结单', async () => {
    await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    await threadContext.linkTrigger({ role: 'orchestrator' }, triggerId, pr.id)
    expect(await db.ticket.findById(ticketId)).toMatchObject({ prUrl: null, status: 'queued', endedAt: null })
    expect(await db.ticket.closeThread(pr.id, 'merged', later)).toEqual([])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ prUrl: null, status: 'queued', endedAt: null })
    expect(await db.ticket.hasPullRequest(ticketId)).toBe(false)
  })

  it('触发接口和任务详情分别展示来源订阅与仅上下文关联，解除后不再展示', async () => {
    await threadContext.linkTrigger({ role: 'orchestrator' }, triggerId, pr.id)
    await threadContext.linkTrigger({ role: 'orchestrator' }, triggerId, chat.id)
    await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, issue.id)
    await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, chat.id)
    const issueTrigger = await seedTrigger(`${issue.id}:tr-${suffix}`, issue, '关联 Issue 上的讨论')
    const prTrigger = await seedTrigger(`${pr.id}:tr-${suffix}`, pr, '关联 PR 上的评审')
    const chatTrigger = await seedTrigger(`${chat.id}:tr-${suffix}`, chat, '关联群聊里的线索')

    const triggerApp = new H3().get('/trigger', triggerRoute)
    const triggerResponse = await triggerApp.fetch(new Request('http://localhost/trigger'))
    expect(triggerResponse.status).toBe(200)
    const triggers = await triggerResponse.json() as { id: string, threadId: string, contexts: { triggerId: string, relation: string, thread: { id: string, kind: string, title: string, url: string | null } }[] }[]
    const displayedTrigger = triggers.find(item => item.id === triggerId)!
    expect(displayedTrigger.threadId).toBe(source.id)
    expect(displayedTrigger.contexts).toHaveLength(2)
    expect(displayedTrigger.contexts.map(context => [context.relation, context.thread.id, context.thread.kind])).toEqual(expect.arrayContaining([
      ['correlation', pr.id, 'pull'],
      ['correlation', chat.id, 'chat'],
    ]))
    expect(triggers.find(item => item.id === issueTrigger)?.contexts).toEqual([])

    const ticketApp = new H3().get('/ticket/:id', ticketDetail)
    const readTicket = async () => {
      const response = await ticketApp.fetch(new Request(`http://localhost/ticket/${ticketId}`))
      expect(response.status).toBe(200)
      return await response.json() as {
        subscriptions: { threadId: string }[]
        topics: { id: string, kind: string }[]
        triggers: { id: string }[]
        contexts: { threadId: string, thread: { id: string, kind: string, title: string, url: string | null }, triggers: { id: string, text: string }[] }[]
      }
    }
    const detail = await readTicket()
    expect(detail.subscriptions.map(link => link.threadId)).toEqual([source.id])
    expect(detail.topics.map(topic => topic.id)).toEqual([source.id])
    expect(detail.triggers.map(trigger => trigger.id)).toEqual([triggerId])
    expect(detail.contexts).toHaveLength(3)
    expect(detail.contexts.map(context => [context.thread.id, context.thread.kind])).toEqual(expect.arrayContaining([
      [issue.id, 'issue'],
      [pr.id, 'pull'],
      [chat.id, 'chat'],
    ]))
    expect(detail.contexts.find(context => context.thread.id === issue.id)?.triggers.map(trigger => trigger.id)).toEqual([issueTrigger])
    expect(detail.contexts.find(context => context.thread.id === pr.id)?.triggers.map(trigger => trigger.id)).toEqual([prTrigger])
    expect(detail.contexts.find(context => context.thread.id === chat.id)?.triggers.map(trigger => trigger.id)).toEqual([chatTrigger])

    await threadContext.unlinkTicket({ role: 'orchestrator' }, ticketId, pr.id)
    await threadContext.unlinkTrigger({ role: 'orchestrator' }, triggerId, pr.id)
    const after = await readTicket()
    expect(after.subscriptions.map(link => link.threadId)).toEqual([source.id])
    expect(after.topics.map(topic => topic.id)).toEqual([source.id])
    expect(after.contexts.map(context => context.thread.id)).toEqual(expect.arrayContaining([issue.id, chat.id]))
    expect(after.contexts).toHaveLength(2)
    expect(after.triggers.map(trigger => trigger.id)).toEqual([triggerId])
    const updatedTriggers = await (await triggerApp.fetch(new Request('http://localhost/trigger'))).json() as typeof triggers
    expect(updatedTriggers.find(item => item.id === triggerId)?.contexts.map(context => context.thread.id)).toEqual([chat.id])
  })

  it('关联上下文不扩大 Worker 的私聊读取权限', async () => {
    const entries = [{ threadId: source.id }, { threadId: pr.id }, { threadId: privateChat.id }]
    expect((await filterContextThreadsForRole('worker', entries, new Set([source.id]))).map(link => link.threadId)).toEqual([source.id, pr.id])
    expect((await filterContextThreadsForRole('worker', entries, new Set([source.id, privateChat.id]))).map(link => link.threadId)).toEqual([source.id, pr.id, privateChat.id])
    expect((await filterContextThreadsForRole('manager', entries, new Set())).map(link => link.threadId)).toEqual([source.id, pr.id, privateChat.id])
    expect((await filterContextThreadsForRole('orchestrator', entries, new Set())).map(link => link.threadId)).toEqual([source.id, pr.id, privateChat.id])
  })

  it('删除触发器和工单时级联清理关联行', async () => {
    await threadContext.linkTrigger({ role: 'orchestrator' }, triggerId, pr.id)
    await threadContext.linkTicket({ role: 'orchestrator' }, ticketId, issue.id)
    await db.deleteFrom('trigger').where('id', '=', triggerId).execute()
    expect(await db.triggerThread.listByTrigger(triggerId)).toEqual([])
    await db.deleteFrom('ticket').where('id', '=', ticketId).execute()
    expect(await db.ticketContextThread.listByTicket(ticketId)).toEqual([])
  })
})
