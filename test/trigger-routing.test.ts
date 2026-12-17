import type { ThreadRow, TicketRow } from '@/channel/_shared/types'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import { triggerRouting } from '@/service/trigger-routing'

const at = '2026-01-01T00:00:00.000Z'
const channelId = 'ds-bot'
let suffix: string
let projectId: string
let threadId: string
let thread: ThreadRow
let ticketA: TicketRow
let ticketB: TicketRow
let triggerIds: string[]

beforeEach(async () => {
  suffix = randomUUID().slice(0, 8)
  projectId = `routing-project-${suffix}`
  threadId = `ds-bot:group:routing-${suffix}`
  triggerIds = []
  await db.insertInto('channel').values({ id: channelId, name: 'DS Bot', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: `routing-ws-${suffix}`, directory: `/routing/${suffix}`, remoteUrl: `https://github.com/org/${suffix}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  thread = await db.thread.record({ id: threadId, channelId, projectId, refId: `group:routing-${suffix}`, kind: 'chat', title: `路由群 ${suffix}`, url: `thread/${threadId}`, createdAt: at, updatedAt: at, triage: 'claimed', triagedAt: at })
  ticketA = await db.ticket.createWithThreads(projectId, '任务 A', [threadId])
  ticketB = await db.ticket.createWithThreads(projectId, '任务 B', [threadId])
})

afterEach(async () => {
  for (const triggerId of triggerIds)
    await db.deleteFrom('source_state').where('channelId', '=', channelId).where('name', '=', `routing:${triggerId}`).execute()
  await db.deleteFrom('inbox').where('threadId', '=', threadId).execute()
  await db.deleteFrom('trigger').where('id', 'in', triggerIds.length ? triggerIds : ['__none__']).execute()
  await db.deleteFrom('ticket_thread').where('threadId', '=', threadId).execute()
  await db.deleteFrom('ticket').where('projectId', '=', projectId).execute()
  await db.deleteFrom('thread').where('id', '=', threadId).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
})

async function ingest(text: string) {
  const triggerId = `${threadId}:msg:${randomUUID()}`
  triggerIds.push(triggerId)
  return db.trigger.ingest({ id: triggerId, channelId, threadId, kind: 'comment', actorName: 'hairy', human: 1, mentioned: 1, text, url: `thread/${threadId}`, at: new Date().toISOString(), ref: randomUUID() })
}

async function dispatch(triggerId: string, text: string): Promise<void> {
  const tickets = (await Promise.all([ticketA.id, ticketB.id].map(id => db.ticket.findById(id))))
    .filter((ticket): ticket is TicketRow => ticket !== undefined)
  expect(await triggerRouting.dispatchToSubscribedTickets(triggerId, thread, tickets, thread.title, text)).toBe(true)
}

describe('同话题多票的订阅归属', () => {
  it('同一话题的多张活票各自收到独立邮件，重复入队按触发与票据去重', async () => {
    const trigger = await ingest('请并行处理这两个问题')
    await dispatch(trigger.id, trigger.text)

    const mailA = await db.inbox.findById(`${trigger.id}:inbox:${projectId}:ticket:${ticketA.id}`)
    const mailB = await db.inbox.findById(`${trigger.id}:inbox:${projectId}:ticket:${ticketB.id}`)
    expect(mailA).toMatchObject({ type: 'manager', projectId, ticketId: ticketA.id, triggerId: trigger.id, origin: 'channel', kind: 'trigger', status: 'pending' })
    expect(mailB).toMatchObject({ type: 'manager', projectId, ticketId: ticketB.id, triggerId: trigger.id, origin: 'channel', kind: 'trigger', status: 'pending' })
    expect(mailA?.id).not.toBe(mailB?.id)
    expect(await db.inbox.findById(`${trigger.id}:inbox:main`)).toBeUndefined()
    expect(await db.triggerRoute.find(channelId, trigger.id)).toMatchObject({ fanout: [ticketA.id, ticketB.id], at: expect.any(String) })

    const duplicate = await db.inbox.enqueue({ id: `${trigger.id}:inbox:${projectId}`, type: 'manager', projectId, origin: 'channel', kind: 'trigger', ticketId: ticketA.id, triggerId: trigger.id, threadId, message: trigger.text })
    expect(duplicate.id).toBe(mailA?.id)
    expect((await db.inbox.listByTicket(ticketA.id)).filter(row => row.triggerId === trigger.id)).toHaveLength(1)
  })

  it('只有相关票全部交回后才生成一次主编排重评候选', async () => {
    const trigger = await ingest('这条请求应该归另一张票')
    await dispatch(trigger.id, trigger.text)

    const first = await triggerRouting.handback(ticketA.id, trigger.id, '超出本票范围', { role: 'manager' })
    expect(first).toMatchObject({ handedBack: true, queued: false, owners: [ticketB.id] })
    expect((await db.inbox.findById(`${trigger.id}:inbox:${projectId}:ticket:${ticketA.id}`))?.status).toBe('done')
    expect(await db.inbox.findById(`${trigger.id}:inbox:main:reassess`)).toBeUndefined()

    const second = await triggerRouting.handback(ticketB.id, trigger.id, '应该交给主编排另建任务', { role: 'manager' })
    expect(second).toMatchObject({ handedBack: true, queued: true, owners: [] })
    const reassessment = await db.inbox.findById(`${trigger.id}:inbox:main:reassess`)
    expect(reassessment).toMatchObject({ type: 'orchestrator', origin: 'channel', kind: 'trigger', ticketId: null, triggerId: trigger.id, threadId })
    expect(reassessment?.message).toContain('应该交给主编排另建任务')
    expect(await db.triggerRoute.find(channelId, trigger.id)).toMatchObject({ requeued: true })

    const repeated = await triggerRouting.handback(ticketB.id, trigger.id, '重复交回', { role: 'manager' })
    expect(repeated).toMatchObject({ handedBack: false, alreadyHandedBack: true, queued: false })
    const reassessments = await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.triggerId === trigger.id && row.type === 'orchestrator'))
    expect(reassessments).toHaveLength(1)
  })

  it('交回后可以重新挂到已有票，目标票重新收到待判断邮件', async () => {
    const trigger = await ingest('重新路由给任务 A')
    await dispatch(trigger.id, trigger.text)
    await triggerRouting.handback(ticketA.id, trigger.id, '先按无关处理')
    await triggerRouting.handback(ticketB.id, trigger.id, '也不属于任务 B')
    expect((await db.triggerRoute.find(channelId, trigger.id))?.requeued).toBe(true)

    const attached = await triggerRouting.attach(ticketA.id, trigger.id, '交回复评后明确指向任务 A')
    expect(attached).toMatchObject({ ticketId: ticketA.id, triggerId: trigger.id, reopened: true })
    expect((await db.inbox.findById(`${trigger.id}:inbox:${projectId}:ticket:${ticketA.id}`))).toMatchObject({ status: 'pending', readAt: null, doneAt: null })
    expect((await db.inbox.findById(`${trigger.id}:inbox:${projectId}:ticket:${ticketA.id}`))?.message).toContain('交回复评后明确指向任务 A')
    expect(await db.triggerRoute.find(channelId, trigger.id)).toMatchObject({ requeued: false })
    expect(await triggerRouting.owners(trigger.id)).toEqual([ticketA.id])
  })
})
