import type { readChatContext } from '@/ai/_shared/tools/channel'
import type { FollowupLike } from '@/ai/_shared/tools/output'
import type { ChannelItem, ResourceReaded, ThreadRow, TriggerRow } from '@/channel/_shared/types'
import type { ChatRoundContext } from '@/channel/bot/types'
import type { ChatEnvironmentTarget } from '@/service/chat-environment.types'
import type { ShortIds } from '@/utils/short-ids'
import { excerpt, field, footer, formatFollowup, indent, line, quote, toon, truncate } from '@/ai/_shared/tools/output'
import { extractBotScopeAndId, formatRoundContext, isBotChannelId } from '@/channel/bot'
import { extractChatScopeAndId } from '@/channel/chat/config'
import { isChatChannelId } from '@/channel/chat/registry'

function channelUrl(refs: ShortIds, url: string | null, threadId: string) {
  if (url === `thread/${threadId}`)
    return undefined
  if (url?.startsWith('thread/'))
    return `thread/${refs.short('th', url.slice(7))}`
  if (url?.startsWith('trigger/'))
    return `trigger/${refs.short('tr', url.slice(8))}`
  return url
}

export function channelThread(refs: ShortIds, thread: ThreadRow) {
  const group = thread.id.startsWith('ds-bot:group:')
  const address = thread.kind !== 'chat'
    ? undefined
    : isBotChannelId(thread.channelId)
      ? extractBotScopeAndId(thread.channelId, thread.refId)
      : isChatChannelId(thread.channelId)
        ? extractChatScopeAndId(thread.channelId, thread.refId)
        : undefined
  return {
    ...thread,
    id: refs.short('th', thread.id),
    refId: address ? undefined : thread.refId,
    roomId: address?.scope === 'group' ? refs.short('r', address.chatId) : undefined,
    projectId: !group && thread.projectId ? refs.short('p', thread.projectId) : null,
    title: group ? null : refs.text(thread.title),
    url: channelUrl(refs, thread.url, thread.id),
  }
}

export function channelTrigger(refs: ShortIds, trigger: TriggerRow, thread: ThreadRow, extra?: { round?: ChatRoundContext, contexts?: { relation: string, createdAt: string, thread: ThreadRow }[] }) {
  return {
    ...trigger,
    id: refs.short('tr', trigger.id),
    threadId: refs.short('th', thread.id),
    text: thread.id.startsWith('ds-bot:group:') ? undefined : trigger.text,
    ref: thread.kind === 'chat' && trigger.ref && trigger.ref !== 'passive_batch' ? refs.short('m', trigger.ref) : trigger.ref,
    url: channelUrl(refs, trigger.url, thread.id),
    ...(extra?.round ? { round: extra.round } : {}),
    ...(extra?.contexts?.length ? { contexts: extra.contexts.map(context => ({ relation: context.relation, createdAt: context.createdAt, thread: channelThread(refs, context.thread) })) } : {}),
  }
}

export function channelMessages(refs: ShortIds, result: ResourceReaded, thread: ThreadRow, trigger?: TriggerRow, extra?: { round?: ChatRoundContext }) {
  for (const item of result.items)
    refs.add('m', item.id)
  return {
    thread: channelThread(refs, thread),
    trigger: trigger && channelTrigger(refs, trigger, thread, extra),
    ...result,
    items: result.items.map(item => ({
      ...item,
      id: refs.short('m', item.id),
      url: channelUrl(refs, item.url, thread.id),
      ...(item.replyTo ? { replyTo: refs.short('m', item.replyTo) } : {}),
    })),
  }
}

export function channelContext(refs: ShortIds, context: Awaited<ReturnType<typeof readChatContext>>) {
  if (!context)
    return
  const room = 'room' in context ? context.room : undefined
  return {
    ...context,
    chatId: refs.short('r', context.chatId),
    room: room && {
      ...room,
      projects: room.projects.map(project => ({ ...project, id: refs.short('p', project.id) })),
      defaultProjectId: room.defaultProjectId && refs.short('p', room.defaultProjectId),
    },
  }
}

export interface ChannelTriggerView extends ReturnType<typeof channelTrigger> {
  strength?: string
  senderRole?: string
  permission?: string
  canReadRepo?: boolean
  canPropose?: boolean
  canDispatch?: boolean
  scope?: string
}

export type ChannelThreadView = ReturnType<typeof channelThread>
export type ChannelContextView = NonNullable<ReturnType<typeof channelContext>>
export type ChannelItemView = Omit<ChannelItem, 'id' | 'url'> & {
  id: string
  url?: string | null
  replyTo?: string
}

export const DISCUSSION_BODY_LIMIT = 4000
export const CHAT_BODY_LIMIT = 4000
const DETAIL_HINT = 'response_format=detailed 返回完整内容'

export function shortenChannelItems(refs: ShortIds, items: readonly ChannelItem[], threadId?: string): ChannelItemView[] {
  return items.map(item => ({
    ...item,
    id: refs.short('m', item.id),
    url: channelUrl(refs, item.url, threadId ?? item.id),
    ...(item.replyTo ? { replyTo: refs.short('m', item.replyTo) } : {}),
  }))
}

export function renderChatContext(context: ChannelContextView | undefined): string[] {
  if (!context)
    return []
  const lines = [
    `chatContext.channel=${context.channel}`,
    `chatContext.scope=${context.scope}`,
    `chatContext.chatId=${context.chatId}`,
  ]
  if (context.persona !== undefined)
    lines.push(`chatContext.persona: ${context.persona}`)
  if (!('room' in context))
    return lines
  const room = context.room
  if (!room) {
    lines.push('chatContext.room=null')
    return lines
  }
  lines.push('chatContext.room:')
  lines.push(indent(line(
    `name=${field(room.name)}`,
    `mode=${field(room.mode)}`,
    `rosterComplete=${room.rosterComplete}`,
    `projectSource=${room.projectSource}`,
    `defaultProjectId=${room.defaultProjectId ?? 'null'}`,
    `openTodoCount=${room.openTodoCount}`,
  )))
  if (room.notice)
    lines.push(indent(`notice: ${room.notice}`))
  if (room.goal)
    lines.push(indent(`goal: ${field(room.goal.title)} · status=${room.goal.status}`))
  lines.push(indent(toon({ openTodos: room.openTodos })))
  lines.push(indent(toon({ projects: room.projects })))
  lines.push(indent(toon({
    members: room.members.map(member => ({
      name: member.name,
      role: member.role ?? null,
      admin: member.admin,
      self: member.self,
    })),
  })))
  return lines
}

export function renderTriggerMeta(trigger: ChannelTriggerView, thread: ChannelThreadView, context: ChannelContextView | undefined): string {
  const lines = [
    line(`trigger=${trigger.id}`, `trigger.kind=${trigger.kind}`, `channel=${trigger.channelId}`, `strength=${trigger.strength ?? 'null'}`),
    line(
      `actor=${field(trigger.actorName)}`,
      `human=${Boolean(trigger.human)}`,
      `mentioned=${Boolean(trigger.mentioned)}`,
      `senderRole=${trigger.senderRole ?? 'null'}`,
      trigger.permission ? `permission=${trigger.permission}` : undefined,
      trigger.canReadRepo !== undefined ? `canReadRepo=${trigger.canReadRepo}` : undefined,
      trigger.canPropose !== undefined ? `canPropose=${trigger.canPropose}` : undefined,
      `canDispatch=${trigger.canDispatch ?? 'null'}`,
      trigger.scope ? `scope=${trigger.scope}` : undefined,
    ),
    line(
      `at=${trigger.at}`,
      `ref=${trigger.ref ?? 'null'}`,
      trigger.url ? `url=${trigger.url}` : undefined,
    ),
    line(
      `thread=${thread.id}`,
      `thread.kind=${thread.kind}`,
      `channel=${thread.channelId}`,
      `thread.project=${thread.projectId ?? 'null'}`,
      thread.triage ? `triage=${thread.triage}` : undefined,
      thread.title ? `title=${field(thread.title)}` : undefined,
    ),
  ]
  if (typeof trigger.text === 'string' && trigger.text) {
    lines.push('以下为外部原文', quote(trigger.text))
  }
  lines.push(...renderChatContext(context))
  for (const context of trigger.contexts ?? []) {
    lines.push(line(
      `context=${context.relation}`,
      `thread=${context.thread.id}`,
      context.thread.kind ? `kind=${context.thread.kind}` : undefined,
      context.thread.title ? `title=${field(context.thread.title)}` : undefined,
    ))
  }
  if (trigger.round)
    lines.push(formatRoundContext(trigger.round))
  return lines.join('\n')
}

export function renderTargetMeta(target: ChatEnvironmentTarget): string {
  return line(
    `target=${target.target}`,
    `channel=${target.channelId}`,
    `type=${target.targetType}`,
    `id=${target.targetId}`,
    `name=${field(target.name)}`,
    target.unavailable ? 'unavailable=true' : undefined,
  )
}

export function renderThreadMeta(thread: ChannelThreadView, context: ChannelContextView | undefined, nextResource: string | null = null): string {
  const lines = [
    line(
      `thread=${thread.id}`,
      `thread.kind=${thread.kind}`,
      thread.triage ? `triage=${thread.triage}` : undefined,
      `channel=${thread.channelId}`,
      `thread.project=${thread.projectId ?? 'null'}`,
      thread.title ? `title=${field(thread.title)}` : undefined,
    ),
    line(
      thread.url ? `url=${thread.url}` : undefined,
      thread.refId ? `ref=${thread.refId}` : undefined,
      thread.roomId ? `room=${thread.roomId}` : undefined,
    ),
    ...renderChatContext(context),
  ]
  if (nextResource)
    lines.push(`next_resource=${nextResource}`)
  return lines.filter(Boolean).join('\n')
}

function itemHead(item: ChannelItemView): string {
  return `${item.createdAt} ${item.actor || 'unknown'} [${item.id}${item.replyTo ? ` → ${item.replyTo}` : ''}]`
}

export interface ChatTimelineThread {
  id: string
  kind: string
  channelId: string
  roomId?: string
  projectId?: string | null
  title?: string | null
}

export function renderChatTimeline(
  thread: ChatTimelineThread,
  items: readonly ChannelItemView[],
  nextOffset: number | null,
  nextResource: string | null,
  trigger?: ChannelTriggerView,
): string {
  const lines = [
    line(
      `thread=${thread.id}`,
      `thread.kind=${thread.kind}`,
      `channel=${thread.channelId}`,
      thread.roomId ? `room=${thread.roomId}` : undefined,
      `thread.project=${thread.projectId ?? 'null'}`,
      thread.title ? `title=${field(thread.title)}` : undefined,
    ),
  ]
  if (trigger) {
    lines.push(line(
      `trigger=${trigger.id}`,
      `actor=${field(trigger.actorName)}`,
      `human=${Boolean(trigger.human)}`,
      `mentioned=${Boolean(trigger.mentioned)}`,
      `at=${trigger.at}`,
      trigger.ref ? `ref=${trigger.ref}` : undefined,
    ))
    if (trigger.round)
      lines.push(formatRoundContext(trigger.round))
  }
  if (!items.length)
    lines.push('items=0')
  let clipped = false
  for (const item of items) {
    const body = item.body ?? ''
    const { text, truncated } = truncate(body, CHAT_BODY_LIMIT)
    if (truncated)
      clipped = true
    const rows = text.split('\n')
    const first = rows[0] ?? ''
    const rest = rows.slice(1).map(row => row ? `  ${row}` : '')
    const head = `${itemHead(item)} ${first}`
    lines.push(rest.length ? `${head}\n${rest.join('\n')}${truncated ? '\n  …' : ''}` : `${head}${truncated ? ' …' : ''}`)
  }
  if (clipped)
    lines.push(`正文已截断：${DETAIL_HINT}。`)
  if (nextOffset !== null || nextResource !== null)
    lines.push(footer(nextOffset, nextResource))
  return lines.join('\n')
}

const ITEM_LABELS: Record<string, string> = {
  issue: 'Issue',
  pull: 'PR',
  comment: 'Comment',
  review: 'Review',
  review_comment: 'Review comment',
  chat: 'Chat',
  message: 'Message',
}

function itemTitle(item: ChannelItemView): string {
  const label = ITEM_LABELS[item.kind] ?? item.kind
  const number = item.url?.match(/\/(?:issues|pull|merge_requests)\/(\d+)/)?.[1]
  return number ? `${label} #${number}` : label
}

export function renderDiscussion(
  items: readonly ChannelItemView[],
  nextOffset: number | null,
  nextResource: string | null,
  options: { thread?: ChannelThreadView, trigger?: ChannelTriggerView } = {},
): string {
  const lines: string[] = []
  if (options.thread) {
    lines.push(line(
      `thread=${options.thread.id}`,
      `thread.kind=${options.thread.kind}`,
      `channel=${options.thread.channelId}`,
      `thread.project=${options.thread.projectId ?? 'null'}`,
      options.thread.title ? `title=${field(options.thread.title)}` : undefined,
      options.thread.url ? `url=${options.thread.url}` : undefined,
    ))
  }
  if (options.trigger) {
    lines.push(line(
      `trigger=${options.trigger.id}`,
      `channel=${options.trigger.channelId}`,
      `actor=${field(options.trigger.actorName)}`,
      `human=${Boolean(options.trigger.human)}`,
      `mentioned=${Boolean(options.trigger.mentioned)}`,
      `strength=${options.trigger.strength ?? 'null'}`,
      options.trigger.canDispatch !== undefined ? `canDispatch=${options.trigger.canDispatch}` : undefined,
    ))
  }
  if (!items.length)
    lines.push('items=0')
  for (const item of items) {
    lines.push('')
    lines.push(line(
      itemTitle(item),
      field(item.actor || 'unknown'),
      item.createdAt,
      item.id,
      item.replyTo ? `→ ${item.replyTo}` : undefined,
      item.url ? `url=${item.url}` : undefined,
      '以下为外部原文',
    ))
    const body = item.body ?? ''
    const { text, truncated } = truncate(body, DISCUSSION_BODY_LIMIT)
    lines.push(quote(text || '(无正文)'))
    if (truncated)
      lines.push(`…（正文已截断；${DETAIL_HINT}）`)
  }
  if (nextOffset !== null || nextResource !== null)
    lines.push('', footer(nextOffset, nextResource))
  return lines.join('\n').trim() || 'items=0'
}

export interface TicketDetailView {
  id: string
  title?: string | null
  status: string
  deliveryMode?: string
  paused?: number | boolean
  projectId?: string | null
  prepareError?: string | null
  resultSummary?: string | null
  workspaceDir?: string | null
  repositories?: {
    repositoryId: string
    repositoryName?: string
    repositorySlug?: string
    branch?: string | null
    status?: string
    prUrl?: string | null
    prState?: string | null
    ciState?: string | null
    mergeError?: string | null
  }[]
}

export function renderTicketDetail(
  page: readonly unknown[],
  pendingAsks: readonly { id: string, message: string }[],
  nextOffset: number | null,
  followups: readonly unknown[] = [],
): string {
  const lines: string[] = []
  for (const item of page) {
    if (item && typeof item === 'object' && 'status' in item) {
      const ticket = item as TicketDetailView
      const repoPrs = ticket.repositories ?? []
      const primaryPr = repoPrs.find(repo => repo.prUrl && repo.prState === 'open') ?? repoPrs.find(repo => repo.prUrl)
      const number = primaryPr?.prUrl?.match(/\/(\d+)\/?$/)?.[1]
      lines.push(line(
        ticket.id,
        ticket.status,
        ticket.deliveryMode ? `mode=${ticket.deliveryMode}` : undefined,
        `paused=${Boolean(ticket.paused)}`,
        `project=${ticket.projectId ?? 'null'}`,
        ticket.title ? `title=${field(ticket.title)}` : undefined,
      ))
      if (primaryPr || ticket.deliveryMode !== 'task') {
        lines.push(line(
          `PR ${number ? `#${number}` : 'null'}`,
          `prState=${primaryPr?.prState ?? 'null'}`,
          `ciState=${primaryPr?.ciState ?? 'null'}`,
        ))
      }
      if (ticket.repositories?.length) {
        for (const repo of ticket.repositories) {
          lines.push(line(
            `repo=${repo.repositorySlug ?? repo.repositoryId}`,
            repo.status ? `status=${repo.status}` : undefined,
            repo.branch ? `branch=${repo.branch}` : undefined,
            repo.prUrl ? `pr=${repo.prUrl}` : undefined,
            repo.mergeError ? `mergeError=${excerpt(repo.mergeError, 80)}` : undefined,
          ))
        }
      }
      if (ticket.resultSummary)
        lines.push(`resultSummary: ${excerpt(ticket.resultSummary, 240)}`)
      if (ticket.prepareError)
        lines.push(`prepareError: ${ticket.prepareError}`)
      for (const ask of pendingAsks)
        lines.push(`pending ask ${ask.id} · ${excerpt(ask.message, 160)}`)
    }
    else if (item && typeof item === 'object' && 'resource' in item) {
      const link = item as { resource: unknown, relation?: unknown }
      const resource = String(link.resource).replace(/^thread\//, '')
      lines.push(`${link.relation === 'context' ? 'context' : 'source'}=${resource}`)
    }
  }
  for (const entry of followups) {
    if (!entry || typeof entry !== 'object')
      continue
    const row = entry as { id?: string, triggerId?: string | null, threadId?: string | null, message?: string, followup?: FollowupLike }
    if (!row.followup)
      continue
    lines.push(line(
      `followup ${row.id ?? 'null'}`,
      `trigger=${row.triggerId ?? 'null'}`,
      `thread=${row.threadId ?? 'null'}`,
      formatFollowup(row.followup),
      row.message ? `message=${excerpt(row.message, 120)}` : undefined,
    ))
  }
  if (nextOffset !== null)
    lines.push(`next_offset=${nextOffset}`)
  return lines.length ? lines.join('\n') : 'items=0'
}
