import type { Kysely, Selectable } from 'kysely'
import type { ThreadRow } from '@/channel/_shared/types'
import type { DB } from '@/database/types'

export interface TicketContextThreadEntry {
  ticketId: string
  threadId: string
  createdAt: string
  thread: ThreadRow
}

export class TicketContextThread {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async listByTicket(ticketId: string): Promise<Selectable<DB['ticket_context_thread']>[]> {
    return this.db
      .selectFrom('ticket_context_thread')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .orderBy('createdAt')
      .orderBy('threadId')
      .execute()
  }

  async listByThread(threadId: string): Promise<Selectable<DB['ticket_context_thread']>[]> {
    return this.db
      .selectFrom('ticket_context_thread')
      .selectAll()
      .where('threadId', '=', threadId)
      .orderBy('createdAt')
      .orderBy('ticketId')
      .execute()
  }

  async find(ticketId: string, threadId: string): Promise<Selectable<DB['ticket_context_thread']> | undefined> {
    return this.db
      .selectFrom('ticket_context_thread')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('threadId', '=', threadId)
      .executeTakeFirst()
  }

  async listEntries(ticketId: string): Promise<TicketContextThreadEntry[]> {
    const rows = await this.entryBase()
      .where('ticket_context_thread.ticketId', '=', ticketId)
      .orderBy('ticket_context_thread.createdAt')
      .orderBy('ticket_context_thread.threadId')
      .execute()
    return rows.map(row => ({
      ticketId: row.ticketId,
      threadId: row.threadId,
      createdAt: row.linkCreatedAt,
      thread: {
        id: row.threadId,
        channelId: row.channelId,
        mainAgentId: row.mainAgentId,
        projectId: row.projectId,
        refId: row.refId,
        kind: row.kind,
        title: row.title,
        url: row.url,
        createdAt: row.threadCreatedAt,
        updatedAt: row.threadUpdatedAt,
        triage: row.triage,
        triagedAt: row.triagedAt,
      },
    }))
  }

  async listEntriesFor(ticketIds: readonly string[]): Promise<TicketContextThreadEntry[]> {
    if (!ticketIds.length)
      return []
    const rows = await this.entryBase()
      .where('ticket_context_thread.ticketId', 'in', [...ticketIds])
      .orderBy('ticket_context_thread.createdAt')
      .orderBy('ticket_context_thread.threadId')
      .execute()
    return rows.map(row => ({
      ticketId: row.ticketId,
      threadId: row.threadId,
      createdAt: row.linkCreatedAt,
      thread: {
        id: row.threadId,
        channelId: row.channelId,
        mainAgentId: row.mainAgentId,
        projectId: row.projectId,
        refId: row.refId,
        kind: row.kind,
        title: row.title,
        url: row.url,
        createdAt: row.threadCreatedAt,
        updatedAt: row.threadUpdatedAt,
        triage: row.triage,
        triagedAt: row.triagedAt,
      },
    }))
  }

  private entryBase() {
    return this.db
      .selectFrom('ticket_context_thread')
      .innerJoin('thread', 'thread.id', 'ticket_context_thread.threadId')
      .select([
        'ticket_context_thread.ticketId as ticketId',
        'ticket_context_thread.threadId as threadId',
        'ticket_context_thread.createdAt as linkCreatedAt',
        'thread.channelId as channelId',
        'thread.mainAgentId as mainAgentId',
        'thread.projectId as projectId',
        'thread.refId as refId',
        'thread.kind as kind',
        'thread.title as title',
        'thread.url as url',
        'thread.createdAt as threadCreatedAt',
        'thread.updatedAt as threadUpdatedAt',
        'thread.triage as triage',
        'thread.triagedAt as triagedAt',
      ])
  }

  async link(ticketId: string, threadId: string, createdAt: string): Promise<boolean> {
    const result = await this.db
      .insertInto('ticket_context_thread')
      .values({ ticketId, threadId, createdAt })
      .onConflict(oc => oc.columns(['ticketId', 'threadId']).doNothing())
      .executeTakeFirst()
    return Number(result.numInsertedOrUpdatedRows) > 0
  }

  async unlink(ticketId: string, threadId: string): Promise<boolean> {
    const result = await this.db
      .deleteFrom('ticket_context_thread')
      .where('ticketId', '=', ticketId)
      .where('threadId', '=', threadId)
      .executeTakeFirst()
    return Number(result.numDeletedRows) > 0
  }
}
