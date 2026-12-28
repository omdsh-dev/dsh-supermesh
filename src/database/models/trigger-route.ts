import type { Kysely, Selectable } from 'kysely'
import type { DB, TicketStatus, TicketThreadRelation, TriggerFanoutRole } from '@/database/types'
import { storedRole } from '@/database/inbox-roles'
import { Inbox } from '@/database/models/inbox'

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

export interface TriggerFanoutEntryWithRelation extends TriggerFanoutEntry {
  relation: TicketThreadRelation
}

export interface TriggerRouteState {
  triggerId: string
  fanout: string[]
  fanouts: TriggerFanoutEntry[]
  entries: TriggerFanoutEntryWithRelation[]
  handbacks: TriggerHandback[]
  requeued: boolean
  requeuedAt: string | null
  createdAt: string
  at: string
}

export interface FanoutInput {
  ticketId: string
  role?: TriggerFanoutRole
  relation?: TicketThreadRelation
}

export interface TriggerOwner {
  ticketId: string
  read: boolean
  claimed: boolean
}

export interface TriggerClaimResult {
  claimed: boolean
  already?: boolean
  reason?: 'not_owned' | 'closed' | 'handed_back' | 'released' | 'done' | 'not_delivered' | 'owned_by'
  ownerTicketId?: string
  released: string[]
  owners: TriggerOwner[]
}

export interface TriggerReleaseResult {
  released: string[]
  retargeted: string[]
  requeued: string[]
}

const CLOSED: readonly TicketStatus[] = ['done', 'cancelled']
const RELATIONS: readonly TicketThreadRelation[] = ['source', 'followed', 'context']
const ROLES: readonly TriggerFanoutRole[] = ['follow', 'revive', 'attach']

function uniqueOwners(rows: { ticketId: string, readAt: string | null, claimedAt: string | null }[]): TriggerOwner[] {
  const owners = new Map<string, TriggerOwner>()
  for (const row of rows) {
    const current = owners.get(row.ticketId)
    if (current) {
      current.read ||= row.readAt !== null
      current.claimed ||= row.claimedAt !== null
    }
    else {
      owners.set(row.ticketId, { ticketId: row.ticketId, read: row.readAt !== null, claimed: row.claimedAt !== null })
    }
  }
  return [...owners.values()]
}

export class TriggerRoute {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  private inTransaction<T>(operation: (trx: Kysely<DB>) => Promise<T>): Promise<T> {
    return this.db.isTransaction ? operation(this.db) : this.db.transaction().execute(operation)
  }

  async route(triggerId: string): Promise<Selectable<DB['trigger_route']> | undefined> {
    return this.db.selectFrom('trigger_route').selectAll().where('triggerId', '=', triggerId).executeTakeFirst()
  }

  async listFanout(triggerId: string): Promise<Selectable<DB['trigger_fanout']>[]> {
    return this.db.selectFrom('trigger_fanout').selectAll().where('triggerId', '=', triggerId).orderBy('createdAt').orderBy('ticketId').execute()
  }

  async listHandbacks(triggerId: string): Promise<Selectable<DB['trigger_handback']>[]> {
    return this.db.selectFrom('trigger_handback').selectAll().where('triggerId', '=', triggerId).orderBy('at').orderBy('ticketId').execute()
  }

  async fanout(triggerId: string, ticketId: string): Promise<Selectable<DB['trigger_fanout']> | undefined> {
    return this.db
      .selectFrom('trigger_fanout')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .where('ticketId', '=', ticketId)
      .executeTakeFirst()
  }

  async handbackOf(triggerId: string, ticketId: string): Promise<Selectable<DB['trigger_handback']> | undefined> {
    return this.db
      .selectFrom('trigger_handback')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .where('ticketId', '=', ticketId)
      .executeTakeFirst()
  }

  async relationOf(triggerId: string, ticketId: string): Promise<TicketThreadRelation | undefined> {
    const row = await this.db
      .selectFrom('trigger')
      .leftJoin('trigger_thread', join => join.onRef('trigger_thread.triggerId', '=', 'trigger.id').on('trigger_thread.relation', '=', 'primary'))
      .leftJoin('trigger_fanout', join => join.onRef('trigger_fanout.triggerId', '=', 'trigger.id').on('trigger_fanout.ticketId', '=', ticketId))
      .leftJoin('ticket_thread', join => join.onRef('ticket_thread.threadId', '=', 'trigger_thread.threadId').on('ticket_thread.ticketId', '=', ticketId))
      .select(['trigger_fanout.relation as fanoutRelation', 'ticket_thread.relation as threadRelation'])
      .where('trigger.id', '=', triggerId)
      .executeTakeFirst()
    return row?.fanoutRelation ?? row?.threadRelation ?? undefined
  }

  private async relationFor(trx: Kysely<DB>, triggerId: string, ticketId: string): Promise<TicketThreadRelation> {
    const row = await trx
      .selectFrom('trigger')
      .leftJoin('trigger_thread', join => join.onRef('trigger_thread.triggerId', '=', 'trigger.id').on('trigger_thread.relation', '=', 'primary'))
      .leftJoin('ticket_thread', join => join.onRef('ticket_thread.threadId', '=', 'trigger_thread.threadId').on('ticket_thread.ticketId', '=', ticketId))
      .select('ticket_thread.relation as relation')
      .where('trigger.id', '=', triggerId)
      .executeTakeFirst()
    return row?.relation ?? 'followed'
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

  async find(triggerIdOrChannel: string, maybeTriggerId?: string): Promise<TriggerRouteState | undefined> {
    const triggerId = maybeTriggerId ?? triggerIdOrChannel
    return this.inTransaction(trx => this.load(trx, triggerId))
  }

  private async ensureRoute(trx: Kysely<DB>, triggerId: string, at: string): Promise<void> {
    await trx
      .insertInto('trigger_route')
      .values({ triggerId, requeuedAt: null, createdAt: at })
      .onConflict(oc => oc.doNothing())
      .execute()
  }

  async ensureFanout(triggerId: string, entries: FanoutInput[], at: string): Promise<TriggerRouteState> {
    return this.inTransaction(async (trx) => {
      const existing = await trx.selectFrom('trigger_route').select('triggerId').where('triggerId', '=', triggerId).executeTakeFirst()
      if (existing)
        return (await new TriggerRoute(trx).load(trx, triggerId))!
      await this.ensureRoute(trx, triggerId, at)
      const unique = new Map<string, { role: TriggerFanoutRole, relation: TicketThreadRelation }>()
      for (const entry of entries) {
        if (unique.has(entry.ticketId))
          continue
        unique.set(entry.ticketId, {
          role: entry.role ?? 'follow',
          relation: entry.relation ?? await this.relationFor(trx, triggerId, entry.ticketId),
        })
      }
      for (const [ticketId, value] of unique) {
        await trx
          .insertInto('trigger_fanout')
          .values({ triggerId, ticketId, role: value.role, relation: value.relation, createdAt: at })
          .onConflict(oc => oc.columns(['triggerId', 'ticketId']).doNothing())
          .execute()
      }
      return (await new TriggerRoute(trx).load(trx, triggerId))!
    })
  }

  async ensure(triggerId: string, entries: { ticketId: string, relation: TicketThreadRelation }[], at: string): Promise<{ created: boolean }> {
    const existing = await this.db.selectFrom('trigger_route').select('triggerId').where('triggerId', '=', triggerId).executeTakeFirst()
    if (existing)
      return { created: false }
    await this.ensureFanout(triggerId, entries.map(entry => ({ ...entry, role: 'follow' as const })), at)
    return { created: true }
  }

  async recordHandback(triggerId: string, ticketId: string, reason: string, at: string): Promise<{ state?: TriggerRouteState, added: boolean }> {
    return this.inTransaction(async (trx) => {
      await this.ensureRoute(trx, triggerId, at)
      const inserted = await trx
        .insertInto('trigger_handback')
        .values({ triggerId, ticketId, reason, at })
        .onConflict(oc => oc.doNothing())
        .returning('ticketId')
        .executeTakeFirst()
      const state = await new TriggerRoute(trx).load(trx, triggerId)
      return { ...(state ? { state } : {}), added: inserted !== undefined }
    })
  }

  async handback(triggerId: string, ticketId: string, reason: string, at: string): Promise<{ added: boolean }> {
    return { added: (await this.recordHandback(triggerId, ticketId, reason, at)).added }
  }

  async markRequeued(triggerId: string, at: string): Promise<boolean> {
    return this.inTransaction(async (trx) => {
      await this.ensureRoute(trx, triggerId, at)
      const result = await trx
        .updateTable('trigger_route')
        .set({ requeuedAt: at })
        .where('triggerId', '=', triggerId)
        .where('requeuedAt', 'is', null)
        .executeTakeFirst()
      return Number(result.numUpdatedRows ?? 0) > 0
    })
  }

  async reset(triggerId: string): Promise<void> {
    await this.inTransaction(async (trx) => {
      await trx.deleteFrom('trigger_handback').where('triggerId', '=', triggerId).execute()
      await trx.deleteFrom('trigger_fanout').where('triggerId', '=', triggerId).execute()
      await trx.deleteFrom('trigger_route').where('triggerId', '=', triggerId).execute()
    })
  }

  async reattach(triggerId: string, ticketId: string, roleOrRelation: TriggerFanoutRole | TicketThreadRelation, at: string): Promise<TriggerRouteState> {
    return this.inTransaction(async (trx) => {
      const relation = (RELATIONS as readonly string[]).includes(roleOrRelation)
        ? roleOrRelation as TicketThreadRelation
        : await this.relationFor(trx, triggerId, ticketId)
      const role = (ROLES as readonly string[]).includes(roleOrRelation)
        ? roleOrRelation as TriggerFanoutRole
        : 'attach'
      await this.ensureRoute(trx, triggerId, at)
      await trx
        .insertInto('trigger_fanout')
        .values({ triggerId, ticketId, role, relation, createdAt: at })
        .onConflict(oc => oc.columns(['triggerId', 'ticketId']).doUpdateSet({ role, relation }))
        .execute()
      await trx.deleteFrom('trigger_handback').where('triggerId', '=', triggerId).where('ticketId', '=', ticketId).execute()
      await trx.updateTable('trigger_route').set({ requeuedAt: null }).where('triggerId', '=', triggerId).execute()
      return (await new TriggerRoute(trx).load(trx, triggerId))!
    })
  }

  async listStates(triggerIds: string[]): Promise<Map<string, TriggerRouteState>> {
    const routes: Selectable<DB['trigger_route']>[] = []
    const fanouts: Selectable<DB['trigger_fanout']>[] = []
    const handbacks: Selectable<DB['trigger_handback']>[] = []
    for (let index = 0; index < [...new Set(triggerIds)].length; index += 400) {
      const chunk = [...new Set(triggerIds)].slice(index, index + 400)
      routes.push(...await this.db.selectFrom('trigger_route').selectAll().where('triggerId', 'in', chunk).execute())
      fanouts.push(...await this.db.selectFrom('trigger_fanout').selectAll().where('triggerId', 'in', chunk).orderBy('createdAt').orderBy('ticketId').execute())
      handbacks.push(...await this.db.selectFrom('trigger_handback').selectAll().where('triggerId', 'in', chunk).orderBy('at').orderBy('ticketId').execute())
    }
    const fanoutsByTrigger = groupByTrigger(fanouts)
    const handbacksByTrigger = groupByTrigger(handbacks)
    return new Map(routes.map(route => [route.triggerId, stateOf(route, fanoutsByTrigger.get(route.triggerId) ?? [], handbacksByTrigger.get(route.triggerId) ?? [])]))
  }

  async owners(triggerId: string): Promise<TriggerOwner[]> {
    const rows = await this.db
      .selectFrom('inbox')
      .innerJoin('trigger', 'trigger.id', 'inbox.triggerId')
      .leftJoin('trigger_thread', join => join.onRef('trigger_thread.triggerId', '=', 'inbox.triggerId').on('trigger_thread.relation', '=', 'primary'))
      .leftJoin('trigger_fanout', join => join.onRef('trigger_fanout.triggerId', '=', 'inbox.triggerId').onRef('trigger_fanout.ticketId', '=', 'inbox.ticketId'))
      .leftJoin('ticket_thread', join => join.onRef('ticket_thread.ticketId', '=', 'inbox.ticketId').onRef('ticket_thread.threadId', '=', 'trigger_thread.threadId'))
      .innerJoin('ticket', 'ticket.id', 'inbox.ticketId')
      .select(['inbox.ticketId', 'inbox.readAt', 'inbox.claimedAt'])
      .where('inbox.triggerId', '=', triggerId)
      .where('inbox.kind', '=', 'trigger')
      .where('inbox.ticketId', 'is not', null)
      .where('inbox.status', '=', 'pending')
      .where('inbox.releasedAt', 'is', null)
      .where('ticket.status', 'not in', [...CLOSED])
      .where(eb => eb.or([
        eb('trigger_fanout.relation', 'in', ['source', 'followed']),
        eb.and([
          eb('trigger_fanout.relation', 'is', null),
          eb.or([
            eb('ticket_thread.relation', 'in', ['source', 'followed']),
            eb('ticket_thread.relation', 'is', null),
          ]),
        ]),
      ]))
      .where(eb => eb.not(eb.exists(
        eb.selectFrom('trigger_handback')
          .select('trigger_handback.triggerId')
          .whereRef('trigger_handback.triggerId', '=', 'inbox.triggerId')
          .whereRef('trigger_handback.ticketId', '=', 'inbox.ticketId'),
      )))
      .execute()
    return uniqueOwners(rows.map(row => ({ ticketId: row.ticketId!, readAt: row.readAt, claimedAt: row.claimedAt })))
  }

  async claim(ticketId: string, triggerId: string, at: string): Promise<TriggerClaimResult> {
    return this.inTransaction(async (trx) => {
      const model = new TriggerRoute(trx)
      const fanout = await trx
        .selectFrom('trigger_fanout')
        .selectAll()
        .where('triggerId', '=', triggerId)
        .where('ticketId', '=', ticketId)
        .executeTakeFirst()
      if (!fanout || fanout.relation === 'context')
        return { claimed: false, reason: 'not_owned', released: [], owners: await model.owners(triggerId) }
      const ticket = await trx.selectFrom('ticket').selectAll().where('id', '=', ticketId).executeTakeFirst()
      if (!ticket || CLOSED.includes(ticket.status))
        return { claimed: false, reason: 'closed', released: [], owners: await model.owners(triggerId) }
      const handedBack = await trx
        .selectFrom('trigger_handback')
        .select('ticketId')
        .where('triggerId', '=', triggerId)
        .where('ticketId', '=', ticketId)
        .executeTakeFirst()
      if (handedBack)
        return { claimed: false, reason: 'handed_back', released: [], owners: await model.owners(triggerId) }
      const row = await trx
        .selectFrom('inbox')
        .selectAll()
        .where('triggerId', '=', triggerId)
        .where('ticketId', '=', ticketId)
        .where('kind', '=', 'trigger')
        .orderBy('createdAt', 'desc')
        .executeTakeFirst()
      if (!row)
        return { claimed: false, reason: 'not_delivered', released: [], owners: await model.owners(triggerId) }
      if (row.releasedAt) {
        const owners = await model.owners(triggerId)
        return { claimed: false, reason: 'released', ...(owners[0] ? { ownerTicketId: owners[0].ticketId } : {}), released: [], owners }
      }
      if (row.status === 'done' || row.status === 'cancelled')
        return { claimed: false, reason: 'done', released: [], owners: await model.owners(triggerId) }
      if (row.claimedAt)
        return { claimed: true, already: true, released: [], owners: await model.owners(triggerId) }
      const otherClaim = await trx
        .selectFrom('inbox')
        .select(['ticketId'])
        .where('triggerId', '=', triggerId)
        .where('ticketId', '!=', ticketId)
        .where('kind', '=', 'trigger')
        .where('status', '=', 'pending')
        .where('releasedAt', 'is', null)
        .where('claimedAt', 'is not', null)
        .executeTakeFirst()
      if (otherClaim?.ticketId) {
        await trx
          .updateTable('inbox')
          .set({ status: 'done', doneAt: at, releasedAt: at, releaseReason: `claimed_by_other:${otherClaim.ticketId}`, releasedTo: `ticket:${otherClaim.ticketId}`, nextRetryAt: null, deliveryError: null })
          .where('id', '=', row.id)
          .execute()
        return { claimed: false, reason: 'owned_by', ownerTicketId: otherClaim.ticketId, released: [otherClaim.ticketId], owners: await model.owners(triggerId) }
      }
      await trx.updateTable('inbox').set({ claimedAt: at }).where('id', '=', row.id).execute()
      const otherRows = await trx
        .selectFrom('inbox')
        .innerJoin('trigger_fanout', join => join.onRef('trigger_fanout.triggerId', '=', 'inbox.triggerId').onRef('trigger_fanout.ticketId', '=', 'inbox.ticketId'))
        .select(['inbox.id', 'inbox.ticketId'])
        .where('inbox.triggerId', '=', triggerId)
        .where('inbox.ticketId', '!=', ticketId)
        .where('inbox.kind', '=', 'trigger')
        .where('inbox.status', '=', 'pending')
        .where('inbox.releasedAt', 'is', null)
        .where('trigger_fanout.relation', 'in', ['source', 'followed'])
        .execute()
      for (const other of otherRows) {
        await trx
          .updateTable('inbox')
          .set({ status: 'done', doneAt: at, releasedAt: at, releaseReason: `claimed_by_other:${ticketId}`, releasedTo: `ticket:${ticketId}`, nextRetryAt: null, deliveryError: null })
          .where('id', '=', other.id)
          .execute()
      }
      return {
        claimed: true,
        released: [...new Set(otherRows.map(other => other.ticketId!))],
        owners: await model.owners(triggerId),
      }
    })
  }

  async claimPendingForTicket(ticketId: string, at: string): Promise<string[]> {
    return this.inTransaction(async (trx) => {
      const rows = await trx
        .selectFrom('inbox')
        .innerJoin('trigger_fanout', join => join.onRef('trigger_fanout.triggerId', '=', 'inbox.triggerId').onRef('trigger_fanout.ticketId', '=', 'inbox.ticketId'))
        .select(['inbox.triggerId'])
        .where('inbox.ticketId', '=', ticketId)
        .where('inbox.kind', '=', 'trigger')
        .where('inbox.triggerId', 'is not', null)
        .where('inbox.status', '=', 'pending')
        .where('inbox.releasedAt', 'is', null)
        .where('inbox.claimedAt', 'is', null)
        .where('trigger_fanout.relation', 'in', ['source', 'followed'])
        .execute()
      const model = new TriggerRoute(trx)
      const claimed: string[] = []
      for (const triggerId of new Set(rows.map(row => row.triggerId!))) {
        const result = await model.claim(ticketId, triggerId, at)
        if (result.claimed && !result.already)
          claimed.push(triggerId)
      }
      return claimed
    })
  }

  async claimForProject(projectId: string, triggerId: string, at: string): Promise<string | undefined> {
    return this.inTransaction(async (trx) => {
      const model = new TriggerRoute(trx)
      const owners = await model.owners(triggerId)
      const candidates: { ticketId: string, read: boolean }[] = []
      for (const owner of owners) {
        const ticket = await trx.selectFrom('ticket').select(['projectId']).where('id', '=', owner.ticketId).executeTakeFirst()
        if (ticket?.projectId === projectId)
          candidates.push({ ticketId: owner.ticketId, read: owner.read })
      }
      if (!candidates.length)
        return undefined
      const read = candidates.filter(item => item.read)
      const picked = candidates.length === 1 ? candidates[0] : read.length === 1 ? read[0] : undefined
      if (!picked)
        return undefined
      const result = await model.claim(picked.ticketId, triggerId, at)
      return result.claimed ? picked.ticketId : undefined
    })
  }

  private async rowsForTicketRelease(trx: Kysely<DB>, ticketId: string) {
    return trx
      .selectFrom('inbox')
      .leftJoin('trigger', 'trigger.id', 'inbox.triggerId')
      .leftJoin('trigger_thread', join => join.onRef('trigger_thread.triggerId', '=', 'inbox.triggerId').on('trigger_thread.relation', '=', 'primary'))
      .leftJoin('trigger_fanout', join => join.onRef('trigger_fanout.triggerId', '=', 'inbox.triggerId').onRef('trigger_fanout.ticketId', '=', 'inbox.ticketId'))
      .leftJoin('ticket_thread', join => join.onRef('ticket_thread.ticketId', '=', 'inbox.ticketId').onRef('ticket_thread.threadId', '=', 'trigger_thread.threadId'))
      .select([
        'inbox.id',
        'inbox.triggerId',
        'inbox.ticketId',
        'inbox.message',
        'inbox.readAt',
        'inbox.claimedAt',
        'trigger_fanout.relation as fanoutRelation',
        'ticket_thread.relation as threadRelation',
      ])
      .where('inbox.ticketId', '=', ticketId)
      .where('inbox.kind', '=', 'trigger')
      .where('inbox.triggerId', 'is not', null)
      .where('inbox.status', '=', 'pending')
      .where('inbox.releasedAt', 'is', null)
      .execute()
  }

  async releaseTicket(ticketId: string, status: TicketStatus, at: string): Promise<TriggerReleaseResult> {
    return this.inTransaction(async (trx) => {
      const rows = await this.rowsForTicketRelease(trx, ticketId)
      const result: TriggerReleaseResult = { released: [], retargeted: [], requeued: [] }
      if (!rows.length)
        return result
      const full = new Map<string, typeof rows>()
      for (const row of rows) {
        const relation = row.fanoutRelation ?? row.threadRelation ?? 'followed'
        result.released.push(row.id)
        if (relation === 'context') {
          await trx
            .updateTable('inbox')
            .set({ status: 'done', doneAt: at, releasedAt: at, releaseReason: `ticket_ended:${status}`, releasedTo: null, nextRetryAt: null, deliveryError: null })
            .where('id', '=', row.id)
            .execute()
          continue
        }
        const settledClaim = row.claimedAt !== null && status !== 'cancelled'
        await trx
          .updateTable('inbox')
          .set({ status: 'done', doneAt: at, releasedAt: at, releaseReason: `ticket_ended:${status}`, releasedTo: null, nextRetryAt: null, deliveryError: null })
          .where('id', '=', row.id)
          .execute()
        if (settledClaim)
          continue
        const list = full.get(row.triggerId!) ?? []
        list.push(row)
        full.set(row.triggerId!, list)
      }
      const model = new TriggerRoute(trx)
      for (const [triggerId, group] of full) {
        const route = await model.route(triggerId)
        if (route?.requeuedAt) {
          for (const row of group)
            await trx.updateTable('inbox').set({ releasedTo: 'orchestrator' }).where('id', '=', row.id).execute()
          continue
        }
        const owners = await model.owners(triggerId)
        if (owners.length) {
          const releasedTo = owners.length === 1 ? owners[0]!.ticketId : owners.map(owner => owner.ticketId).join(',')
          for (const row of group)
            await trx.updateTable('inbox').set({ releasedTo }).where('id', '=', row.id).execute()
          continue
        }
        const handbacks = await model.listHandbacks(triggerId)
        const note = handbacks.length ? `\n\n相关工单已交回：\n${handbacks.map(item => `${item.ticketId}：${item.reason}`).join('\n')}` : ''
        for (const row of group) {
          await trx
            .updateTable('inbox')
            .set({
              type: storedRole.orchestrator,
              status: 'pending',
              doneAt: null,
              deliveryState: 'queued',
              deliveredAt: null,
              message: note ? `${row.message}${note}` : row.message,
              releasedAt: at,
              releaseReason: `ticket_ended:${status}`,
              releasedTo: 'orchestrator',
              nextRetryAt: null,
              deliveryError: null,
            })
            .where('id', '=', row.id)
            .execute()
          result.retargeted.push(row.id)
        }
        await new TriggerRoute(trx).markRequeued(triggerId, at)
        result.requeued.push(triggerId)
      }
      return result
    })
  }

  async queueReassessment(triggerId: string, at: string): Promise<boolean> {
    return this.inTransaction(async (trx) => {
      const model = new TriggerRoute(trx)
      const route = await model.route(triggerId)
      if (route?.requeuedAt)
        return false
      const trigger = await trx.selectFrom('trigger').selectAll().where('id', '=', triggerId).executeTakeFirst()
      if (!trigger)
        return false
      const primary = await trx.selectFrom('trigger_thread').select('threadId').where('triggerId', '=', triggerId).where('relation', '=', 'primary').executeTakeFirst()
      const thread = primary ? await trx.selectFrom('thread').selectAll().where('id', '=', primary.threadId).executeTakeFirst() : undefined
      const handbacks = await model.listHandbacks(triggerId)
      const reasons = handbacks.map(item => `${item.ticketId}：${item.reason}`).join('\n')
      await new Inbox(trx).enqueue({
        id: `${triggerId}:inbox:main:reassess`,
        type: 'orchestrator',
        origin: 'channel',
        kind: 'trigger',
        message: `相关工单都已交回这条消息，请重新评估归属：\n${reasons}\n\n原消息：\n${trigger.text}`,
        title: thread?.title ?? null,
        projectId: thread?.projectId ?? null,
        ticketId: null,
        triggerId,
        threadId: primary?.threadId ?? null,
      })
      await model.markRequeued(triggerId, at)
      return true
    })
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
  const entries = fanouts.map(row => ({ ticketId: row.ticketId, role: row.role, relation: row.relation, createdAt: row.createdAt }))
  const compact = entries.map(({ ticketId, role, createdAt }) => ({ ticketId, role, createdAt }))
  return {
    triggerId: route.triggerId,
    fanout: fanouts.map(row => row.ticketId),
    fanouts: compact,
    entries,
    handbacks: handbacks.map(row => ({ ticketId: row.ticketId, reason: row.reason, at: row.at })),
    requeued: route.requeuedAt !== null,
    requeuedAt: route.requeuedAt,
    createdAt: route.createdAt,
    at: route.createdAt,
  }
}
