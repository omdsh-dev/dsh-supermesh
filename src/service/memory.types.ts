export type MemorySection = 'facts' | 'people' | 'groups' | 'decisions'

export interface MemoryEntry {
  id: string
  section: MemorySection
  content: string
  updatedAt: string
}

export interface MemoryLimits {
  maxEntries: number
  maxEntryChars: number
  maxTotalChars: number
}

export const DEFAULT_MEMORY_LIMITS: MemoryLimits = {
  maxEntries: 40,
  maxEntryChars: 500,
  maxTotalChars: 8000,
}

export const MEMORY_LIMIT_BOUNDS = {
  maxEntries: [5, 200],
  maxEntryChars: [50, 1000],
  maxTotalChars: [1000, 32000],
} as const

export type MemoryLimitsSource = 'global' | 'override'

export interface MemoryQuota {
  entries: number
  maxEntries: number
  totalChars: number
  maxTotalChars: number
  maxEntryChars: number
}

export interface MemorySnapshot {
  mainAgentId: string
  filePath: string
  markdown: string
  entries: MemoryEntry[]
  quota: MemoryQuota
  limitsSource: MemoryLimitsSource
}

export interface MemoryUpsertInput {
  id?: string
  section: MemorySection
  content: string
}
