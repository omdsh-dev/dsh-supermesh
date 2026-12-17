import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { Ticket } from '@/database/models/ticket'
import { Trigger } from '@/database/models/trigger'
import { Worker } from '@/database/models/worker'
import { canStartWorker, countWorkerSlots, sortQueuedWorkers, workerQueueStatus } from '@/utils/worker-slots'

let native: DatabaseSync
let connection: Kysely<DB>
let worker: Worker
const at = '2026-01-01T00:00:00.000Z'
const later = '2026-01-01T00:00:01.000Z'

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  worker = new Worker(connection)
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  await connection.insertInto('project').values({ id: 'p1', name: 'p1', workspaceId: 'w-p1', directory: '/repo/p1', remoteUrl: 'https://github.com/owner/repo', enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'first', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: 'second', description: null, status: 'queued', createdAt: later, updatedAt: later, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
    { id: 'T-003', projectId: 'p1', channelId: 'github', title: 'third', description: null, status: 'queued', createdAt: later, updatedAt: later, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
  ]).execute()
})

afterEach(async () => connection.destroy())

describe('worker 优先级持久化与排队顺序', () => {
  it('新排队的 Worker 默认属于后台，显式人工请求写入 human，旧行迁移默认 background', async () => {
    const column = await connection.selectFrom('worker').select('priority').limit(0).execute()
    expect(column).toEqual([])
    const background = await worker.queue('T-001', 'p1')
    expect(background.priority).toBe('background')
    const human = await worker.queue('T-002', 'p1', undefined, false, 'human')
    expect(human.priority).toBe('human')
    const existing = await worker.queue('T-002', 'p1')
    expect(existing.priority).toBe('human')
    expect((await worker.findById(human.id))?.priority).toBe('human')
    const upgraded = await worker.queue('T-001', 'p1', undefined, false, 'human')
    expect(upgraded.id).toBe(background.id)
    expect(upgraded.priority).toBe('human')
    expect(await worker.listQueued()).toMatchObject([{ ticketId: 'T-001', priority: 'human' }, { ticketId: 'T-002', priority: 'human' }])
    await worker.end(human.id, 'completed', later)
    const next = await worker.queue('T-003', 'p1')
    expect(next.priority).toBe('background')
    expect(await worker.listQueued()).toMatchObject([
      { ticketId: 'T-001', priority: 'human' },
      { ticketId: 'T-003', priority: 'background' },
    ])
  })

  it('迁移旧 Worker 记录时补齐默认优先级且保留原索引语义', async () => {
    const legacy = new DatabaseSync(':memory:')
    const keys = Object.keys(migrations).filter(key => key < '20261217032356_worker_priority').sort()
    for (const key of keys)
      legacy.exec(migrations[key]!)
    legacy.exec(`INSERT INTO "channel" ("id", "name", "createdAt") VALUES ('github', 'GitHub', '${at}')`)
    legacy.exec(`INSERT INTO "project" ("id", "name", "workspaceId", "directory", "createdAt", "updatedAt") VALUES ('p1', 'p1', 'w-p1', '/repo/p1', '${at}', '${at}')`)
    legacy.exec(`INSERT INTO "ticket" ("id", "projectId", "channelId", "title", "status", "createdAt", "updatedAt") VALUES ('T-001', 'p1', 'github', 'legacy', 'queued', '${at}', '${at}')`)
    legacy.exec(`INSERT INTO "worker" ("id", "ticketId", "status", "createdAt") VALUES ('legacy', 'T-001', 'queued', '${at}')`)
    legacy.exec(migrations['20261217032356_worker_priority']!)
    const row = legacy.prepare(`SELECT "priority" FROM "worker" WHERE "id" = 'legacy'`).get() as { priority: string }
    expect(row.priority).toBe('background')
    const index = legacy.prepare(`SELECT "name" FROM sqlite_master WHERE type = 'index' AND "name" = 'worker_status_priority_createdAt_idx'`).get() as { name: string } | undefined
    expect(index?.name).toBe('worker_status_priority_createdAt_idx')
    legacy.close()
  })

  it('列表和队列状态按人工优先、同级先进先出给出位置、占用和容量', async () => {
    const first = await worker.queue('T-001', 'p1')
    await new Promise(resolve => setTimeout(resolve, 2))
    const second = await worker.queue('T-002', 'p1')
    await new Promise(resolve => setTimeout(resolve, 2))
    const third = await worker.queue('T-003', 'p1', undefined, false, 'human')
    const queued = await worker.listQueued()
    expect(queued.map(row => row.id)).toEqual([third.id, first.id, second.id])
    expect(sortQueuedWorkers(queued).map(row => row.id)).toEqual([third.id, first.id, second.id])
    const limits = { maxWorkers: 1, humanReservedSlots: 1 }
    const running = [{ priority: 'background' }]
    expect(countWorkerSlots(running)).toEqual({ humanRunning: 0, backgroundRunning: 1 })
    expect(canStartWorker('background', countWorkerSlots(running), limits)).toBe(false)
    expect(canStartWorker('human', countWorkerSlots(running), limits)).toBe(true)
    expect(canStartWorker('human', countWorkerSlots([...running, { priority: 'human' }]), limits)).toBe(false)
    const status = workerQueueStatus(limits, running, queued, 'T-001')
    expect(status).toMatchObject({ running: 1, backgroundRunning: 1, humanRunning: 0, capacity: 2, queued: 3, position: 2, priority: 'background' })
    expect(workerQueueStatus(limits, running, queued, 'T-003')).toMatchObject({ position: 1, priority: 'human' })
    expect(workerQueueStatus(limits, running, queued, 'T-999')).toMatchObject({ position: null, priority: null })
  })

  it('待处理的人工触发邮件和最新来源触发可用于判定人工优先级', async () => {
    await connection.insertInto('thread').values({ id: 'github:1', channelId: 'github', projectId: 'p1', refId: 'owner/repo:1', kind: 'issue', title: 'issue', url: 'https://github.com/owner/repo/issues/1', createdAt: at, updatedAt: later, triage: 'claimed', triagedAt: at }).execute()
    await connection.insertInto('trigger').values({ id: 'tr-human', channelId: 'github', kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: 'do it', url: null, at: later, ref: null }).execute()
    await connection.insertInto('trigger_thread').values({ triggerId: 'tr-human', threadId: 'github:1', relation: 'primary', createdAt: later }).execute()
    await connection.insertInto('ticket_thread').values([
      { ticketId: 'T-001', threadId: 'github:1', createdAt: at },
      { ticketId: 'T-002', threadId: 'github:1', createdAt: later },
    ]).execute()
    await connection.insertInto('inbox').values({ id: 'mail-human-trigger', seq: 1, type: 'project', projectId: 'p1', origin: 'channel', status: 'pending', kind: 'trigger', title: 'trigger', message: 'do it', createdAt: later, triggerId: 'tr-human', threadId: 'github:1', ticketId: 'T-002' }).execute()
    const inbox = new Inbox(connection)
    const trigger = new Trigger(connection)
    expect(await inbox.hasPendingHumanTrigger('T-002')).toBe(true)
    expect(await inbox.hasPendingHumanTrigger('T-001')).toBe(false)
    expect(await trigger.findLatestByTicket('T-002')).toMatchObject({ id: 'tr-human', human: 1 })
    expect(await trigger.findLatestByTicket('T-003')).toBeUndefined()
    await inbox.markDone('mail-human-trigger', later)
    expect(await inbox.hasPendingHumanTrigger('T-002')).toBe(false)
  })

  it('工单列表带出队列位置与优先级，便于展示等待槽位和当前排队位置', async () => {
    await worker.queue('T-001', 'p1')
    await worker.queue('T-002', 'p1', undefined, false, 'human')
    const page = await new Ticket(connection).findManyPage(1, 10)
    expect(page.data.find(row => row.id === 'T-002')).toMatchObject({ queuePosition: 1, queuePriority: 'human' })
    expect(page.data.find(row => row.id === 'T-001')).toMatchObject({ queuePosition: 2, queuePriority: 'background' })
    expect(page.data.find(row => row.id === 'T-003')).toMatchObject({ queuePosition: null, queuePriority: null })
  })
})
