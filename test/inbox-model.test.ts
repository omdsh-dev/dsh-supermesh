import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { Project } from '@/database/models/project'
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

  it('已答但投递失败的 ask 可以被关闭', async () => {
    const id = await askedWorker()
    await inbox.answer(id, '要', 'manager', '2025-01-01T00:00:01.000Z')
    await inbox.markStalled(id, 'worker_ended')
    expect(await inbox.completeScoped([id], { type: 'manager', projectId: 'p1' }, '2025-01-01T00:00:02.000Z')).toBe(1)
    expect((await inbox.findById(id))?.status).toBe('done')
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
    expect(settled).toMatchObject({ status: 'done', deliveryError: 'worker_ended', nextRetryAt: null })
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

    expect(await inbox.findById('stopped')).toMatchObject({ status: 'done', doneAt: now, deliveryError: null, nextRetryAt: null })
    expect((await inbox.listDelivery()).map(row => row.id)).toEqual([other.id])
    expect(await inbox.findById('other')).toMatchObject({ status: 'pending', deliveryError: null })
  })

  it('旧版本停票留下的 stalled 记录不再显示为受阻投递，真实失败与重试中仍显示', async () => {
    await inbox.enqueue({ id: 'legacy-stopped', type: 'manager', projectId: 'p1', origin: 'worker', kind: 'notice', ticketId: 'T-1', message: '进度' })
    await connection.updateTable('inbox').set({ status: 'stalled', deliveryError: '管理员要求停止', doneAt: now, deliveryAttempts: 0, nextRetryAt: null }).where('id', '=', 'legacy-stopped').execute()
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
