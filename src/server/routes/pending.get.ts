import type { UserQuestion } from '@/channel/_shared/question'
import type { InboxRow } from '@/database/inbox-roles'
import type { TicketRepositoryWithRepo } from '@/database/models/ticket-repository'
import type { CiState, PullRequestState, TicketDeliveryMode } from '@/database/types'
import type { DeliveryPreviewSummary } from '@/service/deliverable.types'
import type { RepoActionPayload } from '@/service/repository.types'
import type { ChatApprovalSummary } from '@/types/chat'
import { defineHandler } from 'h3'
import { parseQuestion } from '@/channel/bot/ds-bot/question'
import { lookupTicketApproval, parseRepoActionPayload } from '@/channel/chat'
import { db } from '@/database'
import { deliverable, summarizeDeliveryPreview } from '@/service/deliverable'
import { result } from '@/service/result'
import { summarizeTicketPullRequests } from '@/utils/ticket-state'

export interface PendingInboxItem extends InboxRow {
  prompt?: UserQuestion
  approval?: ChatApprovalSummary
  repoAction?: RepoActionPayload | null
  ticketTitle?: string | null
  projectName?: string | null
}

export interface ReadyResultSummaryItem {
  ticketId: string
  projectId: string
  projectName: string
  channelId: string
  title: string
  deliveryMode: TicketDeliveryMode
  resultSummary: string | null
  resultUrl: string
  prUrl: string | null
  prState: PullRequestState | null
  ciState: CiState | null
  updatedAt: string
  repositories: TicketRepositoryWithRepo[]
  hasMergeError: boolean
  deliverables: DeliveryPreviewSummary | null
}

export interface PendingActionCenterResponse {
  pendingAsks: PendingInboxItem[]
  readyResults: ReadyResultSummaryItem[]
}

export default defineHandler(async (event): Promise<PendingActionCenterResponse> => {
  const [pending, openTickets, readyTickets, projects] = await Promise.all([
    db.inbox.listPending('user'),
    db.ticket.listOpen(),
    db.ticket.listReady(),
    db.project.listAll(),
  ])
  const openTicketById = new Map(openTickets.map(ticket => [ticket.id, ticket]))
  const projectNameById = new Map(projects.map(item => [item.id, item.name]))
  const visible = pending.filter(message => !message.ticketId || openTicketById.has(message.ticketId))

  const readyIds = readyTickets.map(ticket => ticket.id)
  const readyRepoLinks = await db.ticketRepository.listWithRepositoryByTickets(readyIds)
  const reposByTicket = new Map<string, TicketRepositoryWithRepo[]>()
  for (const link of readyRepoLinks) {
    const list = reposByTicket.get(link.ticketId)
    if (list)
      list.push(link)
    else
      reposByTicket.set(link.ticketId, [link])
  }

  const origin = event.url.origin && event.url.origin !== 'null' ? event.url.origin : undefined

  const pendingAsks = await Promise.all(visible.map(async (message): Promise<PendingInboxItem> => {
    const ticket = message.ticketId ? openTicketById.get(message.ticketId) : undefined
    const projectId = message.projectId ?? ticket?.projectId ?? null
    const projectName = projectId ? (projectNameById.get(projectId) ?? null) : null
    const ticketTitle = ticket?.title ?? null
    const repoAction = message.actionKind === 'repo_add' ? parseRepoActionPayload(message.actionPayload) : null
    const approval = message.kind === 'ask' ? await lookupTicketApproval(message.id) : undefined
    const prompt = message.kind === 'ask' && message.actionKind === 'question' && !approval ? parseQuestion(message.actionPayload) : undefined
    return {
      ...message,
      ...(prompt ? { prompt } : {}),
      ...(approval ? { approval } : {}),
      ...(repoAction ? { repoAction } : {}),
      ticketTitle,
      projectName,
    }
  }))

  const readyResults: ReadyResultSummaryItem[] = await Promise.all(readyTickets.map(async (ticket) => {
    const repositories = reposByTicket.get(ticket.id) ?? []
    const prSummary = summarizeTicketPullRequests(repositories)
    const pkg = await deliverable.load(ticket.id).catch(() => null)
    return {
      ticketId: ticket.id,
      projectId: ticket.projectId,
      projectName: projectNameById.get(ticket.projectId) ?? ticket.projectId,
      channelId: ticket.channelId,
      title: ticket.title,
      deliveryMode: ticket.deliveryMode,
      resultSummary: ticket.resultSummary,
      resultUrl: result.buildResultUrl(ticket.id, origin),
      prUrl: prSummary.prUrl,
      prState: prSummary.prState,
      ciState: prSummary.ciState,
      updatedAt: ticket.updatedAt,
      repositories,
      hasMergeError: repositories.some(repo => Boolean(repo.mergeError)),
      deliverables: summarizeDeliveryPreview(pkg),
    }
  }))

  return {
    pendingAsks,
    readyResults,
  }
})
