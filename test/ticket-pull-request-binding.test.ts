import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Ticket } from '@/database/models/ticket'

let native: DatabaseSync
let connection: Kysely<DB>
let ticket: Ticket
const at = '2026-01-01T00:00:00.000Z'
const later = '2026-01-01T01:00:00.000Z'
const prUrl = 'https://github.com/owner/repo/pull/7'
const otherUrl = 'https://github.com/owner/repo/pull/8'

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  ticket = new Ticket(connection)
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  await connection.insertInto('project').values({ id: 'p1', name: 'p1', workspaceId: 'w-p1', directory: '/repo/p1', remoteUrl: 'https://github.com/owner/repo', enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await connection.insertInto('thread').values([
    { id: 'github:owner/repo:111', channelId: 'github', projectId: 'p1', refId: 'owner/repo:111', kind: 'issue', title: 'issue 111', url: 'https://github.com/owner/repo/issues/111', createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: 'github:owner/repo:112', channelId: 'github', projectId: 'p1', refId: 'owner/repo:112', kind: 'issue', title: 'issue 112', url: 'https://github.com/owner/repo/issues/112', createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: 'github:owner/repo:7', channelId: 'github', projectId: 'p1', refId: 'owner/repo:7', kind: 'pull', title: 'PR #7', url: prUrl, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: 'github:owner/repo:8', channelId: 'github', projectId: 'p1', refId: 'owner/repo:8', kind: 'pull', title: 'PR #8', url: otherUrl, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
  ]).execute()
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'PR 的真正归属', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl, prState: null, ciState: null, paused: 0, prepareError: null },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: '被误挂订阅的票', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
    { id: 'T-003', projectId: 'p1', channelId: 'github', title: '从 PR 话题开的票', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
  ]).execute()
  await connection.insertInto('ticket_thread').values([
    { ticketId: 'T-001', threadId: 'github:owner/repo:111', createdAt: at },
    { ticketId: 'T-001', threadId: 'github:owner/repo:7', createdAt: '2026-01-01T00:00:00.001Z' },
    { ticketId: 'T-002', threadId: 'github:owner/repo:112', createdAt: at },
    { ticketId: 'T-003', threadId: 'github:owner/repo:8', createdAt: at },
  ]).execute()
})
afterEach(async () => connection.destroy())

describe('一条 PR 只归一张票', () => {
  it('别人已经认领的 PR 挂不到第二张票上，并说明占用者', async () => {
    const claim = await ticket.claimPullRequest('T-002', 'github:owner/repo:7', prUrl, later)
    expect(claim).toEqual({ ok: false, reason: 'owned', owner: 'T-001' })
    expect((await ticket.findById('T-002'))?.prUrl).toBeNull()
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', 'github:owner/repo:7').execute()).toEqual([{ ticketId: 'T-001' }])
  })

  it('已经绑定了别的变更请求的票不再改认领', async () => {
    expect(await ticket.claimPullRequest('T-001', 'github:owner/repo:8', otherUrl, later)).toEqual({ ok: false, reason: 'bound' })
    expect((await ticket.findById('T-001'))?.prUrl).toBe(prUrl)
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', 'github:owner/repo:8').execute()).toEqual([{ ticketId: 'T-003' }])
  })

  it('票已经结束时不再认领', async () => {
    await ticket.finish('T-002', 'completed', at, later)
    expect(await ticket.claimPullRequest('T-002', 'github:owner/repo:7', prUrl, later)).toEqual({ ok: false, reason: 'closed' })
  })

  it('真正的主人重复认领是幂等的', async () => {
    expect(await ticket.claimPullRequest('T-001', 'github:owner/repo:7', prUrl, later)).toEqual({ ok: true })
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', 'github:owner/repo:7').execute()).toEqual([{ ticketId: 'T-001' }])
  })
})

describe('pR 合并 / 关闭时的结单归属', () => {
  it('只结束认领它的那张票，订阅过这条 PR 的别的票保持原样', async () => {
    // 现场：T-096 的话题列表里混进了 T-094 的 PR 话题，那条 PR 合并没有让它少干活却照样结单。
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-002', threadId: 'github:owner/repo:7', createdAt: later }).execute()
    expect(await ticket.closeThread('github:owner/repo:7', 'merged', later)).toEqual(['T-001'])
    expect((await ticket.findById('T-001'))?.status).toBe('done')
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued', prUrl: null, prState: null })
    const merged = await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-001').orderBy('type').execute()
    expect(merged).toEqual([{ title: 'PR #7 merged · T-001' }, { title: 'PR #7 merged · T-001' }])
  })

  it('只看订阅到的 PR 话题不足以让 ready 的票结单', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-002', threadId: 'github:owner/repo:7', createdAt: later }).execute()
    await ticket.closeThread('github:owner/repo:7', 'merged', later)
    expect(await ticket.endOnReport('T-002', later)).toBe(false)
    expect((await ticket.findById('T-002'))?.status).toBe('queued')
  })

  it('从 PR 话题开出来的票仍然按那条 PR 结单', async () => {
    expect(await ticket.closeThread('github:owner/repo:8', 'closed', later)).toEqual(['T-003'])
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'done', endedAt: later })
    const closed = await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-003').orderBy('type').execute()
    expect(closed).toEqual([{ title: 'T-003 closed' }, { title: 'T-003 closed' }])
  })

  it('挂着别的 PR 的票不受这条话题影响', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-002', threadId: 'github:owner/repo:7', createdAt: later }).execute()
    await connection.updateTable('ticket').set({ prUrl: otherUrl }).where('id', '=', 'T-002').execute()
    expect(await ticket.closeThread('github:owner/repo:7', 'merged', later)).toEqual(['T-001'])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued', prUrl: otherUrl })
  })
})
