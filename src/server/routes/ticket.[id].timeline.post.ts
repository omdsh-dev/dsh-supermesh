import type { TimelinePriority, TimelineSnapshot } from '@/service/timeline.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { timeline } from '@/service/timeline'

interface TicketTimelineActionBody {
  action: 'annotate' | 'control' | 'priority'
  target?: {
    kind: 'tree' | 'task' | 'report'
    treeId?: string
    taskId?: string
    reportId?: string
  }
  text?: string
  intent?: 'pause' | 'resume'
  treeId?: string
  taskId?: string
  priority?: TimelinePriority
}

const VALID_PRIORITIES: readonly (TimelinePriority)[] = ['P0', 'P1', 'P2', 'P3', null]

export default defineHandler(async (event): Promise<{ ok: true, timeline: TimelineSnapshot | null }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<TicketTimelineActionBody>(event)
  if (!id?.trim() || !body || typeof body !== 'object' || Array.isArray(body))
    throw new HTTPError({ status: 400, message: 'invalid_timeline_action' })

  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })

  const workers = await db.worker.listByTicket(id)
  const latest = [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
  if (!latest)
    throw new HTTPError({ status: 409, message: 'worker_session_not_found' })

  try {
    if (body.action === 'annotate') {
      if (!body.target || typeof body.target !== 'object' || !['tree', 'task', 'report'].includes(body.target.kind) || typeof body.text !== 'string' || !body.text.trim())
        throw new HTTPError({ status: 400, message: 'invalid_timeline_annotation' })
      await timeline.annotate(latest.id, { target: body.target, text: body.text })
    }
    else if (body.action === 'control') {
      if (!body.target || typeof body.target !== 'object' || (body.target.kind !== 'tree' && body.target.kind !== 'task') || (body.intent !== 'pause' && body.intent !== 'resume') || (body.text !== undefined && typeof body.text !== 'string'))
        throw new HTTPError({ status: 400, message: 'invalid_timeline_control' })
      await timeline.control(latest.id, {
        target: { kind: body.target.kind, treeId: body.target.treeId, taskId: body.target.taskId },
        action: body.intent,
        ...(body.text ? { text: body.text } : {}),
      })
    }
    else if (body.action === 'priority') {
      if (typeof body.taskId !== 'string' || !body.taskId.trim() || body.priority === undefined || !VALID_PRIORITIES.includes(body.priority) || (body.treeId !== undefined && typeof body.treeId !== 'string'))
        throw new HTTPError({ status: 400, message: 'invalid_timeline_priority' })
      await timeline.setPriority(latest.id, {
        treeId: body.treeId,
        taskId: body.taskId,
        priority: body.priority,
      })
    }
    else {
      throw new HTTPError({ status: 400, message: 'invalid_timeline_action' })
    }
    return {
      ok: true,
      timeline: await timeline.readForSession(latest.id),
    }
  }
  catch (error) {
    if (error instanceof HTTPError)
      throw error
    const reason = error instanceof Error ? error.message : ''
    if (['timeline_annotation_empty', 'timeline_report_required', 'timeline_task_required'].includes(reason))
      throw new HTTPError({ status: 400, message: reason })
    if (reason === 'timeline_tree_not_found')
      throw new HTTPError({ status: 404, message: reason })
    if (reason === 'timeline_unavailable')
      throw new HTTPError({ status: 503, message: reason })
    throw error
  }
})
