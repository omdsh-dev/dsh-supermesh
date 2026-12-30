import type { InferredMode } from '@/types/admission'
import type { WorktreeHookFailurePolicy } from '@/types/worktree-hooks'
import { DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS, MAX_WORKTREE_HOOK_COMMAND_LENGTH, MAX_WORKTREE_HOOK_TIMEOUT_SECONDS, MIN_WORKTREE_HOOK_TIMEOUT_SECONDS } from '@/types/worktree-hooks'

export interface RuntimeSettings {
  administrators: string[]
  inferred: InferredMode
  publicBaseUrl: string
  reposBaseDir: string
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
  worktreeStartCommand: string
  worktreeStartTimeoutSeconds: number
  worktreeEndCommand: string
  worktreeEndTimeoutSeconds: number
  worktreeEndOnlyWhenChanged: boolean
  worktreeEndOnFailure: WorktreeHookFailurePolicy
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
    'worktreeStartCommand',
    'worktreeStartTimeoutSeconds',
    'worktreeEndCommand',
    'worktreeEndTimeoutSeconds',
    'worktreeEndOnlyWhenChanged',
    'worktreeEndOnFailure',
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
  worktreeStartCommand: '',
  worktreeStartTimeoutSeconds: DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
  worktreeEndCommand: '',
  worktreeEndTimeoutSeconds: DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
  worktreeEndOnlyWhenChanged: true,
  worktreeEndOnFailure: 'keep' as WorktreeHookFailurePolicy,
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

export function isValidReposBaseDir(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed)
    return true
  if (/[\0\r\n]/.test(trimmed))
    return false
  if (trimmed === '/' || /^[A-Z]:[/\\]?$/i.test(trimmed))
    return false
  return trimmed.startsWith('/') || /^[A-Z]:[/\\]/i.test(trimmed)
}

export function validSettings(settings: RuntimeSettings): boolean {
  return Array.isArray(settings.administrators)
    && settings.administrators.length <= 100
    && settings.administrators.every(name => typeof name === 'string' && /^[a-z0-9][\w.-]{0,254}$/i.test(name.trim()))
    && (INFERRED_MODES as readonly string[]).includes(settings.inferred)
    && isValidPublicBaseUrl(settings.publicBaseUrl)
    && isValidReposBaseDir(settings.reposBaseDir)
    && typeof settings.autoMerge === 'boolean'
    && typeof settings.uiVideoDemo === 'boolean'
    && typeof settings.autoArchiveWorkers === 'boolean'
    && settings.worktreeStartCommand.trim().length <= MAX_WORKTREE_HOOK_COMMAND_LENGTH
    && settings.worktreeEndCommand.trim().length <= MAX_WORKTREE_HOOK_COMMAND_LENGTH
    && Number.isInteger(settings.worktreeStartTimeoutSeconds)
    && settings.worktreeStartTimeoutSeconds >= MIN_WORKTREE_HOOK_TIMEOUT_SECONDS
    && settings.worktreeStartTimeoutSeconds <= MAX_WORKTREE_HOOK_TIMEOUT_SECONDS
    && Number.isInteger(settings.worktreeEndTimeoutSeconds)
    && settings.worktreeEndTimeoutSeconds >= MIN_WORKTREE_HOOK_TIMEOUT_SECONDS
    && settings.worktreeEndTimeoutSeconds <= MAX_WORKTREE_HOOK_TIMEOUT_SECONDS
    && Object.entries(LIMITS).every(([key, limits]) => {
      const value = settings[key as keyof typeof LIMITS]
      return Number.isInteger(value) && value >= limits.min && value <= limits.max
    })
}
