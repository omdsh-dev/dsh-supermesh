import type { DshSupermeshKey } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import type { TicketStatusFilter } from '@/database/models/ticket'

export type { TicketStatusFilter }

export interface TicketFilters {
  query: string
  channel: 'all' | OverviewChannelKind
  projectId: 'all' | string
  status: TicketStatusFilter
  hasPrOnly: boolean
}

export const TICKET_STATUS_OPTIONS = [
  { id: 'all', label: 'ticketAllStatuses' },
  { id: 'in_progress', label: 'overviewInProgress' },
  { id: 'blocked', label: 'overviewBlocked' },
  { id: 'queued', label: 'ticketStatusQueued' },
  { id: 'running', label: 'overviewStatusRunning' },
  { id: 'idle', label: 'ticketStatusIdle' },
  { id: 'review', label: 'overviewStatusReview' },
  { id: 'completed', label: 'overviewCompleted' },
  { id: 'cancelled', label: 'ticketStatusCancelled' },
] as const satisfies readonly { id: TicketStatusFilter, label: DshSupermeshKey }[]
