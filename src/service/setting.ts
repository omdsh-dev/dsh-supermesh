import type { MemoryLimits } from '@/service/memory.types'
import type { RoleModel, RoleModels } from '@/service/role-model.types'
import type { Settings, SettingsPatch } from '@/service/setting.types'
import { resolve } from 'node:path'
import { isForbiddenReposBaseDir } from '@/config/paths'
import { DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_BOUNDS } from '@/service/memory.types'
import { storage } from '@/storage'
import {
  DEFAULT_WORKTREE_HOOKS,
  isValidWorktreeHooksPatch,
  normalizeWorktreeEndHookRule,
  normalizeWorktreeHookRule,
  normalizeWorktreeHooksConfig,
} from '@/types/worktree-hooks'
import { defineService } from '@/utils/service'

export const DEFAULT_OFF_EFFORT_MODEL: RoleModel = {
  provider: '',
  model: '',
  reasoningEffort: 'off',
}

const defaults: Settings = {
  defaultModel: null,
  models: {
    reception: { ...DEFAULT_OFF_EFFORT_MODEL },
    orchestrator: null,
    manager: null,
    worker: null,
    observer: { ...DEFAULT_OFF_EFFORT_MODEL },
  },
  memoryLimits: { ...DEFAULT_MEMORY_LIMITS },
  workerPreset: null,
  publicBaseUrl: null,
  reposBaseDir: null,
  administrators: [],
  inferred: 'observe',
  maxWorkers: 10,
  humanReservedSlots: 1,
  backgroundLimitMinutes: 30,
  autoMerge: false,
  autoMergeMaxLines: 200,
  autoArchiveWorkers: false,
  inboxPush: true,
  uiVideoDemo: false,
  deliveryMaxAttempts: 3,
  deliveryRetryCeilingSeconds: 60,
  collectIntervalSeconds: 120,
  worktreeHooks: { ...DEFAULT_WORKTREE_HOOKS },
  updatedAt: '',
}
const limits = {
  maxWorkers: [1, 16],
  humanReservedSlots: [0, 16],
  backgroundLimitMinutes: [1, 1440],
  autoMergeMaxLines: [1, 10000],
  deliveryMaxAttempts: [1, 20],
  deliveryRetryCeilingSeconds: [2, 3600],
  collectIntervalSeconds: [60, 3600],
} as const
const roles = Object.keys(defaults.models) as (keyof RoleModels)[]
const storedRoles = [...roles, 'main', 'project', 'supervisor']
let writing: Promise<void> = Promise.resolve()
let cachedPublicBaseUrl: string | null = null

export const setting = defineService({
  publicBaseUrl(): string | null {
    return cachedPublicBaseUrl
  },
  resolveUiVideoDemo(projectRow: { uiVideoDemo?: boolean | number | null } | null | undefined, current: Pick<Settings, 'uiVideoDemo'>): boolean {
    if (projectRow?.uiVideoDemo === null || projectRow?.uiVideoDemo === undefined)
      return current.uiVideoDemo
    return Boolean(projectRow.uiVideoDemo)
  },
  async load(): Promise<Settings> {
    const value: unknown = await storage.getItem('setting.json')
    if (value === null) {
      cachedPublicBaseUrl = null
      return {
        ...defaults,
        administrators: [],
        defaultModel: null,
        models: cloneDefaultModels(),
        memoryLimits: { ...DEFAULT_MEMORY_LIMITS },
        worktreeHooks: { ...DEFAULT_WORKTREE_HOOKS },
      }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('invalid_stored_settings')
    const { updatedAt, ...patch } = value as Record<string, unknown>
    if ((updatedAt !== undefined && typeof updatedAt !== 'string') || !valid(patch, true))
      throw new Error('invalid_stored_settings')
    const publicBaseUrl = normalizePublicBaseUrl(patch.publicBaseUrl)
    cachedPublicBaseUrl = publicBaseUrl
    return {
      ...defaults,
      ...patch,
      defaultModel: normalizeDefaultModel(patch.defaultModel),
      workerPreset: normalizeWorkerPreset(patch.workerPreset),
      publicBaseUrl,
      reposBaseDir: normalizeReposBaseDir(patch.reposBaseDir),
      administrators: normalizeAdministrators((patch.administrators ?? []) as string[]),
      models: normalizeModels(patch.models),
      memoryLimits: normalizeMemoryLimits(patch.memoryLimits, DEFAULT_MEMORY_LIMITS),
      worktreeHooks: normalizeWorktreeHooksConfig(patch.worktreeHooks),
      ...(updatedAt === undefined ? {} : { updatedAt }),
    } as Settings
  },
  save(patch: SettingsPatch): Promise<Settings> {
    if (!valid(patch))
      return Promise.reject(new TypeError('invalid_config'))
    const {
      memoryLimits: rawMemoryLimits,
      models: rawModels,
      defaultModel: rawDefaultModel,
      workerPreset: rawWorkerPreset,
      publicBaseUrl: rawPublicBaseUrl,
      reposBaseDir: rawReposBaseDir,
      administrators: rawAdmins,
      worktreeHooks: rawWorktreeHooks,
      ...rest
    } = patch
    const snapshotDefaultModel = rawDefaultModel === undefined ? undefined : normalizeDefaultModel(rawDefaultModel)
    const snapshotWorkerPreset = rawWorkerPreset === undefined ? undefined : normalizeWorkerPreset(rawWorkerPreset)
    const snapshotPublicBaseUrl = rawPublicBaseUrl === undefined ? undefined : normalizePublicBaseUrl(rawPublicBaseUrl)
    const snapshotReposBaseDir = rawReposBaseDir === undefined ? undefined : normalizeReposBaseDir(rawReposBaseDir)
    const snapshotAdmins = rawAdmins === undefined ? undefined : normalizeAdministrators(rawAdmins)
    const snapshotModels = rawModels === undefined ? undefined : { ...rawModels }
    const snapshotMemoryLimits = rawMemoryLimits === undefined ? undefined : { ...rawMemoryLimits }
    const snapshotWorktreeHooks = rawWorktreeHooks === undefined ? undefined : { ...rawWorktreeHooks }
    const operation = writing.then(async (): Promise<Settings> => {
      const current = await setting.load()
      const next: Settings = {
        ...current,
        ...rest,
        defaultModel: snapshotDefaultModel === undefined ? current.defaultModel : snapshotDefaultModel,
        workerPreset: snapshotWorkerPreset === undefined ? current.workerPreset : snapshotWorkerPreset,
        publicBaseUrl: snapshotPublicBaseUrl === undefined ? current.publicBaseUrl : snapshotPublicBaseUrl,
        reposBaseDir: snapshotReposBaseDir === undefined ? current.reposBaseDir : snapshotReposBaseDir,
        administrators: snapshotAdmins === undefined ? current.administrators : snapshotAdmins,
        models: snapshotModels === undefined ? current.models : normalizeModels(snapshotModels, current.models),
        memoryLimits: snapshotMemoryLimits === undefined ? current.memoryLimits : normalizeMemoryLimits(snapshotMemoryLimits, current.memoryLimits),
        worktreeHooks: snapshotWorktreeHooks === undefined
          ? current.worktreeHooks
          : {
              start: Object.hasOwn(snapshotWorktreeHooks, 'start')
                ? normalizeWorktreeHookRule(snapshotWorktreeHooks.start)
                : current.worktreeHooks.start,
              end: Object.hasOwn(snapshotWorktreeHooks, 'end')
                ? normalizeWorktreeEndHookRule(snapshotWorktreeHooks.end)
                : current.worktreeHooks.end,
            },
        updatedAt: new Date().toISOString(),
      }
      await storage.setItem('setting.json', next)
      cachedPublicBaseUrl = next.publicBaseUrl
      return next
    })
    writing = operation.then(() => undefined, () => undefined)
    return operation
  },
})

function valid(value: unknown, allowEmpty = false): value is SettingsPatch {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false
  const entries = Object.entries(value)
  if (!allowEmpty && entries.length === 0)
    return false
  return entries.every(([key, entry]) => {
    if (key === 'administrators')
      return Array.isArray(entry) && entry.length <= 100 && entry.every(name => typeof name === 'string' && /^[a-z0-9][\w.-]{0,254}$/i.test(name.trim()))
    if (key === 'autoMerge' || key === 'autoArchiveWorkers' || key === 'inboxPush' || key === 'uiVideoDemo')
      return typeof entry === 'boolean'
    if (key === 'inferred')
      return entry === 'off' || entry === 'observe' || entry === 'auto'
    if (key === 'defaultModel')
      return validDefaultModel(entry)
    if (key === 'models')
      return validModels(entry, allowEmpty)
    if (key === 'memoryLimits')
      return validMemoryLimits(entry)
    if (key === 'workerPreset')
      return entry === null || (typeof entry === 'string' && entry.trim().length > 0)
    if (key === 'publicBaseUrl')
      return validPublicBaseUrl(entry)
    if (key === 'reposBaseDir')
      return validReposBaseDir(entry)
    if (key === 'worktreeHooks')
      return isValidWorktreeHooksPatch(entry)
    if (!Object.hasOwn(limits, key))
      return false
    const [min, max] = limits[key as keyof typeof limits]
    return typeof entry === 'number' && Number.isInteger(entry) && entry >= min && entry <= max
  })
}

function validModels(value: unknown, allowLegacy = false): value is RoleModels {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false
  const entries = Object.entries(value)
  const accepted: readonly string[] = allowLegacy ? storedRoles : roles
  return (allowLegacy || entries.length > 0) && entries.every(([role, model]) => accepted.includes(role) && validModel(model))
}

function validDefaultModel(value: unknown): value is RoleModel | null {
  if (value === null)
    return true
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false
  const { provider, model, reasoningEffort } = value as Record<string, unknown>
  return Object.keys(value).every(key => key === 'provider' || key === 'model' || key === 'reasoningEffort')
    && typeof provider === 'string' && provider.trim().length > 0
    && typeof model === 'string' && model.trim().length > 0
    && (reasoningEffort === undefined || (typeof reasoningEffort === 'string' && reasoningEffort.trim().length > 0))
}

function validModel(value: unknown): value is RoleModel | null {
  if (value === null)
    return true
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false
  const { provider, model, reasoningEffort } = value as Record<string, unknown>
  if (!Object.keys(value).every(key => key === 'provider' || key === 'model' || key === 'reasoningEffort'))
    return false
  if (typeof provider !== 'string' || typeof model !== 'string')
    return false
  const hasProvider = provider.trim().length > 0
  const hasModel = model.trim().length > 0
  const hasEffort = typeof reasoningEffort === 'string' && reasoningEffort.trim().length > 0
  if (reasoningEffort !== undefined && !hasEffort)
    return false
  if (hasProvider && hasModel)
    return true
  return !hasProvider && !hasModel && hasEffort
}

function validMemoryLimits(value: unknown): value is Partial<MemoryLimits> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false
  const entries = Object.entries(value)
  if (entries.length === 0)
    return false
  return entries.every(([key, entry]) => {
    if (!Object.hasOwn(MEMORY_LIMIT_BOUNDS, key))
      return false
    const [min, max] = MEMORY_LIMIT_BOUNDS[key as keyof typeof MEMORY_LIMIT_BOUNDS]
    return typeof entry === 'number' && Number.isInteger(entry) && entry >= min && entry <= max
  })
}

function cloneDefaultModels(): RoleModels {
  return {
    reception: { ...DEFAULT_OFF_EFFORT_MODEL },
    orchestrator: null,
    manager: null,
    worker: null,
    observer: { ...DEFAULT_OFF_EFFORT_MODEL },
  }
}

function normalizeDefaultModel(value: unknown): RoleModel | null {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return null
  const { provider, model, reasoningEffort } = value as RoleModel
  const p = provider?.trim() ?? ''
  const m = model?.trim() ?? ''
  if (!p || !m)
    return null
  const effort = reasoningEffort?.trim()
  return { provider: p, model: m, ...(effort ? { reasoningEffort: effort } : {}) }
}

function normalizeRoleModelEntry(model: RoleModel | null | undefined): RoleModel | null {
  if (!model)
    return null
  const provider = model.provider?.trim() ?? ''
  const name = model.model?.trim() ?? ''
  const effort = model.reasoningEffort?.trim()
  if (provider && name)
    return { provider, model: name, ...(effort ? { reasoningEffort: effort } : {}) }
  if (!provider && !name && effort)
    return { provider: '', model: '', reasoningEffort: effort }
  return null
}

function normalizeModels(value: unknown, base?: RoleModels): RoleModels {
  const source = (value ?? {}) as Partial<Record<keyof RoleModels | 'main' | 'project', RoleModel | null>>
  const fallback = base ?? cloneDefaultModels()
  const resolvedSource: Partial<Record<keyof RoleModels, RoleModel | null>> = {
    ...source,
    ...(source.orchestrator === undefined && source.main !== undefined ? { orchestrator: source.main } : {}),
    ...(source.manager === undefined && source.project !== undefined ? { manager: source.project } : {}),
  }
  return Object.fromEntries(roles.map((role) => {
    const raw = Object.hasOwn(resolvedSource, role) ? resolvedSource[role] : fallback[role]
    return [role, normalizeRoleModelEntry(raw)]
  })) as RoleModels
}

function normalizeMemoryLimits(value: unknown, base: MemoryLimits): MemoryLimits {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { ...base }
  const obj = value as Partial<MemoryLimits>
  const clamp = (raw: unknown, fallback: number, [min, max]: readonly [number, number]): number => {
    if (typeof raw !== 'number' || !Number.isInteger(raw))
      return fallback
    return Math.max(min, Math.min(max, raw))
  }
  return {
    maxEntries: clamp(obj.maxEntries, base.maxEntries, MEMORY_LIMIT_BOUNDS.maxEntries),
    maxEntryChars: clamp(obj.maxEntryChars, base.maxEntryChars, MEMORY_LIMIT_BOUNDS.maxEntryChars),
    maxTotalChars: clamp(obj.maxTotalChars, base.maxTotalChars, MEMORY_LIMIT_BOUNDS.maxTotalChars),
  }
}

function validPublicBaseUrl(value: unknown): value is string | null {
  if (value === null)
    return true
  if (typeof value !== 'string')
    return false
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

function normalizePublicBaseUrl(value: unknown): string | null {
  if (typeof value !== 'string')
    return null
  const trimmed = value.trim().replace(/\/+$/, '')
  return trimmed.length > 0 ? trimmed : null
}

function validReposBaseDir(value: unknown): value is string | null {
  if (value === null)
    return true
  if (typeof value !== 'string')
    return false
  const trimmed = value.trim()
  if (!trimmed)
    return true
  return !isForbiddenReposBaseDir(trimmed)
}

function normalizeReposBaseDir(value: unknown): string | null {
  if (typeof value !== 'string')
    return null
  const trimmed = value.trim()
  if (!trimmed || isForbiddenReposBaseDir(trimmed))
    return null
  return resolve(trimmed)
}

function normalizeWorkerPreset(value: unknown): string | null {
  if (typeof value !== 'string')
    return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeAdministrators(names: string[]): string[] {
  const unique = new Map<string, string>()
  for (const entry of names) {
    const name = entry.trim()
    if (!unique.has(name.toLowerCase()))
      unique.set(name.toLowerCase(), name)
  }
  return [...unique.values()]
}
