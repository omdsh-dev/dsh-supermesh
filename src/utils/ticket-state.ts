import type { PullRequestState, ReportState, TicketStatus, WorkerEndReason, WorkerStatus } from '@/database/types'

export type TicketStage = 'needs_human' | 'running' | 'queued' | 'review' | 'ended' | 'cancelled'

export interface TicketStageInput {
  ticket: {
    status: TicketStatus
    prepareError: string | null
    prUrl?: string | null
    prState?: PullRequestState | null
  }
  latestWorker?: {
    status: WorkerStatus
    reportState?: ReportState | null
    endedReason?: WorkerEndReason | null
  } | null
  pendingAsk: boolean
}

export interface TicketDerivedState {
  stage: TicketStage
  prepareError: string | null
  pendingAsk: boolean
}

const CLOSED_STATUS: readonly TicketStatus[] = ['done', 'completed', 'cancelled']

export function isTicketClosed(status: TicketStatus): boolean {
  return CLOSED_STATUS.includes(status)
}

export function latestWorker<T extends { id: string, createdAt: string }>(workers: readonly T[]): T | undefined {
  return [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
}

export function deriveTicketState({ ticket, latestWorker: worker, pendingAsk }: TicketStageInput): TicketDerivedState {
  return {
    stage: deriveStage(ticket, worker, pendingAsk),
    prepareError: effectivePrepareError(ticket, worker),
    pendingAsk,
  }
}

function deriveStage(
  ticket: TicketStageInput['ticket'],
  worker: TicketStageInput['latestWorker'],
  pendingAsk: boolean,
): TicketStage {
  if (ticket.status === 'cancelled')
    return 'cancelled'
  if (ticket.status === 'done' || ticket.status === 'completed')
    return 'ended'
  if (pendingAsk)
    return 'needs_human'
  if (!worker) {
    if (ticket.status === 'queued')
      return 'queued'
    if (ticket.status === 'running')
      return 'running'
    if (ticket.status === 'review')
      return 'review'
    return 'ended'
  }
  if (worker.reportState === 'failed')
    return 'needs_human'
  if (worker.status === 'running')
    return 'running'
  if (worker.status === 'queued')
    return 'queued'
  if (worker.reportState === 'ready') {
    const reviewablePr = Boolean(ticket.prUrl) && ticket.prState !== 'merged' && ticket.prState !== 'closed'
    return ticket.status === 'review' || reviewablePr ? 'review' : 'ended'
  }
  if (ticket.status === 'review' && worker.endedReason !== 'failed')
    return 'review'
  if (worker.endedReason === 'failed')
    return 'needs_human'
  return 'ended'
}

function effectivePrepareError(
  ticket: TicketStageInput['ticket'],
  worker: TicketStageInput['latestWorker'],
): string | null {
  if (!ticket.prepareError || isTicketClosed(ticket.status))
    return null
  if (!worker)
    return ticket.status === 'queued' ? ticket.prepareError : null
  if (worker.status === 'ended' && worker.endedReason !== 'failed' && worker.reportState !== 'failed')
    return null
  return ticket.prepareError
}
