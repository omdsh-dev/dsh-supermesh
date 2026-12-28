import { db } from '@/database'
import { defineService } from '@/utils/service'

export const subscription = defineService({
  async unsubscribeTicket(ticketId: string, threadId: string) {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    const thread = await db.thread.findById(threadId)
    if (!thread)
      throw new Error('thread_not_found')
    const relation = await db.ticketThread.findRelation(ticketId, threadId)
    if (!relation)
      return { ticketId, threadId, relation: null, removed: false, already: true, closedDeliveries: 0 }
    await db.ticketThread.unlink(ticketId, threadId)
    const closedDeliveries = await db.inbox.closePendingForSubscription(ticketId, threadId, 'subscription_removed_by_user', new Date().toISOString())
    return { ticketId, threadId, relation, removed: true, already: false, closedDeliveries }
  },
  async unsubscribeThread(threadId: string) {
    const thread = await db.thread.findById(threadId)
    if (!thread)
      throw new Error('thread_not_found')
    const links = await db.ticketThread.listByThread(threadId)
    const at = new Date().toISOString()
    let closedDeliveries = 0
    for (const link of links) {
      await db.ticketThread.unlink(link.ticketId, threadId)
      closedDeliveries += await db.inbox.closePendingForSubscription(link.ticketId, threadId, 'subscription_removed_by_user', at)
    }
    return {
      threadId,
      ticketIds: links.map(link => link.ticketId),
      removed: links.length,
      already: links.length === 0,
      closedDeliveries,
    }
  },
})
