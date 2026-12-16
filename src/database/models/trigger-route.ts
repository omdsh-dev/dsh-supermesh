import type { Kysely } from 'kysely'
import type { DB } from '@/database/types'

export interface TriggerHandback {
  ticketId: string
  reason: string
  at: string
}

export interface TriggerRouteState {
  fanout: string[]
  handbacks?: TriggerHandback[]
  requeued?: boolean
  at: string
}

export class TriggerRoute {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  private name(triggerId: string): string {
    return `routing:${triggerId}`
  }

  async find(channelId: string, triggerId: string): Promise<TriggerRouteState | undefined> {
    const row = await this.db
      .selectFrom('source_state')
      .select('value')
      .where('channelId', '=', channelId)
      .where('name', '=', this.name(triggerId))
      .executeTakeFirst()
    if (!row)
      return undefined
    const parsed: unknown = JSON.parse(row.value)
    return parsed && typeof parsed === 'object' && Array.isArray((parsed as TriggerRouteState).fanout)
      ? parsed as TriggerRouteState
      : undefined
  }

  private async save(channelId: string, triggerId: string, value: TriggerRouteState, updatedAt: string): Promise<void> {
    await this.db
      .insertInto('source_state')
      .values({ channelId, name: this.name(triggerId), value: JSON.stringify(value), updatedAt })
      .onConflict(oc => oc.columns(['channelId', 'name']).doUpdateSet({ value: JSON.stringify(value), updatedAt }))
      .execute()
  }

  async ensureFanout(channelId: string, triggerId: string, ticketIds: string[], at: string): Promise<TriggerRouteState> {
    return this.db.transaction().execute(async (trx) => {
      const model = new TriggerRoute(trx)
      const current = await model.find(channelId, triggerId)
      if (current)
        return current
      const next: TriggerRouteState = { fanout: [...new Set(ticketIds)], at }
      await model.save(channelId, triggerId, next, at)
      return next
    })
  }

  async handback(channelId: string, triggerId: string, ticketId: string, reason: string, at: string): Promise<{ state?: TriggerRouteState, added: boolean }> {
    return this.db.transaction().execute(async (trx) => {
      const model = new TriggerRoute(trx)
      const current = await model.find(channelId, triggerId)
      if (!current)
        return { added: false }
      if (current.handbacks?.some(item => item.ticketId === ticketId))
        return { state: current, added: false }
      const next: TriggerRouteState = {
        ...current,
        handbacks: [...(current.handbacks ?? []), { ticketId, reason, at }],
      }
      await model.save(channelId, triggerId, next, at)
      return { state: next, added: true }
    })
  }

  async markRequeued(channelId: string, triggerId: string, at: string): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const model = new TriggerRoute(trx)
      const current = await model.find(channelId, triggerId)
      if (!current || current.requeued)
        return false
      await model.save(channelId, triggerId, { ...current, requeued: true }, at)
      return true
    })
  }

  async reattach(channelId: string, triggerId: string, ticketId: string, at: string): Promise<TriggerRouteState> {
    return this.db.transaction().execute(async (trx) => {
      const model = new TriggerRoute(trx)
      const current = await model.find(channelId, triggerId)
      const next: TriggerRouteState = {
        fanout: [...new Set([...(current?.fanout ?? []), ticketId])],
        handbacks: (current?.handbacks ?? []).filter(item => item.ticketId !== ticketId),
        requeued: false,
        at,
      }
      await model.save(channelId, triggerId, next, at)
      return next
    })
  }
}
