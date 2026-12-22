import type { MemoryLimits } from '@/service/memory.types'
import type { RoleModel, RoleModels } from '@/service/role-model.types'
import type { InferredMode } from '@/types/admission'

export interface Settings {
  defaultModel: RoleModel | null
  models: RoleModels
  memoryLimits: MemoryLimits
  workerPreset: string | null
  publicBaseUrl: string | null
  administrators: string[]
  inferred: InferredMode
  maxWorkers: number
  humanReservedSlots: number
  backgroundLimitMinutes: number
  autoMerge: boolean
  autoMergeMaxLines: number
  autoArchiveWorkers: boolean
  inboxPush: boolean
  uiVideoDemo: boolean
  deliveryMaxAttempts: number
  deliveryRetryCeilingSeconds: number
  collectIntervalSeconds: number
  updatedAt: string
}

export interface SettingsPatch {
  defaultModel?: RoleModel | null
  models?: RoleModels
  memoryLimits?: Partial<MemoryLimits>
  workerPreset?: string | null
  publicBaseUrl?: string | null
  administrators?: string[]
  inferred?: InferredMode
  maxWorkers?: number
  humanReservedSlots?: number
  backgroundLimitMinutes?: number
  autoMerge?: boolean
  autoMergeMaxLines?: number
  autoArchiveWorkers?: boolean
  inboxPush?: boolean
  uiVideoDemo?: boolean
  deliveryMaxAttempts?: number
  deliveryRetryCeilingSeconds?: number
  collectIntervalSeconds?: number
}
