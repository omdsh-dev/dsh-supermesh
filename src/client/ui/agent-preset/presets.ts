import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'
import type { SessionRole } from '@/client/ui/session-role/role'

export type InternalRolePreset = 'manager' | 'supervisor' | 'worker'

const INTERNAL = new Set<string>(['manager', 'supervisor', 'worker'])
const CODING_TOOLS = new Set(['ptc', 'minimal'])

const INTERNAL_PRESET_ROLE: Record<InternalRolePreset, Exclude<SessionRole, 'main'>> = {
  manager: 'project',
  supervisor: 'supervisor',
  worker: 'worker',
}

export function isInternalPreset(id: string | undefined): id is InternalRolePreset {
  return id !== undefined && INTERNAL.has(id)
}

export function roleForInternalPreset(id: InternalRolePreset): Exclude<SessionRole, 'main'> {
  return INTERNAL_PRESET_ROLE[id]
}

export function selectablePresets(presets: readonly AgentPresetRow[], codingTools: boolean): AgentPresetRow[] {
  return presets.filter(preset => preset.broken === undefined
    && !INTERNAL.has(preset.id)
    && (codingTools || !CODING_TOOLS.has(preset.id)))
}

export function fallbackPreset(presets: readonly AgentPresetRow[]): string {
  return presets.find(preset => preset.isDefault)?.id ?? presets[0]?.id ?? ''
}

export interface BlankSessionReconcileInput {
  readonly blank: boolean
  readonly actual: string | undefined
  readonly options: readonly AgentPresetRow[]
  readonly staged: string | undefined
  readonly current: string
}

export type BlankSessionReconcileDecision
  = | { readonly kind: 'locked', readonly preset: InternalRolePreset }
    | { readonly kind: 'apply', readonly preset: string }
    | { readonly kind: 'reconcile', readonly preset: string }
    | { readonly kind: 'sync', readonly preset: string }
    | { readonly kind: 'keep' }

export function reconcileBlankSessionPreset(input: BlankSessionReconcileInput): BlankSessionReconcileDecision {
  if (input.blank && isInternalPreset(input.actual))
    return { kind: 'locked', preset: input.actual }
  if (input.staged !== undefined)
    return { kind: 'apply', preset: input.staged }
  if (!input.options.length)
    return { kind: 'keep' }
  if (input.blank && input.actual !== undefined && !input.options.some(preset => preset.id === input.actual))
    return { kind: 'reconcile', preset: fallbackPreset(input.options) }
  if (input.actual !== undefined && input.options.some(preset => preset.id === input.actual))
    return input.actual !== input.current ? { kind: 'sync', preset: input.actual } : { kind: 'keep' }
  return { kind: 'keep' }
}

export type PresetSeatPresentation
  = | { readonly kind: 'readonly', readonly role: SessionRole }
    | { readonly kind: 'picker', readonly chosen: AgentPresetRow }
    | { readonly kind: 'hidden' }

export function resolveSeatPresentation(input: {
  readonly sessionPreset: string | undefined
  readonly lockedPreset: InternalRolePreset | null
  readonly sessionRole: SessionRole | null
  readonly options: readonly AgentPresetRow[]
  readonly current: string
}): PresetSeatPresentation {
  if (isInternalPreset(input.sessionPreset))
    return { kind: 'readonly', role: roleForInternalPreset(input.sessionPreset) }
  if (input.lockedPreset !== null)
    return { kind: 'readonly', role: roleForInternalPreset(input.lockedPreset) }
  if (input.sessionRole !== null)
    return { kind: 'readonly', role: input.sessionRole }
  if (input.options.length === 0)
    return { kind: 'hidden' }
  const chosen = input.options.find(option => option.id === input.current) ?? input.options[0]!
  return { kind: 'picker', chosen }
}
