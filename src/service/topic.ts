import type { InboxTarget } from '@/database/inbox-roles'
import type { TopicTriggerRecord } from '@/database/models/topic'
import type { ThreadKind, ThreadTriage, TriggerKind, TriggerThreadRelation } from '@/database/types'
import type { TriggerDispositionView, TriggerFanoutView, TriggerHandbackView } from '@/types/trigger-trace'
import type { InboxDisplayStatus } from '@/utils/display'
import { db } from '@/database'
import { formatDeliveryError, inboxDisplayStatus } from '@/utils/display'
import { defineService } from '@/utils/service'

export type DeliveryStatus = InboxDisplayStatus | 'not-delivered' | 'filtered'

export interface TopicFilters {
  query?: string
  channel?: string
  status?: 'all' | DeliveryStatus
  kind?: 'all' | TriggerKind
  mentionedOnly?: boolean
}

export interface TopicEventThread {
  id: string
  kind: ThreadKind
  ref: string
  title: string
  triage: ThreadTriage
  project?: string
  url?: string
}

export interface TopicEventContext {
  relation: Exclude<TriggerThreadRelation, 'primary'>
  createdAt: string
  thread: TopicEventThread & { channel: string }
}

export interface TopicEvent {
  id: string
  channel: string
  kind: TriggerKind
  actor: string
  human: boolean
  mentioned: boolean
  text: string
  at: string
  ref?: string
  url?: string
  thread: TopicEventThread
  tickets: string[]
  deliveries: { target: InboxTarget, project?: string, ticketId?: string, status: InboxDisplayStatus, read: boolean, attempts?: number, error?: string }[]
  dispositions: TriggerDispositionView[]
  route: { requeued: boolean, requeuedAt: string | null, fanout: TriggerFanoutView[], handbacks: TriggerHandbackView[] }
  contexts: TopicEventContext[]
  canReevaluate: boolean
}

export interface TopicRow {
  latest: TopicEvent
  events: TopicEvent[]
}

export interface TopicCounts {
  all: number
  pending: number
  done: number
  stalled: number
  filtered: number
}

export interface TopicPage {
  data: TopicRow[]
  total: number
  page: number
  pageSize: number
}

async function loadEvents(triggers: TopicTriggerRecord[]): Promise<TopicEvent[]> {
  if (!triggers.length)
    return []
  const triggerIds = triggers.map(item => item.id)
  const threadIds = [...new Set(triggers.map(item => item.threadId))]
  const [threads, projects, tickets, deliveries, dispositions, routes, contexts] = await Promise.all([
    db.thread.listByIds(threadIds),
    db.project.listAll(),
    db.ticketThread.listByThreads(threadIds),
    db.inbox.listByTriggerIds(triggerIds),
    db.triggerDisposition.listByTriggers(triggerIds),
    db.triggerRoute.listStates(triggerIds),
    db.triggerThread.listContextThreadsFor(triggerIds),
  ])
  const dispositionsByTrigger = new Map<string, TriggerDispositionView[]>()
  for (const row of dispositions) {
    const list = dispositionsByTrigger.get(row.triggerId)
    if (list)
      list.push(row)
    else
      dispositionsByTrigger.set(row.triggerId, [row])
  }
  const threadById = new Map(threads.map(item => [item.id, item]))
  const projectById = new Map(projects.map(item => [item.id, item.name]))
  const ticketsByThread = new Map<string, string[]>()
  for (const link of tickets) {
    const list = ticketsByThread.get(link.threadId)
    if (list)
      list.push(link.ticketId)
    else
      ticketsByThread.set(link.threadId, [link.ticketId])
  }
  const deliveriesByTrigger = new Map<string, TopicEvent['deliveries']>()
  const inboxRowsByTrigger = new Map<string, typeof deliveries>()
  for (const message of deliveries) {
    if (!message.triggerId)
      continue
    const inboxRows = inboxRowsByTrigger.get(message.triggerId)
    if (inboxRows)
      inboxRows.push(message)
    else
      inboxRowsByTrigger.set(message.triggerId, [message])
    const entry = {
      target: message.type,
      project: message.projectId ? projectById.get(message.projectId) : undefined,
      ticketId: message.ticketId ?? undefined,
      status: inboxDisplayStatus(message),
      read: Boolean(message.readAt),
      attempts: message.deliveryAttempts,
      error: formatDeliveryError(message.deliveryError) ?? undefined,
    }
    const list = deliveriesByTrigger.get(message.triggerId)
    if (list)
      list.push(entry)
    else
      deliveriesByTrigger.set(message.triggerId, [entry])
  }
  const contextsByTrigger = new Map<string, TopicEventContext[]>()
  for (const context of contexts) {
    const entry: TopicEventContext = {
      relation: context.relation,
      createdAt: context.createdAt,
      thread: {
        id: context.thread.id,
        channel: context.thread.channelId,
        kind: context.thread.kind,
        ref: context.thread.refId,
        title: context.thread.title,
        triage: context.thread.triage,
        project: context.thread.projectId ? projectById.get(context.thread.projectId) : undefined,
        url: context.thread.url ?? undefined,
      },
    }
    const list = contextsByTrigger.get(context.triggerId)
    if (list)
      list.push(entry)
    else
      contextsByTrigger.set(context.triggerId, [entry])
  }
  const events: TopicEvent[] = []
  for (const item of triggers) {
    const thread = threadById.get(item.threadId)
    if (!thread)
      continue
    const route = routes.get(item.id)
    const triggerRows = (inboxRowsByTrigger.get(item.id) ?? []).filter(row => row.type !== 'user' && row.kind === 'trigger')
    const activeDelivery = triggerRows.some(row => row.status === 'pending' && row.releasedAt === null && !row.id.endsWith(':inbox:main:reassess'))
    const latestAdmission = (dispositionsByTrigger.get(item.id) ?? []).filter(row => row.stage === 'admission').at(-1)
    const latestEvaluation = (dispositionsByTrigger.get(item.id) ?? []).filter(row => row.stage === 'evaluation').at(-1)
    const handedBack = Boolean(route && (route.requeued || route.handbacks.length))
    const decided = (dispositionsByTrigger.get(item.id) ?? []).some(row => row.stage === 'ticket')
      || triggerRows.some(row => row.claimedAt !== null)
    const canReevaluate = Boolean(item.human) && !activeDelivery && (
      !latestAdmission || latestAdmission.outcome !== 'admitted'
      || !latestEvaluation || latestEvaluation.outcome === 'skipped' || latestEvaluation.outcome === 'paused'
      || handedBack
      || !decided
    )
    events.push({
      id: item.id,
      channel: item.channelId,
      kind: item.kind,
      actor: item.actorName ?? '',
      human: Boolean(item.human),
      mentioned: Boolean(item.mentioned),
      text: item.text,
      at: item.at,
      ref: item.ref ?? undefined,
      url: item.url ?? undefined,
      thread: {
        id: thread.id,
        kind: thread.kind,
        ref: thread.refId,
        title: thread.title,
        triage: thread.triage,
        project: thread.projectId ? projectById.get(thread.projectId) : undefined,
        url: thread.url ?? undefined,
      },
      tickets: ticketsByThread.get(thread.id) ?? [],
      deliveries: deliveriesByTrigger.get(item.id) ?? [],
      dispositions: dispositionsByTrigger.get(item.id) ?? [],
      route: {
        requeued: route?.requeued ?? false,
        requeuedAt: route?.requeuedAt ?? null,
        fanout: route?.fanouts ?? [],
        handbacks: route?.handbacks ?? [],
      },
      contexts: contextsByTrigger.get(item.id) ?? [],
      canReevaluate,
    })
  }
  return events
}

export const topic = defineService({
  async page(filters: TopicFilters, page = 1, pageSize = 5): Promise<TopicPage> {
    const size = Math.max(1, Math.min(100, pageSize))
    const current = Math.max(1, page)
    const { threadIds, total } = await db.topic.page(filters, current, size)
    if (!threadIds.length)
      return { data: [], total, page: current, pageSize: size }
    const events = await loadEvents(await db.topic.listEvents(filters, threadIds))
    const grouped = new Map<string, TopicEvent[]>()
    for (const event of events) {
      const list = grouped.get(event.thread.id)
      if (list)
        list.push(event)
      else
        grouped.set(event.thread.id, [event])
    }
    const rows: TopicRow[] = [...grouped.values()].map((items) => {
      items.sort((left, right) => Date.parse(right.at) - Date.parse(left.at) || right.id.localeCompare(left.id))
      return { latest: items[0]!, events: items }
    })
    rows.sort((left, right) => Date.parse(right.latest.at) - Date.parse(left.latest.at) || right.latest.id.localeCompare(left.latest.id))
    return { data: rows, total, page: current, pageSize: size }
  },
  async count(filters: TopicFilters): Promise<TopicCounts> {
    const counts = await db.topic.countByStatus({ ...filters, status: undefined })
    return {
      all: counts.pending + counts.done + counts.stalled + counts.filtered + counts.notDelivered,
      pending: counts.pending,
      done: counts.done,
      stalled: counts.stalled,
      filtered: counts.filtered,
    }
  },
  async detail(threadId: string): Promise<TopicEvent[]> {
    return loadEvents(await db.trigger.listAllByThread(threadId))
  },
})
