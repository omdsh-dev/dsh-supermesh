import type { GetApiSupermeshAgentModelResponse } from '@/client/apis/index.type'

export type AgentModelState = GetApiSupermeshAgentModelResponse
export type RoleModels = AgentModelState['models']
export type RoleName = keyof RoleModels
export type RoleModelEntry = RoleModels[RoleName]
export type RoleOverrideMode = 'follow' | 'effort' | 'custom'

export interface AgentSettingsDraft {
  defaultModel: RoleModelEntry
  models: RoleModels
  workerPreset: string | null
}

export function roleOverrideModeOf(entry: RoleModelEntry): RoleOverrideMode {
  if (!entry)
    return 'follow'
  if (entry.provider && entry.model)
    return 'custom'
  return 'effort'
}

export function sameRoleModel(left: RoleModelEntry, right: RoleModelEntry): boolean {
  return left === right || (left !== null && right !== null
    && left.provider === right.provider && left.model === right.model && left.reasoningEffort === right.reasoningEffort)
}

export function sameAgentSettings(left: AgentSettingsDraft, right: AgentSettingsDraft): boolean {
  return sameRoleModel(left.defaultModel, right.defaultModel)
    && left.workerPreset === right.workerPreset
    && (Object.keys(left.models) as RoleName[]).every(role => sameRoleModel(left.models[role], right.models[role]))
}

export function copyAgentSettings(value: AgentSettingsDraft): AgentSettingsDraft {
  return {
    defaultModel: value.defaultModel ? { ...value.defaultModel } : null,
    models: Object.fromEntries(
      (Object.entries(value.models) as [RoleName, RoleModelEntry][]).map(([role, entry]) => [role, entry ? { ...entry } : null]),
    ) as RoleModels,
    workerPreset: value.workerPreset,
  }
}
