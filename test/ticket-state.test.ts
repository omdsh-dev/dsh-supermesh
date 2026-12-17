import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Ticket } from '@/database/models/ticket'
import { TicketThread } from '@/database/models/ticket-thread'
import { Worker } from '@/database/models/worker'
import { PROJECT_CHECKOUT } from '@/utils/branch'

let native: DatabaseSync
let connection: Kysely<DB>
let ticket: Ticket
let ticketThread: TicketThread
let worker: Worker
const at = '2026-01-01T00:00:00.000Z'
const later = '2026-01-01T00:00:01.000Z'

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  ticket = new Ticket(connection)
  ticketThread = new TicketThread(connection)
  worker = new Worker(connection)
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  await connection.insertInto('project').values({ id: 'p1', name: 'p1', workspaceId: 'w-p1', directory: '/repo/p1', remoteUrl: 'https://github.com/owner/repo', enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'cancelled', description: null, status: 'cancelled', createdAt: at, updatedAt: at, startedAt: null, endedAt: at, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: 'done', description: null, status: 'done', createdAt: at, updatedAt: at, startedAt: null, endedAt: at, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
    { id: 'T-003', projectId: 'p1', channelId: 'github', title: 'queued', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
  ]).execute()
  await connection.insertInto('thread').values([
    { id: 'github:1', channelId: 'github', projectId: 'p1', refId: 'owner/repo:1', kind: 'issue', title: 'cancelled source', url: 'https://github.com/owner/repo/issues/1', createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: 'github:2', channelId: 'github', projectId: 'p1', refId: 'owner/repo:2', kind: 'issue', title: 'live source', url: 'https://github.com/owner/repo/issues/2', createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
  ]).execute()
})
afterEach(async () => connection.destroy())

describe('内部调度推进票状态', () => {
  it('人叫停的票不会被后台路径写回非终态', async () => {
    expect(await ticket.setOpenStatus('T-001', 'queued', later)).toBe(false)
    expect(await ticket.findById('T-001')).toMatchObject({ status: 'cancelled', endedAt: at })
  })

  it('做完的票同样保持终态', async () => {
    expect(await ticket.setOpenStatus('T-002', 'queued', later)).toBe(false)
    expect((await ticket.findById('T-002'))?.status).toBe('done')
  })

  it('还开着的票照常推进', async () => {
    expect(await ticket.setOpenStatus('T-003', 'queued', later)).toBe(true)
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'queued', updatedAt: later })
  })

  it('准备阶段的失败原因不写到已结束的票上', async () => {
    await ticket.setPrepareError('T-001', 'worktree_failed', later)
    expect((await ticket.findById('T-001'))?.prepareError).toBeNull()
  })

  it('真正开跑时清除准备错误', async () => {
    await ticket.setPrepareError('T-003', 'worktree_branch_conflict', at)
    await ticket.start('T-003', at, later)
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'running', startedAt: at, updatedAt: later, prepareError: null })
  })

  it('结算为待审核或等待触发时清除准备错误', async () => {
    await ticket.setPrepareError('T-003', 'worktree_branch_conflict', at)
    expect(await ticket.setOpenStatus('T-003', 'review', later)).toBe(true)
    expect((await ticket.findById('T-003'))?.prepareError).toBeNull()
    await ticket.setPrepareError('T-003', 'worktree_branch_conflict', later)
    expect(await ticket.setOpenStatus('T-003', 'idle', later)).toBe(true)
    expect((await ticket.findById('T-003'))?.prepareError).toBeNull()
  })

  it('准备错误只写入仍在运行 Worker 对应的未结束工单', async () => {
    const base = { ticketId: 'T-003', createdAt: at, startedAt: at, title: null, branch: null, worktree: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null }
    await connection.insertInto('worker').values([
      { ...base, id: 'w-running', status: 'running', endedAt: null, endedReason: null },
      { ...base, id: 'w-ended', status: 'ended', endedAt: later, endedReason: 'completed' },
    ]).execute()
    expect(await ticket.setPrepareError('T-003', 'worktree_branch_conflict', later, { workerId: 'w-ended' })).toBe(false)
    expect((await ticket.findById('T-003'))?.prepareError).toBeNull()
    expect(await ticket.setPrepareError('T-003', 'worktree_branch_conflict', later, { workerId: 'w-running' })).toBe(true)
    expect((await ticket.findById('T-003'))?.prepareError).toBe('worktree_branch_conflict')
  })

  it('已结束的工单不接受准备错误，即使 Worker 仍在运行', async () => {
    await connection.insertInto('worker').values({ id: 'w-cancelled', ticketId: 'T-001', status: 'running', createdAt: at, startedAt: at, endedAt: null, title: null, endedReason: null, branch: null, worktree: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null }).execute()
    expect(await ticket.setPrepareError('T-001', 'worktree_branch_conflict', later, { workerId: 'w-cancelled' })).toBe(false)
    expect((await ticket.findById('T-001'))?.prepareError).toBeNull()
  })
})

describe('人新的 @ 唤醒票', () => {
  it('只有做完的票会被唤醒', async () => {
    expect(await ticket.revive('T-002', later)).toBe(true)
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued', endedAt: null })
  })

  it('人叫停的票保持结束', async () => {
    expect(await ticket.revive('T-001', later)).toBe(false)
    expect((await ticket.findById('T-001'))?.status).toBe('cancelled')
  })

  it('唤醒历史工单时清除残留的准备错误', async () => {
    await ticket.save('T-002', { prepareError: 'worktree_branch_conflict' })
    expect(await ticket.revive('T-002', later)).toBe(true)
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued', endedAt: null, prepareError: null })
  })
})

describe('同一话题上的多张工单', () => {
  it('人叫停的票不占话题，同一话题可以另开一张', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-001', threadId: 'github:1', createdAt: at }).execute()
    const created = await ticket.createWithThreads('p1', '重新开工', ['github:1'])
    expect(created).toMatchObject({ status: 'queued', title: '重新开工' })
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', 'github:1').orderBy('createdAt').execute()).toEqual([{ ticketId: 'T-001' }, { ticketId: created.id }])
  })

  it('同一话题可以同时挂多张活票', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-003', threadId: 'github:2', createdAt: at }).execute()
    const created = await ticket.createWithThreads('p1', '并行任务', ['github:2'])
    expect(created).toMatchObject({ projectId: 'p1', status: 'queued', title: '并行任务' })
    expect(await ticketThread.listFollowers('github:2')).toEqual(expect.arrayContaining([
      { ticketId: 'T-003', status: 'queued' },
      { ticketId: created.id, status: 'queued' },
    ]))
  })

  it('做完的票不占话题，同一话题上的新活另开一张', async () => {
    await connection.insertInto('ticket').values({ id: 'T-004', projectId: 'p1', channelId: 'github', title: 'completed', description: null, status: 'completed', createdAt: at, updatedAt: at, startedAt: at, endedAt: at, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
    await connection.insertInto('ticket_thread').values([{ ticketId: 'T-002', threadId: 'github:2', createdAt: at }, { ticketId: 'T-004', threadId: 'github:2', createdAt: later }]).execute()
    const created = await ticket.createWithThreads('p1', '按调研结论开工实施', ['github:2'])
    expect(created).toMatchObject({ status: 'queued', title: '按调研结论开工实施' })
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', 'github:2').orderBy('createdAt').execute()).toEqual([{ ticketId: 'T-002' }, { ticketId: 'T-004' }, { ticketId: created.id }])
  })
})

describe('派工排队', () => {
  it('已结束的票排不进队列，也不会留下 worker 行', async () => {
    await expect(worker.queue('T-001', 'p1')).rejects.toThrow('工单不存在、已结束或不属于当前项目')
    expect(await worker.listByTicket('T-001')).toEqual([])
    expect((await ticket.findById('T-001'))?.status).toBe('cancelled')
  })

  it('还开着的票排队后进入 queued', async () => {
    const queued = await worker.queue('T-003', 'p1')
    expect(queued).toMatchObject({ ticketId: 'T-003', status: 'queued' })
    expect((await ticket.findById('T-003'))?.status).toBe('queued')
  })

  it('项目目录模式保留到重排与会话轮换，不得切换在途 Worker 的模式', async () => {
    const first = await worker.queue('T-003', 'p1', PROJECT_CHECKOUT)
    await expect(worker.queue('T-003', 'p1', 'dsh/other')).rejects.toThrow('不能切换')
    await worker.start(first.id, at)
    await worker.requeue(first.id)
    expect(await worker.listQueued()).toMatchObject([{ id: first.id, branch: PROJECT_CHECKOUT, worktree: null }])
    await worker.end(first.id, 'stopped', later)
    const next = await worker.queue('T-003', 'p1', first.branch ?? undefined, true)
    expect(next.id).not.toBe(first.id)
    expect(next).toMatchObject({ branch: PROJECT_CHECKOUT, worktree: null })
    await worker.end(next.id, 'completed', later)
    const automatic = await worker.queue('T-003', 'p1')
    expect(automatic.id).not.toBe(next.id)
    expect(automatic.branch).toBeNull()
  })

  it('项目目录有运行中的 Worker 时不续跑另一个，独立工作树不占项目目录', async () => {
    await ticket.revive('T-002', later)
    const first = await worker.queue('T-003', 'p1', PROJECT_CHECKOUT)
    const second = await worker.queue('T-002', 'p1', PROJECT_CHECKOUT)
    expect(await Promise.all([worker.start(first.id, at), worker.start(second.id, at)])).toEqual([true, false])
    expect((await worker.findById(second.id))?.status).toBe('queued')
    await worker.end(second.id, 'completed', later)
    expect(await worker.projectCheckoutBusy('p1', second.id)).toBe(true)
    await expect(worker.resume(second.id, later)).rejects.toThrow('项目目录已有 Worker')
    await worker.end(first.id, 'completed', later)
    const isolated = await worker.queue('T-003', 'p1', 'dsh/isolated')
    await worker.start(isolated.id, later)
    expect(await worker.resume(second.id, later)).toBe(true)
  })
})

describe('这一轮结束后的 Worker 续跑', () => {
  const ended = (id: string, ticketId: string) => connection.insertInto('worker').values({ id, ticketId, status: 'ended', createdAt: at, startedAt: at, endedAt: at, title: ticketId, endedReason: 'completed', branch: null, worktree: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null }).execute()

  it('会话还在时把 Worker 和票一起拉回 running', async () => {
    await ended('w-1', 'T-003')
    expect(await worker.resume('w-1', later)).toBe(true)
    expect(await worker.findById('w-1')).toMatchObject({ status: 'running', startedAt: at, endedAt: null, endedReason: null })
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'running', startedAt: later })
  })

  it('票已终态时不再拉起票面', async () => {
    await ended('w-2', 'T-001')
    expect(await worker.resume('w-2', later)).toBe(true)
    expect((await ticket.findById('T-001'))?.status).toBe('cancelled')
  })

  it('还在跑的记录不重复拉起', async () => {
    await connection.insertInto('worker').values({ id: 'w-3', ticketId: 'T-003', status: 'running', createdAt: at, startedAt: at, endedAt: null, title: 'T-003', endedReason: null, branch: null, worktree: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null }).execute()
    expect(await worker.resume('w-3', later)).toBe(false)
    expect((await ticket.findById('T-003'))?.status).toBe('queued')
  })

  it('未结单票的 ready 汇报与失败记录都可直接续跑，已结单票不可', async () => {
    await connection.updateTable('ticket').set({ prUrl: 'https://github.com/owner/repo/pull/1', prState: 'open', ciState: 'failing' }).where('id', '=', 'T-003').execute()
    await ended('w-review', 'T-003')
    await connection.updateTable('worker').set({ reportState: 'ready', report: '完成', reportAt: later }).where('id', '=', 'w-review').execute()
    await connection.updateTable('ticket').set({ status: 'review' }).where('id', '=', 'T-003').execute()
    const current = await worker.findDirectExecution('w-review')
    expect(current).toMatchObject({ id: 'w-review', ticketId: 'T-003', reportState: 'ready' })
    const project = await connection.selectFrom('project').selectAll().where('id', '=', 'p1').executeTakeFirstOrThrow()
    expect(current && await worker.resume('w-review', later, { current, project })).toBe(true)
    expect(await worker.findById('w-review')).toMatchObject({ status: 'running', endedAt: null, endedReason: null, reportState: 'ready' })
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'running', ciState: 'failing' })

    await connection.insertInto('ticket').values({ id: 'T-failed', projectId: 'p1', channelId: 'github', title: 'failed', description: null, status: 'idle', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
    await ended('w-failed', 'T-failed')
    await connection.updateTable('worker').set({ endedReason: 'failed', reportState: 'failed', report: '失败', reportAt: later }).where('id', '=', 'w-failed').execute()
    expect(await worker.findDirectExecution('w-failed')).toMatchObject({ id: 'w-failed', endedReason: 'failed', reportState: 'failed' })

    for (const status of ['done', 'completed', 'cancelled'] as const) {
      const ticketId = `T-${status}`
      const workerId = `w-${status}`
      await connection.insertInto('ticket').values({ id: ticketId, projectId: 'p1', channelId: 'github', title: status, description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
      await ended(workerId, ticketId)
      await connection.updateTable('worker').set({ reportState: 'ready', report: '完成', reportAt: later }).where('id', '=', workerId).execute()
      await connection.updateTable('ticket').set({ status }).where('id', '=', ticketId).execute()
      expect(await worker.findDirectExecution(workerId)).toBeUndefined()
    }
  })

  it('会话续跑时清除票面上残留的准备错误', async () => {
    await ended('w-4', 'T-003')
    await ticket.save('T-003', { prepareError: 'worktree_branch_conflict' })
    expect(await worker.resume('w-4', later)).toBe(true)
    expect((await ticket.findById('T-003'))?.prepareError).toBeNull()
  })
})
