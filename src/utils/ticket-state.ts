import type { CiState, PullRequestState, ReportState, TicketStatus, WorkerEndReason, WorkerStatus } from '@/database/types'

export interface TicketStateInput {
  ticket: {
    status: TicketStatus
    paused?: number | boolean
    prepareError: string | null
  }
  latestWorker?: {
    status: WorkerStatus
    reportState?: ReportState | null
    endedReason?: WorkerEndReason | null
  } | null
  pendingAsk: boolean
}

export interface TicketDerivedState {
  status: TicketStatus
  needsHuman: boolean
  paused: boolean
  prepareError: string | null
  pendingAsk: boolean
}

export interface TicketPullRequestSummary {
  prUrl: string | null
  prState: PullRequestState | null
  ciState: CiState | null
  prCount: number
}

export interface WorkerStateLike {
  status: WorkerStatus
  reportState?: ReportState | null
  endedReason?: WorkerEndReason | null
}

const CLOSED_STATUS: readonly TicketStatus[] = ['done', 'cancelled']
const CI_PRIORITY: readonly CiState[] = ['failing', 'running', 'pending', 'passing']

export function isTicketClosed(status: TicketStatus): boolean {
  return CLOSED_STATUS.includes(status)
}

export function latestWorker<T extends { id: string, createdAt: string }>(workers: readonly T[]): T | undefined {
  return [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
}

export function workerAwaitingReport(worker?: WorkerStateLike | null): boolean {
  if (!worker || worker.status !== 'ended' || worker.reportState != null)
    return false
  return worker.endedReason === 'idle' || worker.endedReason === 'completed'
}

export function deriveTicketState({ ticket, latestWorker: worker, pendingAsk }: TicketStateInput): TicketDerivedState {
  const closed = isTicketClosed(ticket.status)
  const needsHuman = !closed && (
    pendingAsk
    || worker?.reportState === 'failed'
    || (worker?.status === 'ended' && worker.endedReason === 'failed')
    || workerAwaitingReport(worker)
  )
  return {
    status: ticket.status,
    needsHuman,
    paused: Boolean(ticket.paused),
    prepareError: effectivePrepareError(ticket, worker),
    pendingAsk: !closed && pendingAsk,
  }
}

export function summarizeTicketPullRequests(
  repositories: readonly { prUrl?: string | null, prState?: PullRequestState | null, ciState?: CiState | null }[],
): TicketPullRequestSummary {
  const withPr = repositories.filter(repo => Boolean(repo.prUrl))
  if (!withPr.length)
    return { prUrl: null, prState: null, ciState: null, prCount: 0 }
  const primary = withPr.find(repo => repo.prState === 'open')
    ?? withPr.find(repo => repo.prState === null)
    ?? withPr[0]!
  let ciState: CiState | null = null
  for (const priority of CI_PRIORITY) {
    if (withPr.some(repo => repo.ciState === priority)) {
      ciState = priority
      break
    }
  }
  return {
    prUrl: primary.prUrl ?? null,
    prState: primary.prState ?? null,
    ciState,
    prCount: withPr.length,
  }
}

function effectivePrepareError(
  ticket: TicketStateInput['ticket'],
  worker: TicketStateInput['latestWorker'],
): string | null {
  if (!ticket.prepareError || isTicketClosed(ticket.status))
    return null
  if (!worker)
    return ticket.status === 'queued' ? ticket.prepareError : null
  if (worker.status === 'ended' && worker.endedReason !== 'failed' && worker.reportState !== 'failed')
    return null
  return ticket.prepareError
}
