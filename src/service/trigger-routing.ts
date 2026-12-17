import type { Selectable } from 'kysely'
import type { ThreadRow, TicketRow } from '@/channel/_shared/types'
import type { DB } from '@/database/types'
import type { TriggerTarget } from '@/service/courier.types'
import { db } from '@/database'
import { defineService } from '@/utils/service'

const CLOSED_STATUS: readonly TicketRow['status'][] = ['done', 'completed', 'cancelled']

export function isLiveTicket(ticket: Pick<TicketRow, 'status'>): boolean {
  return !CLOSED_STATUS.includes(ticket.status)
}

export function ticketTarget(ticket: Pick<TicketRow, 'id' | 'projectId'>): TriggerTarget {
  return { key: `${ticket.projectId}:ticket:${ticket.id}`, type: 'manager', projectId: ticket.projectId, ticketId: ticket.id }
}

async function ownersOf(trigger: Selectable<DB['trigger']>): Promise<string[]> {
  if (!trigger.human)
    return []
  const state = await db.triggerRoute.find(trigger.channelId, trigger.id)
  if (!state || state.requeued)
    return []
  const returned = new Set(state.handbacks?.map(item => item.ticketId))
  const owners: string[] = []
  for (const ticketId of state.fanout) {
    if (returned.has(ticketId))
      continue
    const ticket = await db.ticket.findById(ticketId)
    if (ticket && isLiveTicket(ticket))
      owners.push(ticketId)
  }
  return owners
}

async function queueReassessment(trigger: Selectable<DB['trigger']>): Promise<boolean> {
  const state = await db.triggerRoute.find(trigger.channelId, trigger.id)
  if (!state || state.requeued)
    return false
  const thread = await db.thread.findById(trigger.threadId)
  const reasons = (state.handbacks ?? []).map(item => `${item.ticketId}：${item.reason}`).join('\n')
  await db.inbox.enqueue({
    id: `${trigger.id}:inbox:main:reassess`,
    type: 'orchestrator',
    origin: 'channel',
    kind: 'trigger',
    message: `相关工单都已交回这条消息，请重新评估归属：\n${reasons}\n\n原消息：\n${trigger.text}`,
    title: thread?.title ?? null,
    projectId: thread?.projectId ?? null,
    ticketId: null,
    triggerId: trigger.id,
    threadId: trigger.threadId,
  })
  await db.triggerRoute.markRequeued(trigger.channelId, trigger.id, new Date().toISOString())
  return true
}

export const triggerRouting = defineService({
  ticketTarget,
  isLiveTicket,
  async state(triggerId: string) {
    const trigger = await db.trigger.findById(triggerId)
    return trigger ? { trigger, state: await db.triggerRoute.find(trigger.channelId, trigger.id) } : undefined
  },
  async recordFanout(triggerId: string, ticketIds: string[]) {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger)
      return undefined
    return db.triggerRoute.ensureFanout(trigger.channelId, trigger.id, ticketIds, new Date().toISOString())
  },
  async owners(triggerId: string): Promise<string[]> {
    const trigger = await db.trigger.findById(triggerId)
    return trigger ? ownersOf(trigger) : []
  },
  async dispatchToSubscribedTickets(triggerId: string, thread: ThreadRow, tickets: TicketRow[], title: string, message: string): Promise<boolean> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger || !trigger.human)
      return false
    const live = tickets.filter(ticket => isLiveTicket(ticket))
    if (!live.length)
      return false
    const state = await db.triggerRoute.find(trigger.channelId, trigger.id)
    if (state?.requeued)
      return true
    let allowed = live
    if (state) {
      const returned = new Set(state.handbacks?.map(item => item.ticketId))
      allowed = live.filter(ticket => state.fanout.includes(ticket.id) && !returned.has(ticket.id))
    }
    else {
      await db.triggerRoute.ensureFanout(trigger.channelId, trigger.id, live.map(ticket => ticket.id), new Date().toISOString())
    }
    for (const ticket of allowed) {
      const target = ticketTarget(ticket)
      await db.inbox.enqueue({
        id: `${trigger.id}:inbox:${target.key}`,
        type: 'manager',
        origin: 'channel',
        kind: 'trigger',
        message,
        title,
        projectId: ticket.projectId,
        ticketId: ticket.id,
        triggerId: trigger.id,
        threadId: thread.id,
      })
    }
    return true
  },
  async handback(ticketId: string, triggerId: string, reason: string, actor?: { role: 'manager' | 'worker' }) {
    const trimmed = reason.trim()
    if (!trimmed)
      throw new Error('交回触发必须说明原因')
    const [ticket, trigger] = await Promise.all([db.ticket.findById(ticketId), db.trigger.findById(triggerId)])
    if (!ticket || !trigger)
      throw new Error('工单或触发不存在')
    if (!trigger.human)
      throw new Error('只有人的消息需要判断归属，机器人消息只作上下文')
    if (ticket.status === 'cancelled')
      throw new Error('已取消的工单不再判断触发归属')
    const mails = (await db.inbox.listByTicket(ticketId)).filter(row => row.triggerId === triggerId && row.kind === 'trigger')
    let state = await db.triggerRoute.find(trigger.channelId, trigger.id)
    if (!state) {
      if (!mails.length)
        throw new Error('该触发未投递给此工单')
      state = await db.triggerRoute.ensureFanout(trigger.channelId, trigger.id, [ticketId], new Date().toISOString())
    }
    if (!state.fanout.includes(ticketId) && !mails.length)
      throw new Error('该触发未投递给此工单')
    const now = new Date().toISOString()
    const result = await db.triggerRoute.handback(trigger.channelId, trigger.id, ticketId, trimmed, now)
    if (!result.added) {
      return { handedBack: false, alreadyHandedBack: true, queued: false, owners: await ownersOf(trigger) }
    }
    for (const mail of mails) {
      if (mail.status === 'pending')
        await db.inbox.markDone(mail.id, now)
    }
    if (actor?.role === 'worker') {
      await db.inbox.enqueue({
        id: `supermesh:handback:${trigger.id}:${ticketId}`,
        type: 'manager',
        projectId: ticket.projectId,
        origin: 'worker',
        kind: 'notice',
        ticketId,
        threadId: trigger.threadId,
        triggerId: trigger.id,
        title: '触发已交回',
        message: `${ticketId} 已交回触发 ${trigger.id}：${trimmed}。这条通知只做收尾，不需要据此派工或回复。`,
      })
    }
    const owners = await ownersOf(trigger)
    if (owners.length)
      return { handedBack: true, queued: false, owners }
    return { handedBack: true, queued: await queueReassessment(trigger), owners: [] }
  },
  async attach(ticketId: string, triggerId: string, note?: string) {
    const [ticket, trigger] = await Promise.all([db.ticket.findById(ticketId), db.trigger.findById(triggerId)])
    if (!ticket || !trigger)
      throw new Error('工单或触发不存在')
    if (ticket.status === 'cancelled')
      throw new Error('已取消的工单不能再接收触发')
    const now = new Date().toISOString()
    const state = await db.triggerRoute.reattach(trigger.channelId, trigger.id, ticket.id, now)
    const thread = await db.thread.findById(trigger.threadId)
    const message = note?.trim() ? `${note.trim()}\n\n${trigger.text}` : trigger.text
    const reopened = await db.inbox.reopenTrigger(trigger.id, ticket.id, message, thread?.title ?? null)
    if (!reopened) {
      const target = ticketTarget(ticket)
      await db.inbox.enqueue({
        id: `${trigger.id}:inbox:${target.key}`,
        type: 'manager',
        origin: 'channel',
        kind: 'trigger',
        message,
        title: thread?.title ?? null,
        projectId: ticket.projectId,
        ticketId: ticket.id,
        triggerId: trigger.id,
        threadId: trigger.threadId,
      })
    }
    return { ticketId: ticket.id, triggerId: trigger.id, fanout: state.fanout, reopened: Boolean(reopened) }
  },
})
