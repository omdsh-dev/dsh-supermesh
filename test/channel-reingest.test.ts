import type { ThreadRow } from '@/service/courier.types'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createGitBinding, github, githubProvider } from '@/channel/git'
import { db } from '@/database'
import { authorization } from '@/service/authorization'
import { courier } from '@/service/courier'
import { deleteProjectRows } from './__setup__/delete-project'

const suffix = randomUUID().slice(0, 8)
const repository = `owner/reingest-${suffix}`
const projectId = `reingest-project-${suffix}`
const ticketId = `T-reingest-${suffix}`
const threadId = `github:${repository}:7`
const url = `https://github.com/${repository}/pull/7`
const bot = `reingest-bot-${suffix}`
const admin = `reingest-admin-${suffix}`
const at = '2026-11-26T10:00:00.000Z'
const later = '2026-11-26T10:10:00.000Z'
const ingestor = createGitBinding(githubProvider, github).ingestor

let thread: ThreadRow

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('channel_account').values({ id: `github:${bot}`, channelId: 'github', role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('source_admin').values({ id: `github:${admin}`, channelId: 'github', identity: admin.toLowerCase(), name: admin, enabled: 1, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({ id: `repo-${suffix}`, projectId, name: projectId, slug: suffix, workspaceId: `workspace-${suffix}`, directory: `/isolated/${suffix}`, remoteUrl: `https://github.com/${repository}`, defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at })
  thread = await db.thread.record({ id: threadId, channelId: 'github', refId: `${repository}:7`, kind: 'pull', title: 'PR 7', url, createdAt: at, updatedAt: at, projectId, triage: 'claimed', triagedAt: at })
  await db.ticket.create({ id: ticketId, projectId, channelId: 'github', title: '修 PR', description: null, status: 'ready', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null })
  await db.ticketRepository.attachMany(ticketId, [`repo-${suffix}`], at)
  await db.ticketRepository.setPullRequest(ticketId, `repo-${suffix}`, url, 'open', 'passing', at)
  await db.ticketThread.link(ticketId, threadId, at)
  const triggerId = `${threadId}:comment:0`
  await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId, kind: 'comment', actorName: admin, human: 1, mentioned: 1, text: '开始处理', url, at, ref: null })
  const prepared = await authorization.prepareGrant({ channelId: 'github', basis: 'admin_mention', projectId, threadIds: [threadId], triggerId, threadId, actorName: admin, actorId: admin })
  await db.ticketAuthorization.append({ id: randomUUID(), ticketId, ...prepared, createdAt: at, recheckedAt: null, recheckResult: null, recheckReason: null, revokedAt: null })
})

afterAll(async () => {
  await deleteProjectRows([projectId])
  await db.deleteFrom('repository').where('id', '=', `repo-${suffix}`).execute()
  await db.deleteFrom('channel_account').where('id', '=', `github:${bot}`).execute()
  await db.deleteFrom('source_admin').where('id', '=', `github:${admin}`).execute()
})

function comment(id: number, body: string) {
  return { id, body, user: { login: admin, type: 'User' }, html_url: `${url}#issuecomment-${id}`, created_at: at, updated_at: at }
}

async function ingest(row: ReturnType<typeof comment>, kind: 'open' | 'comment' = 'comment'): Promise<void> {
  await courier.ingest(ingestor, thread, row, kind, at, kind)
}

async function status(): Promise<string | undefined> {
  return (await db.ticket.findById(ticketId))?.status
}

/** Worker 跑完一轮并报 ready：票回到 review，采集游标下一轮还会把同一条评论再读一遍。 */
async function settleRound(): Promise<void> {
  for (const worker of await db.worker.listByTicket(ticketId)) {
    if (worker.status !== 'ended')
      await db.worker.end(worker.id, 'completed', later)
  }
  await db.ticket.setOpenStatus(ticketId, 'ready', later)
}

describe('订阅话题上的消息按第一次读到算新消息', () => {
  // 采集游标回退 5 秒、靠确定性 id 去重：最新那条消息每轮都会被重读。
  // 重读若也算「人又说话了」，review 阶段的票会被无限重新派工。
  it('同一条评论被重读时不会把 review 的票重新派工', async () => {
    const row = comment(7188115418, '这里还要改一下')
    await ingest(row)
    expect(await status()).toBe('queued')
    expect(await db.worker.listByTicket(ticketId)).toMatchObject([{ status: 'queued', priority: 'human' }])

    await settleRound()
    await ingest(row)
    expect(await status()).toBe('ready')
    expect(await db.worker.listByTicket(ticketId)).toHaveLength(1)
  })

  it('新评论仍然重新派工', async () => {
    await ingest(comment(7188115419, '还有一处'))
    expect(await status()).toBe('queued')
    expect(await db.worker.listByTicket(ticketId)).toMatchObject([{ status: 'queued', priority: 'human' }])
  })

  it('pR 自己的 open 行不算新意见', async () => {
    await settleRound()
    await courier.ingest(ingestor, thread, { ...comment(6585543657, 'PR 描述'), html_url: url }, 'open', at, 'open')
    expect(await status()).toBe('ready')
  })

  it('已结束的票不会被同一条旧 @ 反复唤醒', async () => {
    const row = comment(7188115420, `@${bot} 再看一下`)
    await db.ticket.finish(ticketId, 'done', later, later)
    await ingest(row)
    expect(await status()).toBe('queued')
    const workers = await db.worker.listByTicket(ticketId)
    expect(workers).toHaveLength(2)
    expect(workers[0]).toMatchObject({ status: 'ended', endedReason: 'completed', endedAt: later })
    expect(workers[1]).toMatchObject({ status: 'queued', priority: 'human' })
    expect(workers[1]!.id).not.toBe(workers[0]!.id)

    await db.ticket.finish(ticketId, 'done', later, later)
    await ingest(row)
    expect(await status()).toBe('done')
    expect(await db.worker.listByTicket(ticketId)).toHaveLength(2)
  })

  // #78 的写法是「先发评论、再编辑补 @」：id 不变，但 mentioned 从 0 变 1 是语义变化。
  // #91 的 fresh 门不能把这种变化当成重读挡掉，否则 done 票永远唤不醒。
  it('旧评论编辑补 @ 会唤醒已结束的票', async () => {
    const edited = comment(7188115418, `@${bot} 这里还要改一下`)
    await ingest(edited)
    expect(await status()).toBe('queued')

    await db.ticket.finish(ticketId, 'done', later, later)
    await ingest(edited)
    expect(await status()).toBe('done')
  })

  it('旧评论编辑补 @ 会把 review 的票重新派工', async () => {
    await settleRound()
    await db.ticket.save(ticketId, { status: 'ready', endedAt: null })
    await ingest(comment(7188115419, `@${bot} 还有一处`))
    expect(await status()).toBe('queued')
    expect((await db.worker.listByTicket(ticketId)).at(-1)).toMatchObject({ status: 'queued', priority: 'human' })
  })
})
