import type { InboxRow } from '@/database/inbox-roles'
import type { ChatApprovalSummary } from '@/types/chat'
import { defineHandler } from 'h3'
import { lookupTicketApproval } from '@/channel/chat'
import { db } from '@/database'

export interface PendingInboxItem extends InboxRow {
  approval?: ChatApprovalSummary
}

export default defineHandler(async (): Promise<PendingInboxItem[]> => {
  const [pending, openTickets] = await Promise.all([db.inbox.listPending('user'), db.ticket.listOpen()])
  const visible = pending.filter(message => !message.ticketId || openTickets.some(ticket => ticket.id === message.ticketId))
  return Promise.all(visible.map(async (message): Promise<PendingInboxItem> => {
    if (message.kind !== 'ask')
      return message
    const approval = await lookupTicketApproval(message.id)
    return approval ? { ...message, approval } : message
  }))
})
