import type { Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { sql } from 'kysely'

export interface TriggerDispositionInput {
  triggerId: string
  stage: string
  outcome: string
  reason: string
  at: string
  ticketId?: string | null
}

export interface LatestRejectedTrigger {
  triggerId: string
  channelId: string
  threadId: string
  actorName: string | null
  stage: string
  outcome: string
  reason: string
  at: string
}

let sequence = 0

function nextId(): string {
  sequence = (sequence + 1) % 1_000_000
  return `${Date.now().toString(36).padStart(10, '0')}-${String(sequence).padStart(6, '0')}-${randomUUID().slice(0, 8)}`
}

export class TriggerDisposition {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async append(input: TriggerDispositionInput): Promise<Selectable<DB['trigger_disposition']>> {
    const row: Selectable<DB['trigger_disposition']> = {
      id: nextId(),
      triggerId: input.triggerId,
      stage: input.stage,
      outcome: input.outcome,
      reason: input.reason,
      at: input.at,
      ticketId: input.ticketId ?? null,
    }
    await this.db.insertInto('trigger_disposition').values(row).execute()
    return row
  }

  async appendIfLatestDiffers(input: TriggerDispositionInput): Promise<boolean> {
    const prior = await this.latest(input.triggerId, input.stage)
    if (prior && prior.outcome === input.outcome && prior.reason === input.reason && (prior.ticketId ?? null) === (input.ticketId ?? null))
      return false
    await this.append(input)
    return true
  }

  async latest(triggerId: string, stage: string): Promise<Selectable<DB['trigger_disposition']> | undefined> {
    return this.db
      .selectFrom('trigger_disposition')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .where('stage', '=', stage)
      .orderBy('at', 'desc')
      .orderBy(sql`rowid`, 'desc')
      .executeTakeFirst()
  }

  async listByTrigger(triggerId: string): Promise<Selectable<DB['trigger_disposition']>[]> {
    return this.db
      .selectFrom('trigger_disposition')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .orderBy('at', 'asc')
      .orderBy(sql`rowid`, 'asc')
      .execute()
  }

  async listByTriggers(triggerIds: string[]): Promise<Selectable<DB['trigger_disposition']>[]> {
    const rows: Selectable<DB['trigger_disposition']>[] = []
    for (const chunk of chunks(triggerIds)) {
      rows.push(...await this.db
        .selectFrom('trigger_disposition')
        .selectAll()
        .where('triggerId', 'in', chunk)
        .orderBy('at', 'asc')
        .orderBy(sql`rowid`, 'asc')
        .execute())
    }
    return rows
  }

  async latestRejected(channelId: string): Promise<LatestRejectedTrigger | undefined> {
    const row = await this.db
      .selectFrom('trigger_disposition')
      .innerJoin('trigger', 'trigger.id', 'trigger_disposition.triggerId')
      .innerJoin('trigger_thread', join => join
        .onRef('trigger_thread.triggerId', '=', 'trigger.id')
        .on('trigger_thread.relation', '=', 'primary'))
      .select([
        'trigger_disposition.triggerId',
        'trigger.channelId',
        'trigger_thread.threadId as threadId',
        'trigger.actorName',
        'trigger_disposition.stage',
        'trigger_disposition.outcome',
        'trigger_disposition.reason',
        'trigger_disposition.at',
      ])
      .where('trigger.channelId', '=', channelId)
      .where('trigger_disposition.stage', '=', 'admission')
      .where('trigger_disposition.outcome', '!=', 'admitted')
      .orderBy('trigger_disposition.at', 'desc')
      .orderBy(sql`"trigger_disposition"."rowid"`, 'desc')
      .executeTakeFirst()
    return row
  }

  async listDeferred(): Promise<string[]> {
    const rows = await this.db
      .selectFrom('trigger_disposition as current')
      .select('current.triggerId')
      .where('current.stage', '=', 'evaluation')
      .where('current.outcome', '=', 'paused')
      .where(eb => eb.not(eb.exists(
        eb.selectFrom('trigger_disposition as newer')
          .select('newer.triggerId')
          .whereRef('newer.triggerId', '=', 'current.triggerId')
          .where('newer.stage', '=', 'evaluation')
          .where(inner => inner.or([
            inner('newer.at', '>', inner.ref('current.at')),
            inner.and([
              inner('newer.at', '=', inner.ref('current.at')),
              inner('newer.id', '>', inner.ref('current.id')),
            ]),
          ])),
      )))
      .orderBy('current.at', 'asc')
      .orderBy('current.id', 'asc')
      .execute()
    return rows.map(row => row.triggerId)
  }
}

function chunks(ids: string[]): string[][] {
  const unique = [...new Set(ids)]
  const result: string[][] = []
  for (let index = 0; index < unique.length; index += 400)
    result.push(unique.slice(index, index + 400))
  return result
}
