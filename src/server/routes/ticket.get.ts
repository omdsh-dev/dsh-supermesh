import type { TicketListItem, TicketStatusFilter } from '@/database/models/ticket'
import type { TimelinePriority, TimelineSnapshot, TimelineTaskStatus } from '@/service/timeline.types'
import type { WorkerQueueStatus } from '@/utils/worker-slots'
import { defineHandler, getQuery } from 'h3'
import { db } from '@/database'
import { setting } from '@/service/setting'
import { timeline } from '@/service/timeline'
import { workerQueueStatus } from '@/utils/worker-slots'

export interface TicketTimelineTaskItem {
  id: string
  parent: string | null
  title: string
  status: TimelineTaskStatus
  priority: TimelinePriority
  note: string
  done: [number, number]
}

export interface TicketTimelineSummary {
  available: boolean
  activeTreeId: string | null
  progress: [number, number]
  tasks: TicketTimelineTaskItem[]
  activeTask: {
    id: string
    title: string
    status: TimelineTaskStatus
    priority: TimelinePriority
  } | null
  latestReport: {
    id: string
    end: number
    progress: string[]
    uncertainties: string[]
    userActions: string[]
  } | null
}

export interface TicketBoardItem extends TicketListItem {
  timeline: TicketTimelineSummary | null
}

function summarizeTimeline(snapshot: TimelineSnapshot | null): TicketTimelineSummary | null {
  if (!snapshot)
    return null
  const activeTask = snapshot.tasks.find(task => task.status === 'active')
    ?? snapshot.tasks.find(task => task.status === 'blocked' || task.status === 'paused')
    ?? snapshot.tasks.find(task => task.status === 'pending')
    ?? null
  const latest = snapshot.reports.at(-1) ?? null
  return {
    available: snapshot.available,
    activeTreeId: snapshot.activeTreeId,
    progress: snapshot.progress,
    tasks: snapshot.tasks.map(task => ({
      id: task.id,
      parent: task.parent,
      title: task.title,
      status: task.status,
      priority: task.priority,
      note: task.note,
      done: task.done,
    })),
    activeTask: activeTask
      ? {
          id: activeTask.id,
          title: activeTask.title,
          status: activeTask.status,
          priority: activeTask.priority,
        }
      : null,
    latestReport: latest
      ? {
          id: latest.id,
          end: latest.end,
          progress: latest.summary.progress,
          uncertainties: latest.summary.uncertainties,
          userActions: latest.summary.userActions,
        }
      : null,
  }
}

export default defineHandler(async (event): Promise<{ data: TicketBoardItem[], total: number, page: number, pageSize: number, queue: WorkerQueueStatus }> => {
  const query = getQuery<{ page?: string, pageSize?: string, query?: string, channel?: string, projectId?: string, mainAgentId?: string, status?: string, hasPrOnly?: string, excludeCancelled?: string }>(event)
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 8))
  const [result, settings, runningWorkers, queuedWorkers] = await Promise.all([
    db.ticket.findManyPage(page, pageSize, {
      query: query.query || undefined,
      channel: query.channel || undefined,
      projectId: query.projectId || undefined,
      mainAgentId: query.mainAgentId || undefined,
      status: query.status as TicketStatusFilter | undefined,
      hasPrOnly: query.hasPrOnly === 'true',
      excludeCancelled: query.excludeCancelled === 'true',
    }),
    setting.load(),
    db.worker.listRunning(),
    db.worker.listQueued(),
  ])

  const data: TicketBoardItem[] = await Promise.all(result.data.map(async (item): Promise<TicketBoardItem> => {
    const sessionId = item.activeSessionId ?? item.latestWorkerId
    const shouldReadTimeline = Boolean(sessionId && (item.status === 'running' || item.status === 'ready'))
    const snapshot = shouldReadTimeline ? await timeline.readForSession(sessionId).catch(() => null) : null
    return {
      ...item,
      timeline: summarizeTimeline(snapshot),
    }
  }))

  return { data, total: result.total, page, pageSize, queue: workerQueueStatus(settings, runningWorkers, queuedWorkers) }
})
