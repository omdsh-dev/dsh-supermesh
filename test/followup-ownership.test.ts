import type { InboxRow } from '@/database/inbox-roles'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { H3 } from 'h3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isThreadSubscribedForTrigger } from '@/ai/_shared/tools/channel.utils'
import { createGitBinding, github, githubProvider } from '@/channel/git'
import { db } from '@/database'
import { migrations } from '@/database/migrations'
import ticketDetail from '@/server/routes/ticket.[id].get'
import { courier } from '@/service/courier'
import { ticketIssues } from '@/service/ticket-issues'
import { triggerRouting } from '@/service/trigger-routing'

const at = '2026-01-01T00:00:00.000Z'
const baseline = '1970-01-01T00:00:00.000Z'

let suffix: string
let projectId: string
let repository: string
let threadIds: string[]
let ticketIds: string[]
let triggerIds: string[]

async function ensureChannel(id: string, name: string): Promise<void> {
  await db.insertInto('channel').values({ id, name, enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
}

async function createThread(channelId: string, refId: string, url: string, title = '话题'): Promise<string> {
  const id = `${channelId}:${refId}`
  await db.thread.record({ id, channelId, refId, kind: 'chat', title, url, createdAt: at, updatedAt: at, projectId, triage: 'claimed', triagedAt: at })
  threadIds.push(id)
  return id
}

async function createIssueThread(number: number): Promise<string> {
  const id = `github:${repository}:${number}`
  await db.thread.record({ id, channelId: 'github', projectId, refId: `${repository}:${number}`, kind: 'issue', title: `Issue ${number}`, url: `https://github.com/${repository}/issues/${number}`, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at })
  threadIds.push(id)
  return id
}

async function makeTicket(title: string, threads: string[]): Promise<string> {
  const ticket = await db.ticket.createWithThreads(projectId, title, threads)
  ticketIds.push(ticket.id)
  return ticket.id
}

async function setupChat(threadCount = 1): Promise<string[]> {
  await ensureChannel('ds-bot', 'DS Bot')
  const result: string[] = []
  for (let index = 0; index < threadCount; index++)
    result.push(await createThread('ds-bot', `group:followup-${suffix}-${index}`, `thread/ds-bot:group:followup-${suffix}-${index}`, `群 ${index}`))
  return result
}

async function ingestChat(threadId: string, text: string, mentioned = true): Promise<string> {
  const triggerId = `${threadId}:msg:${randomUUID()}`
  triggerIds.push(triggerId)
  await db.trigger.ingest({ id: triggerId, channelId: 'ds-bot', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: mentioned ? 1 : 0, text, url: `thread/${threadId}`, at, ref: randomUUID() })
  return triggerId
}

async function dispatchChat(threadId: string, triggerId: string, text: string): Promise<boolean> {
  const thread = (await db.thread.findById(threadId))!
  const trigger = (await db.trigger.findById(triggerId))!
  return triggerRouting.dispatchToSubscribedTickets(triggerId, thread, thread.title, text || trigger.text)
}

async function triggerMail(ticketId: string, triggerId: string, kind: 'trigger' | 'notice' = 'trigger'): Promise<InboxRow | undefined> {
  return (await db.inbox.listByTicket(ticketId)).find(row => row.triggerId === triggerId && row.kind === kind)
}

async function view(ticketId: string, triggerId: string, role: 'manager' | 'orchestrator' = 'manager', kind: 'trigger' | 'notice' = 'trigger') {
  const row = await triggerMail(ticketId, triggerId, kind)
  expect(row).toBeDefined()
  return { row: row!, view: (await triggerRouting.followup(row!, role))! }
}

beforeEach(async () => {
  suffix = randomUUID().slice(0, 8)
  projectId = `p-followup-${suffix}`
  repository = `owner/followup-${suffix}`
  threadIds = []
  ticketIds = []
  triggerIds = []
  await ensureChannel('github', 'GitHub')
  await ensureChannel('ds-bot', 'DS Bot')
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.insertInto('repository').values({ id: `r-followup-${suffix}`, projectId, name: projectId, slug: `followup-${suffix}`, workspaceId: `w-${suffix}`, directory: `/repo/${suffix}`, remoteUrl: `https://github.com/${repository}`, defaultBranch: 'main', sourceKind: 'local', enabled: 1, createdAt: at, updatedAt: at }).execute()
})

afterEach(async () => {
  if (threadIds.length) {
    await db.deleteFrom('inbox').where('threadId', 'in', threadIds).execute()
    await db.deleteFrom('trigger').where('id', 'in', db.selectFrom('trigger_thread').select('triggerId').where('threadId', 'in', threadIds)).execute()
  }
  if (ticketIds.length) {
    await db.deleteFrom('inbox').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket_thread').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket').where('id', 'in', ticketIds).execute()
  }
  if (threadIds.length)
    await db.deleteFrom('thread').where('id', 'in', threadIds).execute()
  await db.deleteFrom('repository').where('projectId', '=', projectId).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
})

describe('订阅关系区分来源、跟进与仅上下文', () => {
  it('建票首条是来源，附加订阅是跟进，显式上下文订阅单独记录且来源不可摘除', async () => {
    await ensureChannel('github', 'GitHub')
    const first = await createIssueThread(1)
    const second = await createIssueThread(2)
    const third = await createIssueThread(3)
    const ticketId = await makeTicket('多话题', [first, second])
    expect((await db.ticketThread.listByTicket(ticketId)).map(row => [row.threadId, row.relation])).toEqual([[first, 'source'], [second, 'followed']])

    expect(await ticketIssues.change(ticketId, 'attach', undefined, third, '仅上下文', 'context')).toMatchObject({ linked: true })
    expect(await db.ticketThread.findRelation(ticketId, third)).toBe('context')
    await expect(ticketIssues.change(ticketId, 'unlink', undefined, first)).rejects.toThrow('来源')
    expect(await ticketIssues.change(ticketId, 'unlink', undefined, third)).toMatchObject({ unlinked: true })
    expect(await db.ticketThread.findRelation(ticketId, third)).toBeUndefined()
  })

  it('仅上下文订阅收到上下文通知但不占所有权、不作为授权、不恢复已结束票', async () => {
    const issue = await createIssueThread(1)
    const other = await createIssueThread(2)
    const ownerTicket = await makeTicket('主任务', [issue])
    const contextTicket = await makeTicket('并行任务', [other])
    await db.ticketThread.link(contextTicket, issue, at, 'context')
    const endedTicket = await makeTicket('已完成任务', [other])
    await db.ticket.finish(endedTicket, 'done', at, at)
    await db.ticketThread.link(endedTicket, issue, at, 'context')

    const thread = (await db.thread.findById(issue))!
    const row = { id: 101, body: '上下文消息', html_url: `https://github.com/${repository}/issues/1#issuecomment-101`, user: { login: `outsider-${suffix}`, type: 'User' }, created_at: at, updated_at: at }
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, thread, row, 'comment', baseline, 'comment')
    const triggerId = `${issue}:comment:101`
    triggerIds.push(triggerId)

    const ownerMail = await triggerMail(ownerTicket, triggerId)
    expect(ownerMail).toMatchObject({ kind: 'trigger', status: 'pending', triggerId })
    const contextMail = await triggerMail(contextTicket, triggerId, 'notice')
    expect(contextMail).toMatchObject({ kind: 'notice', status: 'pending', triggerId })
    expect(contextMail?.title).toContain('仅上下文')
    expect(await triggerMail(endedTicket, triggerId, 'notice')).toBeUndefined()
    expect((await db.ticket.findById(endedTicket))?.status).toBe('done')

    expect(await triggerRouting.owners(triggerId)).toEqual([ownerTicket])
    expect(await view(contextTicket, triggerId, 'manager', 'notice').then(result => result.view)).toMatchObject({
      relation: 'context',
      state: 'context',
      read: false,
      claimed: false,
      needsAction: false,
      owner: { role: 'manager', ticketId: ownerTicket },
      owners: [{ ticketId: ownerTicket, role: 'manager', read: false, claimed: false }],
    })
    expect(await triggerRouting.ticketFollowups(contextTicket).then(rows => rows.map(row => row.followup.relation))).toEqual(['context'])
  })

  it('只有上下文订阅时不算已订阅、不通过准入，也不会产生投递或唤醒', async () => {
    const issue = await createIssueThread(1)
    const other = await createIssueThread(2)
    const contextTicket = await makeTicket('仅上下文', [other])
    await db.ticketThread.link(contextTicket, issue, at, 'context')
    expect(await db.ticketThread.listTicketIds(issue)).toEqual([])
    expect(await db.ticketThread.listFollowers(issue)).toEqual([])
    expect(await isThreadSubscribedForTrigger(issue, at)).toBe(false)

    const thread = (await db.thread.findById(issue))!
    const row = { id: 102, body: '没有 @ 的普通评论', html_url: `https://github.com/${repository}/issues/1#issuecomment-102`, user: { login: `outsider-${suffix}`, type: 'User' }, created_at: at, updated_at: at }
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, thread, row, 'comment', baseline, 'comment')
    const triggerId = `${issue}:comment:102`
    triggerIds.push(triggerId)
    expect(await triggerMail(contextTicket, triggerId, 'trigger')).toBeUndefined()
    expect(await triggerMail(contextTicket, triggerId, 'notice')).toBeUndefined()
    expect(await db.inbox.findById(`${triggerId}:inbox:main`)).toBeUndefined()
    expect(await db.triggerRoute.find('', triggerId)).toBeUndefined()
  })

  it('仅上下文订阅不能接手或交回触发', async () => {
    const issue = await createIssueThread(1)
    const other = await createIssueThread(2)
    const contextTicket = await makeTicket('仅上下文票', [other])
    await db.ticketThread.link(contextTicket, issue, at, 'context')
    const triggerId = await ingestChat(issue, '仅作上下文的跟进')

    expect(await dispatchChat(issue, triggerId, '仅作上下文的跟进')).toBe(false)
    expect(await triggerRouting.claim(contextTicket, triggerId)).toMatchObject({ claimed: false, reason: 'not_owned', owners: [] })
    await expect(triggerRouting.handback(contextTicket, triggerId, '上下文不能交回')).rejects.toThrow('仅上下文')
    expect(await triggerRouting.owners(triggerId)).toEqual([])
    expect((await view(contextTicket, triggerId, 'manager', 'notice')).view).toMatchObject({
      relation: 'context',
      state: 'context',
      needsAction: false,
    })
  })
})

describe('同话题多票的跟进所有权、读入、交回与释放', () => {
  it('投递未读、已读未处理、接手、释放分别可见，接手释放其他票副本，重复交回幂等', async () => {
    const [threadId] = await setupChat()
    const ticketA = await makeTicket('任务 A', [threadId])
    const ticketB = await makeTicket('任务 B', [threadId])
    const triggerId = await ingestChat(threadId, '请判断归属')
    expect(await dispatchChat(threadId, triggerId, '请判断归属')).toBe(true)

    expect(await triggerRouting.owners(triggerId)).toEqual([ticketA, ticketB])
    const initialA = await view(ticketA, triggerId)
    expect(initialA.view).toMatchObject({ relation: 'source', state: 'delivered', read: false, claimed: false, needsAction: true, owners: [{ ticketId: ticketA, read: false, claimed: false }, { ticketId: ticketB, read: false, claimed: false }] })
    expect(initialA.view.owner).toBeNull()

    await db.inbox.markRead([initialA.row.id], '2026-01-01T00:00:01.000Z')
    const readA = await view(ticketA, triggerId)
    expect(readA.view).toMatchObject({ state: 'read', read: true, claimed: false, needsAction: true, owners: [{ ticketId: ticketA, read: true, claimed: false }, { ticketId: ticketB, read: false, claimed: false }] })
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toBeUndefined()
    expect(await triggerRouting.owners(triggerId)).toEqual([ticketA, ticketB])

    const claimed = await triggerRouting.claim(ticketA, triggerId)
    expect(claimed).toMatchObject({ claimed: true, released: [ticketB], owners: [{ ticketId: ticketA, read: true, claimed: true }] })
    expect(await triggerRouting.claim(ticketA, triggerId)).toMatchObject({ claimed: true, already: true })
    const afterClaimA = await view(ticketA, triggerId)
    expect(afterClaimA.view).toMatchObject({ state: 'claimed', read: true, claimed: true, needsAction: true, owner: { role: 'manager', ticketId: ticketA }, owners: [{ ticketId: ticketA, read: true, claimed: true }] })
    const releasedB = await view(ticketB, triggerId)
    expect(releasedB.row).toMatchObject({ status: 'done', releasedAt: expect.any(String), releaseReason: `claimed_by_other:${ticketA}`, releasedTo: `ticket:${ticketA}` })
    expect(releasedB.view).toMatchObject({ state: 'released', needsAction: false, owner: { role: 'manager', ticketId: ticketA }, ownerRole: 'manager', ownerTicketId: ticketA })

    expect(await triggerRouting.handback(ticketB, triggerId, '已释放的票无需交回')).toMatchObject({ handedBack: false, alreadyReleased: true, queued: false, owners: [ticketA] })
    expect(await db.triggerRoute.handbackOf(triggerId, ticketB)).toBeUndefined()
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toBeUndefined()

    const handbackA = await triggerRouting.handback(ticketA, triggerId, '不属于 A')
    expect(handbackA).toMatchObject({ handedBack: true, queued: true, owners: [] })
    const reassess = await db.inbox.findById(`${triggerId}:inbox:main:reassess`)
    expect(reassess).toMatchObject({ type: 'orchestrator', origin: 'channel', kind: 'trigger', ticketId: null, triggerId, threadId })
    expect(reassess?.message).toContain('不属于 A')
    expect((await view(ticketA, triggerId)).view).toMatchObject({ state: 'handed-back', needsAction: false, owner: { role: 'orchestrator', ticketId: null } })
    expect((await db.triggerRoute.find('', triggerId))?.requeued).toBe(true)

    expect(await triggerRouting.handback(ticketA, triggerId, '再次交回')).toMatchObject({ handedBack: false, alreadyHandedBack: true, queued: false })
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.id === `${triggerId}:inbox:main:reassess`))).toHaveLength(1)
  })

  it('部分票交回不触发重评，最后一张票交回后才生成一次重评候选', async () => {
    const [threadId] = await setupChat()
    const ticketA = await makeTicket('任务 A', [threadId])
    const ticketB = await makeTicket('任务 B', [threadId])
    const triggerId = await ingestChat(threadId, '这条应该归谁')
    await dispatchChat(threadId, triggerId, '这条应该归谁')

    expect(await triggerRouting.handback(ticketA, triggerId, '超出本票范围')).toMatchObject({ handedBack: true, queued: false, owners: [ticketB] })
    expect((await view(ticketA, triggerId)).view.state).toBe('handed-back')
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toBeUndefined()
    expect(await triggerRouting.owners(triggerId)).toEqual([ticketB])

    expect(await triggerRouting.handback(ticketB, triggerId, '应该另建任务')).toMatchObject({ handedBack: true, queued: true, owners: [] })
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.id === `${triggerId}:inbox:main:reassess`))).toHaveLength(1)
    expect(await triggerRouting.handback(ticketB, triggerId, '重复交回')).toMatchObject({ handedBack: false, alreadyHandedBack: true, queued: false })
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.id === `${triggerId}:inbox:main:reassess`))).toHaveLength(1)
  })

  it('任务详情返回跟进归属、已读与是否需要本人处理', async () => {
    const [threadId] = await setupChat()
    const ticketA = await makeTicket('任务 A', [threadId])
    const ticketB = await makeTicket('任务 B', [threadId])
    const triggerId = await ingestChat(threadId, '任务视图消息')
    await dispatchChat(threadId, triggerId, '任务视图消息')
    const mailA = (await triggerMail(ticketA, triggerId))!
    await db.inbox.markRead([mailA.id], '2026-01-01T00:00:01.000Z')
    await triggerRouting.claim(ticketA, triggerId)

    const app = new H3().get('/ticket/:id', ticketDetail)
    const detailA = await (await app.fetch(new Request(`http://localhost/ticket/${ticketA}`))).json() as { followups: { triggerId: string, followup: Record<string, unknown> }[] }
    expect(detailA.followups[0]).toMatchObject({
      triggerId,
      followup: {
        relation: 'source',
        state: 'claimed',
        read: true,
        claimed: true,
        ownerRole: 'manager',
        ownerTicketId: ticketA,
        needsAction: true,
      },
    })
    const detailB = await (await app.fetch(new Request(`http://localhost/ticket/${ticketB}`))).json() as { followups: { triggerId: string, followup: Record<string, unknown> }[] }
    expect(detailB.followups[0]).toMatchObject({
      triggerId,
      followup: {
        state: 'released',
        ownerRole: 'manager',
        ownerTicketId: ticketA,
        needsAction: false,
      },
    })
  })

  it('票结束时未读或已读未处理的 pending 行归还主编排，已接手单独记录，重复结束不重复归还', async () => {
    const [threadId] = await setupChat()
    const unreadTicket = await makeTicket('未读票', [threadId])
    const unreadTrigger = await ingestChat(threadId, '未读消息')
    await dispatchChat(threadId, unreadTrigger, '未读消息')
    await db.ticket.finish(unreadTicket, 'done', '2026-01-01T00:00:02.000Z', '2026-01-01T00:00:02.000Z')
    const returned = await triggerMail(unreadTicket, unreadTrigger)
    expect(returned).toMatchObject({
      type: 'orchestrator',
      status: 'pending',
      triggerId: unreadTrigger,
      ticketId: unreadTicket,
      releasedAt: '2026-01-01T00:00:02.000Z',
      releaseReason: 'ticket_ended:done',
      releasedTo: 'orchestrator',
      readAt: null,
      claimedAt: null,
    })
    expect(await triggerRouting.owners(unreadTrigger)).toEqual([])
    expect((await db.triggerRoute.find('', unreadTrigger))?.requeued).toBe(true)
    expect(await db.inbox.listScoped({ type: 'orchestrator' }).then(rows => rows.some(row => row.id === returned!.id))).toBe(true)
    expect(await triggerRouting.followup(returned!, 'orchestrator')).toMatchObject({ relation: 'source', state: 'returned', read: false, needsAction: true, owner: { role: 'orchestrator', ticketId: null } })
    await db.ticket.finish(unreadTicket, 'done', '2026-01-01T00:00:03.000Z', '2026-01-01T00:00:03.000Z')
    expect(await triggerRouting.reconcileClosed('2026-01-01T00:00:04.000Z')).toBe(0)
    expect(await db.inbox.findById(returned!.id)).toMatchObject({ status: 'pending', releasedAt: '2026-01-01T00:00:02.000Z' })

    const readTicket = await makeTicket('已读票', [threadId])
    const readTrigger = await ingestChat(threadId, '已读未答')
    await dispatchChat(threadId, readTrigger, '已读未答')
    const readMail = (await triggerMail(readTicket, readTrigger))!
    await db.inbox.markRead([readMail.id], '2026-01-01T00:00:04.000Z')
    await db.ticket.finish(readTicket, 'done', '2026-01-01T00:00:05.000Z', '2026-01-01T00:00:05.000Z')
    const readReturned = await triggerMail(readTicket, readTrigger)
    expect(readReturned).toMatchObject({ type: 'orchestrator', status: 'pending', releasedAt: '2026-01-01T00:00:05.000Z', releaseReason: 'ticket_ended:done', releasedTo: 'orchestrator', readAt: '2026-01-01T00:00:04.000Z' })
    expect(await triggerRouting.followup(readReturned!, 'orchestrator')).toMatchObject({ state: 'returned', read: true, claimed: false, needsAction: true })

    const claimedTicket = await makeTicket('已接手票', [threadId])
    const claimedTrigger = await ingestChat(threadId, '接手后结束')
    await dispatchChat(threadId, claimedTrigger, '接手后结束')
    await triggerRouting.claim(claimedTicket, claimedTrigger)
    await db.ticket.finish(claimedTicket, 'done', '2026-01-01T00:00:06.000Z', '2026-01-01T00:00:06.000Z')
    const claimedRow = await triggerMail(claimedTicket, claimedTrigger)
    expect(claimedRow).toMatchObject({ type: 'manager', status: 'done', claimedAt: expect.any(String), releasedAt: '2026-01-01T00:00:06.000Z', releaseReason: 'ticket_ended:done', releasedTo: null })
    expect(await db.triggerRoute.find('', claimedTrigger).then(state => state?.requeued)).toBeFalsy()
    expect(await triggerRouting.followup(claimedRow!, 'manager')).toMatchObject({ state: 'released', claimed: true, needsAction: false })

    const cancelledTicket = await makeTicket('取消票', [threadId])
    const cancelledTrigger = await ingestChat(threadId, '取消后归还')
    await dispatchChat(threadId, cancelledTrigger, '取消后归还')
    await triggerRouting.claim(cancelledTicket, cancelledTrigger)
    await db.ticket.finish(cancelledTicket, 'cancelled', '2026-01-01T00:00:07.000Z', '2026-01-01T00:00:07.000Z')
    const cancelledRow = await triggerMail(cancelledTicket, cancelledTrigger)
    expect(cancelledRow).toMatchObject({ type: 'orchestrator', status: 'pending', claimedAt: expect.any(String), releaseReason: 'ticket_ended:cancelled', releasedTo: 'orchestrator' })
    expect(await triggerRouting.followup(cancelledRow!, 'orchestrator')).toMatchObject({ state: 'returned', claimed: true, needsAction: true })
  })

  it('多票中一张票结束只释放该票副本，最后一张票交回才生成一次重评', async () => {
    const [threadId] = await setupChat()
    const ticketA = await makeTicket('任务 A', [threadId])
    const ticketB = await makeTicket('任务 B', [threadId])
    const triggerId = await ingestChat(threadId, '共同消息')
    await dispatchChat(threadId, triggerId, '共同消息')

    await db.ticket.finish(ticketA, 'done', '2026-01-01T00:00:02.000Z', '2026-01-01T00:00:02.000Z')
    const releasedA = await triggerMail(ticketA, triggerId)
    expect(releasedA).toMatchObject({ status: 'done', releasedAt: '2026-01-01T00:00:02.000Z', releaseReason: 'ticket_ended:done', releasedTo: ticketB })
    expect(await triggerRouting.owners(triggerId)).toEqual([ticketB])
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toBeUndefined()

    expect(await triggerRouting.handback(ticketB, triggerId, '也不属于 B')).toMatchObject({ handedBack: true, queued: true, owners: [] })
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.id === `${triggerId}:inbox:main:reassess`))).toHaveLength(1)
  })

  it('重启对账会释放已结束票遗留的 pending 行，且重放消息不重复投递或重评', async () => {
    const [threadId] = await setupChat()
    const ticketId = await makeTicket('遗留票', [threadId])
    const triggerId = await ingestChat(threadId, '重启前的消息')
    await dispatchChat(threadId, triggerId, '重启前的消息')
    const mail = (await triggerMail(ticketId, triggerId))!
    await db.updateTable('ticket').set({ status: 'done', endedAt: '2026-01-01T00:00:08.000Z', updatedAt: '2026-01-01T00:00:08.000Z' }).where('id', '=', ticketId).execute()

    expect(await triggerRouting.reconcileClosed('2026-01-01T00:00:09.000Z')).toBe(1)
    const released = await triggerMail(ticketId, triggerId)
    expect(released).toMatchObject({ id: mail.id, type: 'orchestrator', status: 'pending', releasedAt: '2026-01-01T00:00:09.000Z', releaseReason: 'ticket_ended:done', releasedTo: 'orchestrator' })
    expect(await triggerRouting.reconcileClosed('2026-01-01T00:00:10.000Z')).toBe(0)
    expect(await triggerRouting.owners(triggerId)).toEqual([])
    expect(await triggerRouting.dispatchToSubscribedTickets(triggerId, (await db.thread.findById(threadId))!, '群', '重启前的消息')).toBe(true)
    expect((await db.inbox.listRecent(1000)).filter(row => row.triggerId === triggerId)).toHaveLength(1)
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toBeUndefined()
  })
})

describe('迁移回填与旧数据归位', () => {
  it('回填来源/跟进关系、迁移旧路由 JSON 并在同一迁移里保留 setting 表', async () => {
    const native = new DatabaseSync(':memory:')
    const keys = Object.keys(migrations).sort()
    const followup = '20261217090000_followup_ownership_release'
    const triggerThread = '20261217100000_trigger_thread_links'
    for (const key of keys.filter(name => name < followup))
      native.exec(migrations[key]!)
    native.exec(`
      INSERT INTO "channel" ("id","name","enabled","createdAt") VALUES ('github','GitHub',1,'2026-01-01T00:00:00.000Z');
      INSERT INTO "project" ("id","name","workspaceId","directory","createdAt","updatedAt") VALUES ('p1','p1','w1','/repo/p1','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z');
      INSERT INTO "thread" ("id","channelId","projectId","refId","kind","title","url","createdAt","updatedAt","triage","triagedAt") VALUES
        ('github:o/r:1','github','p1','o/r:1','issue','一','https://github.com/o/r/issues/1','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z','claimed','2026-01-01T00:00:00.000Z'),
        ('github:o/r:2','github','p1','o/r:2','issue','二','https://github.com/o/r/issues/2','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z','claimed','2026-01-01T00:00:00.000Z');
      INSERT INTO "ticket" ("id","projectId","channelId","title","status","createdAt","updatedAt") VALUES
        ('T-001','p1','github','一','queued','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'),
        ('T-002','p1','github','二','queued','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z');
      INSERT INTO "ticket_thread" ("ticketId","threadId","createdAt") VALUES
        ('T-001','github:o/r:1','2026-01-01T00:00:00.000Z'),
        ('T-001','github:o/r:2','2026-01-01T00:00:01.000Z'),
        ('T-002','github:o/r:2','2026-01-01T00:00:00.000Z');
      INSERT INTO "trigger" ("id","channelId","threadId","kind","human","mentioned","text","at") VALUES
        ('tr1','github','github:o/r:2','comment',1,1,'legacy','2026-01-01T00:00:00.000Z'),
        ('tr2','github','github:o/r:1','comment',1,1,'legacy2','2026-01-01T00:00:00.000Z');
      INSERT INTO "inbox" ("id","seq","type","origin","status","kind","message","createdAt","triggerId","threadId","ticketId") VALUES
        ('legacy-mail',1,'project','channel','pending','trigger','old message','2026-01-01T00:00:00.000Z','tr2','github:o/r:1','T-002');
      INSERT INTO "source_state" ("channelId","name","value","updatedAt") VALUES
        ('github','routing:tr1','{"fanout":["T-001","T-002"],"handbacks":[{"ticketId":"T-001","reason":"not mine","at":"2026-01-01T00:00:00.000Z"}],"requeued":false,"at":"2026-01-01T00:00:00.000Z"}','2026-01-01T00:00:00.000Z');
    `)
    native.exec(migrations[followup]!)
    const relations = native.prepare('SELECT "ticketId","threadId","relation" FROM "ticket_thread" ORDER BY "ticketId","threadId"').all()
    expect(relations).toEqual([
      { ticketId: 'T-001', threadId: 'github:o/r:1', relation: 'source' },
      { ticketId: 'T-001', threadId: 'github:o/r:2', relation: 'followed' },
      { ticketId: 'T-002', threadId: 'github:o/r:2', relation: 'source' },
    ])
    expect(native.prepare('SELECT "triggerId","requeuedAt" FROM "trigger_route" ORDER BY "triggerId"').all()).toEqual([
      { triggerId: 'tr1', requeuedAt: null },
      { triggerId: 'tr2', requeuedAt: null },
    ])
    expect(native.prepare('SELECT "triggerId","ticketId","relation" FROM "trigger_fanout" ORDER BY "triggerId","ticketId"').all()).toEqual([
      { triggerId: 'tr1', ticketId: 'T-001', relation: 'followed' },
      { triggerId: 'tr1', ticketId: 'T-002', relation: 'source' },
      { triggerId: 'tr2', ticketId: 'T-002', relation: 'followed' },
    ])
    expect(native.prepare('SELECT "triggerId","ticketId","reason" FROM "trigger_handback"').all()).toEqual([{ triggerId: 'tr1', ticketId: 'T-001', reason: 'not mine' }])
    expect(native.prepare('SELECT count(*) AS count FROM "source_state" WHERE "name" LIKE \'routing:%\'').get()).toEqual({ count: 0 })
    expect(native.prepare('SELECT count(*) AS count FROM "setting"').get()).toEqual({ count: 0 })
    native.exec(migrations[triggerThread]!)
    expect(native.prepare('SELECT "triggerId","threadId","relation" FROM "trigger_thread" ORDER BY "triggerId"').all()).toEqual([
      { triggerId: 'tr1', threadId: 'github:o/r:2', relation: 'primary' },
      { triggerId: 'tr2', threadId: 'github:o/r:1', relation: 'primary' },
    ])
    expect(native.prepare('SELECT count(*) AS count FROM "setting"').get()).toEqual({ count: 0 })
    native.close()
  })
})
