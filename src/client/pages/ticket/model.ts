import type { GetApiSupermeshTicketResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey, T } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import type { TicketStatusFilter } from '@/database/models/ticket'
import type { TicketStage } from '@/utils/ticket-state'
import { isOpaqueIdentifier, middleEllipsis, parseThreadTarget } from '@/utils/display'

export type { TicketStatusFilter }

export interface TicketFilters {
  query: string
  channel: 'all' | OverviewChannelKind
  projectId: 'all' | string
  status: TicketStatusFilter
  hasPrOnly: boolean
}

export interface FormattedTicketTriggerSource {
  text: string
  title?: string
  href?: string
}

const TRIGGER_KIND_KEYS: Record<string, DshSupermeshKey> = {
  comment: 'triggerKindComment',
  open: 'triggerKindOpen',
  close: 'triggerKindClose',
  ci: 'triggerKindCi',
  push: 'triggerKindPush',
}

const PR_STATE_KEYS: Record<string, DshSupermeshKey> = {
  open: 'ticketPrOpen',
  merged: 'ticketPrMerged',
  closed: 'ticketPrClosed',
}

export const TICKET_STATUS_OPTIONS = [
  { id: 'all', label: 'ticketAllStatuses' },
  { id: 'in_progress', label: 'overviewInProgress' },
  { id: 'blocked', label: 'overviewBlocked' },
  { id: 'queued', label: 'ticketStatusQueued' },
  { id: 'running', label: 'overviewStatusRunning' },
  { id: 'review', label: 'overviewStatusReview' },
  { id: 'idle', label: 'ticketStatusIdle' },
  { id: 'completed', label: 'ticketStageEnded' },
  { id: 'cancelled', label: 'ticketStatusCancelled' },
] as const satisfies readonly { id: TicketStatusFilter, label: DshSupermeshKey }[]

export const TICKET_STAGE_META: Record<TicketStage, { label: DshSupermeshKey, tone: 'info' | 'warning' | 'success' | 'quiet' | 'danger' }> = {
  needs_human: { label: 'ticketStageNeedsHuman', tone: 'warning' },
  running: { label: 'overviewStatusRunning', tone: 'info' },
  queued: { label: 'ticketStatusQueued', tone: 'quiet' },
  idle: { label: 'ticketStatusIdle', tone: 'quiet' },
  review: { label: 'overviewStatusReview', tone: 'warning' },
  ended: { label: 'ticketStageEnded', tone: 'success' },
  cancelled: { label: 'ticketStatusCancelled', tone: 'quiet' },
}

export function ticketStageMeta(stage: TicketStage): { label: DshSupermeshKey, tone: 'info' | 'warning' | 'success' | 'quiet' | 'danger' } {
  return TICKET_STAGE_META[stage]
}

export interface TicketExecutionFailure {
  report: string
  at: string | null
}

interface ExecutionLike {
  id?: string
  createdAt: string
  reportState?: 'failed' | 'progress' | 'ready' | 'dropped' | null
  report?: string | null
  reportAt?: string | null
  endedReason?: 'completed' | 'stopped' | 'failed' | 'restarted' | null
  endedAt?: string | null
}

export function latestExecution<T extends { createdAt: string, id?: string }>(executions: readonly T[]): T | undefined {
  return [...executions].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || (left.id ?? '').localeCompare(right.id ?? '')).at(-1)
}

export function executionFailure(execution?: ExecutionLike | null): TicketExecutionFailure | null {
  if (!execution || (execution.reportState !== 'failed' && execution.endedReason !== 'failed'))
    return null
  return {
    report: execution.report?.trim() ?? '',
    at: execution.reportAt ?? execution.endedAt ?? null,
  }
}

type TicketRowItem = GetApiSupermeshTicketResponse['data'][number]

export function formatTicketTriggerSource(
  task: Pick<
    TicketRowItem,
    'channelId' | 'prUrl' | 'prState' | 'latestTriggerRef' | 'latestTriggerKind' | 'latestTriggerActor' | 'latestTriggerUrl' | 'latestThreadRef' | 'latestThreadKind'
  >,
  t: T,
): FormattedTicketTriggerSource | null {
  const prUrl = task.prUrl && /^https?:\/\//i.test(task.prUrl) ? task.prUrl : null
  const prNumber = prUrl?.match(/\/(?:pull|merge_requests)\/(\d+)(?:[/?#]|$)/)?.[1]
  if (prNumber && prUrl) {
    const stateKey = task.prState ? PR_STATE_KEYS[task.prState] : undefined
    const stateLabel = stateKey ? t(stateKey) : task.prState
    return {
      text: stateLabel ? `PR #${prNumber} · ${stateLabel}` : `PR #${prNumber}`,
      title: prUrl,
      href: prUrl,
    }
  }

  if (!task.latestTriggerKind)
    return null

  const kindKey = TRIGGER_KIND_KEYS[task.latestTriggerKind]
  const kindLabel = kindKey ? t(kindKey) : task.latestTriggerKind
  const href = task.latestTriggerUrl && /^https?:\/\//i.test(task.latestTriggerUrl)
    ? task.latestTriggerUrl
    : undefined
  const target = parseThreadTarget({
    channelId: task.channelId,
    kind: task.latestThreadKind,
    refId: task.latestThreadRef,
    url: href,
  })

  if (target.type === 'forge') {
    const shortRef = `${target.repo}${target.symbol}${target.number}`
    if ((task.latestTriggerKind === 'ci' || task.latestTriggerKind === 'push') && task.latestTriggerRef) {
      const refPart = middleEllipsis(task.latestTriggerRef, { head: 8, tail: 6 })
      return {
        text: `${shortRef} · ${refPart} ${kindLabel}`,
        title: `${shortRef} (${task.latestTriggerRef})`,
        ...(href ? { href } : {}),
      }
    }
    return {
      text: `${shortRef} · ${kindLabel}`,
      title: href ?? shortRef,
      ...(href ? { href } : {}),
    }
  }

  if (target.type === 'branch_ci') {
    const branchLabel = middleEllipsis(`${target.repo}:${target.branch}`, 28)
    return {
      text: `${branchLabel} · ${kindLabel}`,
      ...(task.latestThreadRef ? { title: task.latestThreadRef } : {}),
      ...(href ? { href } : {}),
    }
  }

  if (target.type === 'chat') {
    const actor = task.latestTriggerActor?.trim()
    const readableActor = actor && !isOpaqueIdentifier(actor) ? actor : null
    if (task.latestTriggerRef === 'passive_batch') {
      const passiveLabel = t('triggerKindPassiveBatch')
      return {
        text: readableActor ? `${readableActor} · ${passiveLabel}` : passiveLabel,
      }
    }
    return {
      text: readableActor ? `${readableActor} · ${kindLabel}` : kindLabel,
    }
  }

  if (task.latestTriggerRef) {
    const shortRef = middleEllipsis(task.latestTriggerRef, { head: 12, tail: 6 })
    return {
      text: `${shortRef} · ${kindLabel}`,
      title: task.latestTriggerRef,
      ...(href ? { href } : {}),
    }
  }

  return {
    text: kindLabel,
    ...(href ? { href } : {}),
  }
}
