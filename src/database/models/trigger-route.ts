import type { Kysely, Selectable } from 'kysely'
import type { DB, TriggerFanoutRole } from '@/database/types'

export interface TriggerHandback {
  ticketId: string
  reason: string
  at: string
}

export interface TriggerFanoutEntry {
  ticketId: string
  role: TriggerFanoutRole
  createdAt: string
}

export interface TriggerRouteState {
  triggerId: string
  fanout: string[]
  fanouts: TriggerFanoutEntry[]
  handbacks: TriggerHandback[]
  requeued: boolean
  requeuedAt: string | null
  createdAt: string
  at: string
}

export interface FanoutInput {
  ticketId: string
  role?: TriggerFanoutRole
}

export class TriggerRoute {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async find(triggerId: string): Promise<TriggerRouteState | undefined> {
    const route = await this.db
      .selectFrom('trigger_route')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .executeTakeFirst()
    if (!route)
      return undefined
    const [fanouts, handbacks] = await Promise.all([
      this.db.selectFrom('trigger_fanout').selectAll().where('triggerId', '=', triggerId).orderBy('createdAt').orderBy('ticketId').execute(),
      this.db.selectFrom('trigger_handback').selectAll().where('triggerId', '=', triggerId).orderBy('at').orderBy('ticketId').execute(),
    ])
    return stateOf(route, fanouts, handbacks)
  }

  private async ensureRoute(trx: Kysely<DB>, triggerId: string, at: string): Promise<void> {
    await trx
      .insertInto('trigger_route')
      .values({ triggerId, requeuedAt: null, createdAt: at })
      .onConflict(oc => oc.doNothing())
      .execute()
  }

  private async load(trx: Kysely<DB>, triggerId: string): Promise<TriggerRouteState | undefined> {
    const route = await trx.selectFrom('trigger_route').selectAll().where('triggerId', '=', triggerId).executeTakeFirst()
    if (!route)
      return undefined
    const [fanouts, handbacks] = await Promise.all([
      trx.selectFrom('trigger_fanout').selectAll().where('triggerId', '=', triggerId).orderBy('createdAt').orderBy('ticketId').execute(),
      trx.selectFrom('trigger_handback').selectAll().where('triggerId', '=', triggerId).orderBy('at').orderBy('ticketId').execute(),
    ])
    return stateOf(route, fanouts, handbacks)
  }

  async ensureFanout(triggerId: string, entries: FanoutInput[], at: string): Promise<TriggerRouteState> {
    const work = async (trx: Kysely<DB>): Promise<TriggerRouteState> => {
      const existing = await trx.selectFrom('trigger_route').select('triggerId').where('triggerId', '=', triggerId).executeTakeFirst()
      if (existing)
        return (await this.load(trx, triggerId))!
      await this.ensureRoute(trx, triggerId, at)
      const unique = new Map<string, TriggerFanoutRole>()
      for (const entry of entries) {
        if (!unique.has(entry.ticketId))
          unique.set(entry.ticketId, entry.role ?? 'follow')
      }
      if (unique.size) {
        await trx
          .insertInto('trigger_fanout')
          .values([...unique].map(([ticketId, role]) => ({ triggerId, ticketId, role, createdAt: at })))
          .onConflict(oc => oc.doNothing())
          .execute()
      }
      return (await this.load(trx, triggerId))!
    }
    return this.db.isTransaction ? work(this.db) : this.db.transaction().execute(work)
  }

  async recordHandback(triggerId: string, ticketId: string, reason: string, at: string): Promise<{ state?: TriggerRouteState, added: boolean }> {
    const work = async (trx: Kysely<DB>): Promise<{ state?: TriggerRouteState, added: boolean }> => {
      await this.ensureRoute(trx, triggerId, at)
      const inserted = await trx
        .insertInto('trigger_handback')
        .values({ triggerId, ticketId, reason, at })
        .onConflict(oc => oc.doNothing())
        .returning('ticketId')
        .executeTakeFirst()
      const state = await this.load(trx, triggerId)
      return { ...(state ? { state } : {}), added: inserted !== undefined }
    }
    return this.db.isTransaction ? work(this.db) : this.db.transaction().execute(work)
  }

  async markRequeued(triggerId: string, at: string): Promise<boolean> {
    const work = async (trx: Kysely<DB>): Promise<boolean> => {
      await this.ensureRoute(trx, triggerId, at)
      const result = await trx
        .updateTable('trigger_route')
        .set({ requeuedAt: at })
        .where('triggerId', '=', triggerId)
        .where('requeuedAt', 'is', null)
        .executeTakeFirst()
      return Number(result.numUpdatedRows ?? 0) > 0
    }
    return this.db.isTransaction ? work(this.db) : this.db.transaction().execute(work)
  }

  async reattach(triggerId: string, ticketId: string, role: TriggerFanoutRole, at: string): Promise<TriggerRouteState> {
    const work = async (trx: Kysely<DB>): Promise<TriggerRouteState> => {
      await this.ensureRoute(trx, triggerId, at)
      await trx
        .insertInto('trigger_fanout')
        .values({ triggerId, ticketId, role, createdAt: at })
        .onConflict(oc => oc.columns(['triggerId', 'ticketId']).doUpdateSet({ role }))
        .execute()
      await trx.deleteFrom('trigger_handback').where('triggerId', '=', triggerId).where('ticketId', '=', ticketId).execute()
      await trx.updateTable('trigger_route').set({ requeuedAt: null }).where('triggerId', '=', triggerId).execute()
      return (await this.load(trx, triggerId))!
    }
    return this.db.isTransaction ? work(this.db) : this.db.transaction().execute(work)
  }

  async listStates(triggerIds: string[]): Promise<Map<string, TriggerRouteState>> {
    const routes: Selectable<DB['trigger_route']>[] = []
    const fanouts: Selectable<DB['trigger_fanout']>[] = []
    const handbacks: Selectable<DB['trigger_handback']>[] = []
    const unique = [...new Set(triggerIds)]
    for (let index = 0; index < unique.length; index += 400) {
      const chunk = unique.slice(index, index + 400)
      routes.push(...await this.db.selectFrom('trigger_route').selectAll().where('triggerId', 'in', chunk).execute())
      fanouts.push(...await this.db.selectFrom('trigger_fanout').selectAll().where('triggerId', 'in', chunk).orderBy('createdAt').orderBy('ticketId').execute())
      handbacks.push(...await this.db.selectFrom('trigger_handback').selectAll().where('triggerId', 'in', chunk).orderBy('at').orderBy('ticketId').execute())
    }
    const fanoutsByTrigger = groupByTrigger(fanouts)
    const handbacksByTrigger = groupByTrigger(handbacks)
    return new Map(routes.map(route => [route.triggerId, stateOf(route, fanoutsByTrigger.get(route.triggerId) ?? [], handbacksByTrigger.get(route.triggerId) ?? [])]))
  }
}

function groupByTrigger<T extends { triggerId: string }>(rows: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>()
  for (const row of rows) {
    const list = grouped.get(row.triggerId)
    if (list)
      list.push(row)
    else
      grouped.set(row.triggerId, [row])
  }
  return grouped
}

function stateOf(
  route: Selectable<DB['trigger_route']>,
  fanouts: Selectable<DB['trigger_fanout']>[],
  handbacks: Selectable<DB['trigger_handback']>[],
): TriggerRouteState {
  return {
    triggerId: route.triggerId,
    fanout: fanouts.map(row => row.ticketId),
    fanouts: fanouts.map(row => ({ ticketId: row.ticketId, role: row.role, createdAt: row.createdAt })),
    handbacks: handbacks.map(row => ({ ticketId: row.ticketId, reason: row.reason, at: row.at })),
    requeued: route.requeuedAt !== null,
    requeuedAt: route.requeuedAt,
    createdAt: route.createdAt,
    at: route.createdAt,
  }
}
