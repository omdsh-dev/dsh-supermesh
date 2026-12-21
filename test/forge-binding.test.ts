import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Thread } from '@/database/models/thread'
import { Ticket } from '@/database/models/ticket'
import { TicketRepository } from '@/database/models/ticket-repository'
import { TicketThread } from '@/database/models/ticket-thread'

let native: DatabaseSync
let connection: Kysely<DB>
let ticket: Ticket
let ticketRepository: TicketRepository
let thread: Thread
let ticketThread: TicketThread

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  ticket = new Ticket(connection)
  ticketRepository = new TicketRepository(connection)
  thread = new Thread(connection)
  ticketThread = new TicketThread(connection)
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: '2026-01-01T00:00:00.000Z' }).execute()
  for (const id of ['p1', 'p2']) {
    await connection.insertInto('project').values({ id, name: id, enabled: 1, orchestratorSessionId: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }).execute()
    await connection.insertInto('repository').values({ id: `repo-${id}`, projectId: id, name: id, slug: id, workspaceId: `w-${id}`, directory: `/repo/${id}`, remoteUrl: 'https://github.com/owner/repo', defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }).execute()
  }
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'a', description: null, status: 'queued', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', startedAt: null, endedAt: null, paused: 0, prepareError: null },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: 'b', description: null, status: 'queued', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', startedAt: null, endedAt: null, paused: 0, prepareError: null },
    { id: 'T-003', projectId: 'p2', channelId: 'github', title: 'c', description: null, status: 'queued', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', startedAt: null, endedAt: null, paused: 0, prepareError: null },
  ]).execute()
  await ticketRepository.attachMany('T-001', ['repo-p1'], '2026-01-01T00:00:00.000Z')
  await ticketRepository.setPullRequest('T-001', 'repo-p1', 'https://github.com/owner/repo/pull/7', null, null, '2026-01-01T00:00:00.000Z')
  await ticketRepository.attachMany('T-003', ['repo-p2'], '2026-01-01T00:00:00.000Z')
  await ticketRepository.setPullRequest('T-003', 'repo-p2', 'https://github.com/owner/repo/pull/7', null, null, '2026-01-01T00:00:00.000Z')
})
afterEach(async () => connection.destroy())

describe('按变更请求反查票', () => {
  it('只返回同一项目里挂着这个 PR 的票', async () => {
    const rows = await ticket.listByPullRequest('p1', 'https://github.com/owner/repo/pull/7')
    expect(rows.map(row => row.id)).toEqual(['T-001'])
  })

  it('没有挂上这个 PR 时返回空', async () => {
    expect(await ticket.listByPullRequest('p1', 'https://github.com/owner/repo/pull/8')).toEqual([])
  })
})

describe('话题标题', () => {
  it('只替换标题，不动轮询判据用的 updatedAt', async () => {
    await thread.record({ id: 'github:owner/repo:7', channelId: 'github', refId: 'owner/repo:7', kind: 'pull', title: 'PR #7', url: 'https://github.com/owner/repo/pull/7', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z', projectId: 'p1', triage: 'claimed', triagedAt: '2026-01-01T00:00:00.000Z' })
    await thread.setTitle('github:owner/repo:7', '修好日期显示')
    expect(await thread.findById('github:owner/repo:7')).toMatchObject({ title: '修好日期显示', updatedAt: '2026-01-02T00:00:00.000Z' })
  })
})

describe('手工挂上 PR 话题', () => {
  const at = '2026-01-02T00:00:00.000Z'
  const url = 'https://github.com/owner/repo/pull/9'

  it('仓库记录写下 prUrl 后采集侧才按 PR 反查到它，并跟着更新 prState', async () => {
    await thread.record({ id: 'github:owner/repo:9', channelId: 'github', refId: 'owner/repo:9', kind: 'pull', title: 'PR #9', url, createdAt: at, updatedAt: at, projectId: 'p1', triage: 'claimed', triagedAt: at })
    await ticketThread.link('T-002', 'github:owner/repo:9', at)
    // 只挂话题不写 prUrl 且未认领归属时，采集侧按 PR 反查不到这张票。
    expect(await ticket.listByPullRequest('p1', url)).toEqual([])
    await ticketRepository.attachMany('T-002', ['repo-p1'], at)
    await ticketRepository.setPullRequest('T-002', 'repo-p1', url, 'open', null, at)
    expect((await ticket.listByPullRequest('p1', url)).map(row => row.id)).toEqual(['T-002'])
    await ticketRepository.setPullRequest('T-002', 'repo-p1', url, 'merged', 'passing', at)
    expect(await ticketRepository.find('T-002', 'repo-p1')).toMatchObject({ prUrl: url, prState: 'merged', ciState: 'passing' })
  })
})
