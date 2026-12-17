import type { Kysely, Selectable } from 'kysely'
import type { ThreadRow, TicketRow } from '@/channel/_shared/types'
import type { FanoutInput, TriggerRouteState } from '@/database/models/trigger-route'
import type { DB } from '@/database/types'
import type { TriggerTarget } from '@/service/courier.types'
import type { TriggerDispositionView, TriggerTraceView } from '@/types/trigger-trace'
import { db } from '@/database'
import { Inbox } from '@/database/models/inbox'
import { Thread } from '@/database/models/thread'
import { Ticket } from '@/database/models/ticket'
import { Trigger } from '@/database/models/trigger'
import { TriggerDisposition } from '@/database/models/trigger-disposition'
import { TriggerRoute } from '@/database/models/trigger-route'
import { admissionReason, conciseReason } from '@/utils/disposition'
import { defineService } from '@/utils/service'

const CLOSED_STATUS: readonly TicketRow['status'][] = ['done', 'completed', 'cancelled']

export function isLiveTicket(ticket: Pick<TicketRow, 'status'>): boolean {
  return !CLOSED_STATUS.includes(ticket.status)
}

export function ticketTarget(ticket: Pick<TicketRow, 'id' | 'projectId'>): TriggerTarget {
  return { key: `${ticket.projectId}:ticket:${ticket.id}`, type: 'manager', projectId: ticket.projectId, ticketId: ticket.id }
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
  }
}

type Models = ReturnType<typeof models>

function transact<T>(work: (models: Models) => Promise<T>): Promise<T> {
  return db.transaction().execute(trx => work(models(trx)))
}

function readModels(): Models {
  return models(db)
}

async function ownersWithin(m: Models, trigger: Selectable<DB['trigger']>): Promise<string[]> {
  if (!trigger.human)
    return []
  const state = await m.route.find(trigger.id)
  if (!state || state.requeued)
    return []
  const returned = new Set(state.handbacks.map(item => item.ticketId))
  const owners: string[] = []
  for (const ticketId of state.fanout) {
    if (returned.has(ticketId))
      continue
    const ticket = await m.ticket.findById(ticketId)
    if (ticket && isLiveTicket(ticket))
      owners.push(ticketId)
  }
  return owners
}

async function deliverWithin(
  m: Models,
  triggerId: string,
  entries: TriggerDeliveryEntry[],
  evaluationReason: string,
  at: string,
): Promise<{ created: number }> {
  const pending: { entry: TriggerDeliveryEntry, inboxId: string }[] = []
  for (const entry of entries) {
    const inboxId = entry.inboxId ?? `${triggerId}:inbox:${entry.target.key}`
    if (await m.inbox.findById(inboxId))
      continue
    pending.push({ entry, inboxId })
  }
  if (!pending.length)
    return { created: 0 }
  await m.disposition.appendIfLatestDiffers({ triggerId, stage: 'evaluation', outcome: 'entered', reason: evaluationReason, at })
  for (const { entry, inboxId } of pending) {
    await m.inbox.enqueue({
      id: inboxId,
      type: entry.target.type,
      origin: entry.origin,
      kind: entry.kind,
      message: entry.message,
      title: entry.title ?? null,
      projectId: entry.target.projectId,
      ticketId: entry.target.ticketId,
      triggerId,
      threadId: entry.threadId ?? null,
    })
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

async function queueReassessmentWithin(m: Models, trigger: Selectable<DB['trigger']>, at: string): Promise<boolean> {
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
  async recordFanout(triggerId: string, entries: FanoutInput[] | string[]): Promise<TriggerRouteState | undefined> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger)
      return undefined
    const normalized = entries.map((entry): FanoutInput => typeof entry === 'string' ? { ticketId: entry, role: 'follow' } : entry)
    return db.triggerRoute.ensureFanout(trigger.id, normalized, new Date().toISOString())
  },
  async deliver(triggerId: string, entries: TriggerDeliveryEntry[], evaluationReason?: string, at = new Date().toISOString()): Promise<{ created: number }> {
    const targets = entries.map(entry => entry.target)
    return transact(m => deliverWithin(m, triggerId, entries, evaluationReason ?? evaluationLabel(targets), at))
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
  async dispatchToSubscribedTickets(triggerId: string, thread: ThreadRow, tickets: TicketRow[], title: string, message: string): Promise<boolean> {
    return transact(async (m) => {
      const trigger = await m.trigger.findById(triggerId)
      if (!trigger || !trigger.human)
        return false
      const live = tickets.filter(ticket => isLiveTicket(ticket))
      if (!live.length)
        return false
      const state = await m.route.find(trigger.id)
      if (state?.requeued)
        return true
      let allowed: TicketRow[]
      if (state) {
        const returned = new Set(state.handbacks.map(item => item.ticketId))
        allowed = live.filter(ticket => state.fanout.includes(ticket.id) && !returned.has(ticket.id))
      }
      else {
        allowed = live
        await m.route.ensureFanout(trigger.id, live.map(ticket => ({ ticketId: ticket.id, role: 'follow' })), new Date().toISOString())
      }
      const at = new Date().toISOString()
      const entries: TriggerDeliveryEntry[] = allowed.map(ticket => ({
        target: ticketTarget(ticket),
        origin: 'channel',
        kind: 'trigger',
        title,
        message,
        threadId: thread.id,
        reason: `发给工单 ${ticket.id} 的项目编排`,
      }))
      if (entries.length)
        await deliverWithin(m, trigger.id, entries, evaluationLabel(entries.map(entry => entry.target)), at)
      return true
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
      let state = await m.route.find(trigger.id)
      if (!state) {
        if (!mails.length)
          throw new Error('该触发未投递给此工单')
        state = await m.route.ensureFanout(trigger.id, [{ ticketId, role: 'follow' }], new Date().toISOString())
      }
      if (!state.fanout.includes(ticketId) && !mails.length)
        throw new Error('该触发未投递给此工单')
      const now = new Date().toISOString()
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
      const state = await m.route.reattach(trigger.id, ticket.id, 'attach', now)
      const thread = await m.thread.findById(trigger.threadId)
      const trimmed = note?.trim() ?? ''
      const message = trimmed ? `${trimmed}\n\n${trigger.text}` : trigger.text
      const reopened = await m.inbox.reopenTrigger(trigger.id, ticket.id, message, thread?.title ?? null)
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
})
