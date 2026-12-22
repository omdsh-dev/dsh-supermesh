import type { InferredMode } from '@/types/admission'

export interface RuntimeSettings {
  administrators: string[]
  inferred: InferredMode
  publicBaseUrl: string
  maxWorkers: number
  humanReservedSlots: number
  backgroundLimitMinutes: number
  autoMerge: boolean
  autoMergeMaxLines: number
  uiVideoDemo: boolean
  autoArchiveWorkers: boolean
  deliveryMaxAttempts: number
  deliveryRetryCeilingSeconds: number
  memoryMaxTotalChars: number
  memoryMaxEntries: number
  memoryMaxEntryChars: number
}

export type Section = 'general' | 'mainAgents' | 'projects' | 'agents' | 'runtime'

export const GROUPS = {
  runtime: [
    'maxWorkers',
    'humanReservedSlots',
    'backgroundLimitMinutes',
    'autoMerge',
    'autoMergeMaxLines',
    'uiVideoDemo',
    'deliveryMaxAttempts',
    'deliveryRetryCeilingSeconds',
    'memoryMaxTotalChars',
    'memoryMaxEntries',
    'memoryMaxEntryChars',
  ],
  execution: ['maxWorkers', 'humanReservedSlots', 'backgroundLimitMinutes', 'autoMerge', 'autoMergeMaxLines'],
  delivery: ['deliveryMaxAttempts', 'deliveryRetryCeilingSeconds'],
  memory: ['memoryMaxTotalChars', 'memoryMaxEntries', 'memoryMaxEntryChars'],
} as const

export const RECOMMENDED_RUNTIME_DEFAULTS = {
  maxWorkers: 10,
  humanReservedSlots: 1,
  backgroundLimitMinutes: 30,
  autoMerge: false,
  autoMergeMaxLines: 200,
  uiVideoDemo: false,
  deliveryMaxAttempts: 3,
  deliveryRetryCeilingSeconds: 60,
  memoryMaxTotalChars: 8000,
  memoryMaxEntries: 40,
  memoryMaxEntryChars: 200,
} as const

export const LIMITS = {
  maxWorkers: { min: 1, max: 16 },
  humanReservedSlots: { min: 0, max: 16 },
  backgroundLimitMinutes: { min: 1, max: 1440 },
  autoMergeMaxLines: { min: 1, max: 10000 },
  deliveryMaxAttempts: { min: 1, max: 20 },
  deliveryRetryCeilingSeconds: { min: 2, max: 3600 },
  memoryMaxTotalChars: { min: 1000, max: 32000 },
  memoryMaxEntries: { min: 5, max: 200 },
  memoryMaxEntryChars: { min: 50, max: 500 },
} as const

export const INFERRED_MODES = ['off', 'observe', 'auto'] as const

export function administratorSignature(administrators: string[]): string {
  return [...new Set(administrators.join(',').split(/[,\s]+/).filter(Boolean).map(name => name.toLowerCase()))].sort().join(',')
}

export function isValidPublicBaseUrl(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed)
    return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  }
  catch {
    return false
  }
}

export function validSettings(settings: RuntimeSettings): boolean {
  return Array.isArray(settings.administrators)
    && settings.administrators.length <= 100
    && settings.administrators.every(name => typeof name === 'string' && /^[a-z0-9][\w.-]{0,254}$/i.test(name.trim()))
    && (INFERRED_MODES as readonly string[]).includes(settings.inferred)
    && isValidPublicBaseUrl(settings.publicBaseUrl)
    && typeof settings.autoMerge === 'boolean'
    && typeof settings.uiVideoDemo === 'boolean'
    && typeof settings.autoArchiveWorkers === 'boolean'
    && Object.entries(LIMITS).every(([key, limits]) => {
      const value = settings[key as keyof typeof LIMITS]
      return Number.isInteger(value) && value >= limits.min && value <= limits.max
    })
}
