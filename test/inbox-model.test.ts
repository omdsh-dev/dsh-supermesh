import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { Project } from '@/database/models/project'
import { Ticket } from '@/database/models/ticket'
import { isBlockedDelivery } from '@/utils/display'

let native: DatabaseSync
let connection: Kysely<DB>
let inbox: Inbox
beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  inbox = new Inbox(connection)
  const project = new Project(connection)
  await project.upsertWorkspace({ id: 'p1', workspaceId: 'w1', name: 'Repo', directory: '/repo', remoteUrl: 'https://github.com/owner/repo' }, '2025-01-01T00:00:00.000Z')
  await project.upsertWorkspace({ id: 'p2', workspaceId: 'w2', name: 'Other', directory: '/other', remoteUrl: 'https://github.com/owner/other' }, '2025-01-01T00:00:00.000Z')
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: '2025-01-01T00:00:00.000Z' }).execute()
  await connection.insertInto('ticket').values(['T-1', 'T-2'].map(id => ({ id, projectId: 'p1', channelId: 'github', title: id, description: null, status: 'queued' as const, createdAt: '2025-01-01T00:00:00.000Z', updatedAt: '2025-01-01T00:00:00.000Z', startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }))).execute()
})
afterEach(async () => connection.destroy())

async function askedWorker(projectId = 'p1') {
  const ask = await inbox.enqueueAsk({ type: 'manager', projectId, origin: 'worker', message: '要不要改配置？' })
  return ask.id
}

describe('已答的 ask 收尾', () => {
  it('已答但投递失败的 ask 仍留在待投递列表里', async () => {
    const id = await askedWorker()
    await inbox.answer(id, '要', 'manager', '2025-01-01T00:00:01.000Z')
    await inbox.markStalled(id, 'worker_ended')
    expect((await inbox.listAnswered()).map(row => row.id)).toEqual([id])
  })

  it('已答 ask 的投递失败不改变已回答的处理状态', async () => {
    const id = await askedWorker()
    await inbox.answer(id, '要', 'manager', '2025-01-01T00:00:01.000Z')
    await inbox.markStalled(id, 'worker_ended')
    expect(await inbox.completeScoped([id], { type: 'manager', projectId: 'p1' }, '2025-01-01T00:00:02.000Z')).toBe(0)
    expect(await inbox.findById(id)).toMatchObject({ status: 'done', answer: '要', deliveryState: 'failed', deliveryError: 'worker_ended' })
  })

  it('没回答的 ask 仍然不能跳过', async () => {
    const id = await askedWorker()
    await expect(inbox.completeScoped([id], { type: 'manager', projectId: 'p1' }, '2025-01-01T00:00:02.000Z')).rejects.toThrow('answer_required')
    expect((await inbox.findById(id))?.status).toBe('pending')
  })

  it('答案送不回原收件人时改投项目编排并收尾', async () => {
    const id = await askedWorker()
    await inbox.answer(id, '要', 'manager', '2025-01-01T00:00:01.000Z')
    await inbox.markStalled(id, 'worker_ended')
    await inbox.relayAnswer(id, 'worker 已结束，答案没能送到它手里', '2025-01-01T00:00:02.000Z')
    const relayed = await inbox.findById(`supermesh:answer-relay:${id}`)
    expect(relayed).toMatchObject({ type: 'manager', projectId: 'p1', kind: 'notice', status: 'pending' })
    expect(relayed?.message).toContain('要')
    const settled = await inbox.findById(id)
    expect(settled).toMatchObject({ status: 'done', deliveryState: 'failed', deliveryError: 'worker_ended', nextRetryAt: null })
  })

  it('人回答的 ask 落成收件人邮箱里的一条通知', async () => {
    const ask = await inbox.enqueueAsk({ type: 'orchestrator', origin: 'manager', projectId: 'p1', message: '可以合并吗？' })
    await inbox.answer(ask.id, '可以', 'user', '2025-01-01T00:00:01.000Z')
    await inbox.enqueueAnswer((await inbox.findById(ask.id))!)
    expect(await inbox.findById(`supermesh:answer:${ask.id}`)).toMatchObject({ type: 'manager', origin: 'channel', kind: 'notice', message: '可以', projectId: 'p1' })
  })

  it('交出去的答案不再回到待投递列表', async () => {
    const id = await askedWorker()
    await inbox.answer(id, '要', 'manager', '2025-01-01T00:00:01.000Z')
    await inbox.finishAnswer(id, '2025-01-01T00:00:02.000Z')
    expect(await inbox.listAnswered()).toEqual([])
  })

  it('改投之后不再重复改投', async () => {
    const id = await askedWorker()
    await inbox.answer(id, '要', 'manager', '2025-01-01T00:00:01.000Z')
    await inbox.relayAnswer(id, '会话已归档，答案没能送到它手里', '2025-01-01T00:00:02.000Z')
    expect(await inbox.listAnswered()).toEqual([])
    await inbox.relayAnswer(id, '会话已归档，答案没能送到它手里', '2025-01-01T00:00:03.000Z')
    expect(await inbox.listAnswered()).toEqual([])
    expect((await inbox.findById(id))?.answerRelayedAt).toBe('2025-01-01T00:00:02.000Z')
  })

  it('没有项目的答案改投主编排', async () => {
    const ask = await inbox.enqueueAsk({ type: 'orchestrator', origin: 'supervisor', message: '这条要发吗？' })
    await inbox.answer(ask.id, '发', 'user', '2025-01-01T00:00:01.000Z')
    await inbox.relayAnswer(ask.id, '答案投递失败（worker_ended）', '2025-01-01T00:00:02.000Z')
    expect(await inbox.findById(`supermesh:answer-relay:${ask.id}`)).toMatchObject({ type: 'orchestrator', projectId: null, kind: 'notice' })
  })
})

describe('投递失败的对外回复', () => {
  async function failedReply(id: string, projectId: string) {
    await inbox.enqueue({ id, type: 'user', origin: 'manager', kind: 'notice', projectId, message: '已提交 PR' })
    await inbox.markStalled(id, 'unknown_repository')
  }

  it('归项目编排认领，可以放弃', async () => {
    await failedReply('reply:1', 'p1')
    expect((await inbox.listScoped({ type: 'manager', projectId: 'p1' })).map(row => row.id)).toEqual(['reply:1'])
    expect(await inbox.completeScoped(['reply:1'], { type: 'manager', projectId: 'p1' }, '2025-01-01T00:00:02.000Z')).toBe(1)
    expect((await inbox.findById('reply:1'))?.status).toBe('done')
  })

  it('不属于别的项目，也不归主编排', async () => {
    await failedReply('reply:1', 'p1')
    expect(await inbox.listScoped({ type: 'manager', projectId: 'p2' })).toEqual([])
    expect(await inbox.listScoped({ type: 'orchestrator' })).toEqual([])
    await expect(inbox.completeScoped(['reply:1'], { type: 'manager', projectId: 'p2' }, '2025-01-01T00:00:02.000Z')).rejects.toThrow('收件箱不存在或不属于当前身份')
  })

  it('还没投递出去的回复不占邮箱', async () => {
    await inbox.enqueue({ id: 'reply:1', type: 'user', origin: 'manager', kind: 'notice', projectId: 'p1', message: '已提交 PR' })
    expect(await inbox.listScoped({ type: 'manager', projectId: 'p1' })).toEqual([])
  })
})

describe('停票收尾与受阻投递判定', () => {
  const now = '2025-01-01T00:00:03.000Z'

  it('停票把尚未投递的邮件收尾为 done，清掉投递失败并停止投递', async () => {
    await inbox.enqueue({ id: 'stopped', type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-1', message: '进度' })
    await inbox.recordDeliveryFailure('stopped', 'network', '2025-01-01T00:00:10.000Z')
    const other = await inbox.enqueue({ id: 'other', type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-2', message: '别的任务' })

    await inbox.returnPendingTicket('T-1', '管理员要求停止', now)

    expect(await inbox.findById('stopped')).toMatchObject({ status: 'cancelled', closedAt: now, closedReason: '管理员要求停止', deliveryState: 'cancelled', deliveryError: null, nextRetryAt: null })
    expect((await inbox.listDelivery()).map(row => row.id)).toEqual([other.id])
    expect(await inbox.findById('other')).toMatchObject({ status: 'pending', deliveryState: 'queued', deliveryError: null })
  })

  it('旧版本停票留下的 stalled 记录不再显示为受阻投递，真实失败与重试中仍显示', async () => {
    await inbox.enqueue({ id: 'legacy-stopped', type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-1', message: '进度' })
    native.prepare('UPDATE inbox SET status = ?, deliveryError = ?, doneAt = ?, deliveryAttempts = 0, nextRetryAt = NULL WHERE id = ?').run('stalled', '管理员要求停止', now, 'legacy-stopped')
    await inbox.enqueue({ id: 'delivery-failed', type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-2', message: '结果' })
    await inbox.recordDeliveryFailure('delivery-failed', 'worker_ended', '2025-01-01T00:00:10.000Z')
    await inbox.markStalled('delivery-failed', 'worker_ended')
    await inbox.enqueue({ id: 'delivery-retrying', type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-2', message: '重试' })
    await inbox.recordDeliveryFailure('delivery-retrying', 'network', '2025-01-01T00:00:10.000Z')

    expect(isBlockedDelivery((await inbox.findById('legacy-stopped'))!)).toBe(false)
    expect(isBlockedDelivery((await inbox.findById('delivery-failed'))!)).toBe(true)
    expect(isBlockedDelivery((await inbox.findById('delivery-retrying'))!)).toBe(true)
  })
})

describe('消息生命周期与投递状态', () => {
  const now = '2025-01-01T00:00:03.000Z'

  it('待处理、已读未处理和已完成分别由 status 与 readAt 表达，不受投递状态影响', async () => {
    const pending = await inbox.enqueue({ type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', message: '待处理' })
    expect(pending).toMatchObject({ status: 'pending', readAt: null, deliveryState: 'queued' })
    await inbox.markRead([pending.id], now)
    expect(await inbox.findById(pending.id)).toMatchObject({ status: 'pending', readAt: now, deliveryState: 'queued' })
    expect(await inbox.completeScoped([pending.id], { type: 'manager', projectId: 'p1' }, now)).toBe(1)
    expect(await inbox.findById(pending.id)).toMatchObject({ status: 'done', doneAt: now, readAt: now, deliveryState: 'queued' })
  })

  it('发送中、已送达与失败重试的投递字段各自独立，成功后清零计数', async () => {
    const id = (await inbox.enqueue({ type: 'user', origin: 'manager', kind: 'notice', message: '回复' })).id
    await inbox.markSending(id)
    expect(await inbox.findById(id)).toMatchObject({ status: 'pending', deliveryState: 'sending', deliveryAttempts: 1, deliveryError: null, nextRetryAt: null, deliveredAt: null })
    await inbox.recordAttemptFailure(id, 'rate_limited', '2025-01-01T00:00:10.000Z')
    expect(await inbox.findById(id)).toMatchObject({ status: 'pending', deliveryState: 'failed', deliveryAttempts: 1, deliveryError: 'rate_limited', nextRetryAt: '2025-01-01T00:00:10.000Z' })
    await inbox.resetDelivery(id, now)
    expect(await inbox.findById(id)).toMatchObject({ status: 'pending', deliveryState: 'sent', deliveryAttempts: 0, deliveryError: null, nextRetryAt: null, deliveredAt: now })
  })

  it('永久失败只写投递状态，不清空处理状态也不写停票原因', async () => {
    const id = (await inbox.enqueue({ type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-1', message: '通知' })).id
    await inbox.recordDeliveryFailure(id, 'network', '2025-01-01T00:00:10.000Z')
    await inbox.markStalled(id, 'network')
    expect(await inbox.findById(id)).toMatchObject({ status: 'pending', deliveryState: 'failed', deliveryAttempts: 1, deliveryError: 'network', nextRetryAt: null })
    expect(isBlockedDelivery((await inbox.findById(id))!)).toBe(true)
  })

  it('取消/人工关闭工单把待处理邮件收尾为 cancelled，并取消未完成投递且不写投递错误', async () => {
    const queued = await inbox.enqueue({ type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-1', message: '排队' })
    const failed = await inbox.enqueue({ type: 'user', origin: 'manager', kind: 'notice', ticketId: 'T-1', message: '失败' })
    await inbox.recordDeliveryFailure(failed.id, 'rate_limited', '2025-01-01T00:00:10.000Z')
    const sent = await inbox.enqueue({ type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-1', message: '已送达' })
    await inbox.resetDelivery(sent.id, now)
    await new Ticket(connection).finish('T-1', 'cancelled', now, now, '人工关闭')

    expect(await inbox.findById(queued.id)).toMatchObject({ status: 'cancelled', closedAt: now, closedReason: '人工关闭', deliveryState: 'cancelled', deliveryError: null, nextRetryAt: null })
    expect(await inbox.findById(failed.id)).toMatchObject({ status: 'cancelled', closedAt: now, closedReason: '人工关闭', deliveryState: 'cancelled', deliveryError: null, nextRetryAt: null })
    expect(await inbox.findById(sent.id)).toMatchObject({ status: 'cancelled', closedAt: now, closedReason: '人工关闭', deliveryState: 'sent', deliveredAt: now })
    expect(await inbox.listDelivery()).toEqual([])
    expect(await inbox.listScoped({ type: 'manager', projectId: 'p1' })).toEqual([])
  })

  it('取消后的邮件不再进入邮箱，真实永久失败仍进入对应项目邮箱', async () => {
    const cancelled = await inbox.enqueue({ id: 'cancelled-reply', type: 'user', origin: 'manager', kind: 'notice', projectId: 'p1', ticketId: 'T-1', message: '关闭' })
    await inbox.returnPendingTicket('T-1', '停止', now)
    expect(await inbox.findById(cancelled.id)).toMatchObject({ status: 'cancelled', deliveryState: 'cancelled' })
    expect(await inbox.listScoped({ type: 'manager', projectId: 'p1' })).toEqual([])
    await inbox.enqueue({ id: 'live-reply', type: 'user', origin: 'manager', kind: 'notice', projectId: 'p1', ticketId: 'T-2', message: '结果' })
    await inbox.markStalled('live-reply', 'remote_rejected')
    expect((await inbox.listScoped({ type: 'manager', projectId: 'p1' })).map(row => row.id)).toEqual(['live-reply'])
  })

  it('等待回答的 ask 按投递状态区分可回答与永久失败', async () => {
    const ask = await inbox.enqueueAsk({ type: 'user', origin: 'manager', kind: 'ask', message: '要发布吗？' })
    expect((await inbox.listPendingAsk()).map(row => row.id)).toContain(ask.id)
    await inbox.markSending(ask.id)
    await inbox.recordAttemptFailure(ask.id, 'rate_limited', '2025-01-01T00:00:10.000Z')
    expect((await inbox.listPendingAsk()).map(row => row.id)).toContain(ask.id)
    await inbox.markStalled(ask.id, 'rate_limited')
    expect(await inbox.findById(ask.id)).toMatchObject({ status: 'pending', deliveryState: 'failed', nextRetryAt: null })
    expect((await inbox.listPendingAsk()).map(row => row.id)).not.toContain(ask.id)
    expect(await inbox.answerByUser(ask.id, '是', now)).toBeUndefined()
    const fresh = await inbox.enqueueAsk({ type: 'user', origin: 'manager', kind: 'ask', message: '要合并吗？' })
    await inbox.answerByUser(fresh.id, '是', now)
    expect(await inbox.findById(fresh.id)).toMatchObject({ status: 'done', answer: '是', answeredBy: 'user' })
  })
})
