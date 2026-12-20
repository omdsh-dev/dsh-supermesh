import type { MemoryLimits } from '@/service/memory.types'
import type { RoleModel, RoleModels } from '@/service/role-model.types'
import type { Settings, SettingsPatch } from '@/service/setting.types'
import type { AutoAcceptRule, SourceAdmissionConfig, SourceAdmissionConfigs } from '@/types/admission'
import { DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_BOUNDS } from '@/service/memory.types'
import { storage } from '@/storage'
import { ADMISSION_CELLS, ADMISSION_DECISIONS } from '@/types/admission'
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
    supervisor: null,
    worker: null,
    observer: { ...DEFAULT_OFF_EFFORT_MODEL },
  },
  memoryLimits: { ...DEFAULT_MEMORY_LIMITS },
  workerPreset: null,
  administrators: [],
  admission: {},
  autoAcceptRules: [],
  inferred: 'observe',
  maxWorkers: 10,
  humanReservedSlots: 1,
  backgroundLimitMinutes: 30,
  autoMerge: false,
  autoMergeMaxLines: 200,
  autoArchiveWorkers: false,
  inboxPush: true,
  deliveryMaxAttempts: 3,
  deliveryRetryCeilingSeconds: 60,
  collectIntervalSeconds: 60,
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
const storedRoles = [...roles, 'main', 'project']
let writing: Promise<void> = Promise.resolve()

export const setting = defineService({
  async load(): Promise<Settings> {
    const value: unknown = await storage.getItem('setting.json')
    if (value === null) {
      return {
        ...defaults,
        administrators: [],
        defaultModel: null,
        models: cloneDefaultModels(),
        memoryLimits: { ...DEFAULT_MEMORY_LIMITS },
      }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('invalid_stored_settings')
    const { updatedAt, ...patch } = value as Record<string, unknown>
    if ((updatedAt !== undefined && typeof updatedAt !== 'string') || !valid(patch, true))
      throw new Error('invalid_stored_settings')
    return {
      ...defaults,
      ...patch,
      defaultModel: normalizeDefaultModel(patch.defaultModel),
      workerPreset: normalizeWorkerPreset(patch.workerPreset),
      administrators: normalizeAdministrators((patch.administrators ?? []) as string[]),
      admission: normalizeAdmission(patch.admission),
      autoAcceptRules: normalizeAutoAcceptRules(patch.autoAcceptRules),
      models: normalizeModels(patch.models),
      memoryLimits: normalizeMemoryLimits(patch.memoryLimits, DEFAULT_MEMORY_LIMITS),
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
      administrators: rawAdmins,
      admission: rawAdmission,
      autoAcceptRules: rawRules,
      ...rest
    } = patch
    const snapshotDefaultModel = rawDefaultModel === undefined ? undefined : normalizeDefaultModel(rawDefaultModel)
    const snapshotWorkerPreset = rawWorkerPreset === undefined ? undefined : normalizeWorkerPreset(rawWorkerPreset)
    const snapshotAdmins = rawAdmins === undefined ? undefined : normalizeAdministrators(rawAdmins)
    const snapshotAdmission = rawAdmission === undefined ? undefined : normalizeAdmission(rawAdmission)
    const snapshotRules = rawRules === undefined ? undefined : normalizeAutoAcceptRules(rawRules)
    const snapshotModels = rawModels === undefined ? undefined : { ...rawModels }
    const snapshotMemoryLimits = rawMemoryLimits === undefined ? undefined : { ...rawMemoryLimits }
    const operation = writing.then(async (): Promise<Settings> => {
      const current = await setting.load()
      const next: Settings = {
        ...current,
        ...rest,
        defaultModel: snapshotDefaultModel === undefined ? current.defaultModel : snapshotDefaultModel,
        workerPreset: snapshotWorkerPreset === undefined ? current.workerPreset : snapshotWorkerPreset,
        administrators: snapshotAdmins === undefined ? current.administrators : snapshotAdmins,
        admission: snapshotAdmission === undefined ? current.admission : snapshotAdmission,
        autoAcceptRules: snapshotRules === undefined ? current.autoAcceptRules : snapshotRules,
        models: snapshotModels === undefined ? current.models : normalizeModels(snapshotModels, current.models),
        memoryLimits: snapshotMemoryLimits === undefined ? current.memoryLimits : normalizeMemoryLimits(snapshotMemoryLimits, current.memoryLimits),
        updatedAt: new Date().toISOString(),
      }
      await storage.setItem('setting.json', next)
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
    if (key === 'autoMerge' || key === 'autoArchiveWorkers' || key === 'inboxPush')
      return typeof entry === 'boolean'
    if (key === 'inferred')
      return entry === 'off' || entry === 'observe' || entry === 'auto'
    if (key === 'admission')
      return validAdmission(entry)
    if (key === 'autoAcceptRules')
      return validAutoAcceptRules(entry)
    if (key === 'defaultModel')
      return validDefaultModel(entry)
    if (key === 'models')
      return validModels(entry, allowEmpty)
    if (key === 'memoryLimits')
      return validMemoryLimits(entry)
    if (key === 'workerPreset')
      return entry === null || (typeof entry === 'string' && entry.trim().length > 0)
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
    supervisor: null,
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

const MAX_ADMISSION_SCOPES = 200
const MAX_ADMISSION_BOTS = 100
const MAX_AUTO_ACCEPT_RULES = 50
const MAX_RULE_ID_LENGTH = 100
const MAX_RULE_NAME_LENGTH = 80
const MAX_RULE_DESCRIPTION_LENGTH = 2000
const MAX_BOT_IDENTITY_LENGTH = 256
const ADMISSION_CHANNEL_RE = /^[a-z0-9][\w.:-]{0,127}$/i
const ADMISSION_SCOPE_RE = /^\S{1,200}$/
const BOT_IDENTITY_RE = /^[^\s,]{1,256}$/
const SYNC_CHAT_RE = /^(?:oc_[A-Za-z0-9]+)?$/

function plainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validAdmission(value: unknown): value is SourceAdmissionConfigs {
  if (!plainObject(value) || Object.keys(value).length > MAX_ADMISSION_SCOPES)
    return false
  return Object.entries(value).every(([channelId, raw]) => {
    if (!ADMISSION_CHANNEL_RE.test(channelId) || !plainObject(raw))
      return false
    if (Object.keys(raw).some(key => key !== 'scopes' && key !== 'bots' && key !== 'syncChat'))
      return false
    if (raw.scopes !== undefined) {
      if (!plainObject(raw.scopes) || Object.keys(raw.scopes).length > MAX_ADMISSION_SCOPES)
        return false
      const scopesValid = Object.entries(raw.scopes).every(([scope, row]) => {
        if (!ADMISSION_SCOPE_RE.test(scope) || !plainObject(row) || Object.keys(row).length > ADMISSION_CELLS.length)
          return false
        return Object.entries(row).every(([cell, decision]) =>
          ADMISSION_CELLS.includes(cell as typeof ADMISSION_CELLS[number])
          && ADMISSION_DECISIONS.includes(decision as typeof ADMISSION_DECISIONS[number]))
      })
      if (!scopesValid)
        return false
    }
    if (raw.bots !== undefined) {
      if (!Array.isArray(raw.bots) || raw.bots.length > MAX_ADMISSION_BOTS)
        return false
      if (!raw.bots.every(bot => typeof bot === 'string' && BOT_IDENTITY_RE.test(bot.trim())))
        return false
    }
    if (raw.syncChat !== undefined) {
      if (typeof raw.syncChat !== 'string' || raw.syncChat.length > MAX_BOT_IDENTITY_LENGTH || !SYNC_CHAT_RE.test(raw.syncChat.trim()))
        return false
    }
    return true
  })
}

function validAutoAcceptRules(value: unknown): value is AutoAcceptRule[] {
  if (!Array.isArray(value) || value.length > MAX_AUTO_ACCEPT_RULES)
    return false
  const ids = new Set<string>()
  for (const raw of value) {
    if (!plainObject(raw) || Object.keys(raw).some(key => !['id', 'name', 'description', 'enabled'].includes(key)))
      return false
    const { id, name, description, enabled } = raw
    if (typeof id !== 'string' || !id.trim() || id.trim().length > MAX_RULE_ID_LENGTH || /\s/.test(id.trim()))
      return false
    if (ids.has(id.trim()))
      return false
    ids.add(id.trim())
    if (typeof name !== 'string' || !name.trim() || name.trim().length > MAX_RULE_NAME_LENGTH)
      return false
    if (typeof description !== 'string' || !description.trim() || description.trim().length > MAX_RULE_DESCRIPTION_LENGTH)
      return false
    if (typeof enabled !== 'boolean')
      return false
  }
  return true
}

function normalizeAdmission(value: unknown): SourceAdmissionConfigs {
  if (!plainObject(value))
    return {}
  const result: SourceAdmissionConfigs = {}
  for (const [channelId, raw] of Object.entries(value)) {
    const source = raw as SourceAdmissionConfig
    const scopes: NonNullable<SourceAdmissionConfig['scopes']> = {}
    for (const [scope, row] of Object.entries(source.scopes ?? {}))
      scopes[scope] = { ...row }
    const bots: string[] = []
    const seenBots = new Set<string>()
    for (const rawBot of source.bots ?? []) {
      const bot = rawBot.trim()
      const key = bot.toLowerCase()
      if (bot && !seenBots.has(key)) {
        seenBots.add(key)
        bots.push(bot)
      }
    }
    const syncChat = source.syncChat?.trim() ?? ''
    result[channelId] = {
      ...(Object.keys(scopes).length ? { scopes } : {}),
      ...(bots.length ? { bots } : {}),
      ...(syncChat ? { syncChat } : {}),
    }
  }
  return result
}

function normalizeAutoAcceptRules(value: unknown): AutoAcceptRule[] {
  if (!Array.isArray(value))
    return []
  return value.map((raw) => {
    const rule = raw as AutoAcceptRule
    return {
      id: rule.id.trim(),
      name: rule.name.trim(),
      description: rule.description.trim(),
      enabled: rule.enabled,
    }
  })
}
