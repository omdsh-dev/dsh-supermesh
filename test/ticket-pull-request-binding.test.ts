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
const evenLater = '2026-01-01T02:00:00.000Z'
const prUrl = 'https://github.com/owner/repo/pull/7'
const otherUrl = 'https://github.com/owner/repo/pull/8'
const url9 = 'https://github.com/owner/repo/pull/9'
const url10 = 'https://github.com/owner/repo/pull/10'
const thread7 = 'github:owner/repo:7'
const thread8 = 'github:owner/repo:8'
const thread9 = 'github:owner/repo:9'
const thread10 = 'github:owner/repo:10'

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  ticket = new Ticket(connection)
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  await connection.insertInto('project').values({ id: 'p1', name: 'p1', enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await connection.insertInto('repository').values({ id: 'repo-p1', projectId: 'p1', name: 'p1', slug: 'p1', workspaceId: 'w-p1', directory: '/repo/p1', remoteUrl: 'https://github.com/owner/repo', defaultBranch: 'main', sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at }).execute()
  await connection.insertInto('thread').values([
    { id: 'github:owner/repo:111', channelId: 'github', projectId: 'p1', refId: 'owner/repo:111', kind: 'issue', title: 'issue 111', url: 'https://github.com/owner/repo/issues/111', createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: 'github:owner/repo:112', channelId: 'github', projectId: 'p1', refId: 'owner/repo:112', kind: 'issue', title: 'issue 112', url: 'https://github.com/owner/repo/issues/112', createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: thread7, channelId: 'github', projectId: 'p1', refId: 'owner/repo:7', kind: 'pull', title: 'PR #7', url: prUrl, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: thread8, channelId: 'github', projectId: 'p1', refId: 'owner/repo:8', kind: 'pull', title: 'PR #8', url: otherUrl, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: thread9, channelId: 'github', projectId: 'p1', refId: 'owner/repo:9', kind: 'pull', title: 'PR #9', url: url9, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    { id: thread10, channelId: 'github', projectId: 'p1', refId: 'owner/repo:10', kind: 'pull', title: 'PR #10', url: url10, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
  ]).execute()
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: 'PR 的真正归属', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: '被误挂订阅的票', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
    { id: 'T-003', projectId: 'p1', channelId: 'github', title: '从 PR 话题开的票', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
  ]).execute()
  await connection.insertInto('ticket_repository').values([
    { ticketId: 'T-001', repositoryId: 'repo-p1', status: 'ready', prUrl, prState: null, ciState: null, createdAt: at, updatedAt: at },
  ]).execute()
  await connection.insertInto('ticket_thread').values([
    { ticketId: 'T-001', threadId: 'github:owner/repo:111', createdAt: at },
    { ticketId: 'T-001', threadId: thread7, createdAt: '2026-01-01T00:00:00.001Z' },
    { ticketId: 'T-002', threadId: 'github:owner/repo:112', createdAt: at },
    { ticketId: 'T-003', threadId: thread8, createdAt: at },
  ]).execute()
})
afterEach(async () => connection.destroy())

describe('一条 PR 只归一张票', () => {
  it('别人已经认领的 PR 挂不到第二张票上，并说明占用者', async () => {
    const claim = await ticket.claimPullRequest('T-002', thread7, prUrl, later)
    expect(claim).toEqual({ ok: false, reason: 'owned', owner: 'T-001' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([])
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', thread7).execute()).toEqual([{ ticketId: 'T-001' }])
  })

  it('别人作为来源的 PR 也不能认领到第二张票', async () => {
    expect(await ticket.claimPullRequest('T-002', thread8, otherUrl, later)).toEqual({ ok: false, reason: 'owned', owner: 'T-003' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([])
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', thread8).execute()).toEqual([{ ticketId: 'T-003' }])
  })

  it('票已经结束时不再认领', async () => {
    await ticket.finish('T-002', 'done', at, later)
    expect(await ticket.claimPullRequest('T-002', thread9, url9, later)).toEqual({ ok: false, reason: 'closed' })
  })

  it('原票已结束时活跃替代票可以承接 PR，原票历史绑定保持原样', async () => {
    await ticket.finish('T-001', 'done', at, later)
    expect(await ticket.claimPullRequest('T-002', thread7, prUrl, later)).toEqual({ ok: true })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([prUrl])
    expect(await connection.selectFrom('ticket_repository').select(['prUrl']).where('ticketId', '=', 'T-001').execute()).toEqual([{ prUrl }])
    const links = await connection.selectFrom('ticket_thread').select(['ticketId', 'ownsPullRequest']).where('threadId', '=', thread7).orderBy('ticketId').execute()
    expect(links).toEqual([
      { ticketId: 'T-001', ownsPullRequest: 0 },
      { ticketId: 'T-002', ownsPullRequest: 1 },
    ])
  })

  it('未显式要求承接时，已结束原票仍占用 PR，自动发现不能悄悄转交', async () => {
    await ticket.finish('T-001', 'done', at, later)
    expect(await ticket.claimPullRequest('T-002', thread7, prUrl, later, { allowEndedOwner: false })).toEqual({ ok: false, reason: 'owned', owner: 'T-001' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([])
  })

  it('原票仍是 ready 时继续拒绝第二张活跃票占用同一 PR', async () => {
    await connection.updateTable('ticket').set({ status: 'ready' }).where('id', '=', 'T-001').execute()
    expect(await ticket.claimPullRequest('T-002', thread7, prUrl, later)).toEqual({ ok: false, reason: 'owned', owner: 'T-001' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([])
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', thread7).execute()).toEqual([{ ticketId: 'T-001' }])
  })

  it('真正的主人重复认领是幂等的', async () => {
    expect(await ticket.claimPullRequest('T-001', thread7, prUrl, later)).toEqual({ ok: true })
    expect(await connection.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', thread7).execute()).toEqual([{ ticketId: 'T-001' }])
    expect((await connection.selectFrom('ticket_thread').select('ownsPullRequest').where('ticketId', '=', 'T-001').where('threadId', '=', thread7).executeTakeFirst())?.ownsPullRequest).toBe(1)
  })

  it('票面切到新 PR 后旧 PR 仍只归原票', async () => {
    expect(await ticket.claimPullRequest('T-001', thread9, url9, later)).toEqual({ ok: true })
    expect(await ticket.claimPullRequest('T-002', thread7, prUrl, evenLater)).toEqual({ ok: false, reason: 'owned', owner: 'T-001' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([])
  })
})

describe('一张票跟踪多条变更请求', () => {
  it('先后认领两条 PR 都保留归属并收到事件，旧 PR 关闭后替换 PR 合并才结单', async () => {
    expect(await ticket.claimPullRequest('T-002', thread9, url9, later)).toEqual({ ok: true })
    expect(await ticket.claimPullRequest('T-002', thread10, url10, evenLater)).toEqual({ ok: true })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([url9, url10])
    const links = await connection.selectFrom('ticket_thread').select(['threadId', 'ownsPullRequest']).where('ticketId', '=', 'T-002').orderBy('createdAt').execute()
    expect(links).toEqual([
      { threadId: 'github:owner/repo:112', ownsPullRequest: 0 },
      { threadId: thread9, ownsPullRequest: 1 },
      { threadId: thread10, ownsPullRequest: 1 },
    ])
    expect(await ticket.listByPullRequest('p1', url9)).toHaveLength(1)
    expect(await ticket.listByPullRequest('p1', url10)).toHaveLength(1)

    expect(await ticket.closeThread(thread9, 'closed', evenLater)).toEqual([])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued' })
    expect(await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-002').execute()).toEqual([])

    expect(await ticket.closeThread(thread10, 'merged', '2026-01-01T03:00:00.000Z')).toEqual(['T-002'])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'done', endedAt: '2026-01-01T03:00:00.000Z' })
    expect(await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-002').orderBy('type').execute()).toEqual([
      { title: 'PR #10 merged · T-002' },
      { title: 'PR #10 merged · T-002' },
    ])
  })

  it('拆分成两条 PR 时全部合并才完成', async () => {
    expect(await ticket.claimPullRequest('T-002', thread9, url9, later)).toEqual({ ok: true })
    expect(await ticket.claimPullRequest('T-002', thread10, url10, evenLater)).toEqual({ ok: true })
    expect(await ticket.closeThread(thread10, 'merged', evenLater)).toEqual([])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued' })
    expect(await ticket.closeThread(thread9, 'merged', '2026-01-01T03:00:00.000Z')).toEqual(['T-002'])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'done', endedAt: '2026-01-01T03:00:00.000Z' })
    expect(await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-002').orderBy('type').execute()).toEqual([
      { title: 'PR #9 merged · T-002' },
      { title: 'PR #9 merged · T-002' },
    ])
  })

  it('全部关闭时取最近一次关闭 PR 的结果', async () => {
    expect(await ticket.claimPullRequest('T-002', thread9, url9, later)).toEqual({ ok: true })
    expect(await ticket.claimPullRequest('T-002', thread10, url10, evenLater)).toEqual({ ok: true })
    expect(await ticket.closeThread(thread9, 'merged', evenLater)).toEqual([])
    expect(await ticket.closeThread(thread10, 'closed', '2026-01-01T03:00:00.000Z')).toEqual(['T-002'])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'done' })
    expect(await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-002').orderBy('type').execute()).toEqual([
      { title: 'PR #10 closed · T-002' },
      { title: 'PR #10 closed · T-002' },
    ])
  })

  it('来源 PR 话题和后来认领的 PR 一起计入完成判定', async () => {
    expect(await ticket.claimPullRequest('T-003', thread9, url9, later)).toEqual({ ok: true })
    expect(await ticket.closeThread(thread8, 'closed', evenLater)).toEqual([])
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'queued' })
    expect(await ticket.closeThread(thread9, 'merged', '2026-01-01T03:00:00.000Z')).toEqual(['T-003'])
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'done' })
  })

  it('旧 PR 关闭后恢复票，可以认领替换 PR 并等它合并', async () => {
    expect(await ticket.claimPullRequest('T-002', thread9, url9, later)).toEqual({ ok: true })
    expect(await ticket.closeThread(thread9, 'merged', later)).toEqual(['T-002'])
    expect(await ticket.revive('T-002', evenLater)).toBe(true)
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued', endedAt: null })
    expect(await ticket.claimPullRequest('T-002', thread10, url10, '2026-01-01T03:00:00.000Z')).toEqual({ ok: true })
    expect(await ticket.ownedPullRequestUrls('T-002')).toContain(url10)
    expect(await ticket.closeThread(thread10, 'merged', '2026-01-01T04:00:00.000Z')).toEqual(['T-002'])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'done', endedAt: '2026-01-01T04:00:00.000Z' })
  })
})

describe('pR 合并 / 关闭时的结单归属', () => {
  it('只结束认领它的那张票，订阅过这条 PR 的别的票保持原样', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-002', threadId: thread7, createdAt: later }).execute()
    expect(await ticket.closeThread(thread7, 'merged', later)).toEqual(['T-001'])
    expect((await ticket.findById('T-001'))?.status).toBe('done')
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([])
    const merged = await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-001').orderBy('type').execute()
    expect(merged).toEqual([{ title: 'PR #7 merged · T-001' }, { title: 'PR #7 merged · T-001' }])
  })

  it('只看订阅到的 PR 话题不足以让 ready 的票结单', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-002', threadId: thread7, createdAt: later }).execute()
    await ticket.closeThread(thread7, 'merged', later)
    expect(await ticket.endOnReport('T-002', later)).toBe(false)
    expect((await ticket.findById('T-002'))?.status).toBe('queued')
  })

  it('从 PR 话题开出来的票仍然按那条 PR 结单', async () => {
    expect(await ticket.closeThread(thread8, 'closed', later)).toEqual(['T-003'])
    expect(await ticket.findById('T-003')).toMatchObject({ status: 'done', endedAt: later })
    const closed = await connection.selectFrom('inbox').select('title').where('ticketId', '=', 'T-003').orderBy('type').execute()
    expect(closed).toEqual([{ title: 'PR #8 closed · T-003' }, { title: 'PR #8 closed · T-003' }])
  })

  it('挂着别的 PR 的票不受这条话题影响', async () => {
    await connection.insertInto('ticket_thread').values({ ticketId: 'T-002', threadId: thread7, createdAt: later }).execute()
    await connection.insertInto('ticket_repository').values({ ticketId: 'T-002', repositoryId: 'repo-p1', status: 'ready', prUrl: otherUrl, prState: 'open', ciState: null, createdAt: later, updatedAt: later }).execute()
    expect(await ticket.closeThread(thread7, 'merged', later)).toEqual(['T-001'])
    expect(await ticket.findById('T-002')).toMatchObject({ status: 'queued' })
    expect(await ticket.ownedPullRequestUrls('T-002')).toEqual([otherUrl])
  })
})
