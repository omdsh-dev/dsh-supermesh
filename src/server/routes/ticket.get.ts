import type { TicketListItem, TicketStatusFilter } from '@/database/models/ticket'
import type { WorkerQueueStatus } from '@/utils/worker-slots'
import { defineHandler, getQuery } from 'h3'
import { db } from '@/database'
import { setting } from '@/service/setting'
import { workerQueueStatus } from '@/utils/worker-slots'

export default defineHandler(async (event): Promise<{ data: TicketListItem[], total: number, page: number, pageSize: number, queue: WorkerQueueStatus }> => {
  const query = getQuery<{ page?: string, pageSize?: string, query?: string, channel?: string, projectId?: string, status?: string, hasPrOnly?: string }>(event)
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 8))
  const [result, settings, runningWorkers, queuedWorkers] = await Promise.all([
    db.ticket.findManyPage(page, pageSize, {
      query: query.query || undefined,
      channel: query.channel || undefined,
      projectId: query.projectId || undefined,
      status: query.status as TicketStatusFilter | undefined,
      hasPrOnly: query.hasPrOnly === 'true',
    }),
    setting.load(),
    db.worker.listRunning(),
    db.worker.listQueued(),
  ])
  return { ...result, page, pageSize, queue: workerQueueStatus(settings, runningWorkers, queuedWorkers) }
})
