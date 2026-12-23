import type { TicketCounts } from '@/database/models/ticket'
import { defineHandler, getQuery } from 'h3'
import { db } from '@/database'

export interface TicketStatusCounts extends TicketCounts {
  queued: number
  running: number
  ready: number
  done: number
  cancelled: number
}

export default defineHandler(async (event): Promise<TicketStatusCounts> => {
  const query = getQuery<{ query?: string, channel?: string, projectId?: string, mainAgentId?: string, hasPrOnly?: string }>(event)
  return db.ticket.countByStatus({
    query: query.query || undefined,
    channel: query.channel || undefined,
    projectId: query.projectId || undefined,
    mainAgentId: query.mainAgentId || undefined,
    hasPrOnly: query.hasPrOnly === 'true',
  })
})
