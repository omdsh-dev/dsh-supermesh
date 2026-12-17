import type { Selectable } from 'kysely'
import type { InboxTarget } from '@/database/inbox-roles'
import type { DB, ThreadKind, ThreadTriage, TriggerKind } from '@/database/types'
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
  thread: { id: string, kind: ThreadKind, ref: string, title: string, triage: ThreadTriage, project?: string, url?: string }
  tickets: string[]
  deliveries: { target: InboxTarget, project?: string, ticketId?: string, status: InboxDisplayStatus, read: boolean, attempts?: number, error?: string }[]
  dispositions: TriggerDispositionView[]
  route: { requeued: boolean, requeuedAt: string | null, fanout: TriggerFanoutView[], handbacks: TriggerHandbackView[] }
}

export interface TopicRow {
  latest: TopicEvent
  events: TopicEvent[]
}

/** 四个统计卡片的全量计数，按话题去重，不受分页影响。 */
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

function latestAdmission(event: TopicEvent): TriggerDispositionView | undefined {
  return event.dispositions.filter(item => item.stage === 'admission').at(-1)
}

function eventStatus(event: TopicEvent): 'filtered' | 'stalled' | 'pending' | 'done' | 'not-delivered' {
  const admission = latestAdmission(event)
  if (admission && admission.outcome !== 'admitted')
    return 'filtered'
  if (event.deliveries.some(item => item.status === 'stalled'))
    return 'stalled'
  if (event.deliveries.some(item => item.status === 'pending'))
    return 'pending'
  return event.deliveries.length ? 'done' : 'not-delivered'
}

function matchEvent(event: TopicEvent, filters: TopicFilters, thread: Selectable<DB['thread']>, projectName?: string): boolean {
  const query = (filters.query ?? '').trim().toLocaleLowerCase()
  if (filters.channel && filters.channel !== 'all' && event.channel !== filters.channel)
    return false
  if (filters.kind && filters.kind !== 'all' && event.kind !== filters.kind)
    return false
  if (filters.mentionedOnly && !event.mentioned)
    return false
  if (filters.status && filters.status !== 'all') {
    if (eventStatus(event) !== filters.status)
      return false
  }
  if (query) {
    const haystack = [event.id, event.actor, event.channel, thread.refId, projectName, event.ref, thread.title, event.text, ...event.tickets].filter(Boolean).join(' ').toLocaleLowerCase()
    if (!haystack.includes(query))
      return false
  }
  return true
}

export const topic = defineService({
  async page(filters: TopicFilters, page = 1, pageSize = 5): Promise<TopicPage> {
    const size = Math.max(1, Math.min(100, pageSize))
    const rows = await collect(filters)
    const offset = (Math.max(1, page) - 1) * size
    return { data: rows.slice(offset, offset + size), total: rows.length, page: Math.max(1, page), pageSize: size }
  },
  /** 统计卡片用：按话题去重的全量计数，与分页和当前页数据无关。 */
  async count(filters: TopicFilters): Promise<TopicCounts> {
    const rows = await collect({ ...filters, status: undefined })
    const counts: TopicCounts = { all: rows.length, pending: 0, done: 0, stalled: 0, filtered: 0 }
    for (const row of rows) {
      const status = eventStatus(row.latest)
      if (status === 'pending')
        counts.pending++
      else if (status === 'done')
        counts.done++
      else if (status === 'stalled')
        counts.stalled++
      else if (status === 'filtered')
        counts.filtered++
    }
    return counts
  },
})

/** 按筛选条件装配全量话题行（未分页），page 与 count 共用。 */
async function collect(filters: TopicFilters): Promise<TopicRow[]> {
  const [triggers, threads, projects, subscriptions, deliveries] = await Promise.all([
    db.trigger.listRecent(1000),
    db.thread.listRecent(1000),
    db.project.listAll(),
    db.ticketThread.listAll(),
    db.inbox.listRecent(1000),
  ])
  const triggerIds = triggers.map(item => item.id)
  const [dispositions, routes] = await Promise.all([
    db.triggerDisposition.listByTriggers(triggerIds),
    db.triggerRoute.listStates(triggerIds),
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
  const projectById = new Map(projects.map(item => [item.id, item]))
  const ticketsByThread = new Map<string, string[]>()
  for (const link of subscriptions) {
    const list = ticketsByThread.get(link.threadId)
    if (list)
      list.push(link.ticketId)
    else
      ticketsByThread.set(link.threadId, [link.ticketId])
  }
  const deliveriesByTrigger = new Map<string, TopicEvent['deliveries']>()
  for (const message of deliveries) {
    if (!message.triggerId)
      continue
    const entry = {
      target: message.type,
      project: message.projectId ? projectById.get(message.projectId)?.name : undefined,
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
  const grouped = new Map<string, TopicEvent[]>()
  for (const item of triggers) {
    const thread = threadById.get(item.threadId)
    if (!thread)
      continue
    const projectName = thread.projectId ? projectById.get(thread.projectId)?.name : undefined
    const route = routes.get(item.id)
    const event: TopicEvent = {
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
      thread: { id: thread.id, kind: thread.kind, ref: thread.refId, title: thread.title, triage: thread.triage, project: projectName, url: thread.url ?? undefined },
      tickets: ticketsByThread.get(thread.id) ?? [],
      deliveries: deliveriesByTrigger.get(item.id) ?? [],
      dispositions: dispositionsByTrigger.get(item.id) ?? [],
      route: {
        requeued: route?.requeued ?? false,
        requeuedAt: route?.requeuedAt ?? null,
        fanout: route?.fanouts ?? [],
        handbacks: route?.handbacks ?? [],
      },
    }
    if (!matchEvent(event, filters, thread, projectName))
      continue
    const events = grouped.get(thread.id) ?? []
    events.push(event)
    grouped.set(thread.id, events)
  }
  const rows: TopicRow[] = [...grouped.values()].map((events) => {
    events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))
    return { latest: events[0], events }
  })
  rows.sort((a, b) => Date.parse(b.latest.at) - Date.parse(a.latest.at) || b.latest.id.localeCompare(a.latest.id))
  return rows
}
