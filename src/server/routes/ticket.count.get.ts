import type { TicketCounts, TicketListFilters } from '@/database/models/ticket'
import { defineHandler, getQuery } from 'h3'
import { sql } from 'kysely'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'

export interface TicketStatusCounts extends TicketCounts {
  queued: number
  running: number
  ready: number
  done: number
  cancelled: number
}

export default defineHandler(async (event): Promise<TicketStatusCounts> => {
  const query = getQuery<{ query?: string, channel?: string, projectId?: string, mainAgentId?: string, hasPrOnly?: string }>(event)
  const filters: TicketListFilters = {
    query: query.query || undefined,
    channel: query.channel || undefined,
    projectId: query.projectId || undefined,
    mainAgentId: query.mainAgentId || undefined,
    hasPrOnly: query.hasPrOnly === 'true',
  }

  let statusQuery = db.selectFrom('ticket').select(['ticket.status'])
  if (filters.channel && filters.channel !== 'all')
    statusQuery = statusQuery.where('ticket.channelId', '=', filters.channel)
  if (filters.projectId && filters.projectId !== 'all')
    statusQuery = statusQuery.where('ticket.projectId', '=', filters.projectId)
  if (filters.mainAgentId && filters.mainAgentId !== 'all') {
    if (filters.mainAgentId === DEFAULT_MAIN_AGENT_ID)
      statusQuery = statusQuery.where(eb => eb.or([eb('ticket.mainAgentId', 'is', null), eb('ticket.mainAgentId', '=', DEFAULT_MAIN_AGENT_ID)]))
    else
      statusQuery = statusQuery.where('ticket.mainAgentId', '=', filters.mainAgentId)
  }
  if (filters.hasPrOnly) {
    statusQuery = statusQuery.where(eb => eb.exists(
      eb.selectFrom('ticket_repository')
        .select('ticket_repository.repositoryId')
        .whereRef('ticket_repository.ticketId', '=', 'ticket.id')
        .where('ticket_repository.prUrl', 'is not', null)
        .where('ticket_repository.prUrl', '!=', ''),
    ))
  }
  const search = (filters.query ?? '').trim().toLowerCase()
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
    statusQuery = statusQuery.where(eb => eb.or([
      sql<boolean>`lower("ticket"."id") like ${pattern} escape '\\'`,
      sql<boolean>`lower("ticket"."title") like ${pattern} escape '\\'`,
      sql<boolean>`lower(coalesce("ticket"."description", '')) like ${pattern} escape '\\'`,
      eb.exists(
        eb.selectFrom('ticket_repository')
          .select('ticket_repository.repositoryId')
          .whereRef('ticket_repository.ticketId', '=', 'ticket.id')
          .where(sql<boolean>`lower(coalesce("ticket_repository"."prUrl", '')) like ${pattern} escape '\\'`),
      ),
      eb.exists(
        eb.selectFrom('project')
          .select('project.id')
          .whereRef('project.id', '=', 'ticket.projectId')
          .where(sql<boolean>`lower("project"."name") like ${pattern} escape '\\'`),
      ),
    ]))
  }

  const [baseCounts, statusRows] = await Promise.all([
    db.ticket.countFiltered(filters),
    statusQuery.execute(),
  ])

  let queued = 0
  let running = 0
  let ready = 0
  let done = 0
  let cancelled = 0
  for (const row of statusRows) {
    if (row.status === 'queued')
      queued++
    else if (row.status === 'running')
      running++
    else if (row.status === 'ready')
      ready++
    else if (row.status === 'done')
      done++
    else if (row.status === 'cancelled')
      cancelled++
  }

  return {
    ...baseCounts,
    queued,
    running,
    ready,
    done,
    cancelled,
  }
})
