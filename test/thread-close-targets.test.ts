import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Ticket } from '@/database/models/ticket'
import { TicketThread } from '@/database/models/ticket-thread'

let native: DatabaseSync
let connection: Kysely<DB>
let ticket: Ticket
let ticketThread: TicketThread
const at = '2026-01-01T00:00:00.000Z'
const later = '2026-01-01T01:00:00.000Z'
const repository = 'owner/repo'
const prUrl = `https://github.com/${repository}/pull/7`
const prThreadId = `github:${repository}:7`

function issueThread(number: number, title = `Issue ${number}`) {
  return {
    id: `github:${repository}:${number}`,
    channelId: 'github',
    projectId: 'p1',
    refId: `${repository}:${number}`,
    kind: 'issue' as const,
    title,
    url: `https://github.com/${repository}/issues/${number}`,
    createdAt: at,
    updatedAt: at,
    triage: 'claimed' as const,
    triagedAt: at,
  }
}

beforeEach(async () => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  ticket = new Ticket(connection)
  ticketThread = new TicketThread(connection)
  await connection.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  await connection.insertInto('project').values([
    { id: 'p1', name: 'p1', enabled: 1, orchestratorSessionId: null, defaultMainAgentId: null, createdAt: at, updatedAt: at },
    { id: 'p2', name: 'p2', enabled: 1, orchestratorSessionId: null, defaultMainAgentId: null, createdAt: at, updatedAt: at },
  ]).execute()
  const digest = issueThread(1352, 'Triage digest')
  const delivery = issueThread(120)
  const context = issueThread(121)
  const blocked = issueThread(122)
  const otherProject = { ...issueThread(123), id: `github:owner/other:123`, projectId: 'p2', refId: 'owner/other:123', url: 'https://github.com/owner/other/issues/123' }
  await connection.insertInto('thread').values([
    digest,
    delivery,
    context,
    blocked,
    otherProject,
    { id: prThreadId, channelId: 'github', projectId: 'p1', refId: `${repository}:7`, kind: 'pull', title: 'PR #7', url: prUrl, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
  ]).execute()
  await connection.insertInto('repository').values({
    id: 'r1',
    projectId: 'p1',
    name: 'repo',
    slug: 'repo',
    workspaceId: null,
    directory: '/repo',
    remoteUrl: `https://github.com/${repository}`,
    defaultBranch: 'main',
    sourceKind: 'clone',
    enabled: 1,
    createdAt: at,
    updatedAt: at,
  }).execute()
  await connection.insertInto('ticket').values([
    { id: 'T-001', projectId: 'p1', channelId: 'github', title: '交付两项工作', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
    { id: 'T-002', projectId: 'p1', channelId: 'github', title: '仍在引用', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
    { id: 'T-003', projectId: 'p1', channelId: 'github', title: '已结束的协作者', description: null, status: 'done', createdAt: at, updatedAt: at, startedAt: null, endedAt: at, paused: 0, prepareError: null },
  ]).execute()
  await connection.insertInto('ticket_repository').values({
    ticketId: 'T-001',
    repositoryId: 'r1',
    status: 'ready',
    prUrl,
    prState: 'open',
    ciState: null,
    createdAt: at,
    updatedAt: at,
  }).execute()
  await connection.insertInto('ticket_thread').values([
    { ticketId: 'T-001', threadId: digest.id, relation: 'source', createdAt: at },
    { ticketId: 'T-001', threadId: delivery.id, relation: 'followed', createdAt: '2026-01-01T00:00:00.001Z' },
    { ticketId: 'T-001', threadId: context.id, relation: 'context', createdAt: '2026-01-01T00:00:00.002Z' },
    { ticketId: 'T-001', threadId: blocked.id, relation: 'followed', createdAt: '2026-01-01T00:00:00.003Z' },
    { ticketId: 'T-001', threadId: otherProject.id, relation: 'followed', createdAt: '2026-01-01T00:00:00.004Z' },
    { ticketId: 'T-001', threadId: prThreadId, relation: 'followed', createdAt: '2026-01-01T00:00:00.005Z' },
    { ticketId: 'T-002', threadId: digest.id, relation: 'source', createdAt: at },
    { ticketId: 'T-002', threadId: blocked.id, relation: 'followed', createdAt: '2026-01-01T00:00:00.001Z' },
    { ticketId: 'T-003', threadId: delivery.id, relation: 'followed', createdAt: at },
  ]).execute()
})

afterEach(async () => connection.destroy())

describe('pR 合并后的 Issue 自动关闭', () => {
  it('只关闭本次交付明确跟进且没有其他活跃票引用的 Issue', async () => {
    expect(await ticket.closeThread(prThreadId, 'merged', later)).toEqual(['T-001'])
    expect(await ticket.findById('T-001')).toMatchObject({ status: 'done', endedAt: later })
    expect((await ticket.findById('T-002'))?.status).toBe('queued')
    expect(await ticketThread.listDeliveredIssueUrls(['T-001'], 'github', 'p1')).toEqual([
      `https://github.com/${repository}/issues/120`,
    ])
  })

  it('任务清单来源、仅上下文、其他项目或仍有活跃票引用的 Issue 均不进入关闭列表', async () => {
    const ended = await ticket.closeThread(prThreadId, 'merged', later)
    const urls = await ticketThread.listDeliveredIssueUrls(ended, 'github', 'p1')
    expect(urls).not.toContain(`https://github.com/${repository}/issues/1352`)
    expect(urls).not.toContain(`https://github.com/${repository}/issues/121`)
    expect(urls).not.toContain(`https://github.com/${repository}/issues/122`)
    expect(urls).not.toContain('https://github.com/owner/other/issues/123')
  })

  it('引用该 Issue 的活跃票结束前保持保护，结束后不再阻塞', async () => {
    const ended = await ticket.closeThread(prThreadId, 'merged', later)
    expect(await ticketThread.listDeliveredIssueUrls(ended, 'github', 'p1')).toEqual([
      `https://github.com/${repository}/issues/120`,
    ])
    await ticket.finish('T-002', 'done', later, later)
    expect(await ticketThread.listDeliveredIssueUrls(ended, 'github', 'p1')).toEqual([
      `https://github.com/${repository}/issues/120`,
      `https://github.com/${repository}/issues/122`,
    ])
  })

  it('单票任务清单来源也不能被识别为交付目标', async () => {
    const taskList = issueThread(1353, 'Triage digest (single ticket)')
    const pullId = `github:${repository}:9`
    const pullUrl = `https://github.com/${repository}/pull/9`
    await connection.insertInto('thread').values([
      taskList,
      { id: pullId, channelId: 'github', projectId: 'p1', refId: `${repository}:9`, kind: 'pull', title: 'PR #9', url: pullUrl, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at },
    ]).execute()
    await connection.insertInto('ticket').values(
      { id: 'T-005', projectId: 'p1', channelId: 'github', title: '单票清单任务', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null },
    ).execute()
    await connection.insertInto('ticket_repository').values({
      ticketId: 'T-005',
      repositoryId: 'r1',
      status: 'ready',
      prUrl: pullUrl,
      prState: 'open',
      ciState: null,
      createdAt: at,
      updatedAt: at,
    }).execute()
    await connection.insertInto('ticket_thread').values([
      { ticketId: 'T-005', threadId: taskList.id, relation: 'source', createdAt: at },
      { ticketId: 'T-005', threadId: pullId, relation: 'followed', createdAt: later },
    ]).execute()
    expect(await ticket.closeThread(pullId, 'merged', later)).toEqual(['T-005'])
    expect(await ticketThread.listDeliveredIssueUrls(['T-005'], 'github', 'p1')).toEqual([])
  })
})
