import type { Context } from '@deepseek-ai/cordis'
import type { Session, SessionId } from '@deepseek-ai/dsh-session'
import type {
  TimelineAnnotateInput,
  TimelineAnnotationItem,
  TimelineControlInput,
  TimelinePriority,
  TimelinePriorityInput,
  TimelineReportItem,
  TimelineSnapshot,
  TimelineTaskItem,
  TimelineTreeItem,
} from '@/service/timeline.types'
import { randomUUID } from 'node:crypto'
import { SessionId as toSessionId } from '@deepseek-ai/dsh-session'
import { getServerContext } from 'dsh-h3/utils'
import { db } from '@/database'
import { server } from '@/server'
import { session } from '@/service/session'
import { defineService } from '@/utils/service'

interface RawTimelineView {
  trees: TimelineTreeItem[]
  annotations: TimelineAnnotationItem[]
  activeTreeId: string | null
  reports: TimelineReportItem[]
  error: string | null
}

interface RawTimelineState {
  view: RawTimelineView
}

type RawControlTarget
  = | { kind: 'tree', tree: string }
    | { kind: 'task', tree: string, task: string }

type RawAnnotationTarget
  = | RawControlTarget
    | { kind: 'report', report: string }

type RawUserEdit
  = | {
    action: 'import'
    sessionId: SessionId
    id: string
    content: string
    copy: boolean
    continue: boolean
  }
  | {
    action: 'annotate'
    sessionId: SessionId
    target: RawAnnotationTarget
    id: string
    text: string
  }
  | {
    action: 'control'
    sessionId: SessionId
    target: RawControlTarget
    id: string
    intent: 'pause' | 'resume'
    text: string
  }
  | {
    action: 'priority'
    sessionId: SessionId
    tree: string
    task: string
    priority: TimelinePriority
  }

interface TimelineServiceApi {
  available: (source: Session) => boolean
  stateOf: (source: Session) => RawTimelineState
  edit: (input: RawUserEdit) => Promise<unknown>
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    timeline: TimelineServiceApi
  }
}

function getTimelineApi(): TimelineServiceApi | null {
  try {
    const ctx = getServerContext<Context>(server)
    return ctx.get('timeline') ?? ctx.timeline ?? null
  }
  catch {
    return null
  }
}

function trimTo(value: string, max: number): string {
  const cleaned = value.trim()
  return cleaned.length <= max ? cleaned : cleaned.slice(0, max)
}

function safeTaskId(raw: string, fallback: string, seen: Set<string>): string {
  const base = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || fallback
  let candidate = base
  let index = 2
  while (seen.has(candidate)) {
    candidate = `${base.slice(0, 56)}-${index}`
    index++
  }
  seen.add(candidate)
  return candidate
}

function computeProgress(tasks: readonly TimelineTaskItem[]): [number, number] {
  if (!tasks.length)
    return [0, 0]
  const parents = new Set<string>()
  for (const task of tasks) {
    if (task.parent)
      parents.add(task.parent)
  }
  const leaves = tasks.filter(task => !parents.has(task.id) && task.status !== 'retired')
  if (!leaves.length)
    return [0, 0]
  const done = leaves.filter(task => task.status === 'done').length
  return [done, leaves.length]
}

async function resolveSessionInstance(sessionId: string): Promise<Session | null> {
  const ctx = getServerContext<Context>(server)
  const sid = toSessionId(sessionId)
  const live = ctx.agents.get(sid)
  if (live)
    return live.session
  return session.instance(sessionId)
}

const INVALID_REPORT_RE = /报告未生成|未解析的工具调用标记|不是有效的\s*JSON|invalid\s+json|failed\s+to\s+parse/i

export function isValidTimelineReport(report: TimelineReportItem): boolean {
  const progress = report.summary.progress.map(item => item.trim()).filter(Boolean)
  const uncertainties = report.summary.uncertainties.map(item => item.trim()).filter(Boolean)
  const userActions = report.summary.userActions.map(item => item.trim()).filter(Boolean)
  const combined = [...progress, ...uncertainties, ...userActions]
  if (combined.length === 0)
    return false
  if (combined.every(item => INVALID_REPORT_RE.test(item)))
    return false
  return true
}

export function filterValidTimelineReports(reports: readonly TimelineReportItem[]): TimelineReportItem[] {
  const result: TimelineReportItem[] = []
  let lastKey = ''
  for (const report of reports) {
    if (!isValidTimelineReport(report))
      continue
    const cleanProgress = report.summary.progress.map(item => item.trim()).filter(item => item && !INVALID_REPORT_RE.test(item))
    const cleanUncertainties = report.summary.uncertainties.map(item => item.trim()).filter(item => item && !INVALID_REPORT_RE.test(item))
    const cleanActions = report.summary.userActions.map(item => item.trim()).filter(item => item && !INVALID_REPORT_RE.test(item))
    const key = `${cleanProgress.join('|')}::${cleanUncertainties.join('|')}::${cleanActions.join('|')}`
    if (key === lastKey)
      continue
    lastKey = key
    result.push({
      ...report,
      summary: {
        progress: cleanProgress,
        uncertainties: cleanUncertainties,
        userActions: cleanActions,
      },
    })
  }
  return result
}

export const timeline = defineService({
  async readForSession(sessionId: string | null | undefined): Promise<TimelineSnapshot | null> {
    if (!sessionId?.trim())
      return null
    const api = getTimelineApi()
    if (!api)
      return null
    const source = await resolveSessionInstance(sessionId.trim()).catch(() => null)
    if (!source)
      return null
    try {
      const state = api.stateOf(source)
      const view = state?.view
      if (!view)
        return null
      const trees = Array.isArray(view.trees) ? view.trees : []
      const activeTree = trees.find(tree => tree.id === view.activeTreeId) ?? trees.at(-1)
      const tasks = activeTree?.tasks ?? []
      return {
        available: api.available(source),
        activeTreeId: activeTree?.id ?? view.activeTreeId ?? null,
        progress: computeProgress(tasks),
        trees,
        tasks,
        reports: filterValidTimelineReports(Array.isArray(view.reports) ? view.reports : []),
        annotations: Array.isArray(view.annotations) ? view.annotations : [],
        error: view.error ?? null,
      }
    }
    catch {
      return null
    }
  },
  async readForTicket(ticketId: string): Promise<TimelineSnapshot | null> {
    const workers = await db.worker.listByTicket(ticketId)
    const latest = [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
    if (!latest)
      return null
    return timeline.readForSession(latest.id)
  },
  async importForTicket(
    sessionId: string,
    ticket: { id: string, title: string, description?: string | null },
    repos: Array<{ id: string, name: string, slug: string }>,
  ): Promise<void> {
    const api = getTimelineApi()
    if (!api)
      return
    const existing = await timeline.readForSession(sessionId)
    if (existing && existing.trees.length > 0)
      return
    const seen = new Set<string>()
    const tasks = repos.length
      ? [
          ...repos.map((repo, index) => ({
            id: safeTaskId(`repo-${repo.slug}`, `repo-${index + 1}`, seen),
            parent: null,
            title: trimTo(`${repo.name} (${repo.slug})`, 120),
            description: trimTo(`在工作区目录 ${repo.slug}/ 中完成 ${ticket.id} 的改动与验证`, 320),
            status: 'pending' as const,
          })),
          {
            id: safeTaskId('verify-and-report', 'verify-and-report', seen),
            parent: null,
            title: '核对改动并提交最终交付摘要',
            description: trimTo(`确认所有参与仓库状态清晰并调用 report(ready) 交付 ${ticket.id}`, 320),
            status: 'pending' as const,
          },
        ]
      : [
          {
            id: safeTaskId('execute', 'execute', seen),
            parent: null,
            title: trimTo(ticket.title || ticket.id, 120),
            description: trimTo(`执行工单 ${ticket.id} 的核心任务`, 320),
            status: 'pending' as const,
          },
          {
            id: safeTaskId('report', 'report', seen),
            parent: null,
            title: '整理并提交最终交付摘要',
            description: trimTo(`调用 report(ready) 交付 ${ticket.id} 的最终摘要`, 320),
            status: 'pending' as const,
          },
        ]
    const checkpoint = {
      format: 'dsh-timeline-tree' as const,
      version: 1 as const,
      title: trimTo(`${ticket.id}: ${ticket.title}` || ticket.id, 120),
      ...(ticket.description?.trim() ? { description: trimTo(ticket.description, 320) } : {}),
      tasks,
    }
    try {
      await api.edit({
        action: 'import',
        sessionId: toSessionId(sessionId),
        id: `supermesh:init:${ticket.id}`,
        content: JSON.stringify(checkpoint),
        copy: false,
        continue: false,
      })
    }
    catch (error) {
      getServerContext<Context>(server).logger.warn('supermesh: timeline import skipped for %s (%s): %s', ticket.id, sessionId, error instanceof Error ? error.message : String(error))
    }
  },
  async annotate(sessionId: string, input: TimelineAnnotateInput): Promise<unknown> {
    const api = getTimelineApi()
    if (!api)
      throw new Error('timeline_unavailable')
    const text = input.text.trim()
    if (!text)
      throw new Error('timeline_annotation_empty')
    let target: RawAnnotationTarget
    if (input.target.kind === 'report') {
      const report = input.target.reportId?.trim()
      if (!report)
        throw new Error('timeline_report_required')
      target = { kind: 'report', report }
    }
    else if (input.target.kind === 'task') {
      const task = input.target.taskId?.trim()
      if (!task)
        throw new Error('timeline_task_required')
      const tree = await resolveTreeId(sessionId, input.target.treeId)
      target = { kind: 'task', tree, task }
    }
    else {
      const tree = await resolveTreeId(sessionId, input.target.treeId)
      target = { kind: 'tree', tree }
    }
    return api.edit({
      action: 'annotate',
      sessionId: toSessionId(sessionId),
      target,
      id: randomUUID(),
      text: trimTo(text, 4000),
    })
  },
  async control(sessionId: string, input: TimelineControlInput): Promise<unknown> {
    const api = getTimelineApi()
    if (!api)
      throw new Error('timeline_unavailable')
    const tree = await resolveTreeId(sessionId, input.target.treeId)
    let target: RawControlTarget
    if (input.target.kind === 'task') {
      const task = input.target.taskId?.trim()
      if (!task)
        throw new Error('timeline_task_required')
      target = { kind: 'task', tree, task }
    }
    else {
      target = { kind: 'tree', tree }
    }
    const text = input.text?.trim() || (input.action === 'pause' ? '用户请求暂停当前任务' : '用户请求继续当前任务')
    return api.edit({
      action: 'control',
      sessionId: toSessionId(sessionId),
      target,
      id: randomUUID(),
      intent: input.action,
      text: trimTo(text, 4000),
    })
  },
  async setPriority(sessionId: string, input: TimelinePriorityInput): Promise<unknown> {
    const api = getTimelineApi()
    if (!api)
      throw new Error('timeline_unavailable')
    const task = input.taskId.trim()
    if (!task)
      throw new Error('timeline_task_required')
    const tree = await resolveTreeId(sessionId, input.treeId)
    return api.edit({
      action: 'priority',
      sessionId: toSessionId(sessionId),
      tree,
      task,
      priority: input.priority,
    })
  },
})

async function resolveTreeId(sessionId: string, explicitTreeId?: string): Promise<string> {
  const trimmed = explicitTreeId?.trim()
  if (trimmed)
    return trimmed
  const snapshot = await timeline.readForSession(sessionId)
  const resolved = snapshot?.activeTreeId ?? snapshot?.trees.at(-1)?.id
  if (!resolved)
    throw new Error('timeline_tree_not_found')
  return resolved
}
