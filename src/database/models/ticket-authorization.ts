import type { Insertable, Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'

export class TicketAuthorization {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async listByTicket(ticketId: string): Promise<Selectable<DB['ticket_authorization']>[]> {
    return this.db
      .selectFrom('ticket_authorization')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .orderBy('createdAt')
      .orderBy('id')
      .execute()
  }

  async findById(id: string): Promise<Selectable<DB['ticket_authorization']> | undefined> {
    return this.db.selectFrom('ticket_authorization').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async latest(ticketId: string): Promise<Selectable<DB['ticket_authorization']> | undefined> {
    return this.db
      .selectFrom('ticket_authorization')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst()
  }

  async latestGrant(ticketId: string): Promise<Selectable<DB['ticket_authorization']> | undefined> {
    return this.db
      .selectFrom('ticket_authorization')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('recheckResult', 'is', null)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst()
  }

  async append(value: Insertable<DB['ticket_authorization']>): Promise<Selectable<DB['ticket_authorization']>> {
    await this.db.insertInto('ticket_authorization').values(value).execute()
    return (await this.findById(value.id))!
  }
}
