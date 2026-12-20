import type { MemoryLimits } from '@/service/memory.types'
import type { RoleModel, RoleModels } from '@/service/role-model.types'
import type { AutoAcceptRule, InferredMode, SourceAdmissionConfigs } from '@/types/admission'

export interface Settings {
  defaultModel: RoleModel | null
  models: RoleModels
  memoryLimits: MemoryLimits
  workerPreset: string | null
  administrators: string[]
  admission: SourceAdmissionConfigs
  autoAcceptRules: AutoAcceptRule[]
  inferred: InferredMode
  maxWorkers: number
  humanReservedSlots: number
  backgroundLimitMinutes: number
  autoMerge: boolean
  autoMergeMaxLines: number
  autoArchiveWorkers: boolean
  inboxPush: boolean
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
  administrators?: string[]
  admission?: SourceAdmissionConfigs
  autoAcceptRules?: AutoAcceptRule[]
  inferred?: InferredMode
  maxWorkers?: number
  humanReservedSlots?: number
  backgroundLimitMinutes?: number
  autoMerge?: boolean
  autoMergeMaxLines?: number
  autoArchiveWorkers?: boolean
  inboxPush?: boolean
  deliveryMaxAttempts?: number
  deliveryRetryCeilingSeconds?: number
  collectIntervalSeconds?: number
}
