import type { Insertable, Kysely, Selectable } from 'kysely'
import type { ThreadRow } from '@/channel/_shared/types'
import type { DB, TriggerThreadRelation } from '@/database/types'
import { sql } from 'kysely'
import { Model } from 'kysely-model'

export type TriggerRecord = Selectable<DB['trigger']> & { threadId: string }
export type ContextRelation = Exclude<TriggerThreadRelation, 'primary'>
export interface TriggerContextThread {
  triggerId: string
  threadId: string
  relation: ContextRelation
  createdAt: string
  thread: ThreadRow
}

export interface TriggerStatsBucket {
  start: string
  end: string
  count: number
}

export interface TriggerFilterReason {
  outcome: string
  reason: string
  count: number
}

export interface TriggerStats {
  received: number
  rate: number
  filtered: number
  filterReasons: TriggerFilterReason[]
  buckets: TriggerStatsBucket[]
}

const HOUR_MS = 3_600_000

export class Trigger extends Model<DB, 'trigger'> {
  constructor(db: Kysely<DB>) {
    super(db, 'trigger', 'id')
  }

  private withPrimary(db: Kysely<DB> = this.db) {
    return db
      .selectFrom('trigger')
      .innerJoin('trigger_thread', join => join
        .onRef('trigger_thread.triggerId', '=', 'trigger.id')
        .on('trigger_thread.relation', '=', 'primary'))
      .selectAll('trigger')
      .select('trigger_thread.threadId as threadId')
  }

  async listByThread(threadId: string, limit = 50): Promise<TriggerRecord[]> {
    return this.withPrimary()
      .where('trigger_thread.threadId', '=', threadId)
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id', 'desc')
      .limit(limit)
      .execute()
  }

  async listAllByThread(threadId: string): Promise<TriggerRecord[]> {
    return this.withPrimary()
      .where('trigger_thread.threadId', '=', threadId)
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id', 'desc')
      .execute()
  }

  async lastByThread(threadId: string): Promise<TriggerRecord | undefined> {
    return this.withPrimary()
      .where('trigger_thread.threadId', '=', threadId)
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id', 'desc')
      .executeTakeFirst()
  }

  async listByChannelSince(channelId: string, since: string): Promise<TriggerRecord[]> {
    return this.withPrimary()
      .where('trigger.channelId', '=', channelId)
      .where('trigger.at', '>', since)
      .orderBy('trigger.at')
      .execute()
  }

  async listByRef(channelId: string, ref: string): Promise<TriggerRecord[]> {
    return this.withPrimary()
      .where('trigger.channelId', '=', channelId)
      .where('trigger.ref', '=', ref)
      .orderBy('trigger.at', 'desc')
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

  async findById(id: string): Promise<TriggerRecord | undefined> {
    return this.withPrimary().where('trigger.id', '=', id).executeTakeFirst()
  }

  async findLatestByThread(threadId: string): Promise<TriggerRecord | undefined> {
    return this.withPrimary()
      .where('trigger_thread.threadId', '=', threadId)
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id', 'desc')
      .executeTakeFirst()
  }

  async findLatestByTicket(ticketId: string): Promise<TriggerRecord | undefined> {
    return this.withPrimary()
      .innerJoin('ticket_thread', 'ticket_thread.threadId', 'trigger_thread.threadId')
      .where('ticket_thread.ticketId', '=', ticketId)
      .where('ticket_thread.relation', '!=', 'context')
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id', 'desc')
      .executeTakeFirst()
  }

  async listRecent(limit = 100): Promise<TriggerRecord[]> {
    return this.withPrimary()
      .orderBy('trigger.at', 'desc')
      .orderBy('trigger.id')
      .limit(Math.max(1, Math.min(1000, limit)))
      .execute()
  }

  async statsSince(since: string, now: Date = new Date()): Promise<TriggerStats> {
    const until = now.toISOString()
    const hourSince = new Date(now.getTime() - HOUR_MS).toISOString()
    const currentHour = new Date(now.getTime())
    currentHour.setMinutes(0, 0, 0)
    const countWindow = async (start: string, end: string): Promise<number> => {
      const row = await this.db
        .selectFrom('trigger')
        .select(this.db.fn.countAll<number>().as('count'))
        .where('trigger.at', '>=', start)
        .where('trigger.at', '<=', end)
        .executeTakeFirst()
      return Number(row?.count ?? 0)
    }
    const [received, rate, reasonRows, buckets] = await Promise.all([
      countWindow(since, until),
      countWindow(hourSince, until),
      sql<{ outcome: string, reason: string, count: number }>`
        select "latest"."outcome" as "outcome", "latest"."reason" as "reason", count(*) as "count"
        from (
          select "disposition"."outcome" as "outcome", "disposition"."reason" as "reason",
            row_number() over (partition by "disposition"."triggerId" order by "disposition"."at" desc, "disposition"."rowid" desc) as "rn"
          from "trigger_disposition" as "disposition"
          inner join "trigger" on "trigger"."id" = "disposition"."triggerId"
          where "disposition"."stage" = 'admission'
            and "trigger"."at" >= ${since}
            and "trigger"."at" <= ${until}
        ) as "latest"
        where "latest"."rn" = 1 and "latest"."outcome" <> 'admitted'
        group by "latest"."outcome", "latest"."reason"
        order by "count" desc, "latest"."outcome", "latest"."reason"
      `.execute(this.db),
      Promise.all(Array.from({ length: 24 }, async (_, index) => {
        const end = new Date(currentHour.getTime() - (23 - index) * HOUR_MS)
        const start = new Date(end.getTime() - HOUR_MS)
        const row = await this.db
          .selectFrom('trigger')
          .select(this.db.fn.countAll<number>().as('count'))
          .where('trigger.at', '>=', start.toISOString())
          .where('trigger.at', '<', end.toISOString())
          .executeTakeFirst()
        return { start: start.toISOString(), end: end.toISOString(), count: Number(row?.count ?? 0) }
      })),
    ])
    const filterReasons = reasonRows.rows.map(row => ({ outcome: row.outcome, reason: row.reason, count: Number(row.count) }))
    return {
      received,
      rate,
      filtered: filterReasons.reduce((sum, row) => sum + row.count, 0),
      filterReasons,
      buckets,
    }
  }

  /**
   * 同一条消息会被编辑：id 不变，正文、点名和时间都会变。
   * 重读时按最新事实覆盖，否则「先发评论、再补一句 @bot」会永久停在没点名的旧判定上，
   * 建票和回复两道闸都读这一行，会一起把人挡在外面。
   */
  async ingest(value: Insertable<DB['trigger']> & { threadId: string }): Promise<TriggerRecord> {
    const { threadId, ...trigger } = value
    return this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('trigger')
        .values(trigger)
        .onConflict(oc => oc.column('id').doUpdateSet({
          actorName: trigger.actorName ?? null,
          human: trigger.human ?? 1,
          mentioned: trigger.mentioned ?? 0,
          text: trigger.text,
          url: trigger.url ?? null,
          at: trigger.at,
          ref: trigger.ref ?? null,
        }))
        .execute()
      const primary = await trx
        .selectFrom('trigger_thread')
        .select('threadId')
        .where('triggerId', '=', value.id)
        .where('relation', '=', 'primary')
        .executeTakeFirst()
      if (!primary)
        await trx.insertInto('trigger_thread').values({ triggerId: value.id, threadId, relation: 'primary', createdAt: value.at }).execute()
      return (await new Trigger(trx).findById(value.id))!
    })
  }
}
