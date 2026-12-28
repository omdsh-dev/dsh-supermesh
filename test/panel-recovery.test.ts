import { randomUUID } from 'node:crypto'
import { H3 } from 'h3'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import processingGet from '@/server/routes/processing.get'
import processingPost from '@/server/routes/processing.post'
import threadUnsubscribe from '@/server/routes/thread.unsubscribe.post'
import ticketDetail from '@/server/routes/ticket.[id].get'
import ticketRetry from '@/server/routes/ticket.[id].retry.post'
import ticketUnsubscribe from '@/server/routes/ticket.[id].unsubscribe.post'
import topicDetail from '@/server/routes/topic.detail.get'
import triggerReevaluate from '@/server/routes/trigger.reevaluate.post'
import { authorization } from '@/service/authorization'
import { inbox } from '@/service/inbox'
import { processing } from '@/service/processing'
import { setting } from '@/service/setting'
import { ticketIssues } from '@/service/ticket-issues'
import { triggerRouting } from '@/service/trigger-routing'
import { worker } from '@/service/worker'

const at = '2026-12-20T00:00:00.000Z'
const suffix = () => randomUUID().slice(0, 8)
const createdProjects: string[] = []
const createdThreads: string[] = []
const createdTickets: string[] = []
const createdTriggers: string[] = []
function jsonRequest(path: string, method: string, body?: unknown) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

const retryApp = new H3().post('/ticket/:id/retry', ticketRetry)
const ticketReadApp = new H3().get('/ticket/:id', ticketDetail)
const topicReadApp = new H3().get('/topic/detail', topicDetail)
const unsubscribeTicketApp = new H3().post('/ticket/:id/unsubscribe', ticketUnsubscribe)
const unsubscribeThreadApp = new H3().post('/thread/unsubscribe', threadUnsubscribe)
const reevaluateApp = new H3().post('/trigger/reevaluate', triggerReevaluate)
const processingApp = new H3().get('/processing', processingGet).post('/processing', processingPost)

async function setupProject() {
  const id = `p-${suffix()}`
  createdProjects.push(id)
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id, name: id, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  return id
}

async function setupThread(projectId: string, channelId = 'github', triage: 'claimed' | 'pending' = 'claimed') {
  const repo = `org/${suffix()}`
  const id = `${channelId}:${repo}:1`
  createdThreads.push(id)
  await db.insertInto('thread').values({
    id,
    channelId,
    projectId,
    refId: `${repo}:1`,
    kind: 'issue',
    title: `Issue ${repo}`,
    url: channelId === 'github' ? `https://github.com/${repo}/issues/1` : null,
    createdAt: at,
    updatedAt: at,
    triage,
    triagedAt: triage === 'pending' ? null : at,
  }).execute()
  return { id, repo }
}

async function createTicket(projectId: string, threadId: string, input: { channelId?: string, basis?: 'manual' | 'admin_mention', actorName?: string | null, triggerId?: string | null } = {}) {
  const channelId = input.channelId ?? threadId.split(':')[0]!
  const prepared = await authorization.prepareGrant({
    channelId,
    basis: input.basis ?? 'manual',
    projectId,
    threadIds: [threadId],
    triggerId: input.triggerId ?? null,
    threadId,
    actorName: input.actorName ?? null,
    actorId: input.actorName ?? null,
  })
  const created = await ticketIssues.create({ projectId, title: '任务', threadIds: [threadId], authorization: prepared })
  if (!('ticketId' in created))
    throw new Error(JSON.stringify(created.errors))
  createdTickets.push(created.ticketId)
  return created
}

async function seedTrigger(threadId: string, input: { human?: boolean, actorName?: string, mentioned?: boolean, text?: string, kind?: 'comment' | 'open' } = {}) {
  const id = `${threadId}:tr:${suffix()}`
  createdTriggers.push(id)
  await db.trigger.ingest({
    id,
    channelId: threadId.split(':')[0]!,
    threadId,
    kind: input.kind ?? 'comment',
    actorName: input.actorName ?? 'guest',
    human: input.human === false ? 0 : 1,
    mentioned: input.mentioned === false ? 0 : 1,
    text: input.text ?? '请处理',
    url: null,
    at: new Date().toISOString(),
    ref: null,
  })
  return id
}

async function failedWorkerTicket(projectId: string, threadId: string, input: { started: boolean } = { started: true }) {
  const ticket = await createTicket(projectId, threadId)
  const current = await db.worker.queue(ticket.id, projectId)
  if (input.started)
    await db.worker.start(current.id, at)
  await db.worker.setReport(current.id, 'failed', 'boom', at).catch(() => undefined)
  if (!input.started)
    await db.worker.clearRetry(current.id)
  await db.worker.end(current.id, 'failed', at)
  await db.ticket.setOpenStatus(ticket.id, input.started ? 'running' : 'queued', at)
  if (!input.started)
    await db.ticket.setPrepareError(ticket.id, 'worktree_failed', at)
  return { ticket, workerId: current.id }
}

beforeEach(async () => {
  createdProjects.length = 0
  createdThreads.length = 0
  createdTickets.length = 0
  createdTriggers.length = 0
  await processing.setPaused(false)
  await setting.save({ administrators: [], inferred: 'observe' })
})

afterEach(async () => {
  await processing.setPaused(false)
  await setting.save({ administrators: [], inferred: 'observe' })
  if (createdTriggers.length) {
    await db.deleteFrom('inbox').where('triggerId', 'in', createdTriggers).execute()
    await db.deleteFrom('trigger_disposition').where('triggerId', 'in', createdTriggers).execute()
    await db.deleteFrom('trigger_fanout').where('triggerId', 'in', createdTriggers).execute()
    await db.deleteFrom('trigger_handback').where('triggerId', 'in', createdTriggers).execute()
    await db.deleteFrom('trigger_route').where('triggerId', 'in', createdTriggers).execute()
    await db.deleteFrom('trigger_thread').where('triggerId', 'in', createdTriggers).execute()
  }
  if (createdTickets.length) {
    await db.deleteFrom('inbox').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('worker').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket_authorization').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket_thread').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket_link').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket_link').where('relatedId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket_media').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket_repository').where('ticketId', 'in', createdTickets).execute()
    await db.deleteFrom('ticket').where('id', 'in', createdTickets).execute()
  }
  if (createdThreads.length) {
    await db.deleteFrom('inbox').where('threadId', 'in', createdThreads).execute()
    await db.deleteFrom('ticket_thread').where('threadId', 'in', createdThreads).execute()
  }
  if (createdTriggers.length)
    await db.deleteFrom('trigger').where('id', 'in', createdTriggers).execute()
  if (createdThreads.length)
    await db.deleteFrom('thread').where('id', 'in', createdThreads).execute()
  if (createdProjects.length) {
    await db.deleteFrom('inbox').where('projectId', 'in', createdProjects).execute()
    await db.deleteFrom('project').where('id', 'in', createdProjects).execute()
  }
})

afterAll(async () => {
  await db.destroy()
})

describe('面板人工兜底：Ticket Retry', () => {
  it('失败票重试后重新排队 Worker，重复点击返回同一排队结果且不新增 Worker', async () => {
    const projectId = await setupProject()
    const thread = await setupThread(projectId)
    const { ticket, workerId } = await failedWorkerTicket(projectId, thread.id)

    const detailBefore = await (await ticketReadApp.fetch(jsonRequest(`/ticket/${ticket.id}`, 'GET'))).json() as { canRetry: boolean }
    expect(detailBefore.canRetry).toBe(true)

    const first = await retryApp.fetch(jsonRequest(`/ticket/${ticket.id}/retry`, 'POST'))
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ ticketId: ticket.id, workerId, status: 'queued', retried: true, already: false })
    expect(await db.worker.findById(workerId)).toMatchObject({ status: 'queued', endedReason: null, reportState: null })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'queued', prepareError: null })

    const repeated = await retryApp.fetch(jsonRequest(`/ticket/${ticket.id}/retry`, 'POST'))
    expect(repeated.status).toBe(200)
    expect(await repeated.json()).toEqual({ ticketId: ticket.id, workerId, status: 'queued', retried: false, already: true })
    expect((await db.worker.listByTicket(ticket.id))).toHaveLength(1)

    const detailAfter = await (await ticketReadApp.fetch(jsonRequest(`/ticket/${ticket.id}`, 'GET'))).json() as { canRetry: boolean }
    expect(detailAfter.canRetry).toBe(false)
  })

  it('未汇报正常结束的 Worker 可由 Ticket Retry 继续，历史 completed+NULL 兼容且待答 ask 不会被重试覆盖', async () => {
    const projectId = await setupProject()
    const thread = await setupThread(projectId)
    const ticket = await createTicket(projectId, thread.id)
    const current = await db.worker.queue(ticket.id, projectId)
    await db.worker.start(current.id, at)
    await db.worker.end(current.id, 'idle', at)
    await db.ticket.setOpenStatus(ticket.id, 'running', at)

    const detailBefore = await (await ticketReadApp.fetch(jsonRequest(`/ticket/${ticket.id}`, 'GET'))).json() as { canRetry: boolean, needsHuman: boolean }
    expect(detailBefore).toMatchObject({ canRetry: true, needsHuman: true })
    const first = await retryApp.fetch(jsonRequest(`/ticket/${ticket.id}/retry`, 'POST'))
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ ticketId: ticket.id, workerId: current.id, status: 'queued', retried: true, already: false })
    expect(await db.worker.findById(current.id)).toMatchObject({ status: 'queued', endedReason: null, reportState: null })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'queued', prepareError: null })
    const detailAfter = await (await ticketReadApp.fetch(jsonRequest(`/ticket/${ticket.id}`, 'GET'))).json() as { canRetry: boolean }
    expect(detailAfter.canRetry).toBe(false)

    const legacyThread = await setupThread(projectId)
    const legacyTicket = await createTicket(projectId, legacyThread.id)
    const legacyWorker = await db.worker.queue(legacyTicket.id, projectId)
    await db.worker.start(legacyWorker.id, at)
    await db.worker.end(legacyWorker.id, 'completed', at)
    await db.ticket.setOpenStatus(legacyTicket.id, 'running', at)
    const legacyDetail = await (await ticketReadApp.fetch(jsonRequest(`/ticket/${legacyTicket.id}`, 'GET'))).json() as { canRetry: boolean, needsHuman: boolean }
    expect(legacyDetail).toMatchObject({ canRetry: true, needsHuman: true })
    const legacyRetry = await retryApp.fetch(jsonRequest(`/ticket/${legacyTicket.id}/retry`, 'POST'))
    expect(legacyRetry.status).toBe(200)
    expect(await legacyRetry.json()).toMatchObject({ ticketId: legacyTicket.id, workerId: legacyWorker.id, retried: true })
    expect(await db.worker.findById(legacyWorker.id)).toMatchObject({ status: 'queued', endedReason: null, reportState: null })

    const waitingThread = await setupThread(projectId)
    const waitingTicket = await createTicket(projectId, waitingThread.id)
    const waitingWorker = await db.worker.queue(waitingTicket.id, projectId)
    await db.worker.start(waitingWorker.id, at)
    await db.worker.end(waitingWorker.id, 'idle', at)
    await db.ticket.setOpenStatus(waitingTicket.id, 'running', at)
    await db.inbox.enqueueAsk({ type: 'manager', projectId, origin: 'worker', kind: 'ask', ticketId: waitingTicket.id, workerId: waitingWorker.id, message: '确认下一步？' })
    const waitingDetail = await (await ticketReadApp.fetch(jsonRequest(`/ticket/${waitingTicket.id}`, 'GET'))).json() as { canRetry: boolean }
    expect(waitingDetail.canRetry).toBe(false)
    const waitingRetry = await retryApp.fetch(jsonRequest(`/ticket/${waitingTicket.id}/retry`, 'POST'))
    expect(waitingRetry.status).toBe(409)
    expect(await waitingRetry.json()).toMatchObject({ message: 'ticket_not_retryable' })
    expect(await db.worker.findById(waitingWorker.id)).toMatchObject({ status: 'ended', endedReason: 'idle' })
  })

  it('准备失败且 Worker 未开始也能重试；非失败、暂停、已结束与全局暂停分别返回明确错误', async () => {
    const projectId = await setupProject()
    const thread = await setupThread(projectId)
    const prepareFailed = await failedWorkerTicket(projectId, thread.id, { started: false })
    const retried = await retryApp.fetch(jsonRequest(`/ticket/${prepareFailed.ticket.id}/retry`, 'POST'))
    expect(retried.status).toBe(200)
    const retriedBody = await retried.json() as { workerId: string, retried: boolean }
    expect(retriedBody.retried).toBe(true)
    expect(retriedBody.workerId).toBe(prepareFailed.workerId)
    expect(await db.ticket.findById(prepareFailed.ticket.id)).toMatchObject({ status: 'queued', prepareError: null })
    expect(await db.worker.findById(retriedBody.workerId)).toMatchObject({ status: 'queued' })

    const thread2 = await setupThread(projectId)
    const normal = await createTicket(projectId, thread2.id)
    const notRetryable = await retryApp.fetch(jsonRequest(`/ticket/${normal.id}/retry`, 'POST'))
    expect(notRetryable.status).toBe(409)
    expect(await notRetryable.json()).toMatchObject({ message: 'ticket_not_retryable' })

    const thread3 = await setupThread(projectId)
    const closed = await createTicket(projectId, thread3.id)
    await db.ticket.finish(closed.id, 'cancelled', at, at, 'test_closed')
    const closedResponse = await retryApp.fetch(jsonRequest(`/ticket/${closed.id}/retry`, 'POST'))
    expect(closedResponse.status).toBe(409)
    expect(await closedResponse.json()).toMatchObject({ message: 'ticket_closed' })

    const thread4 = await setupThread(projectId)
    const paused = await failedWorkerTicket(projectId, thread4.id)
    await db.ticket.setPaused(paused.ticket.id, true, at)
    const pausedResponse = await retryApp.fetch(jsonRequest(`/ticket/${paused.ticket.id}/retry`, 'POST'))
    expect(pausedResponse.status).toBe(409)
    expect(await pausedResponse.json()).toMatchObject({ message: 'ticket_paused' })

    const thread5 = await setupThread(projectId)
    const globallyPaused = await failedWorkerTicket(projectId, thread5.id)
    await processing.setPaused(true)
    const processingResponse = await retryApp.fetch(jsonRequest(`/ticket/${globallyPaused.ticket.id}/retry`, 'POST'))
    expect(processingResponse.status).toBe(409)
    expect(await processingResponse.json()).toMatchObject({ message: 'processing_paused' })
    expect(await db.worker.findById(globallyPaused.workerId)).toMatchObject({ status: 'ended', endedReason: 'failed' })

    const missing = await retryApp.fetch(jsonRequest('/ticket/missing-ticket/retry', 'POST'))
    expect(missing.status).toBe(404)
    expect(await missing.json()).toMatchObject({ message: 'ticket_not_found' })
  })

  it('授权复核失败时拒绝重试且不改变失败 Worker 状态', async () => {
    const projectId = await setupProject()
    const thread = await setupThread(projectId)
    await setting.save({ administrators: ['alice'] })
    const triggerId = await seedTrigger(thread.id, { actorName: 'alice' })
    const ticket = await createTicket(projectId, thread.id, { basis: 'admin_mention', actorName: 'alice', triggerId })
    const current = await db.worker.queue(ticket.id, projectId)
    await db.worker.start(current.id, at)
    await db.worker.setReport(current.id, 'failed', 'boom', at)
    await db.worker.end(current.id, 'failed', at)
    await db.ticket.setOpenStatus(ticket.id, 'running', at)
    await setting.save({ administrators: [] })

    const response = await retryApp.fetch(jsonRequest(`/ticket/${ticket.id}/retry`, 'POST'))
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('authorization_denied') })
    expect(await db.worker.findById(current.id)).toMatchObject({ status: 'ended', endedReason: 'failed' })
  })
})

describe('面板人工兜底：Trigger Evaluate again', () => {
  it('被准入筛掉的触发重新评估后进入原路由，重复点击不重复投递', async () => {
    const projectId = await setupProject()
    const thread = await setupThread(projectId)
    const triggerId = await seedTrigger(thread.id, { actorName: 'guest' })
    await triggerRouting.recordRejected(triggerId, 'not_administrator', at)

    const before = await (await topicReadApp.fetch(jsonRequest(`/topic/detail?id=${encodeURIComponent(thread.id)}`, 'GET'))).json() as { id: string, canReevaluate: boolean }[]
    expect(before.find(item => item.id === triggerId)?.canReevaluate).toBe(true)

    const rejected = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId }))
    expect(rejected.status).toBe(200)
    expect(await rejected.json()).toMatchObject({ triggerId, queued: false, already: false, outcome: 'rejected', reason: expect.stringContaining('管理员') })

    await setting.save({ administrators: ['guest'] })
    const evaluated = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId }))
    expect(evaluated.status).toBe(200)
    expect(await evaluated.json()).toMatchObject({ triggerId, queued: true, already: false, outcome: 'queued', deliveries: 1 })
    const inboxId = `${triggerId}:inbox:${projectId}`
    expect(await db.inbox.findById(inboxId)).toMatchObject({ type: 'manager', projectId, ticketId: null, triggerId, threadId: thread.id, status: 'pending' })
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ stage: 'admission', outcome: 'admitted' }),
      expect.objectContaining({ stage: 'evaluation', outcome: 'entered' }),
      expect.objectContaining({ stage: 'delivery', outcome: 'queued', ticketId: null }),
    ]))

    const repeated = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId }))
    expect(repeated.status).toBe(200)
    expect(await repeated.json()).toMatchObject({ triggerId, queued: false, already: true, outcome: 'already' })
    const rows = await db.inbox.listByTriggerIds([triggerId])
    expect(rows.filter(row => row.id === inboxId)).toHaveLength(1)
    expect((await db.triggerDisposition.listByTrigger(triggerId)).filter(row => row.stage === 'delivery')).toHaveLength(1)
  })

  it('交回的触发重新评估会清理交回路由并回到订阅工单，非人工与暂停状态有明确错误', async () => {
    const projectId = await setupProject()
    await setting.save({ administrators: ['guest'] })
    const thread = await setupThread(projectId)
    const ticket = await createTicket(projectId, thread.id)
    const triggerId = await seedTrigger(thread.id, { actorName: 'guest', text: '这条消息应重新路由' })
    await triggerRouting.deliver(triggerId, [{
      target: triggerRouting.ticketTarget(ticket),
      origin: 'channel',
      kind: 'trigger',
      message: '这条消息应重新路由',
      title: thread.id,
      threadId: thread.id,
      reason: '初始投递',
    }], '进入评估：工单', at)
    await triggerRouting.handback(ticket.id, triggerId, '不属于本票')
    expect(await db.triggerRoute.find(triggerId)).toMatchObject({ requeued: true })
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toMatchObject({ status: 'pending' })

    const reattached = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId }))
    expect(reattached.status).toBe(200)
    expect(await reattached.json()).toMatchObject({ triggerId, queued: true, already: false, outcome: 'queued', deliveries: 1 })
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toMatchObject({ status: 'cancelled', closedReason: 'reevaluated_by_user' })
    const repeated = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId }))
    expect(await repeated.json()).toMatchObject({ queued: false, already: true, outcome: 'already' })
    const ticketInbox = await db.inbox.findById(`${triggerId}:inbox:${projectId}:ticket:${ticket.id}`)
    expect(ticketInbox).toMatchObject({ status: 'pending', kind: 'trigger', ticketId: ticket.id, triggerId })
    const route = await db.triggerRoute.find(triggerId)
    expect(route).toMatchObject({ requeued: false, handbacks: [] })
    expect(route?.fanout).toContain(ticket.id)

    const nonHumanThread = await setupThread(projectId)
    const nonHuman = await seedTrigger(nonHumanThread.id, { human: false })
    const nonHumanResponse = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId: nonHuman }))
    expect(nonHumanResponse.status).toBe(409)
    expect(await nonHumanResponse.json()).toMatchObject({ message: 'trigger_not_reevaluatable' })

    const pausedThread = await setupThread(projectId)
    const pausedTrigger = await seedTrigger(pausedThread.id, { actorName: 'guest' })
    await processing.setPaused(true)
    const pausedResponse = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId: pausedTrigger }))
    expect(pausedResponse.status).toBe(409)
    expect(await pausedResponse.json()).toMatchObject({ message: 'processing_paused' })
  })

  it('聊天渠道触发重新评估仍路由到 reception 收件箱', async () => {
    const projectId = await setupProject()
    await db.insertInto('channel').values({ id: 'feishu', name: 'Feishu', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    const threadId = `feishu:chat:${suffix()}:thread:${suffix()}`
    await db.insertInto('thread').values({
      id: threadId,
      channelId: 'feishu',
      projectId,
      refId: `thread-${suffix()}`,
      kind: 'chat',
      title: '群聊话题',
      url: null,
      createdAt: at,
      updatedAt: at,
      triage: 'claimed',
      triagedAt: at,
    }).execute()
    const triggerId = await seedTrigger(threadId, { actorName: 'guest' })
    const response = await reevaluateApp.fetch(jsonRequest('/trigger/reevaluate', 'POST', { triggerId }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ triggerId, queued: true, outcome: 'queued' })
    expect(await db.inbox.findById(`${triggerId}:inbox:reception`)).toMatchObject({
      type: 'reception',
      projectId,
      threadId,
      triggerId,
      kind: 'trigger',
      status: 'pending',
    })
  })
})

describe('面板人工兜底：解除订阅', () => {
  it('ticket 解除来源/跟进/上下文订阅保留话题与工单，取消待处理投递且重复点击幂等', async () => {
    const projectId = await setupProject()
    const sourceThread = await setupThread(projectId)
    const followedThread = await setupThread(projectId)
    const contextThread = await setupThread(projectId)
    const ticket = await createTicket(projectId, sourceThread.id)
    await db.ticketThread.link(ticket.id, followedThread.id, at, 'followed')
    await db.ticketThread.link(ticket.id, contextThread.id, at, 'context')
    for (const [thread, index] of [[sourceThread, 1], [followedThread, 2], [contextThread, 3]] as const) {
      const triggerId = await seedTrigger(thread.id, { text: `消息 ${index}` })
      await db.inbox.enqueue({
        id: `sub-${ticket.id}-${index}`,
        type: 'manager',
        origin: 'channel',
        kind: 'trigger',
        projectId,
        ticketId: ticket.id,
        triggerId,
        threadId: thread.id,
        message: `消息 ${index}`,
      })
    }

    const sourceResponse = await unsubscribeTicketApp.fetch(jsonRequest(`/ticket/${ticket.id}/unsubscribe`, 'POST', { threadId: sourceThread.id }))
    expect(sourceResponse.status).toBe(200)
    expect(await sourceResponse.json()).toMatchObject({ ticketId: ticket.id, threadId: sourceThread.id, relation: 'source', removed: true, already: false, closedDeliveries: 1 })
    expect(await db.ticketThread.findRelation(ticket.id, sourceThread.id)).toBeUndefined()
    expect(await db.thread.findById(sourceThread.id)).toBeDefined()
    expect(await db.ticket.findById(ticket.id)).toBeDefined()
    expect(await db.inbox.findById(`sub-${ticket.id}-1`)).toMatchObject({ status: 'cancelled', deliveryState: 'cancelled', closedReason: 'subscription_removed_by_user' })
    expect(await db.inbox.findById(`sub-${ticket.id}-2`)).toMatchObject({ status: 'pending', deliveryState: 'queued' })
    expect(await db.ticketThread.findRelation(ticket.id, followedThread.id)).toBe('followed')

    const repeated = await unsubscribeTicketApp.fetch(jsonRequest(`/ticket/${ticket.id}/unsubscribe`, 'POST', { threadId: sourceThread.id }))
    expect(repeated.status).toBe(200)
    expect(await repeated.json()).toMatchObject({ removed: false, already: true, closedDeliveries: 0 })

    const followedResponse = await unsubscribeTicketApp.fetch(jsonRequest(`/ticket/${ticket.id}/unsubscribe`, 'POST', { threadId: followedThread.id }))
    expect(await followedResponse.json()).toMatchObject({ relation: 'followed', removed: true, closedDeliveries: 1 })
    const contextResponse = await unsubscribeTicketApp.fetch(jsonRequest(`/ticket/${ticket.id}/unsubscribe`, 'POST', { threadId: contextThread.id }))
    expect(await contextResponse.json()).toMatchObject({ relation: 'context', removed: true, closedDeliveries: 1 })
    expect(await db.ticketThread.listByTicket(ticket.id)).toEqual([])

    const invalid = await unsubscribeTicketApp.fetch(jsonRequest(`/ticket/${ticket.id}/unsubscribe`, 'POST', { threadId: '' }))
    expect(invalid.status).toBe(400)
    const missing = await unsubscribeTicketApp.fetch(jsonRequest('/ticket/missing/unsubscribe', 'POST', { threadId: sourceThread.id }))
    expect(missing.status).toBe(404)
  })

  it('thread 解除全部订阅保留话题与工单，解除后新触发不再投递给这些工单', async () => {
    const projectId = await setupProject()
    const thread = await setupThread(projectId)
    const otherThread = await setupThread(projectId)
    const ticketA = await createTicket(projectId, thread.id)
    const ticketB = await createTicket(projectId, otherThread.id)
    await db.ticketThread.link(ticketB.id, thread.id, at, 'followed')
    const triggerId = await seedTrigger(thread.id, { text: '待处理' })
    for (const ticket of [ticketA, ticketB]) {
      await db.inbox.enqueue({
        id: `thread-sub-${ticket.id}`,
        type: 'manager',
        origin: 'channel',
        kind: 'trigger',
        projectId,
        ticketId: ticket.id,
        triggerId,
        threadId: thread.id,
        message: '待处理',
      })
    }
    const response = await unsubscribeThreadApp.fetch(jsonRequest('/thread/unsubscribe', 'POST', { threadId: thread.id }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ threadId: thread.id, ticketIds: expect.arrayContaining([ticketA.id, ticketB.id]), removed: 2, already: false, closedDeliveries: 2 })
    expect(await db.ticketThread.listByThread(thread.id)).toEqual([])
    expect(await db.thread.findById(thread.id)).toBeDefined()
    expect(await db.ticket.findById(ticketA.id)).toBeDefined()
    expect(await db.ticket.findById(ticketB.id)).toBeDefined()
    expect(await db.ticketThread.findRelation(ticketB.id, otherThread.id)).toBe('source')
    expect(await db.inbox.findById(`thread-sub-${ticketA.id}`)).toMatchObject({ status: 'cancelled', deliveryState: 'cancelled' })
    expect(await db.inbox.findById(`thread-sub-${ticketB.id}`)).toMatchObject({ status: 'cancelled', deliveryState: 'cancelled' })

    const nextTrigger = await seedTrigger(thread.id, { text: '解除后的新消息', mentioned: true })
    const dispatched = await triggerRouting.dispatchToSubscribedTickets(nextTrigger, await db.thread.findById(thread.id) as never, '新消息', '解除后的新消息')
    expect(dispatched).toBe(false)
    expect(await db.inbox.findById(`${nextTrigger}:inbox:${projectId}:ticket:${ticketA.id}`)).toBeUndefined()
    expect(await db.inbox.findById(`${nextTrigger}:inbox:${projectId}:ticket:${ticketB.id}`)).toBeUndefined()

    const repeated = await unsubscribeThreadApp.fetch(jsonRequest('/thread/unsubscribe', 'POST', { threadId: thread.id }))
    expect(await repeated.json()).toMatchObject({ threadId: thread.id, ticketIds: [], removed: 0, already: true, closedDeliveries: 0 })
  })
})

describe('面板人工兜底：全局 Pause/Resume processing', () => {
  it('暂停状态持久化且幂等；暂停期间不新投递不唤醒不派工，恢复后重新评估暂停期间记录的触发', async () => {
    const projectId = await setupProject()
    await setting.save({ administrators: ['guest'] })
    const thread = await setupThread(projectId)
    const ticket = await createTicket(projectId, thread.id)
    const initial = await (await processingApp.fetch(jsonRequest('/processing', 'GET'))).json() as { paused: boolean }
    expect(initial.paused).toBe(false)

    const paused = await processingApp.fetch(jsonRequest('/processing', 'POST', { paused: true }))
    expect(paused.status).toBe(200)
    expect(await paused.json()).toMatchObject({ paused: true, changed: true, resumedTriggers: 0 })
    expect(await (await processingApp.fetch(jsonRequest('/processing', 'GET'))).json()).toMatchObject({ paused: true, updatedAt: expect.any(String) })
    const repeated = await processingApp.fetch(jsonRequest('/processing', 'POST', { paused: true }))
    expect(await repeated.json()).toMatchObject({ paused: true, changed: false })
    const invalid = await processingApp.fetch(jsonRequest('/processing', 'POST', { paused: 'yes' }))
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({ message: 'invalid_processing' })

    const triggerId = await seedTrigger(thread.id, { actorName: 'guest', text: '暂停期间来源仍记录' })
    const entry = {
      target: triggerRouting.ticketTarget(ticket),
      origin: 'channel' as const,
      kind: 'trigger' as const,
      message: '暂停期间来源仍记录',
      title: thread.id,
      threadId: thread.id,
      reason: '暂停期间的新评估',
    }
    expect(await triggerRouting.deliver(triggerId, [entry], '进入评估：工单', at)).toEqual({ created: 0 })
    expect(await db.inbox.listByTriggerIds([triggerId])).toEqual([])
    expect(await db.triggerDisposition.latest(triggerId, 'evaluation')).toMatchObject({ outcome: 'paused', reason: expect.stringContaining('全局处理已暂停') })

    const pendingRow = await db.inbox.enqueue({
      id: `paused-delivery-${ticket.id}`,
      type: 'manager',
      origin: 'channel',
      kind: 'trigger',
      projectId,
      ticketId: ticket.id,
      threadId: thread.id,
      message: '暂停期间不投递',
    })
    await inbox.deliver()
    expect(await db.inbox.findById(pendingRow.id)).toMatchObject({ status: 'pending', deliveryState: 'queued' })

    const queuedWorker = await db.worker.queue(ticket.id, projectId)
    await worker.reconcile()
    expect(await db.worker.findById(queuedWorker.id)).toMatchObject({ status: 'queued' })
    expect(await db.ticket.findById(ticket.id)).toMatchObject({ status: 'queued' })

    const resumed = await processingApp.fetch(jsonRequest('/processing', 'POST', { paused: false }))
    expect(resumed.status).toBe(200)
    expect(await resumed.json()).toMatchObject({ paused: false, changed: true, resumedTriggers: 1 })
    expect(await (await processingApp.fetch(jsonRequest('/processing', 'GET'))).json()).toMatchObject({ paused: false, updatedAt: expect.any(String) })
    expect(await db.triggerDisposition.latest(triggerId, 'evaluation')).toMatchObject({ outcome: 'entered' })
    expect(await db.inbox.findById(`${triggerId}:inbox:${projectId}:ticket:${ticket.id}`)).toMatchObject({ status: 'pending', ticketId: ticket.id })

    const repeatedResume = await processingApp.fetch(jsonRequest('/processing', 'POST', { paused: false }))
    expect(await repeatedResume.json()).toMatchObject({ paused: false, changed: false, resumedTriggers: 0 })
  })
})
