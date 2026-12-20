import type { GetApiSupermeshDeliveryResponse, GetApiSupermeshProjectResponse, GetApiSupermeshSubscriptionResponse, GetApiSupermeshThreadResponse, GetApiSupermeshTriggerDispositionResponse, GetApiSupermeshTriggerResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey, T } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import type { InboxTarget } from '@/database/inbox-roles'
import type { ThreadKind, ThreadTriage, TriggerKind, TriggerThreadRelation } from '@/database/types'
import type { InboxDisplayStatus } from '@/utils/display'
import { CHANNELS, isChannelKind } from '@/client/config/channels'
import { formatDeliveryError, inboxDisplayStatus, middleEllipsis, parseThreadTarget } from '@/utils/display'

export interface DispositionRecord {
  id?: string
  stage: string
  outcome: string
  reason: string
  at: string
  ticketId?: string | null
}

export interface RouteRecord {
  requeued: boolean
  requeuedAt?: string | null
  fanout: readonly { ticketId: string, role: string, createdAt: string }[]
  handbacks: readonly { ticketId: string, reason: string, at: string }[]
}

export interface EventContextRecord {
  relation: TriggerThreadRelation
  createdAt: string
  thread: { id: string, channel: string, kind: ThreadKind, ref: string, title: string, triage: ThreadTriage, project?: string, url?: string }
}

export interface EventRecord {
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
  tickets: readonly string[]
  deliveries: readonly { target: InboxTarget, project?: string, ticketId?: string, status: InboxDisplayStatus, read: boolean, attempts?: number, error?: string }[]
  dispositions: readonly DispositionRecord[]
  route: RouteRecord
  contexts?: readonly EventContextRecord[]
  skipped?: 'not-mentioned' | 'ignored'
}

export type DeliveryStatus = InboxDisplayStatus | 'not-delivered' | 'filtered'
export interface Filters {
  query: string
  channel: 'all' | OverviewChannelKind
  status: 'all' | DeliveryStatus
  kind: 'all' | TriggerKind
  mentionedOnly: boolean
}

export const KINDS = {
  comment: 'triggerKindComment',
  open: 'triggerKindOpen',
  close: 'triggerKindClose',
  ci: 'triggerKindCi',
  push: 'triggerKindPush',
} as const satisfies Record<TriggerKind, DshSupermeshKey>

export const STATUSES = {
  'pending': { label: 'triggerPending', tone: 'info' },
  'done': { label: 'triggerDone', tone: 'success' },
  'stalled': { label: 'triggerStalled', tone: 'danger' },
  'not-delivered': { label: 'triggerNotDelivered', tone: 'quiet' },
  'filtered': { label: 'triggerFiltered', tone: 'quiet' },
} as const

export function sourceHref(channel: string, url?: string): string | undefined {
  if (channel === 'feishu' || channel === 'qq' || channel === 'wechat' || channel === 'ds-bot' || !url || !URL.canParse(url))
    return undefined
  const parsed = new URL(url)
  return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : undefined
}

export function formatTriggerThreadLabel(
  thread: Pick<EventRecord['thread'], 'id' | 'kind' | 'ref' | 'url'>,
  channel: string,
  t: T,
): { text: string, title: string } {
  const target = parseThreadTarget({
    channelId: channel,
    kind: thread.kind,
    refId: thread.ref,
    threadId: thread.id,
    url: thread.url,
  })
  if (target.type === 'forge') {
    return {
      text: `${target.repo}${target.symbol}${target.number}`,
      title: thread.url ?? thread.id,
    }
  }
  if (target.type === 'branch_ci') {
    return {
      text: middleEllipsis(`${target.repo}:${target.branch}`, 32),
      title: thread.id,
    }
  }
  if (target.type === 'chat') {
    const channelLabel = isChannelKind(channel) ? t(CHANNELS[channel].label) : channel
    const scopeLabel = target.scope === 'direct' ? t('chatRoomScopeDirect') : t('chatRoomScopeGroup')
    return {
      text: `${channelLabel} ${scopeLabel} · ${middleEllipsis(target.chatId, { head: 8, tail: 7 })}`,
      title: thread.id,
    }
  }
  return {
    text: middleEllipsis(target.value || thread.id, 28),
    title: thread.id,
  }
}

export function formatTriggerEventRef(ref: string, t: T): { text: string, title: string, isEllipsized: boolean } {
  if (ref === 'passive_batch') {
    return {
      text: t('triggerKindPassiveBatch'),
      title: ref,
      isEllipsized: false,
    }
  }
  const text = middleEllipsis(ref, { head: 12, tail: 6 })
  return {
    text,
    title: ref,
    isEllipsized: text !== ref,
  }
}

export function deliveryStatus(record: EventRecord): DeliveryStatus {
  const admission = (record.dispositions ?? []).filter(item => item.stage === 'admission').at(-1)
  if (admission && admission.outcome !== 'admitted')
    return 'filtered'
  if (record.deliveries.some(delivery => delivery.status === 'stalled'))
    return 'stalled'
  if (record.deliveries.some(delivery => delivery.status === 'pending'))
    return 'pending'
  return record.deliveries.length ? 'done' : 'not-delivered'
}

export function filterRecords(records: readonly EventRecord[], filters: Filters): EventRecord[] {
  const query = filters.query.trim().toLocaleLowerCase()
  return records.filter(record =>
    (filters.channel === 'all' || record.channel === filters.channel)
    && (filters.status === 'all' || deliveryStatus(record) === filters.status)
    && (filters.kind === 'all' || record.kind === filters.kind)
    && (!filters.mentionedOnly || record.mentioned)
    && (!query || [record.id, record.actor, record.channel, record.thread.ref, record.thread.project, record.ref, record.thread.title, record.text, ...record.tickets].join(' ').toLocaleLowerCase().includes(query)),
  ).sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))
}

export interface Topic {
  latest: EventRecord
  events: readonly EventRecord[]
}

export function groupTopics(records: readonly EventRecord[]): Topic[] {
  const grouped = new Map<string, EventRecord[]>()
  for (const record of records) {
    const events = grouped.get(record.thread.id) ?? []
    events.push(record)
    grouped.set(record.thread.id, events)
  }
  return [...grouped.values()].map((events) => {
    events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))
    return { latest: events[0], events }
  }).sort((a, b) => Date.parse(b.latest.at) - Date.parse(a.latest.at) || b.latest.id.localeCompare(a.latest.id))
}

export function filterTopics(topics: readonly Topic[], filters: Filters): Topic[] {
  return topics.filter(topic => filterRecords(topic.events, filters).length > 0)
}

export const TRIAGE = { pending: 'triggerTriagePending', claimed: 'triggerTriageClaimed', ignored: 'triggerTriageIgnored' } as const
export const THREAD_KINDS = { issue: 'triggerTopicIssue', pull: 'triggerTopicPull', chat: 'triggerTopicChat', ci: 'triggerTopicCi' } as const
export const STAGES: Partial<Record<string, DshSupermeshKey>> = {
  admission: 'triggerStageAdmission',
  evaluation: 'triggerStageEvaluation',
  delivery: 'triggerStageDelivery',
  handback: 'triggerStageHandback',
  reassess: 'triggerStageReassess',
  attach: 'triggerStageAttach',
  ticket: 'triggerStageTicket',
  rule: 'triggerStageRule',
  approval: 'triggerStageApproval',
}
export const OUTCOMES: Partial<Record<string, DshSupermeshKey>> = {
  admitted: 'triggerOutcomePassed',
  handed_back: 'triggerOutcomeHandedBack',
  queued: 'triggerOutcomeQueued',
  waiting: 'triggerOutcomeWaiting',
  entered: 'triggerOutcomeEntered',
  skipped: 'triggerOutcomeSkipped',
  reattached: 'triggerOutcomeReattached',
  created: 'triggerOutcomeCreated',
}

export interface RecordSource {
  project: GetApiSupermeshProjectResponse | null | undefined
  trigger: GetApiSupermeshTriggerResponse | null | undefined
  thread: GetApiSupermeshThreadResponse | null | undefined
  subscription: GetApiSupermeshSubscriptionResponse | null | undefined
  delivery: GetApiSupermeshDeliveryResponse | null | undefined
  trace?: GetApiSupermeshTriggerDispositionResponse | null | undefined
}

export function recordsOf(source: RecordSource): EventRecord[] {
  const { project, trigger, thread, subscription, delivery, trace } = source
  if (!project || !trigger || !thread || !subscription || !delivery)
    return []
  return trigger.flatMap((item) => {
    const topic = thread.find(row => row.id === item.threadId)
    if (!topic)
      return []
    return [{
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
      thread: { id: topic.id, kind: topic.kind, ref: topic.refId, title: topic.title, triage: topic.triage, project: project.find(row => row.id === topic.projectId)?.name, url: topic.url ?? undefined },
      tickets: subscription.filter(link => link.threadId === topic.id).map(link => link.ticketId),
      deliveries: delivery.filter(message => message.triggerId === item.id).map(message => ({ target: message.type, project: project.find(row => row.id === message.projectId)?.name, ticketId: message.ticketId ?? undefined, status: inboxDisplayStatus(message), read: Boolean(message.readAt), attempts: message.deliveryAttempts, error: formatDeliveryError(message.deliveryError) ?? undefined })),
      dispositions: trace?.find(row => row.triggerId === item.id)?.dispositions ?? [],
      route: (() => {
        const found = trace?.find(row => row.triggerId === item.id)
        return { requeued: found?.requeued ?? false, requeuedAt: found?.requeuedAt ?? null, fanout: found?.fanout ?? [], handbacks: found?.handbacks ?? [] }
      })(),
      contexts: (item.contexts ?? []).map(context => ({
        relation: context.relation,
        createdAt: context.createdAt,
        thread: {
          id: context.thread.id,
          channel: context.thread.channelId,
          kind: context.thread.kind,
          ref: context.thread.refId,
          title: context.thread.title,
          triage: context.thread.triage,
          project: project.find(row => row.id === context.thread.projectId)?.name,
          url: context.thread.url ?? undefined,
        },
      })),
    }]
  })
}
