import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const at = '2026-12-20T00:00:00.000Z'

let previousDshHome: string | undefined
let isolatedDir = ''
let db: typeof import('@/database').db
let administrator: typeof import('@/service/administrator').administrator
let ticketStop: typeof import('@/service/ticket-stop').ticketStop
let worker: typeof import('@/service/worker').worker
let storage: typeof import('@/storage').storage

beforeAll(async () => {
  previousDshHome = process.env.DSH_HOME
  const tempRoot = resolve(repoRoot, '.temp')
  await mkdir(tempRoot, { recursive: true })
  isolatedDir = await mkdtemp(join(tempRoot, 'ticket-stop-'))
  if (!resolve(isolatedDir).startsWith(`${tempRoot}\\`) && !resolve(isolatedDir).startsWith(`${tempRoot}/`))
    throw new Error(`Refusing test directory outside owned .temp: ${isolatedDir}`)
  process.env.DSH_HOME = join(isolatedDir, 'home')
  const paths = await import('@/config/paths')
  if (!resolve(paths.DSH_PLUGIN_HOME).startsWith(resolve(isolatedDir)))
    throw new Error(`Storage path was not isolated to temp directory: ${paths.DSH_PLUGIN_HOME}`)
  db = (await import('@/database')).db
  administrator = (await import('@/service/administrator')).administrator
  ticketStop = (await import('@/service/ticket-stop')).ticketStop
  worker = (await import('@/service/worker')).worker
  storage = (await import('@/storage')).storage
  for (const id of ['github', 'qq'])
    await db.insertInto('channel').values({ id, name: id, enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await administrator.setForChannel('github', ['alice'])
  await administrator.setForChannel('qq', ['alice'])
})

afterAll(async () => {
  await administrator?.setForChannel('github', [])
  await administrator?.setForChannel('qq', [])
  await storage?.dispose()
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (isolatedDir)
    await rm(isolatedDir, { recursive: true, force: true })
})

async function setupProject(name: string): Promise<string> {
  const suffix = `${name}-${randomUUID().slice(0, 8)}`
  const projectId = `p-${suffix}`
  await db.insertInto('project').values({
    id: projectId,
    name: projectId,
    workspaceId: `w-${suffix}`,
    directory: `/${suffix}`,
    remoteUrl: `https://github.com/org/${suffix}`,
    enabled: 1,
    orchestratorSessionId: null,
    createdAt: at,
    updatedAt: at,
  }).execute()
  return projectId
}

async function addThread(id: string, channelId: string, projectId: string, kind: 'issue' | 'chat'): Promise<void> {
  await db.insertInto('thread').values({
    id,
    channelId,
    projectId,
    refId: id.slice(id.indexOf(':') + 1),
    kind,
    title: id,
    url: channelId === 'github' ? `https://github.com/${id.split(':').slice(1).join(':').replace(/:\d+$/, '')}/issues/1` : `thread/${id}`,
    createdAt: at,
    updatedAt: at,
    triage: 'claimed',
    triagedAt: at,
  }).execute()
}

async function botTicket(projectId: string, name: string) {
  const suffix = `${name}-${randomUUID().slice(0, 8)}`
  const sourceThreadId = `github:bot/${suffix}:1`
  await addThread(sourceThreadId, 'github', projectId, 'issue')
  const botTrigger = await db.trigger.ingest({
    id: `${sourceThreadId}:open`,
    channelId: 'github',
    threadId: sourceThreadId,
    kind: 'open',
    actorName: 'hairyfbot',
    human: 0,
    mentioned: 0,
    text: 'bot opened issue',
    url: `https://github.com/bot/${suffix}/issues/1`,
    at,
    ref: null,
  })
  const ticket = await db.ticket.createWithThreads(projectId, `Bot ticket ${suffix}`, [sourceThreadId])
  return { ticket, sourceThreadId, botTrigger }
}

async function adminGithubTrigger(projectId: string, name: string, actorName = 'alice', human = 1) {
  const suffix = `${name}-${randomUUID().slice(0, 8)}`
  const threadId = `github:org/${suffix}:9`
  await addThread(threadId, 'github', projectId, 'issue')
  return db.trigger.ingest({
    id: `${threadId}:comment:1`,
    channelId: 'github',
    threadId,
    kind: 'comment',
    actorName,
    human,
    mentioned: 1,
    text: '请停止这张票',
    url: `https://github.com/org/${suffix}/issues/9#issuecomment-1`,
    at,
    ref: null,
  })
}

async function deliverToManager(projectId: string, ticketId: string, triggerId: string, threadId: string): Promise<void> {
  await db.inbox.enqueue({
    id: `stop-instruction-${randomUUID()}`,
    type: 'manager',
    projectId,
    origin: 'orchestrator',
    kind: 'notice',
    ticketId,
    triggerId,
    threadId,
    message: '管理员在会话中明确要求停止该票',
  })
}

describe('工单停止与排队 Worker 撤回', () => {
  it('机器人创建来源话题的票可由管理员会话触发停止，排队 Worker 一并撤回且不会自动启动', async () => {
    const projectId = await setupProject('bot-source')
    const { ticket } = await botTicket(projectId, 'source')
    const queued = await db.worker.queue(ticket.id, projectId, 'dsh/stop-bot-source')
    const trigger = await adminGithubTrigger(projectId, 'admin-stop')
    await deliverToManager(projectId, ticket.id, trigger.id, trigger.threadId)

    const stopped = await ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: trigger.id, reason: '管理员要求停止' })

    const closed = await db.ticket.findById(ticket.id)
    expect(closed).toMatchObject({ status: 'cancelled', endedAt: stopped.endedAt })
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'ended', endedReason: 'stopped', endedAt: stopped.endedAt })
    const record = (await db.triggerDisposition.listByTrigger(trigger.id)).find(row => row.stage === 'stop')
    expect(record).toMatchObject({ ticketId: ticket.id, outcome: 'cancelled', at: stopped.endedAt })
    expect(record?.reason).toContain('操作者=alice')
    expect(record?.reason).toContain('来源=github')
    expect(record?.reason).toContain(`话题=${trigger.threadId}`)
    expect(record?.reason).toContain('管理员要求停止')

    await worker.reconcile()
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'ended', endedReason: 'stopped' })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'cancelled' })
    expect(await db.worker.listQueued()).not.toContainEqual(expect.objectContaining({ id: queued.id }))
  })

  it('聊天渠道管理员在会话中要求停止同样生效，记录保留聊天来源与操作者', async () => {
    const projectId = await setupProject('chat-admin')
    const { ticket } = await botTicket(projectId, 'chat')
    const suffix = randomUUID().slice(0, 8)
    const chatThreadId = `qq:group:stop-${suffix}`
    await addThread(chatThreadId, 'qq', projectId, 'chat')
    const trigger = await db.trigger.ingest({
      id: `${chatThreadId}:message:1`,
      channelId: 'qq',
      threadId: chatThreadId,
      kind: 'comment',
      actorName: 'alice',
      human: 1,
      mentioned: 1,
      text: '停止这张票',
      at,
    })
    await deliverToManager(projectId, ticket.id, trigger.id, chatThreadId)

    const stopped = await ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: trigger.id, reason: '管理员在会话中要求停止' })

    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'cancelled', endedAt: stopped.endedAt })
    const record = (await db.triggerDisposition.listByTrigger(trigger.id)).find(row => row.stage === 'stop')
    expect(record).toMatchObject({ ticketId: ticket.id, outcome: 'cancelled', at: stopped.endedAt })
    expect(record?.reason).toContain('操作者=alice')
    expect(record?.reason).toContain('来源=qq')
  })

  it('停止前恰好启动的 Worker 会被结束，票保持已取消', async () => {
    const projectId = await setupProject('running-stop')
    const { ticket } = await botTicket(projectId, 'running')
    const started = await db.worker.queue(ticket.id, projectId, 'dsh/stop-running')
    await db.worker.start(started.id, at)
    await db.ticket.start(ticket.id, at, at)
    const trigger = await adminGithubTrigger(projectId, 'stop-running-admin')
    await deliverToManager(projectId, ticket.id, trigger.id, trigger.threadId)

    const stopped = await ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: trigger.id })

    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'cancelled', endedAt: stopped.endedAt })
    expect(await db.worker.findById(started.id)).toMatchObject({ status: 'ended', endedReason: 'stopped', endedAt: stopped.endedAt })
    expect(await db.triggerDisposition.latest(trigger.id, 'stop')).toMatchObject({ outcome: 'cancelled', ticketId: ticket.id })
  })

  it('非管理员或机器人触发都拒绝停票，票和排队 Worker 保持不变', async () => {
    const projectId = await setupProject('reject')
    const { ticket } = await botTicket(projectId, 'reject')
    const queued = await db.worker.queue(ticket.id, projectId, 'dsh/reject')

    const nonAdmin = await adminGithubTrigger(projectId, 'non-admin', 'bob')
    await deliverToManager(projectId, ticket.id, nonAdmin.id, nonAdmin.threadId)
    await expect(ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: nonAdmin.id })).rejects.toThrow(/必须绑定/)
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'queued' })
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'queued' })
    expect(await db.triggerDisposition.listByTrigger(nonAdmin.id)).toEqual([])

    const bot = await adminGithubTrigger(projectId, 'bot-stop', 'hairyfbot', 0)
    await deliverToManager(projectId, ticket.id, bot.id, bot.threadId)
    await expect(ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: bot.id })).rejects.toThrow(/人发出的触发/)
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'queued' })
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'queued' })

    const contextThreadId = `github:org/context-${randomUUID().slice(0, 8)}:3`
    await addThread(contextThreadId, 'github', projectId, 'issue')
    await db.ticketThread.link(ticket.id, contextThreadId, at, 'context')
    const contextTrigger = await db.trigger.ingest({ id: `${contextThreadId}:comment:1`, channelId: 'github', threadId: contextThreadId, kind: 'comment', actorName: 'bob', human: 1, mentioned: 1, text: '停止', at })
    await deliverToManager(projectId, ticket.id, contextTrigger.id, contextThreadId)
    await expect(ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: contextTrigger.id })).rejects.toThrow(/必须绑定/)
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'queued' })
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'queued' })
  })

  it('已验证管理员在其他话题上的触发无需再投递也能停票', async () => {
    const projectId = await setupProject('admin-other-thread')
    const { ticket } = await botTicket(projectId, 'admin-other')
    const trigger = await adminGithubTrigger(projectId, 'other-thread-admin')

    const stopped = await ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: trigger.id })

    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'cancelled', endedAt: stopped.endedAt })
    expect(await db.triggerDisposition.latest(trigger.id, 'stop')).toMatchObject({ ticketId: ticket.id, outcome: 'cancelled' })
  })

  it('本票来源话题上的人类触发仍可停票', async () => {
    const projectId = await setupProject('source-human')
    const { ticket, sourceThreadId } = await botTicket(projectId, 'source-human')
    const trigger = await db.trigger.ingest({
      id: `${sourceThreadId}:comment:1`,
      channelId: 'github',
      threadId: sourceThreadId,
      kind: 'comment',
      actorName: 'bob',
      human: 1,
      mentioned: 1,
      text: '停止这张票',
      at: new Date(Date.parse(at) + 1000).toISOString(),
      ref: null,
    })

    await ticketStop.stop({ ticketId: ticket.id, projectId, triggerId: trigger.id })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'cancelled' })
  })

  it('排队 Worker 可直接撤回，票回到 idle 且释放槽位后不会自动启动', async () => {
    const projectId = await setupProject('withdraw')
    const { ticket } = await botTicket(projectId, 'withdraw')
    const queued = await db.worker.queue(ticket.id, projectId, 'dsh/withdraw')

    expect(await worker.withdraw(queued.id)).toBe('withdrawn')
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'ended', endedReason: 'stopped' })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'idle' })

    await worker.reconcile()
    expect(await db.worker.findById(queued.id)).toMatchObject({ status: 'ended', endedReason: 'stopped' })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'idle' })
  })

  it('撤回时若 Worker 已经启动则返回 running，不改写运行中的记录', async () => {
    const projectId = await setupProject('withdraw-running')
    const { ticket } = await botTicket(projectId, 'withdraw-running')
    const started = await db.worker.queue(ticket.id, projectId, 'dsh/withdraw-running')
    await db.worker.start(started.id, at)
    await db.ticket.start(ticket.id, at, at)

    expect(await worker.withdraw(started.id)).toBe('running')
    expect(await db.worker.findById(started.id)).toMatchObject({ status: 'running' })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'running' })
  })
})
