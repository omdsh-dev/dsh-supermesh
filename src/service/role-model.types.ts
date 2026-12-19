/**
 * Per-role model policy:
 * - `null`: inherit Supermesh default model + reasoning effort
 * - `{ provider: '', model: '', reasoningEffort }`: inherit Supermesh default model, override reasoning effort only
 * - `{ provider, model, reasoningEffort? }`: custom model + optional reasoning effort
 */
export interface RoleModel {
  provider: string
  model: string
  reasoningEffort?: string
}

export type RoleName = 'reception' | 'orchestrator' | 'manager' | 'supervisor' | 'worker' | 'observer'

export type RoleModels = Record<RoleName, RoleModel | null>

export type DefaultModelSource = 'configured' | 'auto_deepseek_flash' | 'dsh_default' | 'none'

export interface AgentModelState {
  defaultModel: RoleModel | null
  resolvedDefault: RoleModel | null
  defaultSource: DefaultModelSource
  models: RoleModels
  effectiveModels: RoleModels
}
