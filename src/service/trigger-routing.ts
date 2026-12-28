import type { Kysely } from 'kysely'
import type { ThreadRow, TicketRow, TriggerRow } from '@/channel/_shared/types'
import type { InboxRow } from '@/database/inbox-roles'
import type { FanoutInput, TriggerRouteState } from '@/database/models/trigger-route'
import type { DB, TicketThreadRelation } from '@/database/types'
import type { TriggerTarget } from '@/service/courier.types'
import type { TriggerDispositionView, TriggerTraceView } from '@/types/trigger-trace'
import { db } from '@/database'
import { Inbox } from '@/database/models/inbox'
import { Thread } from '@/database/models/thread'
import { Ticket } from '@/database/models/ticket'
import { TicketThread } from '@/database/models/ticket-thread'
import { Trigger } from '@/database/models/trigger'
import { TriggerDisposition } from '@/database/models/trigger-disposition'
import { TriggerRoute } from '@/database/models/trigger-route'
import { processing } from '@/service/processing'
import { planSubscriptionRecipients, quotedTicketIds, reviveTicketFromFollowup } from '@/service/ticket-revival'
import { admissionReason, conciseReason } from '@/utils/disposition'
import { defineService } from '@/utils/service'

const CLOSED_STATUS: readonly TicketRow['status'][] = ['done', 'cancelled']

export function isLiveTicket(ticket: Pick<TicketRow, 'status'>): boolean {
  return !CLOSED_STATUS.includes(ticket.status)
}

export function ticketTarget(ticket: Pick<TicketRow, 'id' | 'projectId'>): TriggerTarget {
  return { key: `${ticket.projectId}:ticket:${ticket.id}`, type: 'manager', projectId: ticket.projectId, ticketId: ticket.id }
}

type FollowupState = 'delivered' | 'read' | 'claimed' | 'handed-back' | 'released' | 'returned' | 'context' | 'resolved'

export interface FollowupOwnerView {
  ticketId: string
  role: 'manager'
  read: boolean
  claimed: boolean
}

export interface FollowupView {
  relation: TicketThreadRelation | null
  state: FollowupState
  read: boolean
  claimed: boolean
  owners: FollowupOwnerView[]
  owner: { role: 'manager' | 'orchestrator', ticketId: string | null } | null
  ownerRole: 'manager' | 'orchestrator' | null
  ownerTicketId: string | null
  needsAction: boolean
}

export interface TriggerDeliveryEntry {
  target: TriggerTarget
  inboxId?: string
  origin: 'channel' | 'system'
  kind: 'trigger' | 'notice'
  title?: string | null
  message: string
  threadId?: string | null
  reason: string
}

function models(trx: Kysely<DB>) {
  return {
    inbox: new Inbox(trx),
    thread: new Thread(trx),
    ticket: new Ticket(trx),
    trigger: new Trigger(trx),
    route: new TriggerRoute(trx),
    disposition: new TriggerDisposition(trx),
    links: new TicketThread(trx),
  }
}

type Models = ReturnType<typeof models>

function transact<T>(work: (models: Models) => Promise<T>): Promise<T> {
  return db.transaction().execute(trx => work(models(trx)))
}

function readModels(): Models {
  return models(db)
}

async function ownersWithin(m: Models, trigger: TriggerRow): Promise<string[]> {
  if (!trigger.human)
    return []
  return (await m.route.owners(trigger.id)).map(owner => owner.ticketId)
}

async function deliverWithin(
  m: Models,
  triggerId: string,
  entries: TriggerDeliveryEntry[],
  evaluationReason: string,
  at: string,
  reopen = false,
): Promise<{ created: number }> {
  const pending: { entry: TriggerDeliveryEntry, inboxId: string, reopened: boolean }[] = []
  for (const entry of entries) {
    const inboxId = entry.inboxId ?? `${triggerId}:inbox:${entry.target.key}`
    const existing = await m.inbox.findById(inboxId)
    if (existing) {
      if (!reopen || (existing.status === 'pending' && existing.releasedAt === null))
        continue
      pending.push({ entry, inboxId, reopened: true })
      continue
    }
    pending.push({ entry, inboxId, reopened: false })
  }
  if (!pending.length)
    return { created: 0 }
  await m.disposition.appendIfLatestDiffers({ triggerId, stage: 'evaluation', outcome: 'entered', reason: evaluationReason, at })
  for (const { entry, inboxId, reopened } of pending) {
    const payload = {
      id: inboxId,
      type: entry.target.type,
      origin: entry.origin,
      kind: entry.kind,
      mainAgentId: entry.target.mainAgentId ?? null,
      message: entry.message,
      title: entry.title ?? null,
      projectId: entry.target.projectId,
      ticketId: entry.target.ticketId,
      triggerId,
      threadId: entry.threadId ?? null,
    }
    if (reopened)
      await m.inbox.reopenForTrigger(payload)
    else
      await m.inbox.enqueue(payload)
    await m.disposition.append({
      triggerId,
      stage: 'delivery',
      outcome: 'queued',
      reason: entry.reason,
      at,
      ticketId: entry.target.ticketId,
    })
  }
  return { created: pending.length }
}

async function queueReassessmentWithin(m: Models, trigger: TriggerRow, at: string): Promise<boolean> {
  const state = await m.route.find(trigger.id)
  if (!state || state.requeued)
    return false
  const thread = await m.thread.findById(trigger.threadId)
  const reasons = state.handbacks.map(item => `${item.ticketId}：${item.reason}`).join('\n')
  await m.inbox.enqueue({
    id: `${trigger.id}:inbox:main:reassess`,
    type: 'orchestrator',
    origin: 'channel',
    kind: 'trigger',
    message: `相关工单都已交回这条消息，请重新评估归属：\n${reasons}\n\n原消息：\n${trigger.text}`,
    title: thread?.title ?? null,
    projectId: thread?.projectId ?? null,
    ticketId: null,
    triggerId: trigger.id,
    threadId: trigger.threadId,
  })
  await m.route.markRequeued(trigger.id, at)
  return true
}

function evaluationLabel(targets: TriggerTarget[]): string {
  const labels = targets.map((target) => {
    if (target.type === 'orchestrator')
      return '主编排'
    if (target.ticketId)
      return `工单 ${target.ticketId}`
    return '项目编排'
  })
  return `进入评估：${[...new Set(labels)].join('、')}`
}

export const triggerRouting = defineService({
  ticketTarget,
  isLiveTicket,
  async state(triggerId: string) {
    const trigger = await db.trigger.findById(triggerId)
    return trigger ? { trigger, state: await db.triggerRoute.find(trigger.id) } : undefined
  },
  async recordAdmission(triggerId: string, outcome: string, reason: string, at = new Date().toISOString()): Promise<boolean> {
    const changed = await db.triggerDisposition.appendIfLatestDiffers({ triggerId, stage: 'admission', outcome, reason, at })
    if (!changed)
      return false
    if (outcome !== 'admitted')
      await db.triggerDisposition.appendIfLatestDiffers({ triggerId, stage: 'evaluation', outcome: 'skipped', reason: '未通过来源准入，未进入评估', at })
    return true
  },
  async recordAdmitted(triggerId: string, reason: string, at = new Date().toISOString()): Promise<boolean> {
    return triggerRouting.recordAdmission(triggerId, 'admitted', reason, at)
  },
  async recordRejected(triggerId: string, code: string, at = new Date().toISOString()): Promise<boolean> {
    return triggerRouting.recordAdmission(triggerId, code, admissionReason(code), at)
  },
  async recordDeferred(triggerId: string, reason = '全局处理已暂停，恢复后重新评估', at = new Date().toISOString()): Promise<void> {
    await db.triggerDisposition.appendIfLatestDiffers({ triggerId, stage: 'evaluation', outcome: 'paused', reason, at })
  },
  async recordEvaluationSkipped(triggerId: string, reason: string, at = new Date().toISOString()): Promise<void> {
    await db.triggerDisposition.appendIfLatestDiffers({ triggerId, stage: 'evaluation', outcome: 'skipped', reason, at })
  },
  async recordTicket(triggerId: string, ticketId: string, at = new Date().toISOString(), note?: string): Promise<void> {
    const detail = note ? conciseReason(note, '', 120) : ''
    await db.triggerDisposition.append({
      triggerId,
      stage: 'ticket',
      outcome: 'created',
      reason: detail ? `已创建工单 ${ticketId}：${detail}` : `已创建工单 ${ticketId}`,
      at,
      ticketId,
    })
  },
  async recordApprovalDenied(triggerId: string, code: string, actorName?: string, at = new Date().toISOString()): Promise<void> {
    const actor = actorName?.trim()
    await db.triggerDisposition.append({
      triggerId,
      stage: 'approval',
      outcome: code,
      reason: actor ? `${actor} 不是管理员，不能审批建单；请由管理员确认` : `${admissionReason(code)}；审批未通过`,
      at,
    })
  },
  async recordFanout(triggerId: string, entries: (FanoutInput | string)[]): Promise<TriggerRouteState | undefined> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger)
      return undefined
    const normalized = entries.map((entry): FanoutInput => typeof entry === 'string' ? { ticketId: entry, role: 'follow' } : entry)
    return db.triggerRoute.ensureFanout(trigger.id, normalized, new Date().toISOString())
  },
  async deliver(triggerId: string, entries: TriggerDeliveryEntry[], evaluationReason?: string, at = new Date().toISOString(), options?: { reopen?: boolean }): Promise<{ created: number }> {
    if (await processing.isPaused()) {
      await triggerRouting.recordDeferred(triggerId, undefined, at)
      return { created: 0 }
    }
    const targets = entries.map(entry => entry.target)
    return transact(m => deliverWithin(m, triggerId, entries, evaluationReason ?? evaluationLabel(targets), at, options?.reopen ?? false))
  },
  async isContextOnly(triggerId: string, ticketId: string): Promise<boolean> {
    return (await db.triggerRoute.relationOf(triggerId, ticketId)) === 'context'
  },
  async deliverToTicket(triggerId: string, thread: ThreadRow, ticket: TicketRow, title: string, message: string, relation: TicketThreadRelation): Promise<void> {
    const context = relation === 'context'
    await triggerRouting.deliver(triggerId, [{
      target: ticketTarget(ticket),
      origin: 'channel',
      kind: context ? 'notice' : 'trigger',
      title: context ? `仅上下文 · ${title}` : title,
      message,
      threadId: thread.id,
      reason: context ? `仅上下文投递：${ticket.id}` : `发给工单 ${ticket.id} 的项目编排`,
    }], context ? `仅上下文投递：工单 ${ticket.id}` : evaluationLabel([ticketTarget(ticket)]))
  },
  async owners(triggerId: string): Promise<string[]> {
    const trigger = await db.trigger.findById(triggerId)
    return trigger ? ownersWithin(readModels(), trigger) : []
  },
  async traces(triggerIds?: string[]): Promise<TriggerTraceView[]> {
    const ids = triggerIds ?? (await db.trigger.listRecent(1000)).map(row => row.id)
    if (!ids.length)
      return []
    const [routes, dispositions] = await Promise.all([
      db.triggerRoute.listStates(ids),
      db.triggerDisposition.listByTriggers(ids),
    ])
    const dispositionsByTrigger = new Map<string, TriggerDispositionView[]>()
    for (const row of dispositions) {
      const entry: TriggerDispositionView = {
        id: row.id,
        triggerId: row.triggerId,
        stage: row.stage,
        outcome: row.outcome,
        reason: row.reason,
        at: row.at,
        ticketId: row.ticketId,
      }
      const list = dispositionsByTrigger.get(row.triggerId)
      if (list)
        list.push(entry)
      else
        dispositionsByTrigger.set(row.triggerId, [entry])
    }
    const traces: TriggerTraceView[] = []
    for (const triggerId of ids) {
      const route = routes.get(triggerId)
      const rows = dispositionsByTrigger.get(triggerId) ?? []
      if (!route && !rows.length)
        continue
      traces.push({
        triggerId,
        requeued: route?.requeued ?? false,
        requeuedAt: route?.requeuedAt ?? null,
        fanout: route?.fanouts ?? [],
        handbacks: route?.handbacks ?? [],
        dispositions: rows,
      })
    }
    return traces
  },
  async dispatchToSubscribedTickets(triggerId: string, thread: ThreadRow, ticketsOrTitle: TicketRow[] | string, titleOrMessage: string, explicitMessage?: string): Promise<boolean> {
    if (await processing.isPaused()) {
      await triggerRouting.recordDeferred(triggerId)
      return true
    }
    const title = typeof ticketsOrTitle === 'string' ? ticketsOrTitle : titleOrMessage
    const message = typeof ticketsOrTitle === 'string' ? titleOrMessage : explicitMessage ?? title
    const passedTickets = Array.isArray(ticketsOrTitle) ? ticketsOrTitle : undefined
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger || !trigger.human)
      return false
    const state = await db.triggerRoute.find(trigger.id)
    if (state?.requeued)
      return true
    const links = await db.ticketThread.listByThread(thread.id)
    const relationByTicket = new Map(links.map(link => [link.ticketId, link.relation]))
    const candidates = passedTickets ?? (await Promise.all(links.map(link => db.ticket.findById(link.ticketId)))).filter((ticket): ticket is TicketRow => ticket !== undefined)
    const live = candidates.filter(ticket => isLiveTicket(ticket))
    const full = live.filter(ticket => relationByTicket.get(ticket.id) !== 'context')
    const context = live.filter(ticket => relationByTicket.get(ticket.id) === 'context')
    let plannedRevive: TicketRow[] = []
    if (!state) {
      const subscribed = candidates.filter(ticket => relationByTicket.get(ticket.id) !== 'context')
      const pointedTicketIds = await quotedTicketIds(trigger.channelId, trigger.id)
      const plan = planSubscriptionRecipients({
        tickets: subscribed,
        human: true,
        fresh: true,
        body: trigger.text,
        pointedTicketIds,
      })
      plannedRevive = plan.revive
    }
    if (!state && !plannedRevive.length && !full.length && !context.length)
      return false
    const revived: TicketRow[] = []
    for (const ticket of plannedRevive) {
      if (await reviveTicketFromFollowup({ ticket, triggerId: trigger.id, body: trigger.text, at: trigger.at }))
        revived.push(ticket)
    }
    return transact(async (m) => {
      const current = await m.route.find(trigger.id)
      let allowedFull: TicketRow[]
      let allowedContext: TicketRow[] = []
      let allowedRevive: TicketRow[] = []
      if (current) {
        const returned = new Set(current.handbacks.map(item => item.ticketId))
        allowedFull = full.filter(ticket => current.fanout.includes(ticket.id) && !returned.has(ticket.id))
        allowedRevive = revived.filter(ticket => current.fanout.includes(ticket.id) && !returned.has(ticket.id))
      }
      else {
        allowedFull = full
        allowedContext = context
        allowedRevive = revived
        if (allowedRevive.length || allowedFull.length || allowedContext.length) {
          await m.route.ensureFanout(trigger.id, [
            ...allowedRevive.map(ticket => ({ ticketId: ticket.id, role: 'revive' as const, relation: relationByTicket.get(ticket.id) ?? 'followed' })),
            ...allowedFull.map(ticket => ({ ticketId: ticket.id, role: 'follow' as const, relation: relationByTicket.get(ticket.id) ?? 'followed' })),
            ...allowedContext.map(ticket => ({ ticketId: ticket.id, role: 'follow' as const, relation: 'context' as const })),
          ], new Date().toISOString())
        }
      }
      const at = new Date().toISOString()
      const entries: TriggerDeliveryEntry[] = [
        ...allowedRevive.map(ticket => ({
          target: ticketTarget(ticket),
          origin: 'channel' as const,
          kind: 'trigger' as const,
          title,
          message,
          threadId: thread.id,
          reason: `发给工单 ${ticket.id} 的项目编排，并重新唤醒该工单`,
        })),
        ...allowedFull.map(ticket => ({
          target: ticketTarget(ticket),
          origin: 'channel' as const,
          kind: 'trigger' as const,
          title,
          message,
          threadId: thread.id,
          reason: `发给工单 ${ticket.id} 的项目编排`,
        })),
        ...allowedContext.map(ticket => ({
          target: ticketTarget(ticket),
          origin: 'channel' as const,
          kind: 'notice' as const,
          title: `仅上下文 · ${title}`,
          message,
          threadId: thread.id,
          reason: `仅上下文投递：${ticket.id}`,
        })),
      ]
      if (entries.length)
        await deliverWithin(m, trigger.id, entries, evaluationLabel(entries.map(entry => entry.target)), at)
      if (current)
        return current.entries.some(item => item.relation !== 'context') || allowedFull.length > 0 || allowedRevive.length > 0
      return allowedFull.length > 0 || allowedRevive.length > 0
    })
  },
  async handback(ticketId: string, triggerId: string, reason: string, actor?: { role: 'manager' | 'worker' }) {
    const trimmed = reason.trim()
    if (!trimmed)
      throw new Error('交回触发必须说明原因')
    const clean = conciseReason(trimmed, trimmed, 200)
    return transact(async (m) => {
      const [ticket, trigger] = await Promise.all([m.ticket.findById(ticketId), m.trigger.findById(triggerId)])
      if (!ticket || !trigger)
        throw new Error('工单或触发不存在')
      if (!trigger.human)
        throw new Error('只有人的消息需要判断归属，机器人消息只作上下文')
      if (ticket.status === 'cancelled')
        throw new Error('已取消的工单不再判断触发归属')
      const mails = (await m.inbox.listByTicket(ticketId)).filter(row => row.triggerId === triggerId && row.kind === 'trigger')
      const relation = await m.route.relationOf(trigger.id, ticketId)
      if (relation === 'context')
        throw new Error('仅上下文订阅不能接手或交回触发')
      let state = await m.route.find(trigger.id)
      if (!state) {
        if (!mails.length)
          throw new Error('该触发未投递给此工单')
        state = await m.route.ensureFanout(trigger.id, [{ ticketId, role: 'follow' }], new Date().toISOString())
      }
      if (!state.fanout.includes(ticketId) && !mails.length)
        throw new Error('该触发未投递给此工单')
      const now = new Date().toISOString()
      const existing = await m.route.handbackOf(trigger.id, ticketId)
      if (existing)
        return { handedBack: false, alreadyHandedBack: true, queued: false, owners: await ownersWithin(m, trigger) }
      if (mails.some(mail => mail.releasedAt))
        return { handedBack: false, alreadyReleased: true, queued: false, owners: await ownersWithin(m, trigger) }
      const result = await m.route.recordHandback(trigger.id, ticketId, clean, now)
      if (!result.added)
        return { handedBack: false, alreadyHandedBack: true, queued: false, owners: await ownersWithin(m, trigger) }
      await m.disposition.append({ triggerId: trigger.id, stage: 'handback', outcome: 'handed_back', reason: clean, at: now, ticketId })
      for (const mail of mails) {
        if (mail.status === 'pending')
          await m.inbox.markDone(mail.id, now)
      }
      if (actor?.role === 'worker') {
        await m.inbox.enqueue({
          id: `supermesh:handback:${trigger.id}:${ticketId}`,
          type: 'manager',
          projectId: ticket.projectId,
          origin: 'worker',
          kind: 'notice',
          ticketId,
          threadId: trigger.threadId,
          triggerId: trigger.id,
          title: '触发已交回',
          message: `${ticketId} 已交回触发 ${trigger.id}：${clean}。这条通知只做收尾，不需要据此派工或回复。`,
        })
      }
      const owners = await ownersWithin(m, trigger)
      if (owners.length) {
        await m.disposition.append({
          triggerId: trigger.id,
          stage: 'reassess',
          outcome: 'waiting',
          reason: `仍有其他工单在处理：${owners.join('、')}，暂不重新评估`,
          at: now,
        })
        return { handedBack: true, queued: false, owners }
      }
      const queued = await queueReassessmentWithin(m, trigger, now)
      if (queued) {
        await m.disposition.append({
          triggerId: trigger.id,
          stage: 'reassess',
          outcome: 'queued',
          reason: '相关工单已全部交回，已交主编排重新评估',
          at: now,
        })
      }
      return { handedBack: true, queued, owners: [] }
    })
  },
  async attach(ticketId: string, triggerId: string, note?: string) {
    return transact(async (m) => {
      const [ticket, trigger] = await Promise.all([m.ticket.findById(ticketId), m.trigger.findById(triggerId)])
      if (!ticket || !trigger)
        throw new Error('工单或触发不存在')
      if (ticket.status === 'cancelled')
        throw new Error('已取消的工单不能再接收触发')
      const now = new Date().toISOString()
      const currentRelation = await m.links.findRelation(ticket.id, trigger.threadId)
      if (currentRelation === 'context')
        await m.links.setRelation(ticket.id, trigger.threadId, 'followed')
      else if (!currentRelation)
        await m.links.link(ticket.id, trigger.threadId, now, 'followed')
      const state = await m.route.reattach(trigger.id, ticket.id, 'attach', now)
      const thread = await m.thread.findById(trigger.threadId)
      const trimmed = note?.trim() ?? ''
      const message = trimmed ? `${trimmed}\n\n${trigger.text}` : trigger.text
      const reopened = await m.inbox.reopenTrigger(trigger.id, ticket.id, message, thread?.title ?? null, ticket.projectId, `${trigger.id}:inbox:${ticketTarget(ticket).key}`)
      if (!reopened) {
        const target = ticketTarget(ticket)
        await m.inbox.enqueue({
          id: `${trigger.id}:inbox:${target.key}`,
          type: 'manager',
          origin: 'channel',
          kind: 'trigger',
          message,
          title: thread?.title ?? null,
          projectId: ticket.projectId,
          ticketId: ticket.id,
          triggerId: trigger.id,
          threadId: trigger.threadId,
        })
      }
      const detail = trimmed ? conciseReason(trimmed, '', 120) : ''
      await m.disposition.append({
        triggerId: trigger.id,
        stage: 'attach',
        outcome: 'reattached',
        reason: detail ? `重新挂到该工单：${detail}` : '重新挂到该工单并恢复待处理',
        at: now,
        ticketId: ticket.id,
      })
      return { ticketId: ticket.id, triggerId: trigger.id, fanout: state.fanout, reopened: Boolean(reopened) }
    })
  },
  async claim(ticketId: string, triggerId: string) {
    return db.triggerRoute.claim(ticketId, triggerId, new Date().toISOString())
  },
  async claimPendingForTicket(ticketId: string): Promise<string[]> {
    return db.triggerRoute.claimPendingForTicket(ticketId, new Date().toISOString())
  },
  async claimForReply(projectId: string, triggerId: string): Promise<string | undefined> {
    return db.triggerRoute.claimForProject(projectId, triggerId, new Date().toISOString())
  },
  async reconcileClosed(at = new Date().toISOString()): Promise<number> {
    const rows = await db
      .selectFrom('inbox')
      .innerJoin('ticket', 'ticket.id', 'inbox.ticketId')
      .select(['inbox.ticketId', 'ticket.status'])
      .distinct()
      .where('inbox.kind', '=', 'trigger')
      .where('inbox.triggerId', 'is not', null)
      .where('inbox.status', '=', 'pending')
      .where('inbox.releasedAt', 'is', null)
      .where('ticket.status', 'in', [...CLOSED_STATUS])
      .execute()
    for (const row of rows) {
      if (!row.ticketId)
        continue
      await db.transaction().execute(trx => new TriggerRoute(trx).releaseTicket(row.ticketId!, row.status, at))
    }
    return rows.length
  },
  async followup(row: InboxRow, role: 'orchestrator' | 'manager' | 'user'): Promise<FollowupView | undefined> {
    if (!row.triggerId)
      return undefined
    const relation = row.ticketId ? await db.triggerRoute.relationOf(row.triggerId, row.ticketId) : undefined
    if (row.kind !== 'trigger' && !(row.kind === 'notice' && relation === 'context'))
      return undefined
    const [handback, ownerRows, route] = await Promise.all([
      row.ticketId ? db.triggerRoute.handbackOf(row.triggerId, row.ticketId) : Promise.resolve(undefined),
      db.triggerRoute.owners(row.triggerId),
      db.triggerRoute.route(row.triggerId),
    ])
    const owners: FollowupOwnerView[] = ownerRows.map(owner => ({ ticketId: owner.ticketId, role: 'manager', read: owner.read, claimed: owner.claimed }))
    const read = row.readAt !== null
    const claimed = row.claimedAt !== null
    let state: FollowupState
    if (relation === 'context' && row.kind !== 'trigger')
      state = row.releasedAt ? 'released' : row.status === 'done' ? 'resolved' : 'context'
    else if (handback)
      state = 'handed-back'
    else if (row.releasedAt)
      state = row.type === 'orchestrator' && row.releasedTo === 'orchestrator' && row.status === 'pending' ? 'returned' : 'released'
    else if (row.claimedAt)
      state = 'claimed'
    else if (row.readAt)
      state = 'read'
    else if (row.status === 'pending')
      state = 'delivered'
    else
      state = 'resolved'
    let owner: FollowupView['owner'] = null
    if (owners.length === 1)
      owner = { role: 'manager', ticketId: owners[0]!.ticketId }
    else if (owners.length === 0 && (row.type === 'orchestrator' || row.releasedTo === 'orchestrator' || Boolean(route?.requeuedAt)))
      owner = { role: 'orchestrator', ticketId: null }
    let needsAction = false
    const active = row.status === 'pending'
    if (active && !row.releasedAt && !handback) {
      if (role === 'manager')
        needsAction = row.type === 'manager' && Boolean(row.ticketId) && relation !== 'context'
      else if (role === 'orchestrator' && row.type === 'orchestrator')
        needsAction = owners.length === 0
    }
    else if (active && row.type === 'orchestrator' && row.releasedAt && row.releasedTo === 'orchestrator' && role === 'orchestrator') {
      needsAction = owners.length === 0
    }
    return {
      relation: relation ?? null,
      state,
      read,
      claimed,
      owners,
      owner,
      ownerRole: owner?.role ?? null,
      ownerTicketId: owner?.ticketId ?? null,
      needsAction,
    }
  },
  async ticketFollowups(ticketId: string): Promise<(InboxRow & { followup: FollowupView })[]> {
    const rows = await db.inbox.listByTicket(ticketId)
    const result: (InboxRow & { followup: FollowupView })[] = []
    for (const row of rows) {
      if (!row.triggerId)
        continue
      const relation = await db.triggerRoute.relationOf(row.triggerId, ticketId)
      if (row.kind !== 'trigger' && !(row.kind === 'notice' && relation === 'context'))
        continue
      const followup = await triggerRouting.followup(row, 'manager')
      if (followup)
        result.push({ ...row, followup })
    }
    return result.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.seq - left.seq)
  },
  async ticketFollowupsCompact(ticketId: string) {
    const rows = await triggerRouting.ticketFollowups(ticketId)
    return rows
      .filter(row => row.followup.state !== 'resolved')
      .map(row => ({
        triggerId: row.triggerId,
        threadId: row.threadId,
        relation: row.followup.relation,
        state: row.followup.state,
        read: row.followup.read,
        claimed: row.followup.claimed,
        ownerRole: row.followup.ownerRole,
        ownerTicketId: row.followup.ownerTicketId,
        owners: row.followup.owners,
        needsAction: row.followup.needsAction,
      }))
  },
})
