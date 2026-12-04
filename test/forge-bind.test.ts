import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import { forge, ownedChangeRequestUrls } from '@/service/forge'

const projectId = 'p-forge-bind'
const ticketId = 'T-901'
const ownerId = 'T-902'
const threadId = 'github:omdsh-dev/dsh-supermesh:4242'
const url = 'https://github.com/omdsh-dev/dsh-supermesh/pull/4242'
const at = '2026-12-03T00:00:00.000Z'

async function cleanup(): Promise<void> {
  await db.deleteFrom('ticket_thread').where('ticketId', '=', ticketId).execute()
  await db.deleteFrom('ticket_thread').where('ticketId', '=', ownerId).execute()
  await db.deleteFrom('thread').where('id', '=', threadId).execute()
  await db.deleteFrom('ticket').where('id', 'in', [ticketId, ownerId]).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
}

beforeEach(async () => {
  await cleanup()
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: 'w-forge-bind', directory: '/repo/forge-bind', remoteUrl: 'https://github.com/omdsh-dev/dsh-supermesh', enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.insertInto('ticket').values({ id: ticketId, projectId, channelId: 'github', title: 'report 兜底挂票', description: null, status: 'running', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
})

afterEach(cleanup)

describe('report 带上的变更请求地址', () => {
  it('把属于项目仓库的 PR 挂到票上并订阅话题', async () => {
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect((await db.ticket.findById(ticketId))?.prUrl).toBe(url)
    expect((await db.ticketThread.listByTicket(ticketId)).map(link => link.threadId)).toEqual([threadId])
    expect((await db.thread.findById(threadId))?.url).toBe(url)
  })

  it('拒绝别的仓库的 PR，票保持未绑定', async () => {
    expect(await forge.bind(ticketId, 'https://github.com/other/repo/pull/4242')).toEqual({ ok: false, reason: 'repository' })
    expect((await db.ticket.findById(ticketId))?.prUrl).toBeNull()
    expect(await db.ticketThread.listByTicket(ticketId)).toEqual([])
  })

  it('拒绝 issue 地址，只认变更请求', async () => {
    expect(await forge.bind(ticketId, 'https://github.com/omdsh-dev/dsh-supermesh/issues/103')).toEqual({ ok: false, reason: 'repository' })
    expect((await db.ticket.findById(ticketId))?.prUrl).toBeNull()
  })

  it('票已经结束时不再挂', async () => {
    await db.ticket.finish(ticketId, 'completed', at, at)
    expect(await forge.bind(ticketId, url)).toEqual({ ok: false, reason: 'closed' })
    expect((await db.ticket.findById(ticketId))?.prUrl).toBeNull()
  })

  it('重复带同一个地址是幂等的', async () => {
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect((await db.ticketThread.listByTicket(ticketId)).length).toBe(1)
  })

  it('拒绝别的票已经认领的 PR，并说明占用者', async () => {
    await db.insertInto('ticket').values({ id: ownerId, projectId, channelId: 'github', title: '真正的作者', description: null, status: 'done', createdAt: at, updatedAt: at, startedAt: null, endedAt: at, prUrl: url, prState: 'merged', ciState: null, paused: 0, prepareError: null }).execute()
    expect(await forge.bind(ticketId, url)).toEqual({ ok: false, reason: 'owned', owner: ownerId })
    expect((await db.ticket.findById(ticketId))?.prUrl).toBeNull()
    expect(await db.ticketThread.listByTicket(ticketId)).toEqual([])
  })
})

describe('官方 forge 会话的绑定来源', () => {
  it('只有开出来的和按分支反查到的才是这张票的活，看过的不算', () => {
    expect(ownedChangeRequestUrls([
      { url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/1', origin: 'created' },
      { url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/2', origin: 'referenced' },
      { url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/3', origin: 'discovered' },
      { url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/4', origin: 'tracked' },
      { url: 'https://github.com/other/repo/pull/5', origin: 'created' },
    ], 'omdsh-dev/dsh-supermesh')).toEqual([
      'https://github.com/omdsh-dev/dsh-supermesh/pull/1',
      'https://github.com/omdsh-dev/dsh-supermesh/pull/3',
    ])
  })
})
