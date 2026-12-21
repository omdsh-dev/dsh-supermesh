import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import { forge, ownedChangeRequestUrls } from '@/service/forge'

const projectId = 'p-forge-bind'
const ticketId = 'T-901'
const ownerId = 'T-902'
const threadId = 'github:omdsh-dev/dsh-supermesh:4242'
const url = 'https://github.com/omdsh-dev/dsh-supermesh/pull/4242'
const replacementUrl = 'https://github.com/omdsh-dev/dsh-supermesh/pull/4243'
const replacementThreadId = 'github:omdsh-dev/dsh-supermesh:4243'
const at = '2026-12-03T00:00:00.000Z'

async function cleanup(): Promise<void> {
  const linked = [...await db.ticketThread.listByTicket(ticketId), ...await db.ticketThread.listByTicket(ownerId)]
  const threadIds = [...new Set([threadId, replacementThreadId, ...linked.map(row => row.threadId)])]
  await db.deleteFrom('ticket_thread').where('ticketId', '=', ticketId).execute()
  await db.deleteFrom('ticket_thread').where('ticketId', '=', ownerId).execute()
  await db.deleteFrom('source_state').where('name', 'in', threadIds.map(id => `thread_closed:${id}`)).execute()
  await db.deleteFrom('inbox').where('ticketId', 'in', [ticketId, ownerId]).execute()
  await db.deleteFrom('thread').where('id', 'in', threadIds).execute()
  await db.deleteFrom('ticket').where('id', 'in', [ticketId, ownerId]).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
}

beforeEach(async () => {
  await cleanup()
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('channel').values({ id: 'gitlab', name: 'GitLab', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({ id: 'repo-forge-bind', projectId, name: projectId, slug: 'forge-bind', workspaceId: 'w-forge-bind', directory: '/repo/forge-bind', remoteUrl: 'https://github.com/omdsh-dev/dsh-supermesh', defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at })
  await db.insertInto('ticket').values({ id: ticketId, projectId, channelId: 'github', title: 'report 兜底挂票', description: null, status: 'running', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null }).execute()
})

afterEach(cleanup)

async function primaryRepoPr(id: string) {
  const rows = await db.ticketRepository.listByTicket(id)
  return rows.find(row => Boolean(row.prUrl)) ?? null
}

describe('report 带上的变更请求地址', () => {
  it('把属于项目仓库的 PR 挂到票上并订阅话题', async () => {
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect((await primaryRepoPr(ticketId))?.prUrl).toBe(url)
    expect((await db.ticketThread.listByTicket(ticketId)).map(link => link.threadId)).toEqual([threadId])
    expect((await db.thread.findById(threadId))?.url).toBe(url)
  })

  it('dS Bot 来源的票也能挂项目仓库的 GitHub PR', async () => {
    await db.updateTable('ticket').set({ channelId: 'ds-bot' }).where('id', '=', ticketId).execute()
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect((await primaryRepoPr(ticketId))?.prUrl).toBe(url)
    expect((await db.ticketThread.listByTicket(ticketId)).map(link => link.threadId)).toEqual([threadId])
  })

  it('dS Bot 来源的票也能挂项目仓库的 GitLab MR', async () => {
    const { gitlab } = await import('@/channel/git')
    const site = await gitlab.site()
    const mrUrl = `${site}/omdsh-dev/dsh-supermesh/-/merge_requests/4242`
    await db.updateTable('repository').set({ remoteUrl: `${site}/omdsh-dev/dsh-supermesh.git` }).where('projectId', '=', projectId).execute()
    await db.updateTable('ticket').set({ channelId: 'ds-bot' }).where('id', '=', ticketId).execute()
    expect(await forge.bind(ticketId, mrUrl)).toEqual({ ok: true })
    const links = await db.ticketThread.listByTicket(ticketId)
    expect(links).toHaveLength(1)
    expect(await db.thread.findById(links[0]!.threadId)).toMatchObject({ channelId: 'gitlab', kind: 'pull', projectId })
    expect((await primaryRepoPr(ticketId))?.prUrl).toBe(mrUrl)
  })

  it('拒绝别的仓库的 PR，票保持未绑定', async () => {
    expect(await forge.bind(ticketId, 'https://github.com/other/repo/pull/4242')).toEqual({ ok: false, reason: 'repository' })
    expect(await primaryRepoPr(ticketId)).toBeNull()
    expect(await db.ticketThread.listByTicket(ticketId)).toEqual([])
  })

  it('拒绝 issue 地址，只认变更请求', async () => {
    expect(await forge.bind(ticketId, 'https://github.com/omdsh-dev/dsh-supermesh/issues/103')).toEqual({ ok: false, reason: 'repository' })
    expect(await primaryRepoPr(ticketId)).toBeNull()
  })

  it('票已经结束时不再挂', async () => {
    await db.ticket.finish(ticketId, 'done', at, at)
    expect(await forge.bind(ticketId, url)).toEqual({ ok: false, reason: 'closed' })
    expect(await primaryRepoPr(ticketId)).toBeNull()
  })

  it('重复带同一个地址是幂等的', async () => {
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect((await db.ticketThread.listByTicket(ticketId)).length).toBe(1)
  })

  it('拒绝别的票已经认领的 PR，并说明占用者', async () => {
    await db.insertInto('ticket').values({ id: ownerId, projectId, channelId: 'github', title: '真正的作者', description: null, status: 'done', createdAt: at, updatedAt: at, startedAt: null, endedAt: at, paused: 0, prepareError: null }).execute()
    await db.ticketRepository.attachMany(ownerId, ['repo-forge-bind'], at)
    await db.ticketRepository.setPullRequest(ownerId, 'repo-forge-bind', url, 'merged', null, at)
    expect(await forge.bind(ticketId, url)).toEqual({ ok: false, reason: 'owned', owner: ownerId })
    expect(await primaryRepoPr(ticketId)).toBeNull()
    expect(await db.ticketThread.listByTicket(ticketId)).toEqual([])
  })

  it('同一张票可以继续绑定替换或拆分的 PR，旧 PR 关闭后仍由替换 PR 决定结单', async () => {
    expect(await forge.bind(ticketId, url)).toEqual({ ok: true })
    expect(await forge.bind(ticketId, replacementUrl)).toEqual({ ok: true })
    expect((await primaryRepoPr(ticketId))?.prUrl).toBe(replacementUrl)
    const links = await db.ticketThread.listByTicket(ticketId)
    expect(links.map(link => [link.threadId, link.ownsPullRequest])).toEqual([
      [threadId, 1],
      [replacementThreadId, 1],
    ])
    const later = '2026-12-03T01:00:00.000Z'
    expect(await db.ticket.closeThread(threadId, 'closed', later)).toEqual([])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'running' })
    expect(await primaryRepoPr(ticketId)).toMatchObject({ prUrl: replacementUrl, prState: 'open' })
    expect(await db.ticket.closeThread(replacementThreadId, 'merged', '2026-12-03T02:00:00.000Z')).toEqual([ticketId])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'done', endedAt: '2026-12-03T02:00:00.000Z' })
    expect(await primaryRepoPr(ticketId)).toMatchObject({ prUrl: replacementUrl, prState: 'merged' })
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
