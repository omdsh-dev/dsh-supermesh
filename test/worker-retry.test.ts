import type { DB } from '@/database/types'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Ticket } from '@/database/models/ticket'
import { Worker } from '@/database/models/worker'
import { createMigrator } from '@/database/utils/migration'
import { decideTransientRetry, isTransientFailure, MAX_TRANSIENT_RETRIES, retryDelayMs } from '@/utils/worker-retry'

const at = '2026-01-01T00:00:00.000Z'
const later = '2026-01-01T00:00:05.000Z'
const tempDirectories: string[] = []

afterEach(async () => {
  for (const directory of tempDirectories.splice(0))
    await rm(directory, { recursive: true, force: true })
})

async function openDatabase(file = ':memory:', seed = true) {
  const native = new DatabaseSync(file)
  native.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;')
  const connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  if (seed) {
    const { error } = await createMigrator(connection, native, migrations).migrateToLatest()
    if (error)
      throw error
    await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
    await connection.insertInto('project').values({ id: 'p1', name: 'p1', enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    await connection.insertInto('ticket').values([
      { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'first', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
      { id: 'T-002', projectId: 'p1', channelId: 'github', title: 'second', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
      { id: 'T-003', projectId: 'p1', channelId: 'github', title: 'third', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
    ]).execute()
  }
  return {
    native,
    connection,
    worker: new Worker(connection),
    ticket: new Ticket(connection),
    async close() {
      await connection.destroy()
    },
  }
}

describe('worker 瞬时失败分类与退避', () => {
  it('只把限流、超时、网络传输和 408/429/5xx 识别为可恢复', () => {
    for (const failure of [
      { code: 'RATE_LIMIT', message: 'too many requests' },
      { code: 'SERVER', message: 'server error' },
      { code: 'TIMEOUT', message: 'request timed out' },
      { code: 'TRANSPORT', message: 'transport failed' },
      { code: 'STREAM_CLOSED', message: 'stream closed' },
      { code: 'HTTP_429', message: 'rate limited' },
      { code: 'HTTP_503', message: 'unavailable' },
      { code: 'HTTP_408', message: 'timeout' },
      { code: 'UNKNOWN', status: 408, message: 'timeout' },
      { code: 'UNKNOWN', status: 429, message: 'rate limited' },
      { code: 'UNKNOWN', status: 500, message: 'server error' },
      { code: 'UNKNOWN', status: 502, message: 'bad gateway' },
      { code: 'UNKNOWN', status: 503, message: 'unavailable' },
      { code: 'UNKNOWN', status: 504, message: 'gateway timeout' },
      { code: 'UNKNOWN', message: 'connect ECONNREFUSED 127.0.0.1:443' },
      { code: 'PI_AI_ERROR', message: 'fetch failed' },
      { code: 'UNKNOWN', message: 'socket hang up' },
    ]) expect(isTransientFailure(failure), failure.message).toBe(true)

    for (const failure of [
      { code: 'INVALID_REQUEST', status: 400, message: 'bad request' },
      { code: 'AUTH', status: 401, message: 'unauthorized' },
      { code: 'AUTH', status: 403, message: 'forbidden' },
      { code: 'UNKNOWN', status: 404, message: 'not found' },
      { code: 'INVALID_REQUEST', status: 422, message: 'invalid input' },
      { code: 'AUTH', message: 'invalid api key' },
      { code: 'INVALID_CREDENTIAL', message: 'malformed credential' },
      { code: 'QUOTA', message: 'quota exceeded' },
      { code: 'ACCOUNT_QUOTA', message: 'account quota exhausted' },
      { code: 'QUOTA', status: 429, message: 'quota exceeded' },
      { code: 'ACCOUNT_QUOTA', status: 429, message: 'account quota exhausted' },
      { code: 'AUTH', status: 503, message: 'invalid api key' },
      { code: 'INVALID_REQUEST', status: 502, message: 'invalid request payload' },
      { code: 'CONTENT_REFUSED', message: 'content refused' },
      { code: 'CONTEXT_WINDOW_EXCEEDED', message: 'context too long' },
      { code: 'EMPTY_RESPONSE', message: 'empty response' },
      { code: 'MALFORMED_RESPONSE', message: 'malformed response' },
      { code: 'INVALID_TOOL_ARGUMENTS', message: 'invalid tool arguments' },
      { code: 'UNKNOWN', message: 'invalid request payload' },
      { code: 'TRANSPORT', status: 400, message: 'bad request' },
    ]) expect(isTransientFailure(failure), failure.message).toBe(false)
  })

  it('退避按重试次数递增，并受 provider 延迟与上限约束', () => {
    expect(retryDelayMs(1)).toBe(1_000)
    expect(retryDelayMs(2)).toBe(2_000)
    expect(retryDelayMs(3)).toBe(4_000)
    expect(retryDelayMs(1, 5_000)).toBe(5_000)
    expect(retryDelayMs(2, 5_000)).toBe(5_000)
    expect(retryDelayMs(3, 5_000)).toBe(5_000)
    expect(retryDelayMs(1, 120_000)).toBe(30_000)
    expect(retryDelayMs(1, 0)).toBe(1_000)
  })

  it('首次失败后最多自动重试三次，非瞬时错误与耗尽后直接失败', () => {
    const failure = { code: 'TRANSPORT', message: 'connection reset' }
    const first = decideTransientRetry({ attempts: 0, failure, now: Date.parse(at) })
    expect(first).toEqual({ kind: 'retry', attempt: 1, retryAt: '2026-01-01T00:00:01.000Z' })
    const second = decideTransientRetry({ attempts: 1, failure, now: Date.parse(at) })
    expect(second).toEqual({ kind: 'retry', attempt: 2, retryAt: '2026-01-01T00:00:02.000Z' })
    const third = decideTransientRetry({ attempts: 2, failure, now: Date.parse(at) })
    expect(third).toEqual({ kind: 'retry', attempt: 3, retryAt: '2026-01-01T00:00:04.000Z' })
    expect(MAX_TRANSIENT_RETRIES).toBe(3)
    expect(decideTransientRetry({ attempts: 3, failure, now: Date.parse(at) })).toEqual({ kind: 'fail' })
    expect(decideTransientRetry({ attempts: 0, failure: { code: 'AUTH', status: 401, message: 'unauthorized' }, now: Date.parse(at) })).toEqual({ kind: 'fail' })
    expect(decideTransientRetry({ attempts: 0, failure: { code: 'INVALID_REQUEST', status: 400, message: 'bad request' }, now: Date.parse(at) })).toEqual({ kind: 'fail' })
  })
})

describe('worker 重试状态持久化与恢复', () => {
  it('重启后保留重试次数与退避时间，到期才认领并清除待执行时间', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'supermesh-worker-retry-'))
    tempDirectories.push(directory)
    const file = join(directory, 'data.db')
    const first = await openDatabase(file)
    const queued = await first.worker.queue('T-001', 'p1')
    await first.worker.start(queued.id, at)
    const future = '2026-01-01T00:00:04.000Z'
    expect(await first.worker.scheduleRetry(queued.id, 2, future)).toBe(true)
    expect(await first.worker.findById(queued.id)).toMatchObject({ status: 'running', retryAttempts: 2, retryAt: future })
    await first.close()

    const reopened = await openDatabase(file, false)
    expect(await reopened.worker.listPendingRetries()).toMatchObject([{ id: queued.id, retryAttempts: 2, retryAt: future }])
    expect(await reopened.worker.claimRetry(queued.id, '2026-01-01T00:00:03.999Z')).toBe(false)
    expect(await reopened.worker.findById(queued.id)).toMatchObject({ retryAt: future, retryAttempts: 2 })
    expect(await reopened.worker.claimRetry(queued.id, future)).toBe(true)
    expect(await reopened.worker.findById(queued.id)).toMatchObject({ retryAt: null, retryAttempts: 2 })
    expect(await reopened.worker.claimRetry(queued.id, later)).toBe(false)
    await reopened.close()

    const past = await openDatabase(file, false)
    const row = (await past.worker.listPendingRetries())[0]
    expect(row).toBeUndefined()
    await past.worker.scheduleRetry(queued.id, 3, '2026-01-01T00:00:01.000Z')
    await past.close()

    const due = await openDatabase(file, false)
    expect(await due.worker.listPendingRetries()).toMatchObject([{ id: queued.id, retryAttempts: 3, retryAt: '2026-01-01T00:00:01.000Z' }])
    expect(await due.worker.claimRetry(queued.id, later)).toBe(true)
    expect(await due.worker.findById(queued.id)).toMatchObject({ retryAttempts: 3, retryAt: null })
    await due.close()
  }, 15_000)

  it('暂停、终态或已关闭的票不认领自动重试，未到期与已结束 Worker 不进入待重试列表', async () => {
    const database = await openDatabase()
    try {
      const paused = await database.worker.queue('T-001', 'p1')
      const closed = await database.worker.queue('T-002', 'p1')
      const ended = await database.worker.queue('T-003', 'p1')
      for (const row of [paused, closed, ended])
        await database.worker.start(row.id, at)
      await database.worker.scheduleRetry(paused.id, 1, at)
      await database.worker.scheduleRetry(closed.id, 1, at)
      await database.worker.scheduleRetry(ended.id, 1, at)
      await database.ticket.setPaused('T-001', true, later)
      await database.ticket.finish('T-002', 'cancelled', later, later)
      await database.worker.end(ended.id, 'stopped', later)
      expect((await database.worker.listPendingRetries()).map(row => row.id).sort()).toEqual([paused.id, closed.id].sort())
      expect(await database.worker.claimRetry(paused.id, later)).toBe(false)
      expect(await database.worker.claimRetry(closed.id, later)).toBe(false)
      expect(await database.worker.findById(paused.id)).toMatchObject({ retryAt: at, retryAttempts: 1 })
      expect(await database.worker.findById(closed.id)).toMatchObject({ retryAt: at, retryAttempts: 1 })
      await database.ticket.setPaused('T-001', false, later)
      expect(await database.worker.claimRetry(paused.id, later)).toBe(true)
    }
    finally {
      await database.close()
    }
  })

  it('成功结束、人工恢复与重派会归零重试，失败结束保留次数但清除待执行时间', async () => {
    const database = await openDatabase()
    try {
      const completed = await database.worker.queue('T-001', 'p1')
      await database.worker.start(completed.id, at)
      await database.worker.scheduleRetry(completed.id, 2, later)
      await database.worker.end(completed.id, 'completed', later)
      expect(await database.worker.findById(completed.id)).toMatchObject({ status: 'ended', endedReason: 'completed', retryAttempts: 0, retryAt: null })

      const failed = await database.worker.queue('T-002', 'p1')
      await database.worker.start(failed.id, at)
      await database.worker.scheduleRetry(failed.id, 3, later)
      await database.worker.end(failed.id, 'failed', later)
      expect(await database.worker.findById(failed.id)).toMatchObject({ status: 'ended', endedReason: 'failed', retryAttempts: 3, retryAt: null })
      expect(await database.worker.listPendingRetries()).toEqual([])
      expect(await database.worker.resume(failed.id, later)).toBe(true)
      expect(await database.worker.findById(failed.id)).toMatchObject({ status: 'running', retryAttempts: 0, retryAt: null })

      const requeued = await database.worker.queue('T-003', 'p1')
      await database.worker.start(requeued.id, at)
      await database.worker.scheduleRetry(requeued.id, 2, later)
      await database.worker.requeue(requeued.id)
      expect(await database.worker.findById(requeued.id)).toMatchObject({ status: 'queued', retryAttempts: 2, retryAt: null })
      await database.worker.start(requeued.id, later)
      await database.worker.end(requeued.id, 'failed', later)
      const redispatched = await database.worker.queue('T-003', 'p1')
      expect(redispatched.id).toBe(requeued.id)
      expect(redispatched).toMatchObject({ status: 'queued', retryAttempts: 0, retryAt: null })
    }
    finally {
      await database.close()
    }
  })
})
