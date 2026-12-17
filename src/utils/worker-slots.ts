import type { WorkerPriority } from '@/database/types'

export interface WorkerSlotLimits {
  maxWorkers: number
  humanReservedSlots: number
}

export interface WorkerSlotCounts {
  humanRunning: number
  backgroundRunning: number
}

export interface WorkerQueueStatus extends WorkerSlotCounts {
  running: number
  capacity: number
  maxWorkers: number
  humanReservedSlots: number
  queued: number
  position: number | null
  priority: WorkerPriority | null
}

export function normalizeWorkerPriority(priority: string | null | undefined): WorkerPriority {
  return priority === 'human' ? 'human' : 'background'
}

export function countWorkerSlots(workers: readonly { priority?: string | null }[]): WorkerSlotCounts {
  let humanRunning = 0
  let backgroundRunning = 0
  for (const worker of workers) {
    if (normalizeWorkerPriority(worker.priority) === 'human')
      humanRunning++
    else
      backgroundRunning++
  }
  return { humanRunning, backgroundRunning }
}

export function canStartWorker(
  priority: WorkerPriority,
  counts: WorkerSlotCounts,
  limits: WorkerSlotLimits,
): boolean {
  const total = counts.humanRunning + counts.backgroundRunning
  const capacity = limits.maxWorkers + limits.humanReservedSlots
  if (total >= capacity)
    return false
  if (priority === 'background' && counts.backgroundRunning >= limits.maxWorkers)
    return false
  return true
}

export function sortQueuedWorkers<T extends { priority?: string | null, createdAt: string, id?: string }>(workers: readonly T[]): T[] {
  return [...workers].sort((left, right) => {
    const priorityDelta = (normalizeWorkerPriority(left.priority) === 'human' ? 0 : 1) - (normalizeWorkerPriority(right.priority) === 'human' ? 0 : 1)
    return priorityDelta
      || left.createdAt.localeCompare(right.createdAt)
      || (left.id ?? '').localeCompare(right.id ?? '')
  })
}

export function workerQueueStatus(
  limits: WorkerSlotLimits,
  running: readonly { priority?: string | null }[],
  queuedInput: readonly { ticketId: string, priority?: string | null, createdAt: string, id?: string }[],
  ticketId?: string,
): WorkerQueueStatus {
  const counts = countWorkerSlots(running)
  const queued = sortQueuedWorkers(queuedInput)
  const index = ticketId ? queued.findIndex(worker => worker.ticketId === ticketId) : -1
  return {
    ...counts,
    running: counts.humanRunning + counts.backgroundRunning,
    capacity: limits.maxWorkers + limits.humanReservedSlots,
    maxWorkers: limits.maxWorkers,
    humanReservedSlots: limits.humanReservedSlots,
    queued: queued.length,
    position: index >= 0 ? index + 1 : null,
    priority: index >= 0 ? normalizeWorkerPriority(queued[index]?.priority) : null,
  }
}

export function queuedPositions(queuedInput: readonly { ticketId: string, priority?: string | null, createdAt: string, id?: string }[]): Map<string, { position: number, priority: WorkerPriority }> {
  const result = new Map<string, { position: number, priority: WorkerPriority }>()
  for (const [index, worker] of sortQueuedWorkers(queuedInput).entries()) {
    if (!result.has(worker.ticketId))
      result.set(worker.ticketId, { position: index + 1, priority: normalizeWorkerPriority(worker.priority) })
  }
  return result
}
