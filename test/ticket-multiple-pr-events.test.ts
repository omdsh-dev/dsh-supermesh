import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { syncChangeRequestState } from '@/channel/git'
import { db } from '@/database'

const suffix = randomUUID().slice(0, 8)
const repository = `owner/multi-${suffix}`
const projectId = `multi-project-${suffix}`
const ticketId = `T-multi-${suffix}`
const splitTicketId = `T-split-${suffix}`
const at = '2026-12-03T00:00:00.000Z'
const url1 = `https://github.com/${repository}/pull/101`
const url2 = `https://github.com/${repository}/pull/102`
const url3 = `https://github.com/${repository}/pull/103`
const url4 = `https://github.com/${repository}/pull/104`
const thread1 = `github:${repository}:101`
const thread2 = `github:${repository}:102`
const thread3 = `github:${repository}:103`
const thread4 = `github:${repository}:104`

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.create({ id: `repo-${suffix}`, projectId, name: projectId, slug: `multi-${suffix}`, directory: `/isolated/${suffix}`, remoteUrl: `https://github.com/${repository}`, sourceKind: 'clone', defaultBranch: 'main', enabled: 1, createdAt: at, updatedAt: at })
  for (const [number, url] of [[101, url1], [102, url2], [103, url3], [104, url4]] as const) {
    await db.thread.record({ id: `github:${repository}:${number}`, channelId: 'github', projectId, refId: `${repository}:${number}`, kind: 'pull', title: `PR #${number}`, url, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at })
  }
  for (const id of [ticketId, splitTicketId]) {
    await db.ticket.create({ id, projectId, channelId: 'github', title: id, description: null, status: 'ready', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticketRepository.attachMany(id, [`repo-${suffix}`], at)
  }
})

afterAll(async () => {
  await db.deleteFrom('ticket_thread').where('ticketId', 'in', [ticketId, splitTicketId]).execute()
  await db.deleteFrom('inbox').where('ticketId', 'in', [ticketId, splitTicketId]).execute()
  await db.deleteFrom('ticket').where('id', 'in', [ticketId, splitTicketId]).execute()
  await db.deleteFrom('thread').where('id', 'in', [thread1, thread2, thread3, thread4]).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
})

async function thread(threadId: string) {
  return (await db.thread.findById(threadId))!
}

describe('多条变更请求的状态同步', () => {
  const repositoryId = `repo-${suffix}`

  it('两条 PR 都收到事件，旧 PR 关闭不结单，替换 PR 合并才结单', async () => {
    expect(await db.ticket.claimPullRequest(ticketId, thread1, url1, at)).toEqual({ ok: true })
    expect(await syncChangeRequestState({ projectId, repositoryId, thread: await thread(thread1), state: 'open', ciState: 'passing' })).toEqual([ticketId])
    expect(await db.ticketRepository.find(ticketId, repositoryId)).toMatchObject({ prUrl: url1, prState: 'open', ciState: 'passing' })

    expect(await db.ticket.claimPullRequest(ticketId, thread2, url2, at)).toEqual({ ok: true })
    expect(await syncChangeRequestState({ projectId, repositoryId, thread: await thread(thread2), state: 'open', ciState: 'pending' })).toEqual([ticketId])
    expect(await db.ticketRepository.find(ticketId, repositoryId)).toMatchObject({ prUrl: url2, prState: 'open', ciState: 'pending' })

    const onClosed = async (_projectId: string, row: { id: string }, outcome: 'merged' | 'closed', closedAt: string): Promise<void> => {
      await db.ticket.closeThread(row.id, outcome, closedAt)
    }
    expect(await syncChangeRequestState({ projectId, thread: await thread(thread1), state: 'closed', ciState: 'passing', closedAt: '2026-12-03T01:00:00.000Z', onClosed })).toEqual([ticketId])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'ready' })
    expect(await db.ticketRepository.find(ticketId, repositoryId)).toMatchObject({ prUrl: url2, prState: 'open', ciState: 'pending' })
    expect(await db.selectFrom('inbox').select('title').where('ticketId', '=', ticketId).execute()).toEqual([])

    expect(await syncChangeRequestState({ projectId, repositoryId, thread: await thread(thread2), state: 'merged', ciState: 'passing', closedAt: '2026-12-03T02:00:00.000Z', onClosed })).toEqual([ticketId])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'done', endedAt: '2026-12-03T02:00:00.000Z' })
    expect(await db.ticketRepository.find(ticketId, repositoryId)).toMatchObject({ prUrl: url2, prState: 'merged', ciState: 'passing' })
    expect(await db.selectFrom('inbox').select('title').where('ticketId', '=', ticketId).orderBy('type').execute()).toEqual([
      { title: `PR #102 merged · ${ticketId}` },
      { title: `PR #102 merged · ${ticketId}` },
    ])
  })

  it('拆分 PR 先合并当前 PR 时仍等另一条关闭，结果取最近一次关闭', async () => {
    expect(await db.ticket.claimPullRequest(splitTicketId, thread3, url3, at)).toEqual({ ok: true })
    expect(await db.ticket.claimPullRequest(splitTicketId, thread4, url4, at)).toEqual({ ok: true })
    const onClosed = async (_projectId: string, row: { id: string }, outcome: 'merged' | 'closed', closedAt: string): Promise<void> => {
      await db.ticket.closeThread(row.id, outcome, closedAt)
    }
    expect(await syncChangeRequestState({ projectId, repositoryId, thread: await thread(thread4), state: 'merged', ciState: 'passing', closedAt: '2026-12-03T01:00:00.000Z', onClosed })).toEqual([splitTicketId])
    expect(await db.ticket.findById(splitTicketId)).toMatchObject({ status: 'ready' })
    expect(await syncChangeRequestState({ projectId, repositoryId, thread: await thread(thread3), state: 'merged', ciState: 'passing', closedAt: '2026-12-03T02:00:00.000Z', onClosed })).toEqual([splitTicketId])
    expect(await db.ticket.findById(splitTicketId)).toMatchObject({ status: 'done', endedAt: '2026-12-03T02:00:00.000Z' })
    expect(await db.ticketRepository.find(splitTicketId, repositoryId)).toMatchObject({ prUrl: url3, prState: 'merged' })
    expect(await db.selectFrom('inbox').select('title').where('ticketId', '=', splitTicketId).orderBy('type').execute()).toEqual([
      { title: `PR #103 merged · ${splitTicketId}` },
      { title: `PR #103 merged · ${splitTicketId}` },
    ])
  })
})
