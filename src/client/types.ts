import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'

export type OverviewView = 'recent' | 'hierarchy'
export type OverviewChannelKind = GetApiSupermeshChannelResponse[number]['kind']

export interface OverviewChannel {
  kind: OverviewChannelKind
  name: string
  connected: boolean
}

export interface OverviewTaskSegment {
  name: DshSupermeshKey
  value: number
  color: string
}

export interface GraphWorkerSession {
  id: string
  label?: string
  status: string
  sessionId: string | null
  waiting?: boolean
}

export interface AgentGraphNode {
  id: string
  kind: 'channel' | 'orchestrator' | 'route' | 'task' | 'session' | 'stack'
  label: string
  subtitle?: string
  x: number
  y: number
  waiting?: boolean
  group?: 'supervisor'
  taskId?: string
  stackKey?: string
  stackTarget?: 'task' | 'session' | 'channel'
  stackCount?: number
  sessions?: GraphWorkerSession[]
}

export type GraphNode = Omit<AgentGraphNode, 'label'> & { label: DshSupermeshKey, status: string, sessionId: string | null }

export interface AgentGraphEdge {
  source: string
  target: string
  kind: 'flow' | 'association' | 'dependency'
  bidirectional?: boolean
}
