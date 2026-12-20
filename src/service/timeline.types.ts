export type TimelineTaskStatus = 'pending' | 'active' | 'paused' | 'blocked' | 'done' | 'retired'

export type TimelinePriority = 'P0' | 'P1' | 'P2' | 'P3' | null

export interface TimelineTaskItem {
  id: string
  parent: string | null
  title: string
  description: string
  status: TimelineTaskStatus
  done: [number, number]
  timeShare: number
  remaining: number | null
  mode: 'serial' | 'parallel'
  note: string
  details: string
  priority: TimelinePriority
}

export interface TimelineTreeItem {
  id: string
  title: string
  description: string
  createdAt: number
  lastTaskUpdate?: number
  tasks: TimelineTaskItem[]
}

export interface TimelineReportItem {
  id: string
  level: number
  start: number
  end: number
  createdAt?: number
  source: 'model' | 'no-activity'
  toolCount: number
  summary: {
    progress: string[]
    uncertainties: string[]
    userActions: string[]
  }
}

export type TimelineAnnotationTarget
  = | { kind: 'tree', tree: string }
    | { kind: 'task', tree: string, task: string }
    | { kind: 'report', report: string }

export interface TimelineAnnotationItem {
  id: string
  target: TimelineAnnotationTarget
  text: string
  createdAt: number
  reply: { text: string, createdAt: number } | null
  control?: {
    action: 'pause' | 'resume'
    delivery: 'unknown' | 'sending' | 'accepted'
    outcome: {
      status: 'applied' | 'completed' | 'unavailable' | 'answered' | 'superseded'
      at: number
    } | null
  }
}

export interface TimelineSnapshot {
  available: boolean
  activeTreeId: string | null
  progress: [number, number]
  trees: TimelineTreeItem[]
  tasks: TimelineTaskItem[]
  reports: TimelineReportItem[]
  annotations: TimelineAnnotationItem[]
  error: string | null
}

export interface TimelineAnnotateInput {
  target: {
    kind: 'tree' | 'task' | 'report'
    treeId?: string
    taskId?: string
    reportId?: string
  }
  text: string
}

export interface TimelineControlInput {
  target: {
    kind: 'tree' | 'task'
    treeId?: string
    taskId?: string
  }
  action: 'pause' | 'resume'
  text?: string
}

export interface TimelinePriorityInput {
  treeId?: string
  taskId: string
  priority: TimelinePriority
}
