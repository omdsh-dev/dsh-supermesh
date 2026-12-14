import type {
  ChatActorRole,
  ChatChannelConfig,
  ChatChannelId,
  ChatGroupListenMode,
  ChatGroupOverride,
  ChatObserverConfig,
  ChatObserverCriteria,
  ChatScope,
  ChatTriggerPolicy,
  ChatUserBinding,
  PassiveTicketPolicy,
} from '@/types/chat'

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
  defaultProjectId?: string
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

function normalizeObserverCriteria(value: unknown): ChatObserverCriteria {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      instructions: '',
      focusTopics: [],
      ignoreTopics: [],
    }
  }
  const src = value as Record<string, unknown>
  return {
    instructions: normalizeInstructions(src.instructions),
    focusTopics: normalizeTopicList(src.focusTopics),
    ignoreTopics: normalizeTopicList(src.ignoreTopics),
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
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_OBSERVER_CONFIG.enabled,
    quietSeconds: normalizeNonNegativeInt(src.quietSeconds, DEFAULT_OBSERVER_CONFIG.quietSeconds, MAX_OBSERVER_QUIET_SECONDS),
    forceMessageCount: normalizeNonNegativeInt(src.forceMessageCount, DEFAULT_OBSERVER_CONFIG.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT),
    forceWaitSeconds: normalizeNonNegativeInt(src.forceWaitSeconds, DEFAULT_OBSERVER_CONFIG.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS),
    cooldownSeconds: normalizeNonNegativeInt(src.cooldownSeconds, DEFAULT_OBSERVER_CONFIG.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS),
    hourlyBudget: normalizeNonNegativeInt(src.hourlyBudget, DEFAULT_OBSERVER_CONFIG.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET),
    criteria: normalizeObserverCriteria(src.criteria),
  }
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
    if (typeof item.directEnabled === 'boolean')
      override.directEnabled = item.directEnabled
    if (typeof item.publicGroupChatEnabled === 'boolean')
      override.publicGroupChatEnabled = item.publicGroupChatEnabled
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

  return {
    instructions,
    focusTopics: mergedFocus,
    ignoreTopics: mergedIgnore,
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
  const chatPersona = normalizeChatPersona(src.chatPersona)
  return {
    directEnabled: typeof src.directEnabled === 'boolean' ? src.directEnabled : DEFAULT_CHAT_CONFIG.directEnabled,
    publicGroupChatEnabled: typeof src.publicGroupChatEnabled === 'boolean' ? src.publicGroupChatEnabled : DEFAULT_CHAT_CONFIG.publicGroupChatEnabled,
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
    ...(chatPersona ? { chatPersona } : {}),
    ...(typeof src.updatedAt === 'string' && src.updatedAt ? { updatedAt: src.updatedAt } : {}),
  }
}

export function sanitizeDsBotConfig(config: ChatChannelConfig): ChatChannelConfig {
  return {
    directEnabled: config.directEnabled,
    publicGroupChatEnabled: config.publicGroupChatEnabled,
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
    ...(config.chatPersona ? { chatPersona: config.chatPersona } : {}),
    ...(config.updatedAt ? { updatedAt: config.updatedAt } : {}),
  }
}

export function resolveGroupPolicy(config: ChatChannelConfig, chatId: string): ResolvedChatGroupPolicy {
  const normalizedId = chatId.trim()
  const override = config.groups.find(group => group.chatId === normalizedId)
  const baseObserver = config.observer ?? DEFAULT_OBSERVER_CONFIG
  return {
    directEnabled: override?.directEnabled ?? config.directEnabled,
    publicGroupChatEnabled: override?.publicGroupChatEnabled ?? config.publicGroupChatEnabled,
    passiveGroupEnabled: override?.passiveGroupEnabled ?? config.passiveGroupEnabled,
    passiveIntervalSeconds: override?.passiveIntervalSeconds ?? config.passiveIntervalSeconds,
    passiveMessageCount: override?.passiveMessageCount ?? config.passiveMessageCount,
    passiveTicketPolicy: override?.passiveTicketPolicy ?? config.passiveTicketPolicy,
    ...(override?.defaultProjectId ? { defaultProjectId: override.defaultProjectId } : {}),
    observer: {
      ...baseObserver,
      criteria: mergeObserverCriteria(
        baseObserver.criteria ?? DEFAULT_OBSERVER_CRITERIA,
        override?.observerCriteria,
      ),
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
      canDispatch: true,
      ...(base.account ? { account: base.account } : {}),
    }
  }
  const meshBot = input.channelId === 'ds-bot' && isMeshBotSender(input.channelId, input.userId)
  const memberAllowed = input.scope === 'direct'
    ? input.channelId === 'ds-bot'
    : input.channelId === 'ds-bot'
      ? meshBot
        ? config.access.allowUsers.some(entry => entry.trim().toLowerCase() === input.userId.trim().toLowerCase())
        || (input.chatId ? resolveGroupPolicy(config, input.chatId) : config).publicGroupChatEnabled
        : true
      : (input.chatId ? resolveGroupPolicy(config, input.chatId) : config).publicGroupChatEnabled
  if (memberAllowed) {
    return {
      allowed: true,
      denied: false,
      role: 'member',
      canDispatch: false,
      ...(base.account ? { account: base.account } : {}),
    }
  }
  return {
    allowed: false,
    denied: false,
    role: 'member',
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
  if (channelId === 'feishu') {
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
