import type {
  ChatActorRole,
  ChatChannelConfig,
  ChatChannelId,
  ChatGroupListenMode,
  ChatGroupMemberPermission,
  ChatGroupOverride,
  ChatGroupScenarioPreset,
  ChatMemberPermission,
  ChatObserverConfig,
  ChatObserverCriteria,
  ChatPersonaMode,
  ChatQuietHours,
  ChatScenarioPreset,
  ChatScope,
  ChatTriggerPolicy,
  ChatUserBinding,
  PassiveTicketPolicy,
} from '@/types/chat'

import { chatPlatformOf } from '@/channel/chat/registry'

export const DEFAULT_KEYWORD_COALESCE_SECONDS = 3
export const DEFAULT_INBOUND_DEBOUNCE_SECONDS = 1.8
export const MAX_KEYWORD_COALESCE_SECONDS = 15
export const MAX_INBOUND_DEBOUNCE_SECONDS = 5

export interface ChatScenarioPresetSpec {
  directEnabled: boolean
  publicGroupChatEnabled: boolean
  passiveGroupEnabled: boolean
  passiveIntervalSeconds: number
  passiveMessageCount: number
  passiveTicketPolicy: PassiveTicketPolicy
  observer: Omit<ChatObserverConfig, 'criteria'>
}

export const CHAT_SCENARIO_PRESET_SPECS: Record<Exclude<ChatScenarioPreset, 'custom'>, ChatScenarioPresetSpec> = {
  quiet: {
    directEnabled: true,
    publicGroupChatEnabled: true,
    passiveGroupEnabled: false,
    passiveIntervalSeconds: 300,
    passiveMessageCount: 20,
    passiveTicketPolicy: 'require_approval',
    observer: {
      enabled: false,
      quietSeconds: 20,
      forceMessageCount: 40,
      forceWaitSeconds: 90,
      cooldownSeconds: 300,
      hourlyBudget: 60,
    },
  },
  smart: {
    directEnabled: true,
    publicGroupChatEnabled: true,
    passiveGroupEnabled: true,
    passiveIntervalSeconds: 300,
    passiveMessageCount: 15,
    passiveTicketPolicy: 'require_approval',
    observer: {
      enabled: true,
      quietSeconds: 15,
      forceMessageCount: 25,
      forceWaitSeconds: 60,
      cooldownSeconds: 300,
      hourlyBudget: 120,
      keywordCoalesceSeconds: 3,
      keywordBypassCooldown: true,
    },
  },
  active: {
    directEnabled: true,
    publicGroupChatEnabled: true,
    passiveGroupEnabled: true,
    passiveIntervalSeconds: 120,
    passiveMessageCount: 8,
    passiveTicketPolicy: 'require_approval',
    observer: {
      enabled: true,
      quietSeconds: 8,
      forceMessageCount: 15,
      forceWaitSeconds: 30,
      cooldownSeconds: 120,
      hourlyBudget: 180,
      keywordCoalesceSeconds: 2,
      keywordBypassCooldown: true,
    },
  },
}

export const DEFAULT_MEMBER_PERMISSION: ChatMemberPermission = 'propose'

export const CHAT_MEMBER_PERMISSION_LABELS: Record<ChatGroupMemberPermission, string> = {
  inherit: '跟随渠道全局',
  disabled: '仅管理员',
  chat_only: '仅聊天',
  readonly: '只读查询',
  propose: '只读 + 提议待批',
}

export const CHAT_SCENARIO_PRESET_LABELS: Record<ChatGroupScenarioPreset, string> = {
  inherit: '跟随渠道全局',
  quiet: '安静助手',
  smart: '智能旁听',
  active: '活跃值守',
  custom: '自定义',
}

export const DEFAULT_OBSERVER_CRITERIA: ChatObserverCriteria = {
  instructions: '',
  focusTopics: [],
  ignoreTopics: [],
}

export const DEFAULT_OBSERVER_CONFIG: ChatObserverConfig = {
  enabled: true,
  quietSeconds: 15,
  forceMessageCount: 30,
  forceWaitSeconds: 60,
  cooldownSeconds: 300,
  hourlyBudget: 120,
  criteria: {
    instructions: '',
    focusTopics: [],
    ignoreTopics: [],
  },
}

export const DEFAULT_CHAT_CONFIG: ChatChannelConfig = {
  directEnabled: true,
  publicGroupChatEnabled: true,
  memberPermission: DEFAULT_MEMBER_PERMISSION,
  passiveGroupEnabled: false,
  passiveIntervalSeconds: 300,
  passiveMessageCount: 20,
  passiveTicketPolicy: 'require_approval',
  groupListenMode: 'all',
  groups: [],
  access: {
    allowUsers: [],
    denyUsers: [],
  },
  observer: {
    ...DEFAULT_OBSERVER_CONFIG,
    criteria: { ...DEFAULT_OBSERVER_CRITERIA, focusTopics: [], ignoreTopics: [] },
  },
}

export interface ResolvedChatGroupPolicy extends ChatTriggerPolicy {
  scenarioPreset: ChatGroupScenarioPreset
  effectiveScenarioPreset: ChatScenarioPreset
  defaultProjectId?: string
  chatPersona?: string
  quietHours?: ChatQuietHours
  observer: ChatObserverConfig
}

const MAX_PASSIVE_INTERVAL_SECONDS = 86_400
const MAX_PASSIVE_MESSAGE_COUNT = 1_000
const MAX_OBSERVER_QUIET_SECONDS = 3_600
const MAX_OBSERVER_FORCE_MESSAGE_COUNT = 1_000
const MAX_OBSERVER_FORCE_WAIT_SECONDS = 86_400
const MAX_OBSERVER_COOLDOWN_SECONDS = 86_400
const MAX_OBSERVER_HOURLY_BUDGET = 1_000
const MAX_OBSERVER_INSTRUCTIONS_LENGTH = 2_000
export const MAX_CHAT_PERSONA_LENGTH = 2_000
const MAX_OBSERVER_TOPICS = 50
const MAX_OBSERVER_TOPIC_LENGTH = 100
const MAX_USER_BINDINGS = 200
const MAX_USER_BINDING_IDS = 200
const MAX_ACCOUNT_NAME_LENGTH = 128
const MAX_USER_ID_LENGTH = 256

function normalizeNonNegativeInt(value: unknown, fallback: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    return fallback
  const rounded = Math.trunc(value)
  if (rounded < 0)
    return 0
  return Math.min(rounded, max)
}

function normalizeTicketPolicy(value: unknown, fallback: PassiveTicketPolicy): PassiveTicketPolicy {
  if (value === 'auto_create' || value === 'require_approval')
    return value
  return fallback
}

function normalizeListenMode(value: unknown): ChatGroupListenMode {
  return value === 'allowlist' ? 'allowlist' : 'all'
}

function normalizeUserList(value: unknown): string[] {
  if (!Array.isArray(value))
    return []
  const seen = new Map<string, string>()
  for (const item of value) {
    if (typeof item !== 'string')
      continue
    const trimmed = item.trim()
    if (!trimmed)
      continue
    const key = trimmed.toLowerCase()
    if (!seen.has(key))
      seen.set(key, trimmed)
  }
  return [...seen.values()]
}

function normalizeUserBindings(value: unknown): ChatUserBinding[] {
  if (!Array.isArray(value))
    return []
  const byAccount = new Map<string, { account: string, userIds: string[], idKeys: Set<string> }>()
  const claimedIds = new Set<string>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      continue
    const src = raw as Record<string, unknown>
    const account = typeof src.account === 'string' ? src.account.trim() : ''
    if (!account || account.length > MAX_ACCOUNT_NAME_LENGTH || /[\s,]/.test(account))
      continue
    if (!Array.isArray(src.userIds))
      continue
    const accountKey = account.toLowerCase()
    let entry = byAccount.get(accountKey)
    if (!entry) {
      if (byAccount.size >= MAX_USER_BINDINGS)
        continue
      entry = { account, userIds: [], idKeys: new Set<string>() }
      byAccount.set(accountKey, entry)
    }
    for (const rawId of src.userIds) {
      if (typeof rawId !== 'string')
        continue
      const trimmed = rawId.trim()
      if (!trimmed || trimmed.length > MAX_USER_ID_LENGTH || /[\s,]/.test(trimmed))
        continue
      const idKey = trimmed.toLowerCase()
      if (claimedIds.has(idKey) || entry.idKeys.has(idKey))
        continue
      if (entry.userIds.length >= MAX_USER_BINDING_IDS)
        break
      claimedIds.add(idKey)
      entry.idKeys.add(idKey)
      entry.userIds.push(trimmed)
    }
  }
  const result: ChatUserBinding[] = []
  for (const entry of byAccount.values()) {
    if (entry.userIds.length > 0)
      result.push({ account: entry.account, userIds: entry.userIds })
  }
  return result
}

function normalizeTopicList(value: unknown): string[] {
  if (!Array.isArray(value))
    return []
  const seen = new Map<string, string>()
  for (const item of value) {
    if (typeof item !== 'string')
      continue
    const trimmed = item.trim().slice(0, MAX_OBSERVER_TOPIC_LENGTH)
    if (!trimmed)
      continue
    const key = trimmed.toLowerCase()
    if (!seen.has(key)) {
      seen.set(key, trimmed)
      if (seen.size >= MAX_OBSERVER_TOPICS)
        break
    }
  }
  return [...seen.values()]
}

function normalizeInstructions(value: unknown): string {
  if (typeof value !== 'string')
    return ''
  return value.trim().slice(0, MAX_OBSERVER_INSTRUCTIONS_LENGTH)
}

function normalizeChatPersona(value: unknown): string | undefined {
  if (typeof value !== 'string')
    return undefined
  const trimmed = value.trim().slice(0, MAX_CHAT_PERSONA_LENGTH)
  return trimmed || undefined
}

function normalizePersonaMode(value: unknown): ChatPersonaMode | undefined {
  if (value === 'inherit' || value === 'append' || value === 'override')
    return value
  return undefined
}

function normalizeChannelScenarioPreset(value: unknown): ChatScenarioPreset | undefined {
  if (value === 'quiet' || value === 'smart' || value === 'active' || value === 'custom')
    return value
  return undefined
}

function normalizeGroupScenarioPreset(value: unknown): ChatGroupScenarioPreset | undefined {
  if (value === 'inherit' || value === 'quiet' || value === 'smart' || value === 'active' || value === 'custom')
    return value
  return undefined
}

function applyPersonaLayer(
  parent: string | undefined,
  local: string | undefined,
  mode: ChatPersonaMode | undefined,
): string | undefined {
  const cleanParent = parent?.trim() || undefined
  const cleanLocal = local?.trim() || undefined
  const effectiveMode: ChatPersonaMode = mode ?? (cleanLocal ? 'override' : 'inherit')
  if (effectiveMode === 'inherit')
    return cleanParent
  if (effectiveMode === 'override')
    return cleanLocal ?? cleanParent
  if (!cleanLocal)
    return cleanParent
  if (!cleanParent)
    return cleanLocal
  return cleanParent === cleanLocal ? cleanParent : `${cleanParent}\n${cleanLocal}`
}

export function resolveEffectivePersona(input: {
  mainAgentPersona?: string | null
  channelPersona?: string | null
  channelPersonaMode?: ChatPersonaMode
  groupPersona?: string | null
  groupPersonaMode?: ChatPersonaMode
}): string | undefined {
  const afterChannel = applyPersonaLayer(
    input.mainAgentPersona ?? undefined,
    input.channelPersona ?? undefined,
    input.channelPersonaMode,
  )
  return applyPersonaLayer(
    afterChannel,
    input.groupPersona ?? undefined,
    input.groupPersonaMode,
  )
}

const QUIET_TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function normalizeQuietHours(value: unknown): ChatQuietHours | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined
  const src = value as Record<string, unknown>
  const start = typeof src.start === 'string' ? src.start.trim() : ''
  const end = typeof src.end === 'string' ? src.end.trim() : ''
  if (!QUIET_TIME_RE.test(start) || !QUIET_TIME_RE.test(end))
    return undefined
  return {
    enabled: Boolean(src.enabled),
    start,
    end,
  }
}

function normalizeInboundDebounceSeconds(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value))
    return undefined
  if (value <= 0)
    return 0
  return Math.min(Math.round(value * 10) / 10, MAX_INBOUND_DEBOUNCE_SECONDS)
}

function parseClockMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export function isWithinQuietHours(quietHours: ChatQuietHours | undefined, nowDate = new Date()): boolean {
  if (!quietHours?.enabled)
    return false
  if (!QUIET_TIME_RE.test(quietHours.start) || !QUIET_TIME_RE.test(quietHours.end))
    return false
  const startMin = parseClockMinutes(quietHours.start)
  const endMin = parseClockMinutes(quietHours.end)
  if (startMin === endMin)
    return false
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes()
  if (startMin < endMin)
    return currentMin >= startMin && currentMin < endMin
  return currentMin >= startMin || currentMin < endMin
}

export function matchTriggerKeywords(text: string, keywords: readonly string[] | undefined): string[] {
  const normalizedText = text.trim()
  if (!normalizedText || !keywords?.length)
    return []
  const lowerText = normalizedText.toLowerCase()
  const matched: string[] = []
  for (const raw of keywords) {
    const keyword = raw.trim()
    if (!keyword)
      continue
    if (keyword.length >= 3 && keyword.startsWith('/')) {
      const lastSlash = keyword.lastIndexOf('/')
      if (lastSlash > 1) {
        const body = keyword.slice(1, lastSlash)
        const flags = keyword.slice(lastSlash + 1)
        if (/^[gimsuy]*$/.test(flags)) {
          try {
            if (body.length <= MAX_OBSERVER_TOPIC_LENGTH) {
              const re = new RegExp(body, 'iu')
              if (re.test(normalizedText))
                matched.push(keyword)
            }
          }
          catch {}
          continue
        }
      }
    }
    if (lowerText.includes(keyword.toLowerCase()))
      matched.push(keyword)
  }
  return matched
}

function normalizeObserverCriteria(value: unknown): ChatObserverCriteria {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      instructions: '',
      focusTopics: [],
      ignoreTopics: [],
    }
  }
  const src = value as Record<string, unknown>
  const triggerKeywords = Array.isArray(src.triggerKeywords) ? normalizeTopicList(src.triggerKeywords) : undefined
  return {
    instructions: normalizeInstructions(src.instructions),
    focusTopics: normalizeTopicList(src.focusTopics),
    ignoreTopics: normalizeTopicList(src.ignoreTopics),
    ...(triggerKeywords && triggerKeywords.length > 0 ? { triggerKeywords } : {}),
  }
}

function normalizePartialObserverCriteria(value: unknown): Partial<ChatObserverCriteria> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined
  const src = value as Record<string, unknown>
  const result: Partial<ChatObserverCriteria> = {}
  if (typeof src.instructions === 'string')
    result.instructions = normalizeInstructions(src.instructions)
  if (Array.isArray(src.focusTopics))
    result.focusTopics = normalizeTopicList(src.focusTopics)
  if (Array.isArray(src.ignoreTopics))
    result.ignoreTopics = normalizeTopicList(src.ignoreTopics)
  if (Array.isArray(src.triggerKeywords))
    result.triggerKeywords = normalizeTopicList(src.triggerKeywords)
  return Object.keys(result).length > 0 ? result : undefined
}

function normalizeObserverConfig(value: unknown): ChatObserverConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      ...DEFAULT_OBSERVER_CONFIG,
      criteria: { ...DEFAULT_OBSERVER_CRITERIA, focusTopics: [], ignoreTopics: [] },
    }
  }
  const src = value as Record<string, unknown>
  const keywordCoalesceSeconds = typeof src.keywordCoalesceSeconds === 'number' && Number.isFinite(src.keywordCoalesceSeconds)
    ? normalizeNonNegativeInt(src.keywordCoalesceSeconds, DEFAULT_KEYWORD_COALESCE_SECONDS, MAX_KEYWORD_COALESCE_SECONDS)
    : undefined
  const keywordBypassCooldown = typeof src.keywordBypassCooldown === 'boolean' ? src.keywordBypassCooldown : undefined
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_OBSERVER_CONFIG.enabled,
    quietSeconds: normalizeNonNegativeInt(src.quietSeconds, DEFAULT_OBSERVER_CONFIG.quietSeconds, MAX_OBSERVER_QUIET_SECONDS),
    forceMessageCount: normalizeNonNegativeInt(src.forceMessageCount, DEFAULT_OBSERVER_CONFIG.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT),
    forceWaitSeconds: normalizeNonNegativeInt(src.forceWaitSeconds, DEFAULT_OBSERVER_CONFIG.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS),
    cooldownSeconds: normalizeNonNegativeInt(src.cooldownSeconds, DEFAULT_OBSERVER_CONFIG.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS),
    hourlyBudget: normalizeNonNegativeInt(src.hourlyBudget, DEFAULT_OBSERVER_CONFIG.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET),
    ...(keywordCoalesceSeconds !== undefined ? { keywordCoalesceSeconds } : {}),
    ...(keywordBypassCooldown !== undefined ? { keywordBypassCooldown } : {}),
    criteria: normalizeObserverCriteria(src.criteria),
  }
}

export function normalizeMemberPermission(value: unknown): ChatMemberPermission | undefined {
  if (value === 'disabled' || value === 'chat_only' || value === 'readonly' || value === 'propose')
    return value
  return undefined
}

export function normalizeGroupMemberPermission(value: unknown): ChatGroupMemberPermission | undefined {
  if (value === 'inherit')
    return value
  return normalizeMemberPermission(value)
}

export function memberPermissionCapabilities(permission: 'admin' | ChatMemberPermission): {
  canReadRepo: boolean
  canPropose: boolean
  canDispatch: boolean
} {
  if (permission === 'admin')
    return { canReadRepo: true, canPropose: true, canDispatch: true }
  if (permission === 'propose')
    return { canReadRepo: true, canPropose: true, canDispatch: false }
  if (permission === 'readonly')
    return { canReadRepo: true, canPropose: false, canDispatch: false }
  return { canReadRepo: false, canPropose: false, canDispatch: false }
}

export function resolveEffectiveMemberPermission(
  config: ChatChannelConfig,
  scope: ChatScope,
  chatId?: string,
): ChatMemberPermission {
  const normalizedChannel = normalizeMemberPermission(config.memberPermission)
  const basePerm: ChatMemberPermission = config.publicGroupChatEnabled === false
    ? (normalizedChannel && normalizedChannel !== DEFAULT_MEMBER_PERMISSION ? normalizedChannel : 'disabled')
    : (normalizedChannel ?? DEFAULT_MEMBER_PERMISSION)
  if (scope === 'group' && chatId) {
    const override = config.groups.find(group => group.chatId === chatId.trim())
    if (override) {
      const overridePerm = normalizeGroupMemberPermission(override.memberPermission)
      if (override.publicGroupChatEnabled === false && (!overridePerm || overridePerm === 'inherit' || overridePerm === DEFAULT_MEMBER_PERMISSION))
        return 'disabled'
      if (overridePerm && overridePerm !== 'inherit')
        return overridePerm
      if (typeof override.publicGroupChatEnabled === 'boolean')
        return override.publicGroupChatEnabled ? DEFAULT_MEMBER_PERMISSION : 'disabled'
    }
  }
  return basePerm
}

function normalizeGroups(value: unknown): ChatGroupOverride[] {
  if (!Array.isArray(value))
    return []
  const byId = new Map<string, ChatGroupOverride>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      continue
    const item = raw as Record<string, unknown>
    const chatId = typeof item.chatId === 'string' ? item.chatId.trim() : ''
    if (!chatId)
      continue
    const override: ChatGroupOverride = { chatId }
    if (typeof item.name === 'string' && item.name.trim())
      override.name = item.name.trim()
    if (typeof item.enabled === 'boolean')
      override.enabled = item.enabled
    const scenarioPreset = normalizeGroupScenarioPreset(item.scenarioPreset)
    if (scenarioPreset && scenarioPreset !== 'inherit')
      override.scenarioPreset = scenarioPreset
    if (typeof item.directEnabled === 'boolean')
      override.directEnabled = item.directEnabled
    const groupMemberPermission = normalizeGroupMemberPermission(item.memberPermission)
    if (groupMemberPermission && groupMemberPermission !== 'inherit') {
      override.memberPermission = groupMemberPermission
      override.publicGroupChatEnabled = groupMemberPermission !== 'disabled'
    }
    else if (typeof item.publicGroupChatEnabled === 'boolean') {
      override.publicGroupChatEnabled = item.publicGroupChatEnabled
      override.memberPermission = item.publicGroupChatEnabled ? DEFAULT_MEMBER_PERMISSION : 'disabled'
    }
    if (typeof item.passiveGroupEnabled === 'boolean')
      override.passiveGroupEnabled = item.passiveGroupEnabled
    if (typeof item.passiveIntervalSeconds === 'number' && Number.isFinite(item.passiveIntervalSeconds))
      override.passiveIntervalSeconds = normalizeNonNegativeInt(item.passiveIntervalSeconds, DEFAULT_CHAT_CONFIG.passiveIntervalSeconds, MAX_PASSIVE_INTERVAL_SECONDS)
    if (typeof item.passiveMessageCount === 'number' && Number.isFinite(item.passiveMessageCount))
      override.passiveMessageCount = normalizeNonNegativeInt(item.passiveMessageCount, DEFAULT_CHAT_CONFIG.passiveMessageCount, MAX_PASSIVE_MESSAGE_COUNT)
    if (item.passiveTicketPolicy === 'auto_create' || item.passiveTicketPolicy === 'require_approval')
      override.passiveTicketPolicy = item.passiveTicketPolicy
    if (typeof item.defaultProjectId === 'string' && item.defaultProjectId.trim())
      override.defaultProjectId = item.defaultProjectId.trim()
    const groupPersonaMode = normalizePersonaMode(item.chatPersonaMode)
    if (groupPersonaMode)
      override.chatPersonaMode = groupPersonaMode
    const groupPersona = normalizeChatPersona(item.chatPersona)
    if (groupPersona)
      override.chatPersona = groupPersona
    const groupQuietHours = normalizeQuietHours(item.quietHours)
    if (groupQuietHours)
      override.quietHours = groupQuietHours
    const observerCriteria = normalizePartialObserverCriteria(item.observerCriteria)
    if (observerCriteria)
      override.observerCriteria = observerCriteria
    byId.set(chatId, override)
  }
  return [...byId.values()]
}

export function mergeObserverCriteria(
  base: ChatObserverCriteria,
  override?: Partial<ChatObserverCriteria>,
): ChatObserverCriteria {
  const baseInstructions = normalizeInstructions(base.instructions)
  const overrideInstructions = override?.instructions !== undefined
    ? normalizeInstructions(override.instructions)
    : ''
  let instructions = baseInstructions
  if (overrideInstructions) {
    instructions = baseInstructions && baseInstructions !== overrideInstructions
      ? `${baseInstructions}\n${overrideInstructions}`
      : overrideInstructions
  }

  const groupFocus = normalizeTopicList(override?.focusTopics ?? [])
  const groupIgnore = normalizeTopicList(override?.ignoreTopics ?? [])
  const groupFocusKeys = new Set(groupFocus.map(item => item.toLowerCase()))
  const groupIgnoreKeys = new Set(groupIgnore.map(item => item.toLowerCase()))

  const mergedFocus = normalizeTopicList([
    ...base.focusTopics.filter(item => !groupIgnoreKeys.has(item.toLowerCase())),
    ...groupFocus,
  ])
  const mergedIgnore = normalizeTopicList([
    ...base.ignoreTopics.filter(item => !groupFocusKeys.has(item.toLowerCase())),
    ...groupIgnore,
  ])
  const mergedKeywords = normalizeTopicList([
    ...(base.triggerKeywords ?? []),
    ...(override?.triggerKeywords ?? []),
  ])

  return {
    instructions,
    focusTopics: mergedFocus,
    ignoreTopics: mergedIgnore,
    ...(mergedKeywords.length > 0 ? { triggerKeywords: mergedKeywords } : {}),
  }
}

export function normalizeChatConfig(raw: unknown): ChatChannelConfig {
  if (raw === null || raw === undefined) {
    return {
      ...DEFAULT_CHAT_CONFIG,
      groups: [],
      access: { allowUsers: [], denyUsers: [] },
      observer: {
        ...DEFAULT_OBSERVER_CONFIG,
        criteria: { ...DEFAULT_OBSERVER_CRITERIA, focusTopics: [], ignoreTopics: [] },
      },
    }
  }
  if (typeof raw !== 'object' || Array.isArray(raw))
    throw new TypeError('invalid_chat_config')

  const src = raw as Record<string, unknown>
  const accessRaw = src.access && typeof src.access === 'object' && !Array.isArray(src.access)
    ? src.access as Record<string, unknown>
    : {}

  const bindings = normalizeUserBindings(accessRaw.bindings)
  const scenarioPreset = normalizeChannelScenarioPreset(src.scenarioPreset)
  const chatPersonaMode = normalizePersonaMode(src.chatPersonaMode)
  const chatPersona = normalizeChatPersona(src.chatPersona)
  const inboundDebounceSeconds = normalizeInboundDebounceSeconds(src.inboundDebounceSeconds)
  const quietHours = normalizeQuietHours(src.quietHours)
  const explicitMemberPermission = normalizeMemberPermission(src.memberPermission)
  const memberPermission: ChatMemberPermission = explicitMemberPermission
    ?? (typeof src.publicGroupChatEnabled === 'boolean'
      ? (src.publicGroupChatEnabled ? DEFAULT_MEMBER_PERMISSION : 'disabled')
      : DEFAULT_MEMBER_PERMISSION)
  const publicGroupChatEnabled = memberPermission !== 'disabled'
  return {
    ...(scenarioPreset ? { scenarioPreset } : {}),
    directEnabled: typeof src.directEnabled === 'boolean' ? src.directEnabled : DEFAULT_CHAT_CONFIG.directEnabled,
    publicGroupChatEnabled,
    memberPermission,
    passiveGroupEnabled: typeof src.passiveGroupEnabled === 'boolean' ? src.passiveGroupEnabled : DEFAULT_CHAT_CONFIG.passiveGroupEnabled,
    passiveIntervalSeconds: normalizeNonNegativeInt(src.passiveIntervalSeconds, DEFAULT_CHAT_CONFIG.passiveIntervalSeconds, MAX_PASSIVE_INTERVAL_SECONDS),
    passiveMessageCount: normalizeNonNegativeInt(src.passiveMessageCount, DEFAULT_CHAT_CONFIG.passiveMessageCount, MAX_PASSIVE_MESSAGE_COUNT),
    passiveTicketPolicy: normalizeTicketPolicy(src.passiveTicketPolicy, DEFAULT_CHAT_CONFIG.passiveTicketPolicy),
    groupListenMode: normalizeListenMode(src.groupListenMode),
    groups: normalizeGroups(src.groups),
    access: {
      allowUsers: normalizeUserList(accessRaw.allowUsers),
      denyUsers: normalizeUserList(accessRaw.denyUsers),
      ...(bindings.length > 0 ? { bindings } : {}),
    },
    observer: normalizeObserverConfig(src.observer),
    ...(chatPersonaMode ? { chatPersonaMode } : {}),
    ...(chatPersona ? { chatPersona } : {}),
    ...(inboundDebounceSeconds !== undefined ? { inboundDebounceSeconds } : {}),
    ...(quietHours ? { quietHours } : {}),
    ...(typeof src.updatedAt === 'string' && src.updatedAt ? { updatedAt: src.updatedAt } : {}),
  }
}

export function sanitizeDsBotConfig(config: ChatChannelConfig): ChatChannelConfig {
  const memberPermission = resolveEffectiveMemberPermission(config, 'group')
  return {
    directEnabled: config.directEnabled,
    publicGroupChatEnabled: memberPermission !== 'disabled',
    memberPermission,
    passiveGroupEnabled: false,
    passiveIntervalSeconds: 0,
    passiveMessageCount: 0,
    passiveTicketPolicy: 'require_approval',
    groupListenMode: 'all',
    groups: config.groups.map(group => ({
      chatId: group.chatId,
      ...(group.name ? { name: group.name } : {}),
      ...(group.enabled !== undefined ? { enabled: group.enabled } : {}),
      ...(group.defaultProjectId ? { defaultProjectId: group.defaultProjectId } : {}),
    })),
    access: {
      allowUsers: [...config.access.allowUsers],
      denyUsers: [...config.access.denyUsers],
      ...(config.access.bindings?.length ? { bindings: config.access.bindings.map(binding => ({ account: binding.account, userIds: [...binding.userIds] })) } : {}),
    },
    observer: {
      ...DEFAULT_OBSERVER_CONFIG,
      enabled: false,
      criteria: { instructions: '', focusTopics: [], ignoreTopics: [] },
    },
    ...(config.chatPersonaMode ? { chatPersonaMode: config.chatPersonaMode } : {}),
    ...(config.chatPersona ? { chatPersona: config.chatPersona } : {}),
    ...(config.updatedAt ? { updatedAt: config.updatedAt } : {}),
  }
}

export function resolveGroupPolicy(
  config: ChatChannelConfig,
  chatId: string,
  mainAgentPersona?: string | null,
): ResolvedChatGroupPolicy {
  const normalizedId = chatId.trim()
  const override = config.groups.find(group => group.chatId === normalizedId)
  const baseObserver = config.observer ?? DEFAULT_OBSERVER_CONFIG
  const channelPreset: ChatScenarioPreset = config.scenarioPreset ?? (config.passiveGroupEnabled ? 'custom' : 'quiet')
  const groupPreset: ChatGroupScenarioPreset = override?.scenarioPreset ?? 'inherit'
  const effectiveScenarioPreset: ChatScenarioPreset = groupPreset === 'inherit' ? channelPreset : groupPreset
  const linkedSpec = groupPreset !== 'inherit' && groupPreset !== 'custom'
    ? CHAT_SCENARIO_PRESET_SPECS[groupPreset]
    : (groupPreset === 'inherit' && config.scenarioPreset && config.scenarioPreset !== 'custom'
        ? CHAT_SCENARIO_PRESET_SPECS[config.scenarioPreset]
        : null)

  const effectivePersona = resolveEffectivePersona({
    mainAgentPersona,
    channelPersona: config.chatPersona,
    channelPersonaMode: config.chatPersonaMode,
    groupPersona: override?.chatPersona,
    groupPersonaMode: override?.chatPersonaMode,
  })
  const effectiveQuietHours = override?.quietHours ?? config.quietHours
  const mergedCriteria = mergeObserverCriteria(
    baseObserver.criteria ?? DEFAULT_OBSERVER_CRITERIA,
    override?.observerCriteria,
  )

  const effectiveMemberPermission = resolveEffectiveMemberPermission(config, 'group', normalizedId)

  if (linkedSpec && groupPreset !== 'inherit') {
    return {
      scenarioPreset: groupPreset,
      effectiveScenarioPreset,
      directEnabled: override?.directEnabled ?? linkedSpec.directEnabled,
      publicGroupChatEnabled: effectiveMemberPermission !== 'disabled',
      memberPermission: effectiveMemberPermission,
      passiveGroupEnabled: linkedSpec.passiveGroupEnabled,
      passiveIntervalSeconds: linkedSpec.passiveIntervalSeconds,
      passiveMessageCount: linkedSpec.passiveMessageCount,
      passiveTicketPolicy: override?.passiveTicketPolicy ?? linkedSpec.passiveTicketPolicy,
      ...(override?.defaultProjectId ? { defaultProjectId: override.defaultProjectId } : {}),
      ...(effectivePersona ? { chatPersona: effectivePersona } : {}),
      ...(effectiveQuietHours ? { quietHours: effectiveQuietHours } : {}),
      observer: {
        ...baseObserver,
        ...linkedSpec.observer,
        criteria: mergedCriteria,
      },
    }
  }

  return {
    scenarioPreset: groupPreset,
    effectiveScenarioPreset,
    directEnabled: override?.directEnabled ?? config.directEnabled,
    publicGroupChatEnabled: effectiveMemberPermission !== 'disabled',
    memberPermission: effectiveMemberPermission,
    passiveGroupEnabled: override?.passiveGroupEnabled ?? (linkedSpec ? linkedSpec.passiveGroupEnabled : config.passiveGroupEnabled),
    passiveIntervalSeconds: override?.passiveIntervalSeconds ?? (linkedSpec ? linkedSpec.passiveIntervalSeconds : config.passiveIntervalSeconds),
    passiveMessageCount: override?.passiveMessageCount ?? (linkedSpec ? linkedSpec.passiveMessageCount : config.passiveMessageCount),
    passiveTicketPolicy: override?.passiveTicketPolicy ?? config.passiveTicketPolicy,
    ...(override?.defaultProjectId ? { defaultProjectId: override.defaultProjectId } : {}),
    ...(effectivePersona ? { chatPersona: effectivePersona } : {}),
    ...(effectiveQuietHours ? { quietHours: effectiveQuietHours } : {}),
    observer: {
      ...baseObserver,
      ...(linkedSpec ? linkedSpec.observer : {}),
      criteria: mergedCriteria,
    },
  }
}

export interface ChatAccessDecision {
  allowed: boolean
  denied: boolean
  isAdmin: boolean
  reason?: 'user_denied' | 'user_not_allowed'
  account?: string
}

export interface ChatInboundAccessDecision {
  allowed: boolean
  denied: boolean
  role: ChatActorRole
  permission: 'admin' | ChatMemberPermission
  canReadRepo: boolean
  canPropose: boolean
  canDispatch: boolean
  reason?: 'user_denied' | 'user_not_allowed'
  account?: string
}

export function resolveBoundAccount(config: ChatChannelConfig, userId: string): string | undefined {
  const normalized = userId.trim().toLowerCase()
  if (!normalized || !config.access.bindings?.length)
    return undefined
  for (const binding of config.access.bindings) {
    if (binding.userIds.some(entry => entry.trim().toLowerCase() === normalized))
      return binding.account.trim() || undefined
  }
  return undefined
}

export function isMeshBotSender(channelId: ChatChannelId | undefined, userId: string): boolean {
  return channelId === 'ds-bot' && /^ds-bot:[^:\s]+:bot:/i.test(userId.trim())
}

export function checkUserAccess(
  config: ChatChannelConfig,
  userId: string,
  administrators: readonly string[] = [],
  channelId?: ChatChannelId,
): ChatAccessDecision {
  const normalized = userId.trim().toLowerCase()
  if (!normalized)
    return { allowed: false, denied: false, isAdmin: false, reason: 'user_not_allowed' }
  const account = resolveBoundAccount(config, userId)
  const candidates = account ? [normalized, account.toLowerCase()] : [normalized]
  if (config.access.denyUsers.some(entry => candidates.includes(entry.trim().toLowerCase())))
    return { allowed: false, denied: true, isAdmin: false, reason: 'user_denied', ...(account ? { account } : {}) }
  if (isMeshBotSender(channelId, userId))
    return { allowed: false, denied: false, isAdmin: false, reason: 'user_not_allowed' }
  const inAllowList = config.access.allowUsers.some(entry => candidates.includes(entry.trim().toLowerCase()))
  const inGlobalAdmins = administrators.some(entry => candidates.includes(entry.trim().toLowerCase()))
  if (!inAllowList && !inGlobalAdmins)
    return { allowed: false, denied: false, isAdmin: false, reason: 'user_not_allowed', ...(account ? { account } : {}) }
  return { allowed: true, denied: false, isAdmin: true, ...(account ? { account } : {}) }
}

export function evaluateChatAccess(
  config: ChatChannelConfig,
  input: {
    channelId?: ChatChannelId
    userId: string
    scope: ChatScope
    chatId?: string
    administrators?: readonly string[]
  },
): ChatInboundAccessDecision {
  const base = checkUserAccess(config, input.userId, input.administrators, input.channelId)
  if (base.denied) {
    return {
      allowed: false,
      denied: true,
      role: 'member',
      permission: 'disabled',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
      reason: 'user_denied',
      ...(base.account ? { account: base.account } : {}),
    }
  }
  if (base.isAdmin) {
    return {
      allowed: true,
      denied: false,
      role: 'admin',
      permission: 'admin',
      canReadRepo: true,
      canPropose: true,
      canDispatch: true,
      ...(base.account ? { account: base.account } : {}),
    }
  }
  const effectivePermission = resolveEffectiveMemberPermission(config, input.scope, input.chatId)
  const isDsBot = Boolean(input.channelId && chatPlatformOf(input.channelId) === 'ds-bot')
  const isDsBotDirect = input.scope === 'direct' && isDsBot
  if (isMeshBotSender(input.channelId, input.userId)) {
    const allowed = isDsBotDirect
      || config.access.allowUsers.some(entry => entry.trim().toLowerCase() === input.userId.trim().toLowerCase())
      || effectivePermission !== 'disabled'
    return {
      allowed,
      denied: false,
      role: 'member',
      permission: allowed ? 'chat_only' : 'disabled',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
      ...(!allowed ? { reason: 'user_not_allowed' as const } : {}),
      ...(base.account ? { account: base.account } : {}),
    }
  }
  const resolvedPermission: ChatMemberPermission = isDsBot && effectivePermission === 'disabled'
    ? 'chat_only'
    : effectivePermission
  if (resolvedPermission !== 'disabled') {
    const caps = memberPermissionCapabilities(resolvedPermission)
    return {
      allowed: true,
      denied: false,
      role: 'member',
      permission: resolvedPermission,
      ...caps,
      ...(base.account ? { account: base.account } : {}),
    }
  }
  return {
    allowed: false,
    denied: false,
    role: 'member',
    permission: 'disabled',
    canReadRepo: false,
    canPropose: false,
    canDispatch: false,
    reason: 'user_not_allowed',
    ...(base.account ? { account: base.account } : {}),
  }
}

export function isGroupListened(config: ChatChannelConfig, chatId: string): boolean {
  const normalizedId = chatId.trim()
  if (!normalizedId)
    return false
  const override = config.groups.find(group => group.chatId === normalizedId)
  if (config.groupListenMode === 'allowlist')
    return Boolean(override && override.enabled !== false)
  return override ? override.enabled !== false : true
}

export function isApprovalAllowed(
  config: ChatChannelConfig,
  userId: string,
  administrators: readonly string[] = [],
  channelId?: ChatChannelId,
): boolean {
  return checkUserAccess(config, userId, administrators, channelId).isAdmin
}

export function extractChatScopeAndId(channelId: ChatChannelId, threadIdOrRefId: string): { scope: ChatScope, chatId: string } {
  const prefix = `${channelId}:`
  const refId = threadIdOrRefId.startsWith(prefix) ? threadIdOrRefId.slice(prefix.length) : threadIdOrRefId
  if (chatPlatformOf(channelId) === 'feishu') {
    if (refId.startsWith('dm:'))
      return { scope: 'direct', chatId: refId.slice(3) }
    const sep = refId.indexOf(':')
    return { scope: 'group', chatId: sep >= 0 ? refId.slice(0, sep) : refId }
  }
  if (refId.startsWith('c2c:'))
    return { scope: 'direct', chatId: refId.slice(4) }
  if (refId.startsWith('dm:'))
    return { scope: 'direct', chatId: refId.slice(3) }
  if (refId.startsWith('group:'))
    return { scope: 'group', chatId: refId.slice(6) }
  return { scope: 'group', chatId: refId }
}
