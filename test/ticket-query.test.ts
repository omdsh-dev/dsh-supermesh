import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { DEFAULT_MAIN_AGENT_ID, MainAgent } from '@/database/models/main-agent'
import { Ticket } from '@/database/models/ticket'
import { Trigger } from '@/database/models/trigger'

let native: DatabaseSync
let connection: Kysely<DB>
let model: Ticket
let trigger: Trigger
const statements: string[] = []

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({
    dialect: new NodeSqliteDialect({ database: native }),
    log(event) {
      if (event.level === 'query')
        statements.push(event.query.sql)
    },
  })
  model = new Ticket(connection)
  trigger = new Trigger(connection)

  const now = new Date().toISOString()
  await connection.insertInto('channel').values([
    { id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: now },
    { id: 'gitlab', name: 'GitLab', enabled: 1, host: 'https://gitlab.com', createdAt: now },
  ]).execute()
  await connection.insertInto('project').values([
    { id: 'p1', name: 'Alpha', enabled: 1, createdAt: now, updatedAt: now },
    { id: 'p2', name: 'Beta', enabled: 1, createdAt: now, updatedAt: now },
  ]).execute()
  await connection.insertInto('repository').values([
    { id: 'r1', projectId: 'p1', name: 'alpha', slug: 'alpha', directory: '/repo/alpha', remoteUrl: 'https://github.com/org/alpha', defaultBranch: 'main', sourceKind: 'clone', enabled: 1, createdAt: now, updatedAt: now },
  ]).execute()
  await connection.insertInto('thread').values([
    { id: 'th1', channelId: 'github', kind: 'issue', refId: 'org/alpha#1', title: 'Issue 1', projectId: 'p1', triage: 'claimed', createdAt: now, updatedAt: now },
  ]).execute()
  for (const row of [
    { id: 'tr1', channelId: 'github', threadId: 'th1', kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: 'please fix', ref: '#1', at: '2026-01-01T10:00:00.000Z' },
    { id: 'tr2', channelId: 'github', threadId: 'th1', kind: 'push', actorName: 'bob', human: 1, mentioned: 0, text: 'pushed', ref: 'main', at: '2026-01-01T12:00:00.000Z' },
  ] as const)
    await trigger.ingest(row)
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'Fix login crash', description: 'token error', status: 'running', paused: 0, prepareError: null, createdAt: now, updatedAt: now },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: 'Blocked task', description: null, status: 'queued', paused: 1, prepareError: null, createdAt: '2025-01-01T00:00:00.000Z', updatedAt: '2025-01-01T00:00:00.000Z' },
    { id: 'T-003', projectId: 'p2', channelId: 'gitlab', title: 'Done migration', description: 'schema', status: 'done', paused: 0, prepareError: null, createdAt: '2025-01-02T00:00:00.000Z', updatedAt: '2025-01-02T00:00:00.000Z' },
    { id: 'T-004', projectId: 'p2', channelId: 'gitlab', title: 'Cancelled work', description: null, status: 'cancelled', paused: 0, prepareError: 'boom', createdAt: '2025-01-03T00:00:00.000Z', updatedAt: '2025-01-03T00:00:00.000Z' },
  ]).execute()
  await connection.insertInto('ticket_repository').values([
    { ticketId: 'T-001', repositoryId: 'r1', status: 'ready', prUrl: 'https://github.com/org/alpha/pull/12', prState: 'open', ciState: null, createdAt: now, updatedAt: now },
  ]).execute()
  await connection.insertInto('ticket_thread').values([
    { ticketId: 'T-001', threadId: 'th1', createdAt: now },
  ]).execute()
  await connection.insertInto('worker').values([
    { id: 'sess-run', ticketId: 'T-001', title: 'Worker 1', status: 'running', createdAt: now },
  ]).execute()
})

afterEach(async () => connection.destroy())

describe('ticket backend filtering, pagination and enrichment', () => {
  it('enriches paginated rows with channel, project, running session, and latest trigger', async () => {
    const page = await model.findManyPage(1, 2)
    expect(page.total).toBe(4)
    expect(page.data).toHaveLength(2)
    expect(page.data[0]).toMatchObject({
      id: 'T-001',
      channelName: 'GitHub',
      projectName: 'Alpha',
      activeSessionId: 'sess-run',
      activeSessionStatus: 'running',
      latestTriggerRef: 'main',
      latestTriggerKind: 'push',
    })
  })

  it('filters by status bucket, channel, project, hasPrOnly, and search query', async () => {
    expect((await model.findManyPage(1, 10, { status: 'in_progress' })).data.map(r => r.id)).toEqual(['T-001'])
    expect((await model.findManyPage(1, 10, { status: 'blocked' })).data.map(r => r.id)).toEqual(['T-002'])
    expect((await model.findManyPage(1, 10, { status: 'done' })).data.map(r => r.id)).toEqual(['T-003'])
    expect((await model.findManyPage(1, 10, { channel: 'gitlab' })).data.map(r => r.id)).toEqual(['T-004', 'T-003'])
    expect((await model.findManyPage(1, 10, { projectId: 'p1', hasPrOnly: true })).data.map(r => r.id)).toEqual(['T-001'])
    expect((await model.findManyPage(1, 10, { query: 'beta' })).data.map(r => r.id)).toEqual(['T-004', 'T-003'])
    expect((await model.findManyPage(1, 10, { query: 't-002' })).data.map(r => r.id)).toEqual(['T-002'])
  })

  it('counts filtered tickets across buckets without status filter', async () => {
    expect(await model.countFiltered()).toEqual({ all: 4, added: 1, inProgress: 1, completed: 1, blocked: 1 })
    expect(await model.countFiltered({ channel: 'github' })).toEqual({ all: 2, added: 1, inProgress: 1, completed: 0, blocked: 1 })
    expect(await model.countFiltered({ projectId: 'p2' })).toEqual({ all: 2, added: 0, inProgress: 0, completed: 1, blocked: 0 })
  })

  it('aggregates over 100 tickets in a single statement and applies status before pagination', async () => {
    const at = '2024-04-01T00:00:00.000Z'
    const statuses = ['queued', 'running', 'ready', 'done', 'cancelled'] as const
    const batch = Array.from({ length: 125 }, (_, index) => ({
      id: `batch-${String(index).padStart(3, '0')}`,
      title: 'Batch 50%_complete',
      status: statuses[index % statuses.length]!,
      paused: index % 5 === 0 ? 1 : 0,
      channelId: 'github',
      projectId: 'p1',
      createdAt: at,
      updatedAt: at,
    }))
    await connection.insertInto('ticket').values(batch).execute()
    const filters = { query: ' 50%_COMPLETE ', projectId: 'p1', channel: 'github' }
    statements.length = 0
    const counts = await model.countByStatus({ ...filters, status: 'done' })
    expect(counts).toEqual({ all: 125, added: 0, inProgress: 50, completed: 25, blocked: 25, queued: 25, running: 25, ready: 25, done: 25, cancelled: 25 })
    expect(statements).toHaveLength(1)
    statements.length = 0
    const page = await model.findManyPage(2, 250, filters)
    expect(page.total).toBe(125)
    expect(page.data.map(row => row.id)).toEqual(batch.slice(100).map(row => row.id))
    expect(statements.some(statement => /from "ticket" .*limit \? offset \?/i.test(statement))).toBe(true)
    expect(await model.findManyPage(3, 100, filters)).toEqual({ data: [], total: 125 })
    const visible = batch.filter(row => row.status !== 'cancelled')
    for (const number of [1, 2, 10]) {
      const result = await model.findManyPage(number, 10, { ...filters, excludeCancelled: true })
      expect(result.total).toBe(100)
      expect(result.data.map(row => row.id)).toEqual(visible.slice((number - 1) * 10, number * 10).map(row => row.id))
    }
    for (const status of [...statuses, 'in_progress', 'blocked'] as const) {
      const result = await model.findManyPage(3, 10, { ...filters, status })
      expect(result.total).toBe(status === 'in_progress' ? counts.inProgress : counts[status])
      expect(result.data).toHaveLength(Math.min(10, result.total - 20))
    }
  })

  it('shares agent, project, channel, escaped text and PR predicates without duplicate counts', async () => {
    const now = new Date().toISOString()
    await new MainAgent(connection).ensureDefault()
    await model.save('T-001', { mainAgentId: DEFAULT_MAIN_AGENT_ID, description: 'rate 50%_done' })
    await model.save('T-002', { description: 'rate 50xxdone' })
    await connection.insertInto('repository').values({ id: 'r2', projectId: 'p1', name: 'api', slug: 'api', directory: '/repo/api', sourceKind: 'local', enabled: 1, createdAt: now, updatedAt: now }).execute()
    await connection.insertInto('ticket_repository').values({ ticketId: 'T-001', repositoryId: 'r2', status: 'ready', prUrl: 'https://github.com/org/api/pull/12', createdAt: now, updatedAt: now }).execute()
    expect((await model.countByStatus({ mainAgentId: DEFAULT_MAIN_AGENT_ID, projectId: 'p1' })).all).toBe(2)
    for (const query of ['50%_', 'ORG/API/PULL', 'Alpha', 'Login', 'T-001']) {
      const filters = { query, channel: 'github', mainAgentId: DEFAULT_MAIN_AGENT_ID, hasPrOnly: true }
      expect(await model.countByStatus(filters)).toMatchObject({ all: 1, running: 1, added: 1 })
      expect((await model.findManyPage(1, 8, filters)).data.map(row => row.id)).toEqual(['T-001'])
    }
    expect((await model.countByStatus({ query: '50%_' })).all).toBe(1)
    expect(await model.countByStatus({ mainAgentId: 'missing' })).toEqual({ all: 0, added: 0, inProgress: 0, completed: 0, blocked: 0, queued: 0, running: 0, ready: 0, done: 0, cancelled: 0 })
  })

  it('matches derived blocking for latest worker failures, retryable questions, pauses, and closed tickets', async () => {
    const at = '2024-02-01T00:00:00.000Z'
    const ids = ['stale', 'failure', 'latest', 'retry', 'exhausted', 'closed', 'ignored']
    await connection.insertInto('ticket').values(ids.map(id => ({
      id,
      channelId: 'github',
      projectId: 'p1',
      title: 'derived state',
      createdAt: at,
      updatedAt: at,
      status: id === 'closed' ? 'done' as const : 'running' as const,
      paused: id === 'closed' ? 1 : 0,
    }))).execute()
    await connection.insertInto('worker').values([
      { ticketId: 'stale', id: 'old', status: 'ended', endedReason: 'failed', createdAt: at },
      { ticketId: 'stale', id: 'new', status: 'running', createdAt: '2024-02-02T00:00:00.000Z' },
      { ticketId: 'failure', id: 'a', status: 'ended', endedReason: 'failed', createdAt: at },
      { ticketId: 'latest', id: 'b', status: 'ended', endedReason: 'completed', createdAt: at },
      { ticketId: 'latest', id: 'c', status: 'running', reportState: 'failed', createdAt: at },
      { ticketId: 'closed', id: 'd', status: 'ended', endedReason: 'failed', createdAt: at },
      { ticketId: 'ignored', id: 'e', status: 'running', endedReason: 'failed', createdAt: at },
    ]).execute()
    for (const [index, ticketId] of ['retry', 'exhausted', 'closed'].entries()) {
      await connection.insertInto('inbox').values({
        id: `ask-${ticketId}`,
        seq: index + 1,
        ticketId,
        projectId: 'p1',
        origin: 'worker',
        type: 'project',
        kind: 'ask',
        status: 'pending',
        deliveryState: 'failed',
        nextRetryAt: ticketId === 'exhausted' ? null : at,
        message: '请确认',
        createdAt: at,
      }).execute()
    }
    const filters = { query: 'derived state' }
    const all = await model.findManyPage(1, 100, filters)
    const expected = all.data.filter(row => row.needsHuman).map(row => row.id)
    expect(expected).toEqual(['failure', 'latest', 'retry'])
    const page = await model.findManyPage(1, 100, { ...filters, status: 'blocked' })
    expect(page.data.map(row => row.id)).toEqual(expected)
    expect(await model.countByStatus(filters)).toMatchObject({ blocked: expected.length, inProgress: 6, completed: 1 })
  })

  it('resolves each ticket own trigger separately when multiple tickets share one chat thread', async () => {
    const now = new Date().toISOString()
    await connection.insertInto('channel').values([
      { id: 'qq', name: 'QQ', enabled: 1, host: null, createdAt: now },
    ]).execute()
    await connection.insertInto('thread').values([
      { id: 'qq:group:0AA47ACF54FCEF133435869D422E5214', channelId: 'qq', kind: 'chat', refId: 'group:0AA47ACF54FCEF133435869D422E5214', title: 'QQ 群聊：你好', projectId: 'p1', triage: 'claimed', createdAt: '2026-02-01T09:00:00.000Z', updatedAt: '2026-02-01T12:00:00.000Z' },
    ]).execute()
    for (const row of [
      { id: 'qq-tr-1', channelId: 'qq', threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214', kind: 'open', actorName: 'Hairyf', human: 1, mentioned: 1, text: '第一张票触发', ref: 'ROBOT1.0_first_msg', at: '2026-02-01T10:00:00.000Z' },
      { id: 'qq-tr-2', channelId: 'qq', threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214', kind: 'comment', actorName: '绯红之刃', human: 1, mentioned: 1, text: '第二张票触发', ref: 'ROBOT1.0_second_msg', at: '2026-02-01T12:00:00.000Z' },
      { id: 'qq-tr-3', channelId: 'qq', threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214', kind: 'comment', actorName: 'Alice', human: 1, mentioned: 1, text: '追问第一张票', ref: 'ROBOT1.0_followup_msg', at: '2026-02-01T13:00:00.000Z' },
    ] as const)
      await trigger.ingest(row)
    await connection.insertInto('ticket').values([
      { id: 'T-010', projectId: 'p1', channelId: 'qq', title: '第一张 QQ 票', description: null, status: 'done', paused: 0, prepareError: null, createdAt: '2026-02-01T10:05:00.000Z', updatedAt: '2026-02-01T10:05:00.000Z' },
      { id: 'T-011', projectId: 'p1', channelId: 'qq', title: '第二张 QQ 票', description: null, status: 'running', paused: 0, prepareError: null, createdAt: '2026-02-01T12:05:00.000Z', updatedAt: '2026-02-01T12:05:00.000Z' },
    ]).execute()
    await connection.insertInto('ticket_thread').values([
      { ticketId: 'T-010', threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214', createdAt: '2026-02-01T10:05:00.000Z' },
      { ticketId: 'T-011', threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214', createdAt: '2026-02-01T12:05:00.000Z' },
    ]).execute()

    const beforeDirect = await model.findManyPage(1, 10, { channel: 'qq' })
    const t10Before = beforeDirect.data.find(item => item.id === 'T-010')
    const t11Before = beforeDirect.data.find(item => item.id === 'T-011')
    expect(t10Before).toMatchObject({
      latestTriggerRef: 'ROBOT1.0_first_msg',
      latestTriggerKind: 'open',
      latestTriggerActor: 'Hairyf',
      latestThreadKind: 'chat',
    })
    expect(t11Before).toMatchObject({
      latestTriggerRef: 'ROBOT1.0_second_msg',
      latestTriggerKind: 'comment',
      latestTriggerActor: '绯红之刃',
      latestThreadKind: 'chat',
    })

    await connection.insertInto('inbox').values([
      { id: 'inb-t10-followup', seq: 1, type: 'project', projectId: 'p1', origin: 'channel', status: 'pending', kind: 'trigger', title: '追问', message: '追问第一张票', createdAt: '2026-02-01T13:01:00.000Z', triggerId: 'qq-tr-3', threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214', ticketId: 'T-010' },
    ]).execute()

    const afterDirect = await model.findManyPage(1, 10, { channel: 'qq' })
    expect(afterDirect.data.find(item => item.id === 'T-010')).toMatchObject({
      latestTriggerRef: 'ROBOT1.0_followup_msg',
      latestTriggerKind: 'comment',
      latestTriggerActor: 'Alice',
    })
    expect(afterDirect.data.find(item => item.id === 'T-011')).toMatchObject({
      latestTriggerRef: 'ROBOT1.0_second_msg',
      latestTriggerKind: 'comment',
      latestTriggerActor: '绯红之刃',
    })
  })

  it('ignores stale prepare errors on historical finished tickets and derives orthogonal flags', async () => {
    await connection.insertInto('ticket').values({
      id: 'T-018',
      projectId: 'p1',
      channelId: 'github',
      title: '历史完成',
      description: null,
      status: 'done',
      paused: 0,
      prepareError: 'worktree_branch_conflict',
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:01:00.000Z',
    }).execute()
    await connection.insertInto('worker').values({
      id: 'w-018',
      ticketId: 'T-018',
      status: 'ended',
      createdAt: '2026-02-01T00:00:00.000Z',
      startedAt: '2026-02-01T00:00:00.000Z',
      endedAt: '2026-02-01T00:01:00.000Z',
      title: null,
      endedReason: 'completed',
      reportState: null,
      report: null,
      reportAt: null,
      backgroundUntil: null,
      recoveryNote: null,
    }).execute()
    const page = await model.findManyPage(1, 10)
    expect(page.data.find(row => row.id === 'T-018')).toMatchObject({
      status: 'done',
      needsHuman: false,
      prepareError: null,
      latestWorkerId: 'w-018',
      latestWorkerEndedAt: '2026-02-01T00:01:00.000Z',
    })
    expect((await model.findManyPage(1, 10, { status: 'done' })).data.map(row => row.id)).toContain('T-018')
    expect(await model.countFiltered()).toEqual({ all: 5, added: 1, inProgress: 1, completed: 2, blocked: 1 })
    expect((await model.listFiltered({ projectId: 'p1', status: 'done' })).find(row => row.id === 'T-018')).toMatchObject({
      status: 'done',
      needsHuman: false,
      prepareError: null,
      attention: false,
    })
  })

  it('counts only done tickets as completed while ready, running and cancelled stay out', async () => {
    await connection.insertInto('ticket').values([
      { id: 'T-030', projectId: 'p1', channelId: 'github', title: '等待验收', description: null, status: 'ready', paused: 0, prepareError: null, createdAt: '2026-02-03T00:00:00.000Z', updatedAt: '2026-02-03T00:01:00.000Z' },
      { id: 'T-031', projectId: 'p1', channelId: 'github', title: '执行中等待继续', description: null, status: 'running', paused: 0, prepareError: null, createdAt: '2026-02-03T00:02:00.000Z', updatedAt: '2026-02-03T00:03:00.000Z' },
      { id: 'T-032', projectId: 'p1', channelId: 'github', title: '合并完成', description: null, status: 'done', paused: 0, prepareError: null, createdAt: '2026-02-03T00:04:00.000Z', updatedAt: '2026-02-03T00:05:00.000Z' },
      { id: 'T-033', projectId: 'p1', channelId: 'github', title: '已取消', description: null, status: 'cancelled', paused: 0, prepareError: null, createdAt: '2026-02-03T00:06:00.000Z', updatedAt: '2026-02-03T00:07:00.000Z' },
    ]).execute()
    await connection.insertInto('ticket_repository').values([
      { ticketId: 'T-032', repositoryId: 'r1', status: 'merged', prUrl: 'https://github.com/org/alpha/pull/32', prState: 'merged', ciState: null, createdAt: '2026-02-03T00:04:00.000Z', updatedAt: '2026-02-03T00:05:00.000Z' },
    ]).execute()
    await connection.insertInto('worker').values([
      { id: 'w-030', ticketId: 'T-030', status: 'ended', createdAt: '2026-02-03T00:00:00.000Z', startedAt: '2026-02-03T00:00:00.000Z', endedAt: '2026-02-03T00:01:00.000Z', title: null, endedReason: 'completed', reportState: 'ready', report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
      { id: 'w-031', ticketId: 'T-031', status: 'ended', createdAt: '2026-02-03T00:02:00.000Z', startedAt: '2026-02-03T00:02:00.000Z', endedAt: '2026-02-03T00:03:00.000Z', title: null, endedReason: 'idle', reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
      { id: 'w-032', ticketId: 'T-032', status: 'ended', createdAt: '2026-02-03T00:04:00.000Z', startedAt: '2026-02-03T00:04:00.000Z', endedAt: '2026-02-03T00:05:00.000Z', title: null, endedReason: 'completed', reportState: 'ready', report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
    ]).execute()
    const doneIds = (await model.findManyPage(1, 20, { status: 'done' })).data.map(row => row.id).sort()
    expect(doneIds).toEqual(['T-003', 'T-032'])
    expect((await model.findManyPage(1, 20, { status: 'ready' })).data.map(row => row.id)).toEqual(['T-030'])
    expect(await model.countFiltered()).toEqual({ all: 8, added: 1, inProgress: 3, completed: 2, blocked: 2 })
    const p1 = new Map((await model.listFiltered({ projectId: 'p1' })).map(row => [row.id, row]))
    expect(p1.get('T-030')).toMatchObject({ status: 'ready', needsHuman: false, prepareError: null })
    expect(p1.get('T-031')).toMatchObject({ status: 'running', needsHuman: true, prepareError: null })
    expect(p1.has('T-032')).toBe(false)
    expect((await model.listFiltered({ projectId: 'p1', status: 'done' })).find(row => row.id === 'T-032')).toMatchObject({ status: 'done', needsHuman: false, prepareError: null })
    expect((await model.listFiltered({ projectId: 'p1', status: 'cancelled' })).find(row => row.id === 'T-033')).toMatchObject({ status: 'cancelled', needsHuman: false, prepareError: null })
  })

  it('keeps running worker branch conflicts visible while pending questions need a human', async () => {
    await connection.insertInto('ticket').values([
      { id: 'T-020', projectId: 'p1', channelId: 'github', title: '运行冲突', description: null, status: 'running', paused: 0, prepareError: 'worktree_branch_conflict', createdAt: '2026-02-02T00:00:00.000Z', updatedAt: '2026-02-02T00:00:00.000Z' },
      { id: 'T-021', projectId: 'p1', channelId: 'github', title: '等待回答', description: null, status: 'running', paused: 0, prepareError: null, createdAt: '2026-02-02T00:01:00.000Z', updatedAt: '2026-02-02T00:01:00.000Z' },
    ]).execute()
    await connection.insertInto('worker').values([
      { id: 'w-020', ticketId: 'T-020', status: 'running', createdAt: '2026-02-02T00:00:00.000Z', startedAt: '2026-02-02T00:00:00.000Z', endedAt: null, title: null, endedReason: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
      { id: 'w-021', ticketId: 'T-021', status: 'running', createdAt: '2026-02-02T00:01:00.000Z', startedAt: '2026-02-02T00:01:00.000Z', endedAt: null, title: null, endedReason: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
    ]).execute()
    await connection.insertInto('inbox').values({
      id: 'inb-ask',
      seq: 1,
      type: 'project',
      projectId: 'p1',
      origin: 'worker',
      status: 'pending',
      kind: 'ask',
      title: null,
      message: '确认下一步？',
      createdAt: '2026-02-02T00:02:00.000Z',
      triggerId: null,
      threadId: null,
      ticketId: 'T-021',
      workerId: 'w-021',
    }).execute()
    const page = await model.findManyPage(1, 10)
    expect(page.data.find(row => row.id === 'T-020')).toMatchObject({ status: 'running', needsHuman: false, prepareError: 'worktree_branch_conflict' })
    expect(page.data.find(row => row.id === 'T-021')).toMatchObject({ status: 'running', needsHuman: true, prepareError: null })
    expect((await model.findManyPage(1, 10, { status: 'running' })).data.map(row => row.id)).toEqual(expect.arrayContaining(['T-001', 'T-020']))
    expect((await model.findManyPage(1, 10, { status: 'running' })).data.map(row => row.id)).toEqual(expect.arrayContaining(['T-001', 'T-020', 'T-021']))
    expect((await model.findManyPage(1, 10, { status: 'blocked' })).data.map(row => row.id)).toEqual(expect.arrayContaining(['T-002', 'T-021']))
    expect((await model.findManyPage(1, 10, { status: 'blocked' })).data.map(row => row.id)).not.toContain('T-020')
    expect(await model.countFiltered()).toEqual({ all: 6, added: 1, inProgress: 3, completed: 1, blocked: 2 })
    expect((await model.listFiltered({ projectId: 'p1' })).find(row => row.id === 'T-021')).toMatchObject({ status: 'running', needsHuman: true, attention: true })
  })

  it('derives blocked state for idle workers and legacy unreported completed records', async () => {
    const at = '2024-03-01T00:00:00.000Z'
    await connection.insertInto('ticket').values([
      { id: 'T-idle', projectId: 'p1', channelId: 'github', title: '未汇报结束', description: null, status: 'running', paused: 0, prepareError: null, createdAt: at, updatedAt: at },
      { id: 'T-legacy', projectId: 'p1', channelId: 'github', title: '历史未汇报结束', description: null, status: 'running', paused: 0, prepareError: null, createdAt: at, updatedAt: at },
    ]).execute()
    await connection.insertInto('worker').values([
      { id: 'w-idle', ticketId: 'T-idle', status: 'ended', createdAt: at, startedAt: at, endedAt: at, title: null, endedReason: 'idle', reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
      { id: 'w-legacy', ticketId: 'T-legacy', status: 'ended', createdAt: at, startedAt: at, endedAt: at, title: null, endedReason: 'completed', reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null },
    ]).execute()
    const rows = await model.findManyPage(1, 20, { query: '未汇报结束' })
    expect(rows.data.map(row => [row.id, row.needsHuman])).toEqual([['T-idle', true], ['T-legacy', true]])
    const blocked = await model.findManyPage(1, 20, { status: 'blocked', query: '汇报结束' })
    expect(blocked.data.map(row => row.id).sort()).toEqual(['T-idle', 'T-legacy'])
  })
})
