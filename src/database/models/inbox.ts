import type { Kysely, Selectable } from 'kysely'
import type { InboxAnsweredBy, InboxOrigin, InboxRow, InboxTarget } from '@/database/inbox-roles'
import type { DB, InboxReplyPurpose } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { sql } from 'kysely'
import { Model } from 'kysely-model'
import { inboxRow, storedRole } from '@/database/inbox-roles'
import { DeliveryAck } from '@/database/models/delivery-ack'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'

type NewMessage = Pick<InboxRow, 'type' | 'origin' | 'message'> & Partial<InboxRow>

export type InboxScope
  = | { type: 'orchestrator', mainAgentId?: string | null }
    | { type: 'reception', mainAgentId?: string | null }
    | { type: 'manager', projectId: string }

function isDefaultMainScope(mainAgentId?: string | null): boolean {
  return !mainAgentId || mainAgentId === DEFAULT_MAIN_AGENT_ID
}

function matchesMainAgent(rowMainAgentId: string | null | undefined, scopeMainAgentId?: string | null): boolean {
  if (isDefaultMainScope(scopeMainAgentId))
    return !rowMainAgentId || rowMainAgentId === DEFAULT_MAIN_AGENT_ID
  return rowMainAgentId === scopeMainAgentId
}

export class Inbox extends Model<DB, 'inbox'> {
  constructor(db: Kysely<DB>) {
    super(db, 'inbox', 'id')
  }

  async nextSeq(): Promise<number> {
    const row = await this.db
      .selectFrom('inbox')
      .select(this.db.fn.max('seq').as('max'))
      .executeTakeFirst()
    return Number(row?.max ?? 0) + 1
  }

  async listPending(type: InboxTarget, projectId?: string | null): Promise<InboxRow[]> {
    const query = this.db
      .selectFrom('inbox')
      .selectAll()
      .where('type', '=', storedRole[type])
      .where('status', '=', 'pending')
      .where(eb => eb.or([eb('deliveryState', '!=', 'failed'), eb('nextRetryAt', 'is not', null)]))
    const scoped = projectId === undefined ? query : query.where('projectId', '=', projectId)
    return (await scoped.orderBy('seq').execute()).map(inboxRow)
  }

  async countPending(type: InboxTarget, projectId?: string | null): Promise<number> {
    const query = this.db
      .selectFrom('inbox')
      .select(this.db.fn.countAll<number>().as('count'))
      .where('type', '=', storedRole[type])
      .where('status', '=', 'pending')
      .where(eb => eb.or([eb('deliveryState', '!=', 'failed'), eb('nextRetryAt', 'is not', null)]))
    const scoped = projectId === undefined ? query : query.where('projectId', '=', projectId)
    const row = await scoped.executeTakeFirst()
    return Number(row?.count ?? 0)
  }

  async listPendingAsk(): Promise<InboxRow[]> {
    const rows = await this.db
      .selectFrom('inbox')
      .selectAll()
      .where('type', '=', 'user')
      .where('kind', '=', 'ask')
      .where('status', '=', 'pending')
      .where(eb => eb.or([eb('deliveryState', '!=', 'failed'), eb('nextRetryAt', 'is not', null)]))
      .orderBy('createdAt')
      .execute()
    return rows.map(inboxRow)
  }

  async markRead(ids: string[], readAt: string): Promise<void> {
    if (ids.length === 0)
      return
    await this.db
      .updateTable('inbox')
      .set({ readAt })
      .where('id', 'in', ids)
      .execute()
  }

  async markDone(id: string, doneAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ status: 'done', doneAt })
      .where('id', '=', id)
      .execute()
  }

  async answer(id: string, answer: string, answeredBy: InboxAnsweredBy, answeredAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ answer, answeredBy: storedRole[answeredBy], answeredAt, status: 'done', doneAt: answeredAt })
      .where('id', '=', id)
      .execute()
  }

  async setExternalMessageId(id: string, externalMessageId: string | null): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ externalMessageId })
      .where('id', '=', id)
      .execute()
  }

  async findByExternalMessageId(externalMessageId: string): Promise<InboxRow | undefined> {
    const row = await this.db
      .selectFrom('inbox')
      .selectAll()
      .where('externalMessageId', '=', externalMessageId)
      .orderBy('createdAt', 'desc')
      .executeTakeFirst()
    return row && inboxRow(row)
  }

  async findByTriggerAndPurpose(triggerId: string, replyPurpose: InboxReplyPurpose): Promise<InboxRow | undefined> {
    const row = await this.db
      .selectFrom('inbox')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .where('replyPurpose', '=', replyPurpose)
      .executeTakeFirst()
    return row && inboxRow(row)
  }

  async findLatestResultByTicket(ticketId: string, channelId?: string): Promise<InboxRow | undefined> {
    let query = this.db
      .selectFrom('inbox')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('type', '=', 'user')
      .where('replyPurpose', '=', 'result')
    if (channelId)
      query = query.where('channelId', '=', channelId)
    const row = await query.orderBy('createdAt', 'desc').orderBy('seq', 'desc').executeTakeFirst()
    return row && inboxRow(row)
  }

  async setActionPayload(id: string, actionPayload: string | null): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ actionPayload })
      .where('id', '=', id)
      .execute()
  }

  async recordDeliveryFailure(id: string, deliveryError: string, nextRetryAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set(eb => ({ deliveryState: 'failed', deliveredAt: null, deliveryAttempts: eb('deliveryAttempts', '+', 1), deliveryError, nextRetryAt }))
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
  }

  async recordAttemptFailure(id: string, deliveryError: string, nextRetryAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ deliveryState: 'failed', deliveredAt: null, deliveryError, nextRetryAt })
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
  }

  async markSending(id: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set(eb => ({ deliveryState: 'sending', deliveredAt: null, deliveryAttempts: eb('deliveryAttempts', '+', 1), deliveryError: null, nextRetryAt: null }))
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
  }

  async resetDelivery(id: string, deliveredAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ deliveryState: 'sent', deliveredAt, deliveryAttempts: 0, deliveryError: null, nextRetryAt: null })
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
  }

  async markStalled(id: string, deliveryError: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ deliveryState: 'failed', deliveredAt: null, deliveryError, nextRetryAt: null })
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
  }

  async finishAnswer(id: string, doneAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ status: 'done', doneAt, answerRelayedAt: doneAt, deliveryState: 'sent', deliveredAt: doneAt, deliveryAttempts: 0, deliveryError: null, nextRetryAt: null })
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
  }

  async settleAnswer(id: string, doneAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ status: 'done', doneAt, answerRelayedAt: doneAt, nextRetryAt: null })
      .where('id', '=', id)
      .execute()
  }

  async listRetryable(now: string): Promise<InboxRow[]> {
    const rows = await this.db
      .selectFrom('inbox')
      .selectAll()
      .where('status', '=', 'pending')
      .where('deliveryState', '=', 'failed')
      .where('nextRetryAt', 'is not', null)
      .where('nextRetryAt', '<=', now)
      .orderBy('nextRetryAt')
      .execute()
    return rows.map(inboxRow)
  }

  async escalate(id: string, lastEscalatedAt: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set(eb => ({ escalations: eb('escalations', '+', 1), lastEscalatedAt }))
      .where('id', '=', id)
      .execute()
  }

  async reassign(id: string, type: InboxTarget, refs: { projectId?: string | null } = {}): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ type: storedRole[type], ...refs })
      .where('id', '=', id)
      .execute()
  }

  async findById(id: string): Promise<InboxRow | undefined> {
    const row = await this.db.selectFrom('inbox').selectAll().where('id', '=', id).executeTakeFirst()
    return row && inboxRow(row)
  }

  async listRecent(limit = 100): Promise<InboxRow[]> {
    const rows = await this.db.selectFrom('inbox').selectAll().orderBy('createdAt', 'desc').orderBy('id').limit(Math.max(1, Math.min(1000, limit))).execute()
    return rows.map(inboxRow)
  }

  async listByTriggerIds(triggerIds: readonly string[]): Promise<InboxRow[]> {
    const ids = [...new Set(triggerIds)]
    if (!ids.length)
      return []
    const rows: Selectable<DB['inbox']>[] = []
    for (let index = 0; index < ids.length; index += 400) {
      rows.push(...await this.db
        .selectFrom('inbox')
        .selectAll()
        .where('triggerId', 'in', ids.slice(index, index + 400))
        .orderBy('createdAt', 'desc')
        .orderBy('id')
        .execute())
    }
    rows.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id))
    return rows.map(inboxRow)
  }

  async listBlocked(): Promise<InboxRow[]> {
    const rows = await this.db
      .selectFrom('inbox')
      .selectAll()
      .where(sql<boolean>`"inbox"."doneAt" is null and (
        "inbox"."status" = 'stalled' or (
          "inbox"."status" = 'pending' and (
            "inbox"."deliveryState" = 'failed' or (
              "inbox"."deliveryState" = 'none'
              and "inbox"."deliveryError" is not null
              and "inbox"."deliveryError" <> ''
              and "inbox"."deliveryError" <> 'publishing'
            )
          )
        )
      )`)
      .orderBy('inbox.createdAt', 'desc')
      .orderBy('inbox.id')
      .execute()
    return rows.map(inboxRow)
  }

  async isRoutedToManager(projectId: string, triggerId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('inbox')
      .select('id')
      .where('type', '=', storedRole.manager)
      .where('origin', '=', storedRole.orchestrator)
      .where('projectId', '=', projectId)
      .where('triggerId', '=', triggerId)
      .executeTakeFirst()
    return row !== undefined
  }

  async enqueue(value: NewMessage & Pick<InboxRow, 'kind'>): Promise<InboxRow> {
    if (!['user', 'reception', 'orchestrator', 'manager'].includes(value.type))
      throw new Error('invalid_inbox_recipient')
    const insert = async (trx: Kysely<DB>) => {
      const model = new Inbox(trx)
      if (value.id) {
        const existing = await model.findById(value.id)
        if (existing)
          return existing
        if (value.origin === 'channel' && value.type === 'manager' && value.kind === 'trigger' && value.triggerId) {
          const prior = value.ticketId
            ? await trx.selectFrom('inbox').selectAll().where('triggerId', '=', value.triggerId).where('ticketId', '=', value.ticketId).where('origin', '=', 'channel').where('type', '=', storedRole.manager).where('kind', '=', 'trigger').executeTakeFirst()
            : await trx.selectFrom('inbox').selectAll().where('triggerId', '=', value.triggerId).where('ticketId', 'is', null).where('origin', '=', 'channel').where('type', '=', storedRole.manager).where('kind', '=', 'trigger').executeTakeFirst()
          if (prior)
            return inboxRow(prior)
        }
      }
      const id = value.id ?? randomUUID()
      await model.create({
        id,
        seq: await model.nextSeq(),
        status: 'pending',
        deliveryState: 'queued',
        createdAt: new Date().toISOString(),
        mainAgentId: null,
        projectId: null,
        externalMessageId: null,
        actionKind: null,
        actionPayload: null,
        title: null,
        doneAt: null,
        closedAt: null,
        closedReason: null,
        deliveryError: null,
        nextRetryAt: null,
        deliveredAt: null,
        readAt: null,
        claimedAt: null,
        releasedAt: null,
        releaseReason: null,
        releasedTo: null,
        lastEscalatedAt: null,
        answer: null,
        answeredAt: null,
        triggerId: null,
        threadId: null,
        ticketId: null,
        workerId: null,
        ...value,
        type: storedRole[value.type],
        origin: storedRole[value.origin],
        replyPurpose: value.replyPurpose && value.replyPurpose !== 'attention' ? value.replyPurpose : null,
        dedupeKey: value.dedupeKey ?? null,
        answeredBy: value.answeredBy ? storedRole[value.answeredBy] : null,
      })
      return (await model.findById(id))!
    }
    return this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert)
  }

  async enqueueReply(value: NewMessage & Pick<InboxRow, 'kind'> & { triggerId: string, replyPurpose: InboxReplyPurpose }): Promise<InboxRow> {
    const findExisting = async (trx: Kysely<DB>): Promise<InboxRow | undefined> => {
      const row = await trx
        .selectFrom('inbox')
        .selectAll()
        .where('triggerId', '=', value.triggerId)
        .where('replyPurpose', '=', value.replyPurpose)
        .executeTakeFirst()
      return row && inboxRow(row)
    }
    const insert = async (trx: Kysely<DB>): Promise<InboxRow> => {
      const existing = await findExisting(trx)
      if (existing)
        return existing
      return new Inbox(trx).enqueue(value)
    }
    try {
      return await (this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert))
    }
    catch (error) {
      const existing = await findExisting(this.db)
      if (existing)
        return existing
      throw error
    }
  }

  async enqueueNotice(value: NewMessage & Pick<InboxRow, 'kind'> & {
    replyPurpose: 'notice'
    dedupeKey: string
    channelId: string
    targetType: 'bot' | 'group'
    targetId: string
  }): Promise<InboxRow> {
    const findExisting = async (trx: Kysely<DB>): Promise<InboxRow | undefined> => {
      const row = await trx
        .selectFrom('inbox')
        .selectAll()
        .where('dedupeKey', '=', value.dedupeKey)
        .where('replyPurpose', '=', 'notice')
        .executeTakeFirst()
      return row && inboxRow(row)
    }
    const insert = async (trx: Kysely<DB>): Promise<InboxRow> => {
      const existing = await findExisting(trx)
      if (existing)
        return existing
      return new Inbox(trx).enqueue(value)
    }
    try {
      return await (this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert))
    }
    catch (error) {
      const existing = await findExisting(this.db)
      if (existing)
        return existing
      throw error
    }
  }

  async listByTicket(ticketId: string): Promise<InboxRow[]> {
    const rows = await this.db.selectFrom('inbox').selectAll().where('ticketId', '=', ticketId).orderBy('createdAt').orderBy('seq').execute()
    return rows.map(inboxRow)
  }

  async listTriggerTicketIds(triggerId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('inbox')
      .select('ticketId')
      .distinct()
      .where('triggerId', '=', triggerId)
      .where('ticketId', 'is not', null)
      .execute()
    return rows.flatMap(row => row.ticketId ? [row.ticketId] : [])
  }

  async rewriteTicketNotice(id: string, value: { origin: InboxOrigin, projectId: string, ticketId: string, title: string | null, message: string }): Promise<InboxRow | undefined> {
    await this.db
      .updateTable('inbox')
      .set({
        type: storedRole.manager,
        origin: storedRole[value.origin],
        kind: 'ticket',
        projectId: value.projectId,
        ticketId: value.ticketId,
        title: value.title,
        message: value.message,
        status: 'pending',
        doneAt: null,
        readAt: null,
        deliveryState: 'queued',
        deliveredAt: null,
        deliveryAttempts: 0,
        deliveryError: null,
        nextRetryAt: null,
        closedAt: null,
        closedReason: null,
      })
      .where('id', '=', id)
      .execute()
    await new DeliveryAck(this.db).clear(id)
    return this.findById(id)
  }

  async reopenTrigger(triggerId: string, ticketId: string, message: string, title: string | null, projectId?: string | null, preferredId?: string): Promise<InboxRow | undefined> {
    const run = async (trx: Kysely<DB>): Promise<InboxRow | undefined> => {
      const rows = await trx.selectFrom('inbox').selectAll().where('triggerId', '=', triggerId).where('ticketId', '=', ticketId).where('kind', 'in', ['trigger', 'notice']).orderBy('seq').execute()
      const target = (preferredId ? rows.find(row => row.id === preferredId) : undefined)
        ?? rows.findLast(row => row.kind === 'trigger')
        ?? rows.findLast(row => row.id.startsWith(`${triggerId}:inbox:`))
      if (!target)
        return undefined
      await trx.updateTable('inbox').set({ type: storedRole.manager, ...(projectId !== undefined ? { projectId } : {}), kind: 'trigger', status: 'pending', doneAt: null, readAt: null, claimedAt: null, releasedAt: null, releaseReason: null, releasedTo: null, deliveryState: 'queued', deliveredAt: null, deliveryError: null, nextRetryAt: null, deliveryAttempts: 0, closedAt: null, closedReason: null, message, title }).where('id', '=', target.id).execute()
      return new Inbox(trx).findById(target.id)
    }
    return this.db.isTransaction ? run(this.db) : this.db.transaction().execute(run)
  }

  async reopenForTrigger(value: Pick<InboxRow, 'id' | 'type' | 'origin' | 'kind' | 'mainAgentId' | 'projectId' | 'ticketId' | 'triggerId' | 'threadId' | 'title' | 'message'>): Promise<InboxRow | undefined> {
    const existing = await this.findById(value.id)
    if (!existing)
      return undefined
    await this.db
      .updateTable('inbox')
      .set({
        type: storedRole[value.type],
        origin: storedRole[value.origin],
        kind: value.kind,
        mainAgentId: value.mainAgentId ?? null,
        projectId: value.projectId ?? null,
        ticketId: value.ticketId ?? null,
        triggerId: value.triggerId ?? null,
        threadId: value.threadId ?? null,
        title: value.title ?? null,
        message: value.message,
        status: 'pending',
        doneAt: null,
        readAt: null,
        claimedAt: null,
        releasedAt: null,
        releaseReason: null,
        releasedTo: null,
        deliveryState: 'queued',
        deliveredAt: null,
        deliveryAttempts: 0,
        deliveryError: null,
        nextRetryAt: null,
        closedAt: null,
        closedReason: null,
      })
      .where('id', '=', value.id)
      .execute()
    await new DeliveryAck(this.db).clear(value.id)
    return this.findById(value.id)
  }

  async closePendingForSubscription(ticketId: string, threadId: string, reason: string, at: string): Promise<number> {
    const rows = await this.db
      .selectFrom('inbox')
      .select(['id', 'deliveryState'])
      .where('ticketId', '=', ticketId)
      .where('status', '=', 'pending')
      .where(eb => eb.or([
        eb('threadId', '=', threadId),
        eb('triggerId', 'in', eb.selectFrom('trigger_thread').select('triggerId').where('threadId', '=', threadId)),
      ]))
      .execute()
    if (!rows.length)
      return 0
    const ids = rows.map(row => row.id)
    await this.db
      .updateTable('inbox')
      .set({ status: 'cancelled', closedAt: at, closedReason: reason, doneAt: null, nextRetryAt: null, deliveryError: null })
      .where('id', 'in', ids)
      .execute()
    const unfinished = rows.filter(row => ['queued', 'sending', 'failed'].includes(row.deliveryState)).map(row => row.id)
    if (unfinished.length) {
      await this.db
        .updateTable('inbox')
        .set({ deliveryState: 'cancelled' })
        .where('id', 'in', unfinished)
        .execute()
    }
    return ids.length
  }

  async cancelReassessment(triggerId: string, at: string): Promise<void> {
    await this.db
      .updateTable('inbox')
      .set({ status: 'cancelled', deliveryState: 'cancelled', closedAt: at, closedReason: 'reevaluated_by_user', doneAt: null, nextRetryAt: null, deliveryError: null })
      .where('id', '=', `${triggerId}:inbox:main:reassess`)
      .where('status', '=', 'pending')
      .execute()
  }

  async listScoped(scope: InboxScope): Promise<InboxRow[]> {
    if (!['reception', 'orchestrator', 'manager'].includes(scope.type))
      throw new Error('invalid_inbox_recipient')
    const base = () => this.db.selectFrom('inbox').selectAll().where('status', '=', 'pending')
    const incoming = base().where('type', '=', storedRole[scope.type])
    const undelivered = base().where('type', '=', 'user').where('kind', '=', 'notice').where('deliveryState', '=', 'failed').where('nextRetryAt', 'is', null)
    const scopeMain = <T extends typeof incoming>(q: T, mainAgentId?: string | null) =>
      isDefaultMainScope(mainAgentId)
        ? q.where(eb => eb.or([eb('mainAgentId', 'is', null), eb('mainAgentId', '=', DEFAULT_MAIN_AGENT_ID)]))
        : q.where('mainAgentId', '=', mainAgentId!)
    const [own, failed] = await Promise.all([
      scope.type === 'manager'
        ? incoming.where('projectId', '=', scope.projectId).execute()
        : scopeMain(incoming, scope.mainAgentId).execute(),
      scope.type === 'manager'
        ? undelivered.where('projectId', '=', scope.projectId).execute()
        : scope.type === 'reception'
          ? scopeMain(undelivered.where('origin', '=', 'reception').where('projectId', 'is', null), scope.mainAgentId).execute()
          : scopeMain(undelivered.where('origin', '!=', 'reception').where('projectId', 'is', null), scope.mainAgentId).execute(),
    ])
    return [...own, ...failed].map(inboxRow).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.seq - b.seq)
  }

  owns(row: Pick<InboxRow, 'type' | 'origin' | 'kind' | 'status' | 'deliveryState' | 'nextRetryAt' | 'mainAgentId' | 'projectId'>, scope: InboxScope): boolean {
    if (!['reception', 'orchestrator', 'manager'].includes(scope.type))
      return false
    const scoped = scope.type === 'manager'
      ? row.projectId === scope.projectId
      : matchesMainAgent(row.mainAgentId, scope.mainAgentId)
    if (row.type === scope.type)
      return scoped
    if (row.type === 'user' && row.kind === 'notice' && row.status === 'pending' && row.deliveryState === 'failed' && row.nextRetryAt === null && scoped) {
      if (scope.type === 'reception')
        return row.origin === 'reception' && row.projectId === null
      if (scope.type === 'orchestrator')
        return row.origin !== 'reception' && row.projectId === null
      return true
    }
    return false
  }

  async completeScoped(ids: string[], scope: InboxScope, now: string): Promise<number> {
    if (!ids.length)
      return 0
    return this.db.transaction().execute(async (trx) => {
      const model = new Inbox(trx)
      const rows = await trx.selectFrom('inbox').selectAll().where('id', 'in', [...new Set(ids)]).execute()
      if (rows.length !== new Set(ids).size || rows.some(row => !model.owns(inboxRow(row), scope)))
        throw new Error('收件箱不存在或不属于当前身份')
      if (rows.some(row => row.status === 'pending' && row.kind === 'ask' && !row.answer))
        throw new Error('answer_required')
      const result = await trx.updateTable('inbox').set({ status: 'done', doneAt: now }).where('id', 'in', ids).where('status', '=', 'pending').executeTakeFirst()
      return Number(result.numUpdatedRows)
    })
  }

  async answerScoped(id: string, text: string, scope: InboxScope, now: string): Promise<InboxRow> {
    return this.db.transaction().execute(async (trx) => {
      const model = new Inbox(trx)
      const row = await model.findById(id)
      if (!row || !model.owns(row, scope) || row.kind !== 'ask' || row.status !== 'pending')
        throw new Error('只能回答指向当前身份的 pending ask')
      await model.answer(id, text, scope.type, now)
      return row
    })
  }

  async escalateScoped(id: string, scope: InboxScope, now: string): Promise<InboxRow> {
    return this.db.transaction().execute(async (trx) => {
      const model = new Inbox(trx)
      const row = await model.findById(id)
      if (!row || !model.owns(row, scope) || row.kind !== 'ask' || row.status !== 'pending')
        throw new Error('只能升级指向当前身份的 pending ask')
      if (scope.type === 'orchestrator' || scope.type === 'reception')
        throw new Error('主编排应通过 ask_user 询问人，不能自动升级')
      const ticketMainAgentId = row.mainAgentId
        ?? (row.ticketId ? (await trx.selectFrom('ticket').select('mainAgentId').where('id', '=', row.ticketId).executeTakeFirst())?.mainAgentId ?? null : null)
      await trx.updateTable('inbox').set(eb => ({ type: storedRole.orchestrator, mainAgentId: ticketMainAgentId, escalations: eb('escalations', '+', 1), lastEscalatedAt: now, readAt: null, deliveryState: 'queued', deliveryAttempts: 0, deliveredAt: null, deliveryError: null, nextRetryAt: null })).where('id', '=', id).execute()
      return (await model.findById(id))!
    })
  }

  async answerByUser(id: string, answer: string, answeredAt: string): Promise<InboxRow | undefined> {
    const row = await this.db.updateTable('inbox').set({ answer, answeredBy: 'user', answeredAt, status: 'done', doneAt: answeredAt }).where('id', '=', id).where('type', '=', 'user').where('kind', '=', 'ask').where('status', '=', 'pending').where(eb => eb.or([eb('deliveryState', '!=', 'failed'), eb('nextRetryAt', 'is not', null)])).returningAll().executeTakeFirst()
    return row && inboxRow(row)
  }

  async dismissScoped(id: string, scope: InboxScope, reason: string, closedAt: string): Promise<InboxRow | undefined> {
    return this.db.transaction().execute(async (trx) => {
      const model = new Inbox(trx)
      const row = await model.findById(id)
      if (!row || row.kind !== 'ask')
        return undefined
      const sameScope = scope.type === 'manager'
        ? row.projectId === scope.projectId
        : matchesMainAgent(row.mainAgentId, scope.mainAgentId)
      const canDismiss = model.owns(row, scope)
        || (row.origin === scope.type && sameScope)
        || ((scope.type === 'reception' || scope.type === 'orchestrator') && row.type === 'user' && sameScope)
      if (!canDismiss)
        throw new Error('无权关闭或撤回该 ask')
      if (row.status !== 'pending')
        return undefined
      const updated = await trx
        .updateTable('inbox')
        .set({
          status: 'cancelled',
          closedAt,
          closedReason: reason.trim() || 'dismissed_by_agent',
          deliveryState: 'cancelled',
          nextRetryAt: null,
          deliveryError: null,
        })
        .where('id', '=', id)
        .where('status', '=', 'pending')
        .returningAll()
        .executeTakeFirst()
      return updated && inboxRow(updated)
    })
  }

  async dismissByUser(id: string, reason: string, closedAt: string): Promise<InboxRow | undefined> {
    const row = await this.db
      .updateTable('inbox')
      .set({
        status: 'cancelled',
        closedAt,
        closedReason: reason.trim() || 'user_dismissed',
        deliveryState: 'cancelled',
        nextRetryAt: null,
        deliveryError: null,
      })
      .where('id', '=', id)
      .where('type', '=', 'user')
      .where('kind', '=', 'ask')
      .where('status', '=', 'pending')
      .returningAll()
      .executeTakeFirst()
    return row && inboxRow(row)
  }

  async closeRelatedPendingAsks(source: InboxRow, closedAt: string, reason: string): Promise<number> {
    if (source.kind !== 'ask')
      return 0
    let query = this.db
      .updateTable('inbox')
      .set({
        status: 'cancelled',
        closedAt,
        closedReason: reason,
        deliveryState: 'cancelled',
        nextRetryAt: null,
        deliveryError: null,
      })
      .where('id', '!=', source.id)
      .where('kind', '=', 'ask')
      .where('status', '=', 'pending')
    if (source.ticketId) {
      query = query.where('ticketId', '=', source.ticketId)
    }
    else if (source.threadId) {
      query = query.where('threadId', '=', source.threadId)
    }
    else if (source.triggerId) {
      query = query.where('triggerId', '=', source.triggerId)
    }
    else {
      return 0
    }
    if (source.type === 'user')
      query = query.where('type', 'in', [storedRole.reception, storedRole.orchestrator, storedRole.manager, 'user'])
    else
      query = query.where('type', '=', 'user')
    const result = await query.executeTakeFirst()
    return Number(result.numUpdatedRows ?? 0)
  }

  async enqueueAnswer(row: InboxRow): Promise<void> {
    if (!row.answer || !row.answeredBy || (row.origin !== 'reception' && row.origin !== 'orchestrator' && row.origin !== 'manager'))
      return
    const origin = row.answeredBy === 'user' ? 'channel' : row.answeredBy
    await this.enqueue({ id: `supermesh:answer:${row.id}`, type: row.origin, origin, kind: 'notice', title: row.title, message: row.answer, mainAgentId: row.mainAgentId, projectId: row.projectId, ticketId: row.ticketId, workerId: row.workerId, threadId: row.threadId, triggerId: row.triggerId })
  }

  async listAnswered(): Promise<InboxRow[]> {
    const rows = await this.db.selectFrom('inbox').selectAll().where('kind', '=', 'ask').where('answer', 'is not', null).where('answerRelayedAt', 'is', null).where('status', '=', 'done').orderBy('seq').execute()
    return rows.map(inboxRow)
  }

  async relayAnswer(id: string, reason: string, doneAt: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const model = new Inbox(trx)
      const row = await model.findById(id)
      if (!row?.answer || row.answerRelayedAt)
        return
      await model.enqueue({
        id: `supermesh:answer-relay:${row.id}`,
        type: row.projectId ? 'manager' : 'orchestrator',
        mainAgentId: row.mainAgentId,
        projectId: row.projectId,
        origin: 'system',
        kind: 'notice',
        ticketId: row.ticketId,
        title: '答案未送达',
        message: `${reason}：${row.answer}`,
      })
      await model.settleAnswer(row.id, doneAt)
    })
  }

  async returnPendingTicket(ticketId: string, reason: string, now: string): Promise<void> {
    const close = async (trx: Kysely<DB>): Promise<void> => {
      const rows = await trx.selectFrom('inbox').select(['id', 'deliveryState']).where('ticketId', '=', ticketId).where('status', '=', 'pending').where('kind', '!=', 'trigger').execute()
      if (!rows.length)
        return
      const ids = rows.map(row => row.id)
      await trx.updateTable('inbox').set({ status: 'cancelled', closedAt: now, closedReason: reason.trim() || 'ticket_cancelled' }).where('id', 'in', ids).execute()
      const unfinished = rows.filter(row => ['queued', 'sending', 'failed'].includes(row.deliveryState)).map(row => row.id)
      if (unfinished.length)
        await trx.updateTable('inbox').set({ deliveryState: 'cancelled', nextRetryAt: null, deliveryError: null }).where('id', 'in', unfinished).execute()
    }
    return this.db.isTransaction ? close(this.db) : this.db.transaction().execute(close)
  }

  async listDelivery(): Promise<InboxRow[]> {
    const rows = await this.db.selectFrom('inbox').selectAll().where('type', 'in', [storedRole.reception, storedRole.orchestrator, storedRole.manager]).where('status', '=', 'pending').orderBy('seq').execute()
    return rows.map(inboxRow)
  }

  async hasPendingHumanTrigger(ticketId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('inbox')
      .innerJoin('trigger', 'trigger.id', 'inbox.triggerId')
      .select('inbox.id')
      .where('inbox.ticketId', '=', ticketId)
      .where('inbox.type', '=', storedRole.manager)
      .where('inbox.kind', '=', 'trigger')
      .where('inbox.status', '=', 'pending')
      .where('trigger.human', '=', 1)
      .executeTakeFirst()
    return Boolean(row)
  }

  async listOutgoing(): Promise<InboxRow[]> {
    const rows = await this.db
      .selectFrom('inbox')
      .selectAll()
      .where('type', '=', 'user')
      .where(eb => eb.or([eb('triggerId', 'is not', null), eb('replyPurpose', '=', 'notice'), eb('replyPurpose', '=', 'result')]))
      .where('kind', 'in', ['notice', 'ask'])
      .where('status', '=', 'pending')
      .where(eb => eb.or([eb('kind', '!=', 'ask'), eb('deliveryState', '!=', 'sent')]))
      .orderBy('seq')
      .execute()
    return rows.map(inboxRow)
  }

  async enqueueAsk(value: NewMessage): Promise<InboxRow> {
    const insert = async (trx: Kysely<DB>) => {
      let query = trx.selectFrom('inbox').selectAll().where('kind', '=', 'ask').where('status', '=', 'pending').where(eb => eb.or([eb('deliveryState', '!=', 'failed'), eb('nextRetryAt', 'is not', null)])).where('origin', '=', storedRole[value.origin])
      if (value.workerId)
        query = query.where('workerId', '=', value.workerId)
      else if (value.origin === 'manager' && value.ticketId)
        query = query.where('projectId', value.projectId ? '=' : 'is', value.projectId ?? null).where('ticketId', '=', value.ticketId)
      else query = query.where('projectId', value.projectId ? '=' : 'is', value.projectId ?? null).where('triggerId', value.triggerId ? '=' : 'is', value.triggerId ?? null).where('message', '=', value.message)
      const pending = await query.executeTakeFirst()
      if (pending) {
        if (pending.message !== value.message)
          throw new Error(`当前工作线已有 pending ask：${pending.id}`)
        return inboxRow(pending)
      }
      return new Inbox(trx).enqueue({ ...value, kind: 'ask' })
    }
    return this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert)
  }
}
