import type { Insertable, Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export class Trigger extends Model<DB, 'trigger'> {
  constructor(db: Kysely<DB>) {
    super(db, 'trigger', 'id')
  }

  async listByThread(threadId: string, limit = 50): Promise<Selectable<DB['trigger']>[]> {
    return this.db
      .selectFrom('trigger')
      .selectAll()
      .where('threadId', '=', threadId)
      .orderBy('at', 'desc')
      .orderBy('id', 'desc')
      .limit(limit)
      .execute()
  }

  async lastByThread(threadId: string): Promise<Selectable<DB['trigger']> | undefined> {
    return this.db
      .selectFrom('trigger')
      .selectAll()
      .where('threadId', '=', threadId)
      .orderBy('at', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst()
  }

  async listByChannelSince(channelId: string, since: string): Promise<Selectable<DB['trigger']>[]> {
    return this.db
      .selectFrom('trigger')
      .selectAll()
      .where('channelId', '=', channelId)
      .where('at', '>', since)
      .orderBy('at')
      .execute()
  }

  async listByRef(channelId: string, ref: string): Promise<Selectable<DB['trigger']>[]> {
    return this.db
      .selectFrom('trigger')
      .selectAll()
      .where('channelId', '=', channelId)
      .where('ref', '=', ref)
      .orderBy('at', 'desc')
      .execute()
  }

  async exists(id: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('trigger')
      .select('id')
      .where('id', '=', id)
      .executeTakeFirst()
    return row !== undefined
  }

  async findById(id: string): Promise<Selectable<DB['trigger']> | undefined> {
    return this.db.selectFrom('trigger').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async findLatestByThread(threadId: string): Promise<Selectable<DB['trigger']> | undefined> {
    return this.db.selectFrom('trigger').selectAll().where('threadId', '=', threadId).orderBy('at', 'desc').orderBy('id', 'desc').executeTakeFirst()
  }

  async findLatestByTicket(ticketId: string): Promise<Selectable<DB['trigger']> | undefined> {
    return this.db
      .selectFrom('trigger')
      .innerJoin('ticket_thread', 'ticket_thread.threadId', 'trigger.threadId')
      .selectAll('trigger')
      .where('ticket_thread.ticketId', '=', ticketId)
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id', 'desc')
      .executeTakeFirst()
  }

  async listRecent(limit = 100): Promise<Selectable<DB['trigger']>[]> {
    return this.db.selectFrom('trigger').selectAll().orderBy('at', 'desc').orderBy('id').limit(Math.max(1, Math.min(1000, limit))).execute()
  }

  /**
   * 同一条消息会被编辑：id 不变，正文、点名和时间都会变。
   * 重读时按最新事实覆盖，否则「先发评论、再补一句 @bot」会永久停在没点名的旧判定上，
   * 建票和回复两道闸都读这一行，会一起把人挡在外面。
   */
  async ingest(value: Insertable<DB['trigger']>): Promise<Selectable<DB['trigger']>> {
    await this.db
      .insertInto('trigger')
      .values(value)
      .onConflict(oc => oc.column('id').doUpdateSet({
        actorName: value.actorName ?? null,
        human: value.human ?? 1,
        mentioned: value.mentioned ?? 0,
        text: value.text,
        url: value.url ?? null,
        at: value.at,
        ref: value.ref ?? null,
      }))
      .execute()
    return (await this.findById(value.id))!
  }
}
