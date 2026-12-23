import type { Kysely, Selectable } from 'kysely'
import type { DB, TicketStatus, TicketThreadRelation } from '@/database/types'

export class TicketThread {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async issueState(thread: Selectable<DB['thread']>): Promise<'open' | 'closed' | null> {
    if (thread.kind !== 'issue')
      return null
    const [snapshot, event] = await Promise.all([
      this.db.selectFrom('source_state').select(['value', 'updatedAt']).where('channelId', '=', thread.channelId).where('name', '=', `issue-state:${thread.id}`).executeTakeFirst(),
      this.db
        .selectFrom('trigger')
        .innerJoin('trigger_thread', join => join
          .onRef('trigger_thread.triggerId', '=', 'trigger.id')
          .on('trigger_thread.relation', '=', 'primary'))
        .select(['trigger.kind as kind', 'trigger.at as at'])
        .where('trigger_thread.threadId', '=', thread.id)
        .where('trigger.kind', 'in', ['open', 'close'])
        .orderBy('trigger.at', 'desc')
        .orderBy('trigger.id', 'desc')
        .executeTakeFirst(),
    ])
    if (event && (!snapshot || Date.parse(event.at) > Date.parse(snapshot.updatedAt)))
      return event.kind === 'open' ? 'open' : 'closed'
    const state: unknown = snapshot && JSON.parse(snapshot.value)
    return state === 'open' || state === 'closed' ? state : null
  }

  async listByTicket(ticketId: string): Promise<Selectable<DB['ticket_thread']>[]> {
    return this.db
      .selectFrom('ticket_thread')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .orderBy('createdAt')
      .execute()
  }

  async listPullRequestTitles(ticketId: string) {
    return this.db
      .selectFrom('ticket_thread')
      .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
      .select(['thread.url', 'thread.title'])
      .where('ticket_thread.ticketId', '=', ticketId)
      .where('thread.kind', '=', 'pull')
      .where('thread.url', 'is not', null)
      .execute()
  }

  async listContextByTicket(ticketId: string): Promise<Selectable<DB['ticket_thread']>[]> {
    return this.db
      .selectFrom('ticket_thread')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('relation', '=', 'context')
      .orderBy('createdAt')
      .execute()
  }

  async listSubscriptionsByTicket(ticketId: string): Promise<Selectable<DB['ticket_thread']>[]> {
    return this.db
      .selectFrom('ticket_thread')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('relation', '!=', 'context')
      .orderBy('createdAt')
      .execute()
  }

  async listByThread(threadId: string): Promise<Selectable<DB['ticket_thread']>[]> {
    return this.db
      .selectFrom('ticket_thread')
      .selectAll()
      .where('threadId', '=', threadId)
      .orderBy('createdAt')
      .execute()
  }

  async listByThreads(threadIds: readonly string[]): Promise<Selectable<DB['ticket_thread']>[]> {
    if (!threadIds.length)
      return []
    return this.db
      .selectFrom('ticket_thread')
      .selectAll()
      .where('threadId', 'in', [...new Set(threadIds)])
      .orderBy('createdAt')
      .execute()
  }

  async findRelation(ticketId: string, threadId: string): Promise<TicketThreadRelation | undefined> {
    const row = await this.db
      .selectFrom('ticket_thread')
      .select('relation')
      .where('ticketId', '=', ticketId)
      .where('threadId', '=', threadId)
      .executeTakeFirst()
    return row?.relation
  }

  async setRelation(ticketId: string, threadId: string, relation: TicketThreadRelation): Promise<void> {
    await this.db
      .updateTable('ticket_thread')
      .set({ relation })
      .where('ticketId', '=', ticketId)
      .where('threadId', '=', threadId)
      .execute()
  }

  /**
   * 话题的订阅票及其状态。
   *
   * 人叫停的票订阅是死的：人收回了授权，那里既收不到消息也不会被唤醒。
   * 判断一条话题还有没有活票跟着只看这一列 —— 只剩已取消的票时，话题等于没有票跟着。
   */
  async listFollowers(threadId: string): Promise<{ ticketId: string, status: TicketStatus }[]> {
    return this.db
      .selectFrom('ticket_thread')
      .innerJoin('ticket', 'ticket.id', 'ticket_thread.ticketId')
      .select(['ticket_thread.ticketId', 'ticket.status'])
      .where('ticket_thread.threadId', '=', threadId)
      .where('ticket_thread.relation', '!=', 'context')
      .orderBy('ticket_thread.createdAt')
      .execute()
  }

  async listTicketIds(threadId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('ticket_thread')
      .select('ticketId')
      .where('threadId', '=', threadId)
      .where('relation', '!=', 'context')
      .orderBy('createdAt')
      .execute()
    return rows.map(row => row.ticketId)
  }

  async listDeliveredIssueUrls(ticketIds: readonly string[], channelId: string, projectId: string): Promise<string[]> {
    if (!ticketIds.length)
      return []
    const rows = await this.db
      .selectFrom('ticket_thread as delivered')
      .innerJoin('thread', 'thread.id', 'delivered.threadId')
      .select('thread.url')
      .where('delivered.ticketId', 'in', [...ticketIds])
      .where('delivered.relation', '=', 'followed')
      .where('thread.kind', '=', 'issue')
      .where('thread.channelId', '=', channelId)
      .where('thread.projectId', '=', projectId)
      .where('thread.url', 'is not', null)
      .where(eb => eb.not(eb.exists(
        eb.selectFrom('ticket_thread as active')
          .innerJoin('ticket', 'ticket.id', 'active.ticketId')
          .select('active.ticketId')
          .whereRef('active.threadId', '=', 'thread.id')
          .where('active.relation', '!=', 'context')
          .where('ticket.status', 'not in', ['done', 'cancelled']),
      )))
      .distinct()
      .orderBy('thread.url')
      .execute()
    return rows.map(row => row.url).filter((url): url is string => Boolean(url))
  }

  async link(ticketId: string, threadId: string, createdAt: string, relation?: TicketThreadRelation): Promise<boolean> {
    const run = async (trx: Kysely<DB>): Promise<boolean> => {
      const existing = await trx
        .selectFrom('ticket_thread')
        .select(['relation'])
        .where('ticketId', '=', ticketId)
        .where('threadId', '=', threadId)
        .executeTakeFirst()
      if (!existing) {
        const resolved = relation ?? ((await trx.selectFrom('ticket_thread').select('threadId').where('ticketId', '=', ticketId).executeTakeFirst()) ? 'followed' : 'source')
        await trx.insertInto('ticket_thread').values({ ticketId, threadId, relation: resolved, createdAt }).execute()
        return true
      }
      const nextRelation = relation ?? 'followed'
      if (existing.relation === 'context' && nextRelation !== 'context') {
        await trx
          .updateTable('ticket_thread')
          .set({ relation: nextRelation })
          .where('ticketId', '=', ticketId)
          .where('threadId', '=', threadId)
          .execute()
        return true
      }
      return false
    }
    return this.db.isTransaction ? run(this.db) : this.db.transaction().execute(run)
  }

  async ownPullRequest(ticketId: string, threadId: string, createdAt: string): Promise<void> {
    const run = async (trx: Kysely<DB>): Promise<void> => {
      const existing = await trx
        .selectFrom('ticket_thread')
        .select(['relation', 'ownsPullRequest'])
        .where('ticketId', '=', ticketId)
        .where('threadId', '=', threadId)
        .executeTakeFirst()
      if (!existing) {
        const resolved = (await trx.selectFrom('ticket_thread').select('threadId').where('ticketId', '=', ticketId).executeTakeFirst()) ? 'followed' : 'source'
        await trx.insertInto('ticket_thread').values({ ticketId, threadId, relation: resolved, ownsPullRequest: 1, createdAt }).execute()
        return
      }
      if (existing.ownsPullRequest && existing.relation !== 'context')
        return
      await trx
        .updateTable('ticket_thread')
        .set({ ownsPullRequest: 1, ...(existing.relation === 'context' ? { relation: 'followed' as const } : {}) })
        .where('ticketId', '=', ticketId)
        .where('threadId', '=', threadId)
        .execute()
    }
    return this.db.isTransaction ? run(this.db) : this.db.transaction().execute(run)
  }

  async unlink(ticketId: string, threadId: string): Promise<void> {
    await this.db
      .deleteFrom('ticket_thread')
      .where('ticketId', '=', ticketId)
      .where('threadId', '=', threadId)
      .execute()
  }

  async listAll(): Promise<Selectable<DB['ticket_thread']>[]> {
    return this.db.selectFrom('ticket_thread').selectAll().orderBy('createdAt').execute()
  }
}
