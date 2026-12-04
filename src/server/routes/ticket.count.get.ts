import type { TicketCounts } from '@/database/models/ticket'
import { defineHandler, getQuery } from 'h3'
import { db } from '@/database'

export default defineHandler(async (event): Promise<TicketCounts> => {
  const query = getQuery<{ query?: string, channel?: string, projectId?: string, hasPrOnly?: string }>(event)
  return db.ticket.countFiltered({
    query: query.query || undefined,
    channel: query.channel || undefined,
    projectId: query.projectId || undefined,
    hasPrOnly: query.hasPrOnly === 'true',
  })
})
