import type { Kysely, RawBuilder, Selectable } from 'kysely'
import type { DB, TriggerKind } from '@/database/types'
import { sql } from 'kysely'

export type TopicEventStatus = 'pending' | 'done' | 'stalled' | 'filtered' | 'not-delivered'

export interface TopicEventFilters {
  query?: string
  channel?: string
  status?: 'all' | TopicEventStatus
  kind?: 'all' | TriggerKind
  mentionedOnly?: boolean
}

export type TopicTriggerRecord = Selectable<DB['trigger']> & { threadId: string }

export interface TopicStatusCounts {
  pending: number
  done: number
  stalled: number
  filtered: number
  notDelivered: number
}

const EVENT_STATUS = sql<TopicEventStatus>`case
  when exists (
    select 1 from "trigger_disposition" as "admission"
    where "admission"."triggerId" = "trigger"."id"
      and "admission"."stage" = 'admission'
      and "admission"."outcome" <> 'admitted'
      and "admission"."rowid" = (
        select "latest"."rowid" from "trigger_disposition" as "latest"
        where "latest"."triggerId" = "trigger"."id" and "latest"."stage" = 'admission'
        order by "latest"."at" desc, "latest"."rowid" desc limit 1
      )
  ) then 'filtered'
  when exists (
    select 1 from "inbox" as "delivery"
    where "delivery"."triggerId" = "trigger"."id"
      and (
        ("delivery"."status" = 'stalled' and "delivery"."doneAt" is null)
        or ("delivery"."status" = 'pending' and "delivery"."nextRetryAt" is null and (
          "delivery"."deliveryState" = 'failed'
          or ("delivery"."deliveryState" = 'none' and "delivery"."deliveryError" is not null and "delivery"."deliveryError" <> '' and "delivery"."deliveryError" <> 'publishing')
        ))
      )
  ) then 'stalled'
  when exists (
    select 1 from "inbox" as "delivery"
    where "delivery"."triggerId" = "trigger"."id"
      and "delivery"."status" = 'pending'
      and not (
        "delivery"."nextRetryAt" is null and (
          "delivery"."deliveryState" = 'failed'
          or ("delivery"."deliveryState" = 'none' and "delivery"."deliveryError" is not null and "delivery"."deliveryError" <> '' and "delivery"."deliveryError" <> 'publishing')
        )
      )
  ) then 'pending'
  when exists (select 1 from "inbox" as "delivery" where "delivery"."triggerId" = "trigger"."id") then 'done'
  else 'not-delivered'
end`

function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, '\\$&')}%`
}

function eventSource(filters: TopicEventFilters): RawBuilder<TopicTriggerRecord & { status: TopicEventStatus }> {
  const conditions: RawBuilder<unknown>[] = []
  if (filters.channel && filters.channel !== 'all')
    conditions.push(sql`"trigger"."channelId" = ${filters.channel}`)
  if (filters.kind && filters.kind !== 'all')
    conditions.push(sql`"trigger"."kind" = ${filters.kind}`)
  if (filters.mentionedOnly)
    conditions.push(sql`"trigger"."mentioned" <> 0`)
  const search = filters.query?.trim().toLocaleLowerCase()
  if (search) {
    const pattern = likePattern(search)
    conditions.push(sql`(${sql.join([
      sql`lower("trigger"."id") like ${pattern} escape '\\'`,
      sql`lower(coalesce("trigger"."actorName", '')) like ${pattern} escape '\\'`,
      sql`lower("trigger"."channelId") like ${pattern} escape '\\'`,
      sql`lower("thread"."refId") like ${pattern} escape '\\'`,
      sql`lower(coalesce("project"."name", '')) like ${pattern} escape '\\'`,
      sql`lower(coalesce("trigger"."ref", '')) like ${pattern} escape '\\'`,
      sql`lower("thread"."title") like ${pattern} escape '\\'`,
      sql`lower("trigger"."text") like ${pattern} escape '\\'`,
      sql`exists (select 1 from "ticket_thread" as "link" where "link"."threadId" = "thread"."id" and lower("link"."ticketId") like ${pattern} escape '\\')`,
    ], sql` or `)})`)
  }
  if (filters.status && filters.status !== 'all')
    conditions.push(sql`(${EVENT_STATUS}) = ${filters.status}`)
  return sql<TopicTriggerRecord & { status: TopicEventStatus }>`
    select "trigger"."id" as "id", "trigger"."channelId" as "channelId", "trigger"."kind" as "kind",
      "trigger"."actorName" as "actorName", "trigger"."human" as "human", "trigger"."mentioned" as "mentioned",
      "trigger"."text" as "text", "trigger"."url" as "url", "trigger"."at" as "at", "trigger"."ref" as "ref",
      "trigger_thread"."threadId" as "threadId",
      ${EVENT_STATUS} as "status"
    from "trigger"
    inner join "trigger_thread" on "trigger_thread"."triggerId" = "trigger"."id" and "trigger_thread"."relation" = 'primary'
    inner join "thread" on "thread"."id" = "trigger_thread"."threadId"
    left join "project" on "project"."id" = "thread"."projectId"
    ${conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``}
  `
}

export class Topic {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async countByStatus(filters: TopicEventFilters): Promise<TopicStatusCounts> {
    const counts: TopicStatusCounts = { pending: 0, done: 0, stalled: 0, filtered: 0, notDelivered: 0 }
    const events = eventSource({ ...filters, status: undefined })
    const result = await sql<{ status: TopicEventStatus, count: number }>`
      select "ranked"."status" as "status", count(*) as "count"
      from (
        select "events"."threadId" as "threadId", "events"."status" as "status", "events"."at" as "at", "events"."id" as "id",
          row_number() over (partition by "events"."threadId" order by "events"."at" desc, "events"."id" desc) as "rn"
        from (${events}) as "events"
      ) as "ranked"
      where "ranked"."rn" = 1
      group by "ranked"."status"
    `.execute(this.db)
    for (const row of result.rows) {
      const count = Number(row.count)
      if (row.status === 'pending')
        counts.pending += count
      else if (row.status === 'done')
        counts.done += count
      else if (row.status === 'stalled')
        counts.stalled += count
      else if (row.status === 'filtered')
        counts.filtered += count
      else
        counts.notDelivered += count
    }
    return counts
  }

  async page(filters: TopicEventFilters, page: number, pageSize: number): Promise<{ threadIds: string[], total: number }> {
    const totalResult = await sql<{ count: number }>`
      select count(distinct "events"."threadId") as "count"
      from (${eventSource(filters)}) as "events"
    `.execute(this.db)
    const pageResult = await sql<{ threadId: string }>`
      select "latest"."threadId" as "threadId"
      from (
        select "events"."threadId" as "threadId", "events"."at" as "at", "events"."id" as "id",
          row_number() over (partition by "events"."threadId" order by "events"."at" desc, "events"."id" desc) as "rn"
        from (${eventSource(filters)}) as "events"
      ) as "latest"
      where "latest"."rn" = 1
      order by "latest"."at" desc, "latest"."id" desc
      limit ${pageSize} offset ${(page - 1) * pageSize}
    `.execute(this.db)
    return { threadIds: pageResult.rows.map(row => row.threadId), total: Number(totalResult.rows[0]?.count ?? 0) }
  }

  async listEvents(filters: TopicEventFilters, threadIds: readonly string[]): Promise<TopicTriggerRecord[]> {
    if (!threadIds.length)
      return []
    const result = await sql<TopicTriggerRecord & { status: TopicEventStatus }>`
      select "events".*
      from (${eventSource(filters)}) as "events"
      where "events"."threadId" in (${sql.join(threadIds, sql`, `)})
      order by "events"."at" desc, "events"."id" desc
    `.execute(this.db)
    return result.rows
  }
}
