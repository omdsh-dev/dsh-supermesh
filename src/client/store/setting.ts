import type { InferredMode } from '@/types/admission'

export interface RuntimeSettings {
  administrators: string[]
  inferred: InferredMode
  maxWorkers: number
  humanReservedSlots: number
  backgroundLimitMinutes: number
  autoMerge: boolean
  autoMergeMaxLines: number
  autoArchiveWorkers: boolean
  deliveryMaxAttempts: number
  deliveryRetryCeilingSeconds: number
}

export type Section = 'general' | 'chat' | 'projects' | 'agents' | 'execution' | 'delivery'

export const GROUPS = {
  execution: ['maxWorkers', 'humanReservedSlots', 'backgroundLimitMinutes', 'autoMerge', 'autoMergeMaxLines'],
  delivery: ['deliveryMaxAttempts', 'deliveryRetryCeilingSeconds'],
} as const

export const LIMITS = {
  maxWorkers: { min: 1, max: 16 },
  humanReservedSlots: { min: 0, max: 16 },
  backgroundLimitMinutes: { min: 1, max: 1440 },
  autoMergeMaxLines: { min: 1, max: 10000 },
  deliveryMaxAttempts: { min: 1, max: 20 },
  deliveryRetryCeilingSeconds: { min: 2, max: 3600 },
} as const

export const INFERRED_MODES = ['off', 'observe', 'auto'] as const

export function administratorSignature(administrators: string[]): string {
  return [...new Set(administrators.join(',').split(/[,\s]+/).filter(Boolean).map(name => name.toLowerCase()))].sort().join(',')
}

export function validSettings(settings: RuntimeSettings): boolean {
  return Array.isArray(settings.administrators) && settings.administrators.length <= 100 && settings.administrators.every(name => typeof name === 'string' && /^[a-z0-9][\w.-]{0,254}$/i.test(name.trim())) && (INFERRED_MODES as readonly string[]).includes(settings.inferred) && typeof settings.autoMerge === 'boolean' && typeof settings.autoArchiveWorkers === 'boolean' && Object.entries(LIMITS).every(([key, limits]) => {
    const value = settings[key as keyof typeof LIMITS]
    return Number.isInteger(value) && value >= limits.min && value <= limits.max
  })
}
