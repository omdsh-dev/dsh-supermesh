import type { RoleModel, RoleModels } from '@/service/role-model.types'
import type { Settings, SettingsPatch } from '@/service/setting.types'
import { storage } from '@/storage'
import { defineService } from '@/utils/service'

const defaults: Settings = {
  models: { orchestrator: null, manager: null, supervisor: null, worker: null, observer: null },
  workerPreset: null,
  administrators: [],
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
    if (value === null)
      return { ...defaults, administrators: [], models: { ...defaults.models } }
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('invalid_stored_settings')
    const { updatedAt, ...patch } = value as Record<string, unknown>
    if ((updatedAt !== undefined && typeof updatedAt !== 'string') || !valid(patch, true))
      throw new Error('invalid_stored_settings')
    return {
      ...defaults,
      ...patch,
      workerPreset: normalizeWorkerPreset(patch.workerPreset),
      administrators: normalizeAdministrators((patch.administrators ?? []) as string[]),
      models: normalizeModels(patch.models),
      ...(updatedAt === undefined ? {} : { updatedAt }),
    } as Settings
  },
  save(patch: SettingsPatch): Promise<Settings> {
    if (!valid(patch))
      return Promise.reject(new TypeError('invalid_config'))
    const updates = {
      ...patch,
      ...(patch.workerPreset === undefined ? {} : { workerPreset: normalizeWorkerPreset(patch.workerPreset) }),
      ...(patch.administrators === undefined ? {} : { administrators: normalizeAdministrators(patch.administrators) }),
      ...(patch.models === undefined ? {} : { models: normalizeModels(patch.models) }),
    }
    const operation = writing.then(async () => {
      const next = { ...await setting.load(), ...updates, updatedAt: new Date().toISOString() }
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
    if (key === 'models')
      return validModels(entry, allowEmpty)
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

function validModel(value: unknown): value is RoleModel | null {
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

function normalizeModels(value: unknown): RoleModels {
  const source = (value ?? {}) as Partial<Record<keyof RoleModels | 'main' | 'project', RoleModel | null>>
  const { orchestrator = source.main, manager = source.project } = source
  const models = { ...source, orchestrator, manager }
  return Object.fromEntries(roles.map((role) => {
    const model = models[role]
    return [role, model ? { provider: model.provider, model: model.model, ...(model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}) } : null]
  })) as RoleModels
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
