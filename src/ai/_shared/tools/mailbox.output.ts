import type { FollowupLike } from '@/ai/_shared/tools/output'
import type { ShortIds } from '@/utils/short-ids'
import { excerpt, field, formatFollowup, line, toon } from '@/ai/_shared/tools/output'
import { shortenValue } from '@/ai/_shared/tools/rows'

interface MailThread {
  id: string
  channelId: string
  kind: string
  title?: string | null
  projectId?: string | null
  repository?: string | null
  triage?: string
}

interface MailTrigger {
  actorName?: string | null
  human?: boolean
  mentioned?: boolean
  strength?: string
  senderRole?: string
  canDispatch?: boolean
  scope?: string
}

interface MailMessage {
  id: string
  kind: string
  origin?: string
  status?: string
  doneAt?: string | null
  deliveryState?: string
  deliveryError?: string | null
  nextRetryAt?: string | null
  closedReason?: string | null
  title?: string | null
  message?: string
  projectId?: string | null
  threadId?: string | null
  triggerId?: string | null
  ticketId?: string | null
  actionKind?: string | null
  trigger?: MailTrigger
  thread?: MailThread
  authorization?: {
    state: string
    basis: string
    reason?: string | null
    recheckedAt?: string
    policyDigest?: string
  }
  contexts?: {
    relation: string
    via: string
    thread: { id: string, channelId?: string, kind?: string, title?: string | null, projectId?: string | null }
  }[]
  followup?: FollowupLike
}

interface MailRepository {
  id: string
  name: string
  slug: string
  directory?: string
  remoteUrl?: string | null
  defaultBranch?: string | null
  sourceKind?: string
  enabled?: boolean | number
}

interface MailProject {
  id: string
  name: string
  directory?: string
  remoteUrl?: string | null
  repository?: string | null
  repositories?: MailRepository[]
}

export interface MailboxView {
  sessionId?: string
  role?: string
  pendingCount?: number
  projects?: MailProject[]
  messages: MailMessage[]
  missing?: string[]
}

const SUMMARY_LIMIT = 120

function actorOf(message: MailMessage): string {
  return message.trigger?.actorName ?? message.origin ?? 'unknown'
}

function summaryOf(message: MailMessage): string {
  const body = message.message ?? ''
  const title = message.title?.trim()
  const summary = message.origin !== 'channel' && title && title !== body
    ? `${title}: ${body}`
    : body
  return excerpt(summary, SUMMARY_LIMIT)
}

function messageStatus(message: MailMessage): string | null {
  if (message.status === 'stalled') {
    if (message.doneAt)
      return 'done'
    return message.deliveryError ? `stalled:${message.deliveryError}` : 'stalled'
  }
  if (message.status === 'pending' && message.deliveryState === 'failed') {
    if (!message.nextRetryAt)
      return message.deliveryError ? `stalled:${message.deliveryError}` : 'stalled'
    return message.deliveryError ? `retrying:${message.deliveryError}` : 'retrying'
  }
  return message.status ?? null
}

function groupKey(message: MailMessage): string {
  return `${message.threadId ?? ''}|${message.thread?.projectId ?? message.projectId ?? ''}`
}

function groupHeader(message: MailMessage): string {
  const thread = message.thread
  const projectId = thread?.projectId ?? message.projectId ?? null
  if (!thread)
    return line(`project=${projectId ?? 'null'}`, 'thread=null')
  return line(
    `thread=${message.threadId ?? 'null'}`,
    `thread.kind=${thread.kind}`,
    `channel=${thread.channelId}`,
    `thread.project=${projectId ?? 'null'}`,
    thread.triage ? `triage=${thread.triage}` : undefined,
    thread.title ? `title=${field(thread.title)}` : undefined,
    thread.repository ? `repository=${thread.repository}` : undefined,
  )
}

function renderSelected(message: MailMessage): string {
  const trigger = message.trigger
  const header = line(
    message.id,
    `kind=${message.kind}`,
    `status=${message.status ?? 'null'}`,
    `ticketId=${message.ticketId ?? 'null'}`,
    message.actionKind ? `actionKind=${message.actionKind}` : undefined,
    message.title ? `title=${field(message.title)}` : undefined,
  )
  const authority = line(
    `actor=${field(trigger?.actorName ?? message.origin ?? null)}`,
    `human=${trigger?.human ?? 'null'}`,
    `mentioned=${trigger?.mentioned ?? 'null'}`,
    `senderRole=${trigger?.senderRole ?? 'null'}`,
    `strength=${trigger?.strength ?? 'null'}`,
    `canDispatch=${trigger?.canDispatch ?? 'null'}`,
  )
  const refs = line(
    `triggerId=${message.triggerId ?? 'null'}`,
    `thread=${message.threadId ?? 'null'}`,
    `project=${message.projectId ?? 'null'}`,
  )
  const threadLine = message.thread
    ? line(
        `thread=${message.threadId ?? 'null'}`,
        `thread.kind=${message.thread.kind}`,
        `channel=${message.thread.channelId}`,
        `thread.project=${message.thread.projectId ?? 'null'}`,
        message.thread.title ? `title=${field(message.thread.title)}` : undefined,
        message.thread.repository ? `repository=${message.thread.repository}` : undefined,
      )
    : undefined
  const delivery = line(
    message.deliveryState ? `deliveryState=${message.deliveryState}` : undefined,
    message.deliveryError ? `deliveryError=${message.deliveryError}` : undefined,
    message.nextRetryAt ? `nextRetryAt=${message.nextRetryAt}` : undefined,
    message.closedReason ? `closedReason=${message.closedReason}` : undefined,
  )
  const authorization = message.authorization
    ? line(
        `authorization=${message.authorization.state}`,
        `basis=${message.authorization.basis}`,
        message.authorization.reason ? `reason=${field(message.authorization.reason)}` : undefined,
        message.authorization.recheckedAt ? `recheckedAt=${message.authorization.recheckedAt}` : undefined,
      )
    : undefined
  const followup = message.followup ? `followup: ${formatFollowup(message.followup)}` : undefined
  const contexts = (message.contexts ?? []).map(context => line(
    `context=${context.relation}`,
    `via=${context.via}`,
    `thread=${context.thread.id}`,
    context.thread.kind ? `kind=${context.thread.kind}` : undefined,
    context.thread.title ? `title=${field(context.thread.title)}` : undefined,
  ))
  return [
    header,
    authority,
    refs,
    threadLine,
    delivery || undefined,
    authorization,
    followup,
    ...contexts,
    'message:',
    message.message ?? '',
  ].filter((part): part is string => part !== undefined).join('\n')
}

function authorizationOf(message: MailMessage): string | null {
  if (!message.authorization)
    return null
  return line(
    `${message.authorization.state}:${message.authorization.basis}`,
    message.authorization.reason ? field(message.authorization.reason) : undefined,
  )
}

function contextsOf(message: MailMessage): string | null {
  if (!message.contexts?.length)
    return null
  return message.contexts.map(context => `${context.relation}@${context.thread.id}`).join(',')
}

export function formatMailbox(refs: ShortIds, mailbox: MailboxView, options: { selected?: boolean } = {}): string {
  const view = shortenValue(refs, mailbox) as MailboxView
  const messages = view.messages ?? []
  const lines: string[] = []
  const count = options.selected
    ? `selected=${messages.length}`
    : messages.length !== (view.pendingCount ?? messages.length) ? `pending=${view.pendingCount ?? messages.length} · listed=${messages.length}` : `pending=${view.pendingCount ?? messages.length}`
  lines.push(line(`role=${view.role ?? 'null'}`, count))
  if (view.projects?.length) {
    lines.push(toon({
      projects: view.projects.map(project => ({
        id: project.id,
        name: project.name,
        ...(project.repositories?.length
          ? {
              repositories: project.repositories
                .map(repo => `${repo.slug}(${repo.sourceKind ?? (repo.remoteUrl ? 'clone' : 'local')}${repo.directory ? `:${repo.directory}` : ''}${repo.remoteUrl ? `,${repo.remoteUrl}` : ''})`)
                .join('; '),
            }
          : {
              repository: project.repository ?? null,
              directory: project.directory ?? null,
              remoteUrl: project.remoteUrl ?? null,
            }),
      })),
    }))
  }
  if (view.missing?.length)
    lines.push(`missing=${view.missing.join(',')}`)
  if (options.selected) {
    for (const message of messages)
      lines.push(renderSelected(message))
    return lines.join('\n')
  }
  const groups = new Map<string, MailMessage[]>()
  for (const message of messages) {
    const key = groupKey(message)
    const group = groups.get(key)
    if (group)
      group.push(message)
    else
      groups.set(key, [message])
  }
  const truncated: string[] = []
  for (const group of groups.values()) {
    lines.push(groupHeader(group[0]!))
    const channelMessages = group.filter(message => message.origin === 'channel')
    const internalMessages = group.filter(message => message.origin !== 'channel')
    if (channelMessages.length) {
      const channelTickets = channelMessages.some(message => message.ticketId)
      const channelKinds = channelMessages.some(message => message.kind !== 'trigger')
      const channelAuth = channelMessages.some(message => message.authorization)
      const channelFollowup = channelMessages.some(message => message.followup)
      const channelContexts = channelMessages.some(message => message.contexts?.length)
      lines.push(toon({
        messages: channelMessages.map((message) => {
          const summary = summaryOf(message)
          if (summary.endsWith('…'))
            truncated.push(message.id)
          const status = messageStatus(message)
          return {
            id: message.id,
            ...(channelKinds ? { kind: message.kind } : {}),
            ...(channelTickets ? { ticketId: message.ticketId ?? null } : {}),
            triggerId: message.triggerId ?? null,
            actor: actorOf(message),
            human: message.trigger?.human ?? null,
            senderRole: message.trigger?.senderRole ?? null,
            strength: message.trigger?.strength ?? null,
            canDispatch: message.trigger?.canDispatch ?? null,
            status,
            ...(channelAuth ? { authorization: authorizationOf(message) } : {}),
            ...(channelFollowup ? { followup: message.followup ? formatFollowup(message.followup) : null } : {}),
            ...(channelContexts ? { contexts: contextsOf(message) } : {}),
            text: summary,
          }
        }),
      }))
    }
    if (internalMessages.length) {
      const internalAuth = internalMessages.some(message => message.authorization)
      const internalFollowup = internalMessages.some(message => message.followup)
      const internalContexts = internalMessages.some(message => message.contexts?.length)
      lines.push(toon({
        mail: internalMessages.map((message) => {
          const summary = summaryOf(message)
          if (summary.endsWith('…'))
            truncated.push(message.id)
          const status = messageStatus(message)
          return {
            id: message.id,
            kind: message.kind,
            ticketId: message.ticketId ?? null,
            actor: actorOf(message),
            status,
            ...(internalAuth ? { authorization: authorizationOf(message) } : {}),
            ...(internalFollowup ? { followup: message.followup ? formatFollowup(message.followup) : null } : {}),
            ...(internalContexts ? { contexts: contextsOf(message) } : {}),
            text: summary,
          }
        }),
      }))
    }
  }
  if (truncated.length) {
    const ids = truncated.slice(0, 8)
    lines.push(`原文：read_mailbox {"ids":[${ids.map(id => JSON.stringify(id)).join(',')}]}${truncated.length > ids.length ? ' …' : ''}`)
  }
  return lines.join('\n')
}
