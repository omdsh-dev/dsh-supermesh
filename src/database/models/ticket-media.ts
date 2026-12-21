import type { Kysely, Selectable } from 'kysely'
import type { DB, TicketMediaKind, TicketMediaRole } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { Model } from 'kysely-model'

export interface AttachTicketMediaInput {
  ticketId: string
  role: TicketMediaRole
  kind?: TicketMediaKind
  name: string
  mimeType?: string | null
  path: string
  caption?: string | null
  sourceTriggerId?: string | null
  createdAt?: string
}

export class TicketMedia extends Model<DB, 'ticket_media'> {
  constructor(db: Kysely<DB>) {
    super(db, 'ticket_media', 'id')
  }

  async findById(id: string): Promise<Selectable<DB['ticket_media']> | undefined> {
    return this.db
      .selectFrom('ticket_media')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()
  }

  async findByTicketAndId(ticketId: string, id: string): Promise<Selectable<DB['ticket_media']> | undefined> {
    return this.db
      .selectFrom('ticket_media')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('id', '=', id)
      .executeTakeFirst()
  }

  async listByTicket(ticketId: string, role?: TicketMediaRole): Promise<Selectable<DB['ticket_media']>[]> {
    let query = this.db
      .selectFrom('ticket_media')
      .selectAll()
      .where('ticketId', '=', ticketId)
    if (role)
      query = query.where('role', '=', role)
    return query.orderBy('createdAt').orderBy('id').execute()
  }

  async listByTickets(ticketIds: readonly string[], role?: TicketMediaRole): Promise<Selectable<DB['ticket_media']>[]> {
    if (!ticketIds.length)
      return []
    let query = this.db
      .selectFrom('ticket_media')
      .selectAll()
      .where('ticketId', 'in', [...ticketIds])
    if (role)
      query = query.where('role', '=', role)
    return query.orderBy('createdAt').orderBy('id').execute()
  }

  async attach(input: AttachTicketMediaInput): Promise<Selectable<DB['ticket_media']>> {
    const id = `tm_${randomUUID().replaceAll('-', '').slice(0, 16)}`
    const createdAt = input.createdAt ?? new Date().toISOString()
    await this.db
      .insertInto('ticket_media')
      .values({
        id,
        ticketId: input.ticketId,
        role: input.role,
        kind: input.kind ?? 'image',
        name: input.name,
        mimeType: input.mimeType ?? null,
        path: input.path,
        caption: input.caption ?? null,
        sourceTriggerId: input.sourceTriggerId ?? null,
        createdAt,
      })
      .onConflict(oc => oc.columns(['ticketId', 'role', 'path']).doUpdateSet({
        name: input.name,
        ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
        ...(input.caption !== undefined ? { caption: input.caption } : {}),
        ...(input.sourceTriggerId !== undefined ? { sourceTriggerId: input.sourceTriggerId } : {}),
      }))
      .execute()
    return (await this.db
      .selectFrom('ticket_media')
      .selectAll()
      .where('ticketId', '=', input.ticketId)
      .where('role', '=', input.role)
      .where('path', '=', input.path)
      .executeTakeFirst())!
  }

  async attachMany(items: readonly AttachTicketMediaInput[]): Promise<Selectable<DB['ticket_media']>[]> {
    const results: Selectable<DB['ticket_media']>[] = []
    for (const item of items)
      results.push(await this.attach(item))
    return results
  }

  async replaceOutputs(ticketId: string, items: readonly Omit<AttachTicketMediaInput, 'ticketId' | 'role'>[]): Promise<Selectable<DB['ticket_media']>[]> {
    const run = async (trx: Kysely<DB>): Promise<Selectable<DB['ticket_media']>[]> => {
      await trx
        .deleteFrom('ticket_media')
        .where('ticketId', '=', ticketId)
        .where('role', '=', 'output')
        .execute()
      const model = new TicketMedia(trx)
      const created: Selectable<DB['ticket_media']>[] = []
      for (const item of items)
        created.push(await model.attach({ ...item, ticketId, role: 'output' }))
      return created
    }
    return this.db.isTransaction ? run(this.db) : this.db.transaction().execute(run)
  }

  async removeByTicket(ticketId: string, role?: TicketMediaRole): Promise<void> {
    let query = this.db.deleteFrom('ticket_media').where('ticketId', '=', ticketId)
    if (role)
      query = query.where('role', '=', role)
    await query.execute()
  }
}
