import type { ThreadRow } from '@/channel/_shared/types'
import type { GitPlatformId } from '@/channel/git/types'
import type { TriggerDeliveryEntry } from '@/service/trigger-routing'
import { now } from '@/channel/_shared/primitives'
import { db } from '@/database'
import { processing } from '@/service/processing'
import { ticketTarget, triggerRouting } from '@/service/trigger-routing'

export type ChangeRequestState = 'open' | 'closed' | 'merged'
export type ChangeRequestCiState = 'pending' | 'running' | 'passing' | 'failing'

export interface ChangeRequestSyncInput {
  projectId: string
  repositoryId?: string | null
  thread: ThreadRow
  title?: string | null
  state: ChangeRequestState
  ciState?: ChangeRequestCiState | null
  skipClosedTickets?: boolean
  closedAt?: string
  onClosed?: (projectId: string, thread: ThreadRow, outcome: 'merged' | 'closed', at: string) => Promise<void>
}

export interface ChangeRequestCiRevisionInput {
  channelId: GitPlatformId
  projectId: string
  threadId: string
  threadUrl: string
  ref: string
  head: string
  fingerprint: string
  message: string
  subscriptions: readonly string[]
}

export function isStaleChangeRequestSnapshot(
  previous: { updatedAt: string, state: ChangeRequestState } | undefined,
  updatedAt: string,
  state: ChangeRequestState,
): boolean {
  return Boolean(previous && (previous.updatedAt > updatedAt || (previous.state === 'merged' && state !== 'merged')))
}

export async function isSettledChangeRequest(ticketIds: readonly string[]): Promise<boolean> {
  if (!ticketIds.length)
    return false
  const [tickets, repoLinks] = await Promise.all([
    Promise.all(ticketIds.map(id => db.ticket.findById(id))),
    db.ticketRepository.listByTickets(ticketIds),
  ])
  const reposByTicket = new Map<string, typeof repoLinks>()
  for (const row of repoLinks) {
    const list = reposByTicket.get(row.ticketId)
    if (list)
      list.push(row)
    else
      reposByTicket.set(row.ticketId, [row])
  }
  return tickets.every((ticket) => {
    if (!ticket || !['done', 'cancelled'].includes(ticket.status))
      return false
    const withPr = (reposByTicket.get(ticket.id) ?? []).filter(repo => Boolean(repo.prUrl))
    return withPr.length > 0 && withPr.every(repo => repo.prState === 'merged' || repo.prState === 'closed')
  })
}

export async function syncChangeRequestState(input: ChangeRequestSyncInput): Promise<string[]> {
  const { projectId, repositoryId, thread, title, state, ciState, skipClosedTickets = false, closedAt, onClosed } = input
  if (typeof title === 'string' && title && thread.title !== title)
    await db.thread.setTitle(thread.id, title)
  const owners = thread.url ? await db.ticket.listByPullRequest(projectId, thread.url) : []
  if (thread.url) {
    for (const ticket of owners) {
      if (skipClosedTickets && ['done', 'cancelled'].includes(ticket.status))
        continue
      await db.ticketThread.ownPullRequest(ticket.id, thread.id, now())
      if (repositoryId) {
        const repoRow = await db.ticketRepository.find(ticket.id, repositoryId)
        if (repoRow)
          await db.ticketRepository.setPullRequest(ticket.id, repositoryId, thread.url, state, ciState === undefined ? repoRow.ciState : ciState)
      }
    }
    for (const link of await db.ticketRepository.listByPullRequest(thread.url)) {
      const owner = owners.find(ticket => ticket.id === link.ticketId) ?? await db.ticket.findById(link.ticketId)
      if (skipClosedTickets && owner && ['done', 'cancelled'].includes(owner.status))
        continue
      await db.ticketRepository.setPullRequest(link.ticketId, link.repositoryId, thread.url, state, ciState === undefined ? link.ciState : ciState)
    }
  }
  const subscriptions = await db.ticketThread.listTicketIds(thread.id)
  if (state !== 'open' && closedAt && onClosed)
    await onClosed(projectId, thread, state, closedAt)
  return subscriptions
}

export async function recordChangeRequestCiRevision(input: ChangeRequestCiRevisionInput): Promise<void> {
  const { channelId, projectId, threadId, threadUrl, ref, head, fingerprint, message, subscriptions } = input
  const { row: watch } = await db.ciWatch.recordRevision({
    id: `${channelId}:pull:${ref}`,
    channelId,
    kind: 'pull',
    ref,
    fingerprint,
    head,
    updatedAt: now(),
  })
  const triggerId = `${watch.id}:revision:${watch.revision}`
  const at = now()
  let created = false
  // Trigger row marks snapshot consumption so unchanged revisions never overwrite `at`.
  if (!(await db.trigger.exists(triggerId))) {
    await db.trigger.ingest({
      id: triggerId,
      channelId,
      threadId,
      kind: 'ci',
      actorName: null,
      human: 0,
      mentioned: 0,
      text: message,
      url: threadUrl,
      at,
      ref: head,
    })
    if (await processing.isPaused()) {
      await triggerRouting.recordDeferred(triggerId, undefined, at)
      return
    }
    await triggerRouting.recordAdmitted(triggerId, 'PR 检查状态变化，进入关联工单评估', at)
    created = true
  }
  const deliveries: TriggerDeliveryEntry[] = []
  for (const ticketId of subscriptions) {
    const ticket = await db.ticket.findById(ticketId)
    if (ticket?.projectId === projectId && !['done', 'cancelled'].includes(ticket.status)) {
      deliveries.push({
        target: ticketTarget(ticket),
        inboxId: `${triggerId}:ticket:${ticketId}`,
        origin: 'system' as const,
        kind: 'notice' as const,
        title: message,
        message,
        threadId,
        reason: `发给工单 ${ticketId} 的项目编排`,
      })
    }
  }
  if (deliveries.length)
    await triggerRouting.deliver(triggerId, deliveries, undefined, at)
  else if (created)
    await triggerRouting.recordEvaluationSkipped(triggerId, '没有可接收该 CI 变化的工单', at)
}
