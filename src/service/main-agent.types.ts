import type { RoleModel } from '@/service/role-model.types'

export interface MainAgentModelOverrides {
  reception?: RoleModel | null
  orchestrator?: RoleModel | null
}

export interface MainAgentView {
  id: string
  name: string
  description: string
  isDefault: boolean
  enabled: boolean
  persona: string
  orchestratorSessionId: string | null
  receptionSessionId: string | null
  modelOverrides: MainAgentModelOverrides
  channelIds: string[]
  visibleProjectIds: string[]
  createdAt: string
  updatedAt: string
}

export interface CreateMainAgentInput {
  id?: string
  name: string
  description?: string
  persona?: string
  enabled?: boolean
  modelOverrides?: MainAgentModelOverrides
  visibleProjectIds?: string[]
}

export interface UpdateMainAgentInput {
  name?: string
  description?: string
  persona?: string
  enabled?: boolean
  modelOverrides?: MainAgentModelOverrides
  visibleProjectIds?: string[]
}

export interface GitMainAgentClassificationInput {
  projectId?: string | null
  projectName?: string | null
  repository?: string | null
  threadTitle: string
  body: string
  signal?: AbortSignal
}

export interface GitMainAgentClassificationResult {
  mainAgentId: string
  source: 'single' | 'project_default' | 'classifier' | 'fallback'
  reason: string
}
