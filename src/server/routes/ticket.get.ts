import type { TicketListItem, TicketStatusFilter } from '@/database/models/ticket'
import { defineHandler, getQuery } from 'h3'
import { db } from '@/database'

export default defineHandler(async (event): Promise<{ data: TicketListItem[], total: number, page: number, pageSize: number }> => {
  const query = getQuery<{ page?: string, pageSize?: string, query?: string, channel?: string, projectId?: string, status?: string, hasPrOnly?: string }>(event)
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 8))
  const result = await db.ticket.findManyPage(page, pageSize, {
    query: query.query || undefined,
    channel: query.channel || undefined,
    projectId: query.projectId || undefined,
    status: query.status as TicketStatusFilter | undefined,
    hasPrOnly: query.hasPrOnly === 'true',
  })
  return { ...result, page, pageSize }
})
