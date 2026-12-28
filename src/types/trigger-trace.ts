import type { TriggerFanoutRole } from '@/database/types'

export interface TriggerDispositionView {
  id: string
  triggerId: string
  stage: string
  outcome: string
  reason: string
  at: string
  ticketId: string | null
}

export interface TriggerFanoutView {
  ticketId: string
  role: TriggerFanoutRole
  createdAt: string
}

export interface TriggerHandbackView {
  ticketId: string
  reason: string
  at: string
}

export interface TriggerTraceView {
  triggerId: string
  requeued: boolean
  requeuedAt: string | null
  fanout: TriggerFanoutView[]
  handbacks: TriggerHandbackView[]
  dispositions: TriggerDispositionView[]
}

export interface TriggerReevaluationResult {
  triggerId: string
  queued: boolean
  already: boolean
  outcome: 'queued' | 'already' | 'rejected' | 'skipped' | 'deferred'
  reason?: string
  deliveries?: number
}
