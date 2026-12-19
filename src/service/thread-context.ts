import type { ThreadRow, TriggerRow } from '@/channel/_shared/types'
import { db } from '@/database'
import { defineService } from '@/utils/service'

export interface ThreadContextActor {
  role: string
  projectId?: string
}

function canEdit(actor: ThreadContextActor): boolean {
  return actor.role === 'orchestrator' || actor.role === 'manager'
}

async function requireTicketAccess(actor: ThreadContextActor, ticketId: string) {
  if (!canEdit(actor))
    throw new Error('仅主编排或项目编排可调整关联上下文')
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket)
    throw new Error('工单不存在')
  if (actor.role === 'manager' && ticket.projectId !== actor.projectId)
    throw new Error('工单不属于当前项目')
  return ticket
}

async function requireTriggerAccess(actor: ThreadContextActor, triggerId: string): Promise<TriggerRow> {
  if (!canEdit(actor))
    throw new Error('仅主编排或项目编排可调整关联上下文')
  const trigger = await db.trigger.findById(triggerId)
  if (!trigger)
    throw new Error('触发不存在')
  if (actor.role === 'manager') {
    const primary = await db.thread.findById(trigger.threadId)
    const subscribed = await db.ticketThread.listByThread(trigger.threadId)
    let owned = primary?.projectId === actor.projectId
    if (!owned) {
      for (const link of subscribed) {
        if (link.relation === 'context')
          continue
        const ticket = await db.ticket.findById(link.ticketId)
        if (ticket?.projectId === actor.projectId) {
          owned = true
          break
        }
      }
    }
    if (!owned)
      throw new Error('触发不属于当前项目')
  }
  return trigger
}

async function threadOf(threadId: string): Promise<ThreadRow> {
  const thread = await db.thread.findById(threadId)
  if (!thread)
    throw new Error('话题不存在')
  return thread
}

export const threadContext = defineService({
  async listTriggerContexts(triggerId: string) {
    const [trigger, contexts] = await Promise.all([db.trigger.findById(triggerId), db.triggerThread.listContextThreads(triggerId)])
    if (!trigger)
      return undefined
    return { trigger, contexts }
  },
  async listTicketContexts(ticketId: string) {
    const [ticket, links] = await Promise.all([db.ticket.findById(ticketId), db.ticketThread.listContextByTicket(ticketId)])
    if (!ticket)
      return undefined
    const threads = await Promise.all(links.map(async (link) => {
      const thread = await db.thread.findById(link.threadId)
      return thread ? { ticketId: link.ticketId, threadId: link.threadId, createdAt: link.createdAt, thread } : undefined
    }))
    return { ticket, contexts: threads.filter((item): item is NonNullable<typeof item> => item !== undefined) }
  },
  async linkTrigger(actor: ThreadContextActor, triggerId: string, threadId: string) {
    const trigger = await requireTriggerAccess(actor, triggerId)
    await threadOf(threadId)
    if (threadId === trigger.threadId)
      return { target: 'trigger' as const, triggerId, threadId, relation: 'primary' as const, linked: false, existing: true }
    const existing = await db.triggerThread.find(triggerId, threadId)
    if (existing)
      return { target: 'trigger' as const, triggerId, threadId, relation: existing.relation, linked: false, existing: true }
    const createdAt = new Date().toISOString()
    const linked = await db.triggerThread.addContext(triggerId, threadId, 'correlation', createdAt)
    if (!linked) {
      const raced = await db.triggerThread.find(triggerId, threadId)
      return { target: 'trigger' as const, triggerId, threadId, relation: raced?.relation ?? 'correlation' as const, linked: false, existing: true }
    }
    return { target: 'trigger' as const, triggerId, threadId, relation: 'correlation' as const, linked: true, existing: false }
  },
  async unlinkTrigger(actor: ThreadContextActor, triggerId: string, threadId: string) {
    await requireTriggerAccess(actor, triggerId)
    const existing = await db.triggerThread.find(triggerId, threadId)
    if (existing?.relation === 'primary')
      throw new Error('不能解除触发来源话题')
    if (!existing)
      return { target: 'trigger' as const, triggerId, threadId, unlinked: false, existing: false }
    const unlinked = await db.triggerThread.removeContext(triggerId, threadId)
    return { target: 'trigger' as const, triggerId, threadId, unlinked, existing: !unlinked }
  },
  async linkTicket(actor: ThreadContextActor, ticketId: string, threadId: string) {
    await requireTicketAccess(actor, ticketId)
    await threadOf(threadId)
    const existing = await db.ticketThread.findRelation(ticketId, threadId)
    if (existing)
      return { target: 'ticket' as const, ticketId, threadId, relation: existing, linked: false, existing: true }
    const linked = await db.ticketThread.link(ticketId, threadId, new Date().toISOString(), 'context')
    if (!linked) {
      const raced = await db.ticketThread.findRelation(ticketId, threadId)
      return { target: 'ticket' as const, ticketId, threadId, relation: raced ?? ('context' as const), linked: false, existing: true }
    }
    return { target: 'ticket' as const, ticketId, threadId, relation: 'context' as const, linked: true, existing: false }
  },
  async unlinkTicket(actor: ThreadContextActor, ticketId: string, threadId: string) {
    await requireTicketAccess(actor, ticketId)
    const existing = await db.ticketThread.findRelation(ticketId, threadId)
    if (existing !== 'context')
      return { target: 'ticket' as const, ticketId, threadId, unlinked: false, existing: false }
    await db.ticketThread.unlink(ticketId, threadId)
    return { target: 'ticket' as const, ticketId, threadId, unlinked: true, existing: false }
  },
})
