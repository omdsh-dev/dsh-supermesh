import type { Context } from '@deepseek-ai/cordis'
import type {
  ChatBotProfile,
  ChatChannelInstance,
  ChatChannelObserverRuntimeState,
  ChatCredentials,
  ChatDriver,
  ChatDriverStatus,
  ChatGroupInfo,
  PassiveGroupBufferState,
} from '@/channel/chat'
import type { ChannelConfiguration, ChannelView } from '@/service/channel.types'
import type {
  ChatAdminBindCreateInput,
  ChatAdminBindCreateResult,
  ChatAdminBindListResult,
  ChatAdminBindRevokeResult,
  ChatChannelObserverRules,
  ChatChannelOverview,
  ChatConfigSavePatch,
  ChatCredentialsSummary,
  ChatFlushOutcome,
  ChatGroupObserverSummary,
  ChatManualObserveResponse,
  ChatMemberListResult,
  ChatMemberView,
  ChatObserverRulesQuery,
  ChatObserverRulesResult,
  ChatRoomDetailQuery,
  ChatRoomDetailResult,
  ChatRoomListQuery,
  ChatRoomListResult,
  ChatRoomLiveState,
  ChatRoomMessageItem,
  ChatRoomSummary,
  UpdateChatObserverCriteriaInput,
  UpdateChatObserverCriteriaResult,
} from '@/service/chat.types'
import type { ChannelAuthentication } from '@/service/devops.types'
import type {
  ChatChannelConfig,
  ChatChannelId,
  ChatGroupOverride,
  ChatGroupScenarioPreset,
  ChatMessageStatus,
  ChatObserverCriteria,
  ChatObserverCriteriaChangeRecord,
  ChatObserverRunRecord,
  ChatScope,
} from '@/types/chat'
import { randomBytes, randomUUID } from 'node:crypto'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { getServerContext } from 'dsh-h3/utils'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import {
  applyAdminBindToConfig,
  CHAT_SCENARIO_PRESET_LABELS,
  chatPlatformOf,
  createAdminBindToken,
  createChatChannel,
  createDshLlmObserverEvaluator,
  evaluateBufferReadiness,
  extractChatScopeAndId,
  getChatDriver,
  isChatChannelId,
  isGroupListened,
  isPrivateChatChannel,
  listAdminBindTokens,
  listArchivedChatIds,
  listBufferedChats,
  listChatDrivers,
  listChatRoomMetas,
  listCollaborativeChatChannelIds,
  listRecentObserverRuns,
  mapDismissedIndices,
  mergeObserverCriteria,
  normalizeChatConfig,
  readChatArchive,
  readChatKnownMembers,
  readChatRoomMeta,
  readDismissedRanges,
  readObserverCriteriaChanges,
  readObserverRuns,
  readPassiveBuffer,
  recordObserverCriteriaChange,
  redeemAdminBindToken,
  registerChatDriver,
  resolveBoundAccount,
  resolveGroupPolicy,
  revokeAdminBindToken,
  sanitizeDsBotConfig,
} from '@/channel/chat'
import { createMeshBot, deleteMeshBot, dsBotDriver } from '@/channel/ds-bot/driver'
import { feishuDriver } from '@/channel/feishu'
import { qqDriver, startQqQrBind } from '@/channel/qq'
import { startWechatQrBind, wechatDriver } from '@/channel/wechat'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { server } from '@/server'
import { channel } from '@/service/channel'
import { inbox } from '@/service/inbox'
import { mainAgent } from '@/service/main-agent'
import { storage } from '@/storage'
import { formatChannelName, isOpaqueIdentifier, isSyntheticChatTitle, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'
import { defineService } from '@/utils/service'

interface ChatAuthSession {
  view: ChannelAuthentication
  controller: AbortController
  stopQr?: () => void
  finishedAt?: number
}

const AUTH_RETENTION_MS = 10 * 60_000
const INITIAL_QR_WAIT_MS = 4_000

const instances = new Map<ChatChannelId, ChatChannelInstance>()
const configLocks = new Map<ChatChannelId, Promise<void>>()
const accountLocks = new Map<ChatChannelId, Promise<void>>()
const authById = new Map<string, ChatAuthSession>()
const activeAuthByChannel = new Map<ChatChannelId, ChatAuthSession>()
let booted = false

function ensureBooted(): void {
  if (booted)
    return
  registerChatDriver(feishuDriver)
  registerChatDriver(qqDriver)
  registerChatDriver(wechatDriver)
  registerChatDriver(dsBotDriver)
  for (const driver of listChatDrivers()) {
    if (!instances.has(driver.id))
      instances.set(driver.id, buildChannelInstance(driver, driver.id))
  }
  booted = true
}

function ensureInstance(id: ChatChannelId): ChatChannelInstance | undefined {
  ensureBooted()
  const existing = instances.get(id)
  if (existing)
    return existing
  const driver = getChatDriver(id)
  if (!driver)
    return undefined
  const instance = buildChannelInstance(driver, id)
  instances.set(id, instance)
  return instance
}

async function syncCustomInstancesFromDb(): Promise<void> {
  ensureBooted()
  const rows = await db.channel.listAll()
  for (const row of rows) {
    if (isChatChannelId(row.id) && !instances.has(row.id))
      ensureInstance(row.id)
  }
}

function credentialKeys(id: ChatChannelId) {
  if (id === 'feishu') {
    return {
      appId: credentialRef('SUPERMESH_FEISHU_APP_ID'),
      appSecret: credentialRef('SUPERMESH_FEISHU_APP_SECRET'),
    }
  }
  if (id === 'wechat') {
    return {
      appId: credentialRef('SUPERMESH_WECHAT_ACCOUNT_ID'),
      appSecret: credentialRef('SUPERMESH_WECHAT_BOT_TOKEN'),
    }
  }
  if (id === 'qq') {
    return {
      appId: credentialRef('SUPERMESH_QQ_APP_ID'),
      appSecret: credentialRef('SUPERMESH_QQ_APP_SECRET'),
    }
  }
  const slug = id.toUpperCase().replace(/[^A-Z0-9]+/g, '_')
  return {
    appId: credentialRef(`SUPERMESH_CHAT_${slug}_APP_ID`),
    appSecret: credentialRef(`SUPERMESH_CHAT_${slug}_APP_SECRET`),
  }
}

function tryCredentials() {
  try {
    return getServerContext<Context>(server).credentials
  }
  catch {
    return null
  }
}

function requireCredentials() {
  return getServerContext<Context>(server).credentials
}

async function configStorageKey(id: ChatChannelId): Promise<string> {
  if (chatPlatformOf(id) === 'ds-bot') {
    const { appId } = await channel.meshBot()
    return `chat-config:${id}:${encodeURIComponent(appId)}.json`
  }
  return `chat-config:${id}.json`
}

function serializeConfigWrite<T>(id: ChatChannelId, fn: () => Promise<T>): Promise<T> {
  const prev = configLocks.get(id) ?? Promise.resolve()
  const task = prev.then(fn)
  const barrier = task.then(() => undefined, () => undefined)
  configLocks.set(id, barrier)
  return task.finally(() => {
    if (configLocks.get(id) === barrier)
      configLocks.delete(id)
  })
}

function serializeAccountSync(id: ChatChannelId, fn: () => Promise<void>): Promise<void> {
  const prev = accountLocks.get(id) ?? Promise.resolve()
  const task = prev.then(fn, fn)
  const barrier = task.then(() => undefined, () => undefined)
  accountLocks.set(id, barrier)
  return task.finally(() => {
    if (accountLocks.get(id) === barrier)
      accountLocks.delete(id)
  })
}

async function resolveStoredCredentials(id: ChatChannelId): Promise<ChatCredentials | null> {
  if (chatPlatformOf(id) === 'ds-bot') {
    const { appId } = await channel.meshBot()
    return appId ? { appId, appSecret: '' } : null
  }
  const creds = tryCredentials()
  if (!creds)
    return null
  const keys = credentialKeys(id)
  const [appIdRef, appSecretRef, row] = await Promise.all([
    creds.resolve(keys.appId),
    creds.resolve(keys.appSecret),
    db.channel.findById(id),
  ])
  const appId = appIdRef?.value?.trim() ?? ''
  const appSecret = appSecretRef?.value?.trim() ?? ''
  if (!appId || !appSecret)
    return null
  return {
    appId,
    appSecret,
    ...(row?.host ? { domain: row.host } : {}),
  }
}

async function syncBotAccountStatus(driver: ChatDriver, status: ChatDriverStatus): Promise<void> {
  await serializeAccountSync(driver.id, async () => {
    const existing = await db.channelAccount.findById(`${driver.id}:bot`)
    const online = status.status === 'connected'
    if (existing) {
      const nextStatus = online ? 'online' : 'offline'
      if (status.botName && (existing.name !== status.botName || (status.botAvatar !== undefined && existing.avatar !== status.botAvatar))) {
        await db.channelAccount.update(existing.id, {
          name: status.botName,
          ...(status.botAvatar !== undefined ? { avatar: status.botAvatar } : {}),
          status: nextStatus,
        })
      }
      else if (existing.status !== nextStatus) {
        await db.channelAccount.setStatus(existing.id, nextStatus)
      }
      return
    }
    if (chatPlatformOf(driver.id) !== 'ds-bot' && online && status.botName) {
      await db.channelAccount.create({
        id: `${driver.id}:bot`,
        channelId: driver.id,
        role: 'bot',
        name: status.botName,
        avatar: status.botAvatar ?? null,
        status: 'online',
        createdAt: now(),
      }).catch(() => undefined)
    }
  })
}

async function channelEnabled(id: ChatChannelId): Promise<boolean> {
  const row = await db.channel.findById(id)
  return Boolean(row?.enabled) && (chatPlatformOf(id) !== 'ds-bot' || (await channel.meshBot()).hasCredential)
}

function buildChannelInstance(driver: ChatDriver, instanceId: ChatChannelId): ChatChannelInstance {
  const boundDriver: ChatDriver = instanceId === driver.id ? driver : { ...driver, id: instanceId }
  return createChatChannel(boundDriver, {
    loadCredentials: () => resolveStoredCredentials(instanceId),
    loadConfig: () => loadStoredConfig(instanceId),
    isEnabled: () => channelEnabled(instanceId),
    targetRole: 'reception',
    defaultInboundDebounceSeconds: chatPlatformOf(instanceId) === 'ds-bot' ? 0 : 1.8,
    resolveMainAgentId: () => mainAgent.resolveChannelOwner(instanceId),
    onStatusChange: (status) => {
      void syncBotAccountStatus(boundDriver, status)
    },
    wakeInbox: async () => {
      await inbox.deliverAnswers().catch(() => undefined)
      await inbox.deliver().catch(() => undefined)
    },
    evaluateObserver: createDshLlmObserverEvaluator(),
    redeemAdminBind: async (input) => {
      const outcome = await redeemAdminBindToken(input)
      if (outcome.status !== 'bound')
        return outcome
      await channel.serialize(async () => {
        const key = await configStorageKey(input.channelId)
        const current = await loadStoredConfig(input.channelId, key)
        const updated = applyAdminBindToConfig(current, {
          senderId: input.senderId,
          account: outcome.token.account,
        })
        await storage.setItem(key, updated)
      })
      return outcome
    },
  })
}

const OBSERVER_LAST_SPEAK_PREFIX = 'observer_last_speak:'

async function readLastSpeakAtMs(channelId: ChatChannelId, chatId: string): Promise<number | undefined> {
  const row = await db.sourceState.find(channelId, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`)
  if (!row)
    return undefined
  try {
    const parsed: unknown = JSON.parse(row.value)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const atMs = (parsed as Record<string, unknown>).atMs
      if (typeof atMs === 'number' && Number.isFinite(atMs))
        return atMs
    }
  }
  catch {}
  return undefined
}

async function getRuntimeStateSafe(id: ChatChannelId, config: ChatChannelConfig, nowMs: number): Promise<ChatChannelObserverRuntimeState> {
  ensureBooted()
  const instance = instances.get(id)
  if (instance)
    return instance.getObserverRuntimeState(nowMs)
  return {
    budget: {
      used: 0,
      limit: config.observer.hourlyBudget,
      remaining: config.observer.hourlyBudget <= 0 ? null : config.observer.hourlyBudget,
      windowResetAt: null,
    },
    evaluating: {},
  }
}

function computeNextEvaluateAt(
  buffer: PassiveGroupBufferState | undefined,
  policy: ReturnType<typeof resolveGroupPolicy>,
  readiness: ReturnType<typeof evaluateBufferReadiness>,
  evaluating: boolean,
  nowMs: number,
): string | null {
  if (evaluating || !buffer || buffer.messages.length === 0)
    return null
  if (readiness.ready)
    return new Date(nowMs).toISOString()
  if (readiness.reason === 'quiet_debounce') {
    const quietAt = buffer.lastAtMs + policy.observer.quietSeconds * 1000
    const countEligible = policy.passiveMessageCount > 0 && buffer.messages.length >= policy.passiveMessageCount
    let targetMs = quietAt
    if (policy.observer.forceWaitSeconds > 0) {
      const forceWaitSeconds = countEligible
        ? policy.observer.forceWaitSeconds
        : Math.max(policy.passiveIntervalSeconds, policy.observer.forceWaitSeconds)
      const forceAt = buffer.firstAtMs + forceWaitSeconds * 1000
      targetMs = Math.min(targetMs, forceAt)
    }
    return new Date(targetMs).toISOString()
  }
  if (readiness.reason === 'below_threshold' && policy.passiveIntervalSeconds > 0)
    return new Date(buffer.firstAtMs + policy.passiveIntervalSeconds * 1000).toISOString()
  return null
}

function buildLiveState(params: {
  channelEnabled: boolean
  scope: ChatScope
  listened: boolean
  policy: ReturnType<typeof resolveGroupPolicy>
  buffer?: PassiveGroupBufferState
  evaluating?: ChatChannelObserverRuntimeState['evaluating'][string]
  lastSpeakAtMs?: number
  lastRun?: ChatObserverRunRecord
  nowMs: number
}): ChatRoomLiveState {
  const { channelEnabled, scope, listened, policy, buffer, evaluating, lastSpeakAtMs, lastRun, nowMs } = params
  const bufferedCount = buffer?.messages.length ?? 0
  const readiness = evaluateBufferReadiness(buffer, policy, nowMs)
  const cooldownMs = policy.observer.cooldownSeconds > 0 && lastSpeakAtMs !== undefined
    ? lastSpeakAtMs + policy.observer.cooldownSeconds * 1000
    : undefined
  const cooldownUntil = cooldownMs !== undefined && cooldownMs > nowMs
    ? new Date(cooldownMs).toISOString()
    : null
  const enabled = channelEnabled && scope === 'group' && listened && policy.passiveGroupEnabled && policy.observer.enabled
  const phase: ChatRoomLiveState['phase'] = !enabled
    ? 'disabled'
    : evaluating
      ? 'evaluating'
      : bufferedCount > 0
        ? 'buffered'
        : cooldownUntil !== null
          ? 'cooldown'
          : 'idle'

  return {
    phase,
    ...(evaluating ? { evaluating } : {}),
    bufferedCount,
    ...(buffer?.firstAtMs ? { firstBufferedAt: new Date(buffer.firstAtMs).toISOString() } : {}),
    ...(buffer?.lastAtMs ? { lastBufferedAt: new Date(buffer.lastAtMs).toISOString() } : {}),
    readinessReason: readiness.reason,
    nextEvaluateAt: enabled ? computeNextEvaluateAt(buffer, policy, readiness, Boolean(evaluating), nowMs) : null,
    cooldownUntil,
    ...(lastRun ? { lastRun } : {}),
  }
}

async function resolveChatTarget(input: {
  threadId?: string
  channelId?: string
  chatId?: string
  scope?: 'channel' | 'group'
}): Promise<{ channelId?: ChatChannelId, chatId?: string }> {
  const explicitChannel = input.channelId?.trim()
  if (explicitChannel !== undefined && explicitChannel !== '' && !isChatChannelId(explicitChannel))
    throw new TypeError('channel_unsupported')

  let resolvedChannel: ChatChannelId | undefined = explicitChannel && isChatChannelId(explicitChannel) ? explicitChannel : undefined
  let resolvedChatId = input.chatId?.trim() || undefined

  const threadId = input.threadId?.trim()
  if (threadId) {
    const thread = await db.thread.findById(threadId)
    let threadChannel: ChatChannelId | undefined
    let extractedScope: ChatScope = 'group'
    let extractedChatId = ''

    if (thread) {
      if (!isChatChannelId(thread.channelId))
        throw new TypeError('channel_unsupported')
      threadChannel = thread.channelId
      const extracted = extractChatScopeAndId(thread.channelId, thread.refId)
      extractedScope = extracted.scope
      extractedChatId = extracted.chatId
    }
    else {
      const sep = threadId.indexOf(':')
      const prefix = sep > 0 ? threadId.slice(0, sep) : ''
      if (!isChatChannelId(prefix))
        throw new TypeError('invalid_thread_id')
      threadChannel = prefix
      const extracted = extractChatScopeAndId(prefix, threadId)
      extractedScope = extracted.scope
      extractedChatId = extracted.chatId
    }

    if (resolvedChannel && resolvedChannel !== threadChannel)
      throw new TypeError('conflicting_channel_id')
    resolvedChannel = threadChannel

    if (input.scope === 'group' && extractedScope === 'direct' && !resolvedChatId)
      throw new TypeError('invalid_group_target')
    if (input.scope !== 'channel' && !resolvedChatId && extractedScope === 'group' && extractedChatId)
      resolvedChatId = extractedChatId
  }

  if (input.scope === 'channel')
    resolvedChatId = undefined

  return {
    ...(resolvedChannel ? { channelId: resolvedChannel } : {}),
    ...(resolvedChatId ? { chatId: resolvedChatId } : {}),
  }
}

function validateOptionalStringArray(value: unknown): string[] | undefined {
  if (value === undefined)
    return undefined
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string'))
    throw new TypeError('invalid_observer_criteria')
  return value
}

function applyTopicPatch(params: {
  existing: readonly string[]
  add?: readonly string[]
  remove?: readonly string[]
  replace?: readonly string[]
  inherited?: readonly string[]
  label: string
}): { next: string[], notes: string[] } {
  const { existing, add, remove, replace, inherited, label } = params
  if (replace !== undefined && (add !== undefined || remove !== undefined))
    throw new TypeError('conflicting_topic_operations')

  const notes: string[] = []
  if (replace !== undefined) {
    const seen = new Map<string, string>()
    for (const raw of replace) {
      const trimmed = raw.trim()
      if (!trimmed)
        continue
      const key = trimmed.toLowerCase()
      if (!seen.has(key))
        seen.set(key, trimmed)
    }
    return { next: [...seen.values()], notes }
  }

  const removeKeys = new Set((remove ?? []).map(item => item.trim().toLowerCase()).filter(Boolean))
  const existingKeys = new Set(existing.map(item => item.trim().toLowerCase()))
  const inheritedKeys = new Set((inherited ?? []).map(item => item.trim().toLowerCase()))
  for (const raw of remove ?? []) {
    const trimmed = raw.trim()
    if (!trimmed)
      continue
    const key = trimmed.toLowerCase()
    if (!existingKeys.has(key) && inheritedKeys.has(key))
      notes.push(`${label}「${trimmed}」继承自渠道全局，未在本群单独配置；如需全局移除请设置 scope="channel"（省略 chatId），或将其加入本群对立列表覆盖。`)
  }

  const next: string[] = []
  const seen = new Set<string>()
  for (const item of existing) {
    const trimmed = item.trim()
    if (!trimmed)
      continue
    const key = trimmed.toLowerCase()
    if (removeKeys.has(key) || seen.has(key))
      continue
    seen.add(key)
    next.push(trimmed)
  }
  for (const raw of add ?? []) {
    const trimmed = raw.trim()
    if (!trimmed)
      continue
    const key = trimmed.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      next.push(trimmed)
    }
  }
  return { next, notes }
}

function criteriaEqual(left: Partial<ChatObserverCriteria> | undefined, right: Partial<ChatObserverCriteria> | undefined): boolean {
  const normalize = (value?: Partial<ChatObserverCriteria>) => ({
    instructions: (value?.instructions ?? '').trim(),
    focusTopics: (value?.focusTopics ?? []).map(item => item.trim()).filter(Boolean),
    ignoreTopics: (value?.ignoreTopics ?? []).map(item => item.trim()).filter(Boolean),
    triggerKeywords: (value?.triggerKeywords ?? []).map(item => item.trim()).filter(Boolean),
  })
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right))
}

const MAX_GROUP_INFO_LOOKUPS = 20
const GROUP_INFO_CONCURRENCY = 5

function pickBestRoomTitle(candidates: {
  overrideName?: string
  platformName?: string
  metaTitle?: string
  bufferTitle?: string
  threadTitle?: string
}): string {
  const override = candidates.overrideName ? sanitizeChatTitle(candidates.overrideName) : ''
  if (override)
    return override
  const platform = candidates.platformName ? sanitizeChatTitle(candidates.platformName) : ''
  if (platform && !isOpaqueIdentifier(platform))
    return platform
  const stored = [candidates.metaTitle, candidates.bufferTitle, candidates.threadTitle]
    .map(value => (value ? sanitizeChatTitle(value) : ''))
    .filter(Boolean)
  const realStored = stored.find(value => !isOpaqueIdentifier(value) && !isSyntheticChatTitle(value))
  if (realStored)
    return realStored
  return stored[0] ?? ''
}

async function resolvePlatformGroupNames(
  id: ChatChannelId,
  groupChatIds: readonly string[],
  options?: { includeListed?: boolean },
): Promise<{ names: Map<string, string>, listed: ChatGroupInfo[] }> {
  const names = new Map<string, string>()
  const driver = instances.get(id)?.driver ?? getChatDriver(id)
  if (!driver || (!driver.listGroups && !driver.fetchGroupInfo))
    return { names, listed: [] }

  const credentials = await resolveStoredCredentials(id).catch(() => null)
  if (!credentials)
    return { names, listed: [] }

  let listed: ChatGroupInfo[] = []
  if (driver.listGroups) {
    listed = await driver.listGroups(credentials).catch(() => [])
    for (const item of listed) {
      const chatId = item.chatId.trim()
      const name = item.name.trim()
      if (chatId && name)
        names.set(chatId, name)
    }
  }

  if (driver.fetchGroupInfo) {
    const missing = [...new Set(groupChatIds.map(chatId => chatId.trim()).filter(chatId => chatId && !names.has(chatId)))]
      .slice(0, MAX_GROUP_INFO_LOOKUPS)
    for (let i = 0; i < missing.length; i += GROUP_INFO_CONCURRENCY) {
      const batch = missing.slice(i, i + GROUP_INFO_CONCURRENCY)
      const resolved = await Promise.all(
        batch.map(chatId => driver.fetchGroupInfo!(chatId, credentials).catch(() => null)),
      )
      for (const item of resolved) {
        if (item?.chatId?.trim() && item.name?.trim())
          names.set(item.chatId.trim(), item.name.trim())
      }
    }
  }

  return {
    names,
    listed: options?.includeListed === false ? [] : listed,
  }
}

const MAX_USER_NAME_LOOKUPS = 30

async function resolvePlatformUserNames(
  id: ChatChannelId,
  entries: readonly { userId: string, chatId?: string }[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  const driver = instances.get(id)?.driver ?? getChatDriver(id)
  if (!driver?.fetchUserName || entries.length === 0)
    return names

  const credentials = await resolveStoredCredentials(id).catch(() => null)
  if (!credentials)
    return names

  const unique = new Map<string, string | undefined>()
  for (const entry of entries) {
    const uid = entry.userId.trim()
    if (!uid || !isOpaqueIdentifier(uid) || unique.has(uid))
      continue
    unique.set(uid, entry.chatId)
    if (unique.size >= MAX_USER_NAME_LOOKUPS)
      break
  }

  const list = [...unique.entries()]
  for (let i = 0; i < list.length; i += GROUP_INFO_CONCURRENCY) {
    const batch = list.slice(i, i + GROUP_INFO_CONCURRENCY)
    const resolved = await Promise.all(
      batch.map(async ([userId, chatId]) => ({
        userId,
        name: await driver.fetchUserName!(userId, credentials, chatId ? { chatId } : undefined).catch(() => null),
      })),
    )
    for (const item of resolved) {
      if (item.name?.trim())
        names.set(item.userId, item.name.trim())
    }
  }
  return names
}

function normalizeScopeFromRef(channelId: ChatChannelId, refId: string): { scope: ChatScope, chatId: string } {
  return extractChatScopeAndId(channelId, refId)
}

async function buildChannelOverviewAndRooms(
  id: ChatChannelId,
  nowMs: number,
): Promise<{ overview: ChatChannelOverview, config: ChatChannelConfig, rooms: ChatRoomSummary[] }> {
  ensureBooted()
  const driver = instances.get(id)?.driver
  const [row, config, metas, buffers, archivedIds, threads] = await Promise.all([
    db.channel.findById(id),
    loadStoredConfig(id),
    listChatRoomMetas(id),
    listBufferedChats(id),
    listArchivedChatIds(id),
    db.thread.listByChannel(id),
  ])
  const runtimeState = await getRuntimeStateSafe(id, config, nowMs)
  const channelEnabled = Boolean(row?.enabled) && (chatPlatformOf(id) !== 'ds-bot' || (await channel.meshBot()).hasCredential)
  const connectionStatus = instances.get(id)?.connectionStatus().status ?? 'disconnected'

  const overview: ChatChannelOverview = {
    channelId: id,
    name: row?.name ?? driver?.name ?? formatChannelName(id),
    enabled: channelEnabled,
    connectionStatus,
    observerEnabled: chatPlatformOf(id) !== 'ds-bot' && config.observer.enabled,
    budget: chatPlatformOf(id) === 'ds-bot' ? { used: 0, limit: 0, remaining: null, windowResetAt: null } : runtimeState.budget,
    criteria: chatPlatformOf(id) === 'ds-bot'
      ? { instructions: '', focusTopics: [], ignoreTopics: [] }
      : {
          instructions: config.observer.criteria.instructions,
          focusTopics: [...config.observer.criteria.focusTopics],
          ignoreTopics: [...config.observer.criteria.ignoreTopics],
          ...(config.observer.criteria.triggerKeywords?.length ? { triggerKeywords: [...config.observer.criteria.triggerKeywords] } : {}),
        },
  }

  const groupMap = new Map<string, ChatGroupOverride>()
  for (const group of config.groups)
    groupMap.set(group.chatId, group)

  const metaMap = new Map<string, typeof metas[number]>()
  for (const meta of metas)
    metaMap.set(meta.chatId, meta)

  const bufferMap = new Map<string, PassiveGroupBufferState>()
  for (const buf of buffers)
    bufferMap.set(buf.chatId, buf)

  const threadMetaByChat = new Map<string, { scope: ChatScope, title?: string, updatedAt?: string }>()
  for (const thread of threads) {
    if (thread.kind !== 'chat')
      continue
    const { scope, chatId } = normalizeScopeFromRef(id, thread.refId)
    if (!chatId)
      continue
    const prev = threadMetaByChat.get(chatId)
    if (!prev || (thread.updatedAt > (prev.updatedAt ?? ''))) {
      threadMetaByChat.set(chatId, {
        scope,
        ...(thread.title ? { title: thread.title } : {}),
        updatedAt: thread.updatedAt,
      })
    }
  }

  const candidateGroupIds = new Set<string>([
    ...groupMap.keys(),
    ...[...metaMap.values()].filter(meta => meta.scope === 'group').map(meta => meta.chatId),
    ...bufferMap.keys(),
    ...archivedIds.filter(chatId => metaMap.get(chatId)?.scope !== 'direct' && threadMetaByChat.get(chatId)?.scope !== 'direct'),
    ...[...threadMetaByChat.entries()].filter(([, info]) => info.scope === 'group').map(([chatId]) => chatId),
    ...Object.keys(runtimeState.evaluating),
  ])
  const { names: platformGroupNames, listed: listedPlatformGroups } = await resolvePlatformGroupNames(id, [...candidateGroupIds])

  const allChatIds = new Set<string>([
    ...groupMap.keys(),
    ...metaMap.keys(),
    ...bufferMap.keys(),
    ...archivedIds,
    ...threadMetaByChat.keys(),
    ...Object.keys(runtimeState.evaluating),
    ...listedPlatformGroups.map(item => item.chatId),
  ])

  const rooms = await Promise.all([...allChatIds].map(async (chatId): Promise<ChatRoomSummary> => {
    const override = groupMap.get(chatId)
    const meta = metaMap.get(chatId)
    const buffer = bufferMap.get(chatId)
    const threadInfo = threadMetaByChat.get(chatId)
    const [archived, runs, lastSpeakAtMs] = await Promise.all([
      readChatArchive(id, chatId),
      readObserverRuns(id, chatId, 1),
      readLastSpeakAtMs(id, chatId),
    ])
    const lastArchived = archived.at(-1)
    const scope: ChatScope = override
      ? 'group'
      : meta?.scope ?? threadInfo?.scope ?? lastArchived?.scope ?? 'group'
    const policy = resolveGroupPolicy(config, chatId)
    const listened = scope === 'group' ? isGroupListened(config, chatId) : true
    const title = pickBestRoomTitle({
      overrideName: override?.name,
      platformName: scope === 'group' ? platformGroupNames.get(chatId) : undefined,
      metaTitle: meta?.title,
      bufferTitle: buffer?.chatTitle,
      threadTitle: threadInfo?.title,
    }) || chatId
    const lastMessageAt = meta?.lastMessageAt
      || lastArchived?.createdAt
      || (buffer?.lastAtMs ? new Date(buffer.lastAtMs).toISOString() : undefined)
      || threadInfo?.updatedAt
    const rawPreview = meta?.lastMessagePreview
      || lastArchived?.text
      || buffer?.messages.at(-1)?.text
      || ''
    const lastMessagePreview = sanitizeChatText(rawPreview).replace(/\s+/g, ' ').trim().slice(0, 140) || undefined
    const lastSenderName = meta?.lastSenderName
      || lastArchived?.senderName
      || buffer?.messages.at(-1)?.senderName

    return {
      channelId: id,
      chatId,
      scope,
      title,
      configured: Boolean(override),
      listened,
      passiveGroupEnabled: scope === 'group' ? policy.passiveGroupEnabled : false,
      passiveTicketPolicy: policy.passiveTicketPolicy,
      ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
      archivedCount: archived.length,
      ...(lastMessageAt ? { lastMessageAt } : {}),
      ...(lastMessagePreview ? { lastMessagePreview } : {}),
      ...(lastSenderName ? { lastSenderName } : {}),
      live: buildLiveState({
        channelEnabled,
        scope,
        listened,
        policy,
        buffer,
        evaluating: runtimeState.evaluating[chatId],
        lastSpeakAtMs,
        lastRun: runs[0],
        nowMs,
      }),
    }
  }))

  rooms.sort((a, b) => {
    const aEval = a.live.phase === 'evaluating' ? 1 : 0
    const bEval = b.live.phase === 'evaluating' ? 1 : 0
    if (aEval !== bEval)
      return bEval - aEval
    const aTime = a.lastMessageAt ?? ''
    const bTime = b.lastMessageAt ?? ''
    if (aTime !== bTime)
      return bTime.localeCompare(aTime)
    return a.chatId.localeCompare(b.chatId)
  })

  const opaqueLastSenders = rooms
    .filter(room => room.lastSenderName && isOpaqueIdentifier(room.lastSenderName))
    .map(room => ({ userId: room.lastSenderName!, chatId: room.chatId }))
  if (opaqueLastSenders.length > 0) {
    const resolvedSenders = await resolvePlatformUserNames(id, opaqueLastSenders)
    for (const room of rooms) {
      if (room.lastSenderName && resolvedSenders.has(room.lastSenderName))
        room.lastSenderName = resolvedSenders.get(room.lastSenderName)
    }
  }

  return { overview, config, rooms }
}

async function buildChannelObserverSummary(
  channelId: ChatChannelId,
  options: {
    targetChatId?: string
    includeRuns: boolean
    runLimit: number
    nowMs: number
  },
): Promise<ChatChannelObserverRules> {
  const [{ overview, config, rooms }, recentChanges, recentRuns] = await Promise.all([
    buildChannelOverviewAndRooms(channelId, options.nowMs),
    readObserverCriteriaChanges(channelId, options.targetChatId, 20),
    options.includeRuns
      ? (options.targetChatId
          ? readObserverRuns(channelId, options.targetChatId, options.runLimit)
          : listRecentObserverRuns(channelId, options.runLimit))
      : Promise.resolve(undefined),
  ])

  const roomById = new Map(rooms.map(room => [room.chatId, room]))
  const configuredIds = new Set(config.groups.map(item => item.chatId))
  const groups: ChatGroupObserverSummary[] = config.groups.map((group) => {
    const liveRoom = roomById.get(group.chatId)
    return {
      chatId: group.chatId,
      ...(group.name || liveRoom?.title ? { name: group.name ?? liveRoom?.title } : {}),
      enabled: group.enabled !== false,
      passiveGroupEnabled: group.passiveGroupEnabled ?? config.passiveGroupEnabled,
      ...(group.defaultProjectId ? { defaultProjectId: group.defaultProjectId } : {}),
      ...(group.observerCriteria ? { observerCriteria: { ...group.observerCriteria } } : {}),
      effectiveCriteria: mergeObserverCriteria(config.observer.criteria, group.observerCriteria),
      ...(liveRoom ? { live: liveRoom.live } : {}),
    }
  })

  for (const room of rooms) {
    if (room.scope !== 'group' || configuredIds.has(room.chatId))
      continue
    const resolved = resolveGroupPolicy(config, room.chatId)
    groups.push({
      chatId: room.chatId,
      ...(room.title !== room.chatId ? { name: room.title } : {}),
      enabled: room.listened,
      passiveGroupEnabled: resolved.passiveGroupEnabled,
      ...(resolved.defaultProjectId ? { defaultProjectId: resolved.defaultProjectId } : {}),
      effectiveCriteria: resolved.observer.criteria,
      live: room.live,
    })
  }

  const trimmedChatId = options.targetChatId?.trim()
  let targetGroup: ChatGroupObserverSummary | null | undefined
  if (trimmedChatId) {
    const found = groups.find(item => item.chatId === trimmedChatId)
    if (found) {
      targetGroup = found
    }
    else {
      const resolved = resolveGroupPolicy(config, trimmedChatId)
      targetGroup = {
        chatId: trimmedChatId,
        enabled: isGroupListened(config, trimmedChatId),
        passiveGroupEnabled: resolved.passiveGroupEnabled,
        ...(resolved.defaultProjectId ? { defaultProjectId: resolved.defaultProjectId } : {}),
        effectiveCriteria: resolved.observer.criteria,
      }
    }
  }

  return {
    channelId,
    name: overview.name,
    channelEnabled: overview.enabled,
    connectionStatus: overview.connectionStatus,
    observerEnabled: overview.observerEnabled,
    budget: overview.budget,
    criteria: overview.criteria,
    groups,
    ...(trimmedChatId ? { targetGroup: targetGroup ?? null } : {}),
    ...(recentRuns ? { recentRuns } : {}),
    recentChanges,
  }
}

async function loadStoredConfig(id: ChatChannelId, key?: string): Promise<ChatChannelConfig> {
  const value: unknown = await storage.getItem(key ?? await configStorageKey(id))
  const config = normalizeChatConfig(value)
  return id === 'ds-bot' ? sanitizeDsBotConfig(config) : config
}

function mergeChatConfigPatch(
  currentConfig: ChatChannelConfig,
  chatPatch: NonNullable<ChatConfigSavePatch['chatConfig']>,
): ChatChannelConfig {
  return normalizeChatConfig({
    ...currentConfig,
    ...chatPatch,
    access: chatPatch.access
      ? { ...currentConfig.access, ...chatPatch.access }
      : currentConfig.access,
    observer: chatPatch.observer
      ? {
          ...currentConfig.observer,
          ...chatPatch.observer,
          criteria: chatPatch.observer.criteria
            ? { ...currentConfig.observer.criteria, ...chatPatch.observer.criteria }
            : currentConfig.observer.criteria,
        }
      : currentConfig.observer,
    updatedAt: now(),
  })
}

function pruneAuthSessions(): void {
  const cutoff = Date.now() - AUTH_RETENTION_MS
  for (const [id, session] of authById) {
    if (session.finishedAt !== undefined && session.finishedAt < cutoff)
      authById.delete(id)
  }
}

function snapshotAuth(session: ChatAuthSession): ChannelAuthentication {
  return {
    ...session.view,
    ...(session.view.account ? { account: { ...session.view.account } } : {}),
  }
}

function cancelAuthSession(session: ChatAuthSession): void {
  if (!session.controller.signal.aborted)
    session.controller.abort(new Error('chat_auth_cancelled'))
  session.stopQr?.()
  if (session.view.status === 'pending') {
    session.view = {
      ...session.view,
      status: 'failed',
      error: 'cancelled',
      output: 'Authentication cancelled.',
    }
  }
  session.finishedAt ??= Date.now()
  if (activeAuthByChannel.get(session.view.channelId as ChatChannelId) === session)
    activeAuthByChannel.delete(session.view.channelId as ChatChannelId)
}

function normalizeOptionalHost(id: ChatChannelId, rawHost: string | undefined, currentHost: string | null): string | null {
  if (rawHost === undefined)
    return currentHost
  const trimmed = rawHost.trim()
  if (!trimmed)
    return null
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  }
  catch {
    throw new TypeError('invalid_channel_host')
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/')
    throw new TypeError('invalid_channel_host')
  if (chatPlatformOf(id) === 'qq')
    return null
  return parsed.origin
}

async function storeCredentialPair(
  id: ChatChannelId,
  appId: string,
  appSecret: string,
): Promise<{ previousAppId?: string, previousAppSecret?: string }> {
  const creds = requireCredentials()
  const keys = credentialKeys(id)
  const [prevId, prevSecret] = await Promise.all([
    creds.resolve(keys.appId),
    creds.resolve(keys.appSecret),
  ])
  await creds.set(keys.appId, appId)
  await creds.set(keys.appSecret, appSecret)
  return {
    previousAppId: prevId?.value,
    previousAppSecret: prevSecret?.value,
  }
}

async function restoreCredentialPair(
  id: ChatChannelId,
  backup: { previousAppId?: string, previousAppSecret?: string },
): Promise<void> {
  const creds = requireCredentials()
  const keys = credentialKeys(id)
  if (backup.previousAppId !== undefined)
    await creds.set(keys.appId, backup.previousAppId)
  else
    await creds.unset(keys.appId)

  if (backup.previousAppSecret !== undefined)
    await creds.set(keys.appSecret, backup.previousAppSecret)
  else
    await creds.unset(keys.appSecret)
}

export const chat = defineService({
  async start(signal?: AbortSignal): Promise<() => Promise<void>> {
    await syncCustomInstancesFromDb()
    await Promise.allSettled([...instances.values()].map(item => item.start(signal)))
    return async () => {
      await chat.stop()
    }
  },

  async stop(): Promise<void> {
    for (const session of activeAuthByChannel.values())
      cancelAuthSession(session)
    activeAuthByChannel.clear()
    await Promise.allSettled([...instances.values()].map(item => item.stop()))
    await Promise.all(accountLocks.values())
  },

  async reconcile(channelId?: ChatChannelId, signal?: AbortSignal): Promise<void> {
    ensureBooted()
    if (channelId) {
      const item = instances.get(channelId)
      if (item)
        await item.reconcile(signal)
      return
    }
    await Promise.allSettled([...instances.values()].map(item => item.reconcile(signal)))
  },

  async flushAll(signal?: AbortSignal): Promise<ChatFlushOutcome[]> {
    ensureBooted()
    const all: ChatFlushOutcome[] = []
    for (const item of instances.values()) {
      signal?.throwIfAborted()
      const flushed = await item.flush(signal)
      for (const entry of flushed)
        all.push({ channelId: item.id, ...entry })
    }
    return all
  },

  async tickPassiveAll(nowMs?: number): Promise<string[]> {
    ensureBooted()
    const triggered: string[] = []
    for (const item of instances.values()) {
      const ids = await item.tickPassiveFlush(nowMs)
      triggered.push(...ids)
    }
    return triggered
  },

  getChannel(id: string): ChatChannelInstance | undefined {
    return isChatChannelId(id) ? ensureInstance(id) : undefined
  },

  listChannels(): ChatChannelInstance[] {
    ensureBooted()
    return [...instances.values()]
  },

  async createInstance(input: { platform: 'feishu' | 'qq' | 'wechat', name?: string, mainAgentId: string }): Promise<ChannelView> {
    ensureBooted()
    if (!['feishu', 'qq', 'wechat'].includes(input.platform))
      throw new TypeError('channel_unsupported')
    const owner = await db.mainAgent.findById(input.mainAgentId)
    if (!owner)
      throw new Error('main_agent_not_found')
    const driver = getChatDriver(input.platform)
    if (!driver)
      throw new TypeError('channel_unsupported')
    const suffix = randomBytes(3).toString('hex')
    const id = `${input.platform}:${suffix}` as ChatChannelId
    const displayName = input.name?.trim() || `${driver.name} (${owner.name})`
    await db.channel.createInstance({
      id,
      kind: input.platform,
      name: displayName,
      mainAgentId: owner.id,
      enabled: false,
    })
    ensureInstance(id)
    const listed = await channel.list(id)
    return listed[0]!
  },

  async deleteInstance(id: ChatChannelId): Promise<boolean> {
    ensureBooted()
    if (!isChatChannelId(id) || !id.includes(':'))
      throw new TypeError('cannot_delete_builtin_channel')
    const instance = instances.get(id)
    if (instance) {
      await instance.stop().catch(() => undefined)
      instances.delete(id)
    }
    const creds = tryCredentials()
    if (creds) {
      const keys = credentialKeys(id)
      await creds.unset(keys.appId).catch(() => undefined)
      await creds.unset(keys.appSecret).catch(() => undefined)
    }
    await storage.removeItem(await configStorageKey(id)).catch(() => undefined)
    return db.channel.removeInstance(id)
  },

  async loadConfig(id: ChatChannelId): Promise<ChatChannelConfig> {
    return loadStoredConfig(id)
  },

  async listAdminBindTokens(channelId?: ChatChannelId): Promise<ChatAdminBindListResult> {
    if (channelId !== undefined && (!isChatChannelId(channelId) || isPrivateChatChannel(channelId)))
      throw new TypeError('channel_unsupported')
    const tokens = await listAdminBindTokens(channelId)
    return { tokens }
  },

  async createAdminBindToken(input: ChatAdminBindCreateInput = {}): Promise<ChatAdminBindCreateResult> {
    if (input.channelId !== undefined && (!isChatChannelId(input.channelId) || isPrivateChatChannel(input.channelId)))
      throw new TypeError('channel_unsupported')
    const account = input.account?.trim()
    if (account && (account.length > 100 || /\s/.test(account)))
      throw new TypeError('invalid_account')
    return createAdminBindToken({
      ...(input.channelId ? { channelId: input.channelId } : {}),
      ...(account ? { account } : {}),
      ...(input.ttlSeconds !== undefined ? { ttlSeconds: input.ttlSeconds } : {}),
    })
  },

  async revokeAdminBindToken(id: string): Promise<ChatAdminBindRevokeResult> {
    const trimmed = id.trim()
    if (!trimmed)
      throw new TypeError('invalid_token_id')
    const ok = await revokeAdminBindToken(trimmed)
    return { ok }
  },

  async listMembers(id: ChatChannelId): Promise<ChatMemberListResult> {
    ensureBooted()
    if (!isChatChannelId(id) || isPrivateChatChannel(id))
      throw new TypeError('channel_unsupported')
    const [config, rawMembers, metas, mesh] = await Promise.all([
      loadStoredConfig(id),
      readChatKnownMembers(id),
      listChatRoomMetas(id),
      chatPlatformOf(id) === 'ds-bot' ? channel.meshBot() : undefined,
    ])
    const groupNames = new Map<string, string>()
    for (const group of config.groups) {
      if (group.name?.trim())
        groupNames.set(group.chatId, group.name.trim())
    }
    const metaTitles = new Map<string, string>()
    for (const meta of metas) {
      if (meta.title?.trim())
        metaTitles.set(meta.chatId, meta.title.trim())
    }
    const currentMembers = mesh ? rawMembers.filter(item => item.senderId === `ds-bot:${mesh.appId}:user` || item.senderId.startsWith(`ds-bot:${mesh.appId}:bot:`)) : rawMembers
    const groupIds = currentMembers.filter(item => item.scope === 'group').map(item => item.chatId)
    const opaqueUsers = currentMembers
      .filter(item => !item.senderName || item.senderName === item.senderId || isOpaqueIdentifier(item.senderName))
      .map(item => ({ userId: item.senderId, chatId: item.chatId }))
    const [{ names: platformNames }, resolvedUserNames] = await Promise.all([
      groupIds.length > 0
        ? resolvePlatformGroupNames(id, groupIds, { includeListed: false })
        : Promise.resolve({ names: new Map<string, string>(), listed: [] }),
      opaqueUsers.length > 0
        ? resolvePlatformUserNames(id, opaqueUsers)
        : Promise.resolve(new Map<string, string>()),
    ])
    const members: ChatMemberView[] = currentMembers.map((item) => {
      const chatTitle = pickBestRoomTitle({
        overrideName: groupNames.get(item.chatId),
        platformName: item.scope === 'group' ? platformNames.get(item.chatId) : undefined,
        metaTitle: metaTitles.get(item.chatId),
        bufferTitle: item.chatTitle,
      }) || undefined
      const resolvedSenderName = (!item.senderName || item.senderName === item.senderId || isOpaqueIdentifier(item.senderName))
        ? (resolvedUserNames.get(item.senderId) ?? item.senderName)
        : item.senderName
      const boundAccount = resolveBoundAccount(config, item.senderId)
      return {
        ...item,
        senderName: resolvedSenderName,
        ...(chatTitle ? { chatTitle } : {}),
        ...(boundAccount ? { boundAccount } : {}),
      }
    })
    return { channelId: id, members }
  },

  async listKnownGroups(id: ChatChannelId): Promise<ChatGroupInfo[]> {
    if (!isChatChannelId(id) || isPrivateChatChannel(id) || chatPlatformOf(id) === 'ds-bot')
      return []
    const [config, metas, archivedIds] = await Promise.all([
      loadStoredConfig(id).catch(() => normalizeChatConfig(null)),
      listChatRoomMetas(id).catch(() => []),
      listArchivedChatIds(id).catch(() => []),
    ])
    const metaById = new Map(metas.map(meta => [meta.chatId, meta]))
    const overrideById = new Map(config.groups.map(group => [group.chatId, group]))
    const groupIds = new Set<string>([
      ...config.groups.map(group => group.chatId),
      ...metas.filter(meta => meta.scope === 'group').map(meta => meta.chatId),
      ...archivedIds.filter(chatId => metaById.get(chatId)?.scope !== 'direct'),
    ])
    const { names: platformNames, listed } = await resolvePlatformGroupNames(id, [...groupIds])
    for (const item of listed)
      groupIds.add(item.chatId)

    const result: ChatGroupInfo[] = []
    for (const chatId of groupIds) {
      const name = pickBestRoomTitle({
        overrideName: overrideById.get(chatId)?.name,
        platformName: platformNames.get(chatId),
        metaTitle: metaById.get(chatId)?.title,
      })
      if (name && !isOpaqueIdentifier(name) && !isSyntheticChatTitle(name))
        result.push({ chatId, name })
    }
    result.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.chatId.localeCompare(b.chatId))
    return result
  },

  async getObserverRules(query?: ChatObserverRulesQuery | ChatChannelId, legacyChatId?: string): Promise<ChatObserverRulesResult> {
    ensureBooted()
    const normalized: ChatObserverRulesQuery = typeof query === 'string'
      ? { channelId: query, ...(legacyChatId ? { chatId: legacyChatId } : {}), includeRuns: true, runLimit: 10 }
      : { includeRuns: true, runLimit: 10, ...query }

    const resolved = await resolveChatTarget({
      threadId: normalized.threadId,
      channelId: normalized.channelId,
      chatId: normalized.chatId,
    })

    if (resolved.channelId && isPrivateChatChannel(resolved.channelId))
      throw new TypeError('channel_unsupported')

    const runLimit = Math.max(1, Math.min(50, Math.trunc(normalized.runLimit ?? 10)))
    const includeRuns = normalized.includeRuns !== false
    const nowMs = Date.now()
    const ids: readonly ChatChannelId[] = resolved.channelId ? [resolved.channelId] : listCollaborativeChatChannelIds()
    const channels = await Promise.all(ids.map(id => buildChannelObserverSummary(id, {
      targetChatId: resolved.chatId,
      includeRuns,
      runLimit,
      nowMs,
    })))
    return {
      channels,
      ...(resolved.channelId ? { resolvedTarget: { channelId: resolved.channelId, ...(resolved.chatId ? { chatId: resolved.chatId } : {}) } } : {}),
    }
  },

  async updateObserverCriteria(input: UpdateChatObserverCriteriaInput): Promise<UpdateChatObserverCriteriaResult> {
    ensureBooted()
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new TypeError('invalid_observer_criteria')
    const allowedKeys = new Set([
      'threadId',
      'channelId',
      'chatId',
      'scope',
      'instructions',
      'focusTopics',
      'ignoreTopics',
      'triggerKeywords',
      'addFocusTopics',
      'removeFocusTopics',
      'replaceFocusTopics',
      'addIgnoreTopics',
      'removeIgnoreTopics',
      'replaceIgnoreTopics',
      'addTriggerKeywords',
      'removeTriggerKeywords',
      'replaceTriggerKeywords',
      'actor',
      'reason',
    ])
    if (Object.keys(input).some(key => !allowedKeys.has(key)))
      throw new TypeError('invalid_observer_criteria')
    if (input.threadId !== undefined && typeof input.threadId !== 'string')
      throw new TypeError('invalid_observer_criteria')
    if (input.channelId !== undefined && typeof input.channelId !== 'string')
      throw new TypeError('invalid_observer_criteria')
    if (input.chatId !== undefined && typeof input.chatId !== 'string')
      throw new TypeError('invalid_observer_criteria')
    if (input.scope !== undefined && input.scope !== 'channel' && input.scope !== 'group')
      throw new TypeError('invalid_observer_criteria')
    if (input.instructions !== undefined && typeof input.instructions !== 'string')
      throw new TypeError('invalid_observer_criteria')
    if (input.actor !== undefined && input.actor !== 'human' && input.actor !== 'orchestrator' && input.actor !== 'reception')
      throw new TypeError('invalid_observer_criteria')
    if (input.reason !== undefined && typeof input.reason !== 'string')
      throw new TypeError('invalid_observer_criteria')

    const replaceFocusTopics = validateOptionalStringArray(input.replaceFocusTopics ?? input.focusTopics)
    const addFocusTopics = validateOptionalStringArray(input.addFocusTopics)
    const removeFocusTopics = validateOptionalStringArray(input.removeFocusTopics)
    const replaceIgnoreTopics = validateOptionalStringArray(input.replaceIgnoreTopics ?? input.ignoreTopics)
    const addIgnoreTopics = validateOptionalStringArray(input.addIgnoreTopics)
    const removeIgnoreTopics = validateOptionalStringArray(input.removeIgnoreTopics)
    const replaceTriggerKeywords = validateOptionalStringArray(input.replaceTriggerKeywords ?? input.triggerKeywords)
    const addTriggerKeywords = validateOptionalStringArray(input.addTriggerKeywords)
    const removeTriggerKeywords = validateOptionalStringArray(input.removeTriggerKeywords)

    const hasMutation = input.instructions !== undefined
      || replaceFocusTopics !== undefined
      || addFocusTopics !== undefined
      || removeFocusTopics !== undefined
      || replaceIgnoreTopics !== undefined
      || addIgnoreTopics !== undefined
      || removeIgnoreTopics !== undefined
      || replaceTriggerKeywords !== undefined
      || addTriggerKeywords !== undefined
      || removeTriggerKeywords !== undefined
    if (!hasMutation)
      throw new TypeError('invalid_observer_criteria')

    const resolved = await resolveChatTarget({
      threadId: input.threadId,
      channelId: input.channelId,
      chatId: input.chatId,
      scope: input.scope,
    })
    if (!resolved.channelId || isPrivateChatChannel(resolved.channelId))
      throw new TypeError('channel_unsupported')
    if (resolved.channelId === 'ds-bot')
      throw new TypeError('channel_unsupported')

    const targetChannelId = resolved.channelId
    const targetChatId = resolved.chatId
    const notes: string[] = []
    let beforeSnapshot: Partial<ChatObserverCriteria> = {}
    let afterSnapshot: Partial<ChatObserverCriteria> = {}

    await serializeConfigWrite(targetChannelId, async () => {
      const key = await configStorageKey(targetChannelId)
      const current = await loadStoredConfig(targetChannelId, key)
      let updatedRaw: ChatChannelConfig

      if (targetChatId) {
        const nextGroups: ChatGroupOverride[] = current.groups.map(group => ({ ...group }))
        const idx = nextGroups.findIndex(group => group.chatId === targetChatId)
        const priorCriteria: Partial<ChatObserverCriteria> = idx >= 0
          ? { ...nextGroups[idx]!.observerCriteria }
          : {}
        beforeSnapshot = {
          ...(priorCriteria.instructions !== undefined ? { instructions: priorCriteria.instructions } : {}),
          ...(priorCriteria.focusTopics !== undefined ? { focusTopics: [...priorCriteria.focusTopics] } : {}),
          ...(priorCriteria.ignoreTopics !== undefined ? { ignoreTopics: [...priorCriteria.ignoreTopics] } : {}),
          ...(priorCriteria.triggerKeywords !== undefined ? { triggerKeywords: [...priorCriteria.triggerKeywords] } : {}),
        }

        const focusResult = (replaceFocusTopics !== undefined || addFocusTopics !== undefined || removeFocusTopics !== undefined)
          ? applyTopicPatch({
              existing: priorCriteria.focusTopics ?? [],
              add: addFocusTopics,
              remove: removeFocusTopics,
              replace: replaceFocusTopics,
              inherited: current.observer.criteria.focusTopics,
              label: '关注主题',
            })
          : null
        const ignoreResult = (replaceIgnoreTopics !== undefined || addIgnoreTopics !== undefined || removeIgnoreTopics !== undefined)
          ? applyTopicPatch({
              existing: priorCriteria.ignoreTopics ?? [],
              add: addIgnoreTopics,
              remove: removeIgnoreTopics,
              replace: replaceIgnoreTopics,
              inherited: current.observer.criteria.ignoreTopics,
              label: '忽略主题',
            })
          : null
        const keywordResult = (replaceTriggerKeywords !== undefined || addTriggerKeywords !== undefined || removeTriggerKeywords !== undefined)
          ? applyTopicPatch({
              existing: priorCriteria.triggerKeywords ?? [],
              add: addTriggerKeywords,
              remove: removeTriggerKeywords,
              replace: replaceTriggerKeywords,
              inherited: current.observer.criteria.triggerKeywords ?? [],
              label: '立即触发关键词',
            })
          : null

        if (focusResult)
          notes.push(...focusResult.notes)
        if (ignoreResult)
          notes.push(...ignoreResult.notes)
        if (keywordResult)
          notes.push(...keywordResult.notes)

        const mergedGroupCriteria: Partial<ChatObserverCriteria> = {
          ...priorCriteria,
          ...(input.instructions !== undefined ? { instructions: input.instructions } : {}),
          ...(focusResult ? { focusTopics: focusResult.next } : {}),
          ...(ignoreResult ? { ignoreTopics: ignoreResult.next } : {}),
          ...(keywordResult ? { triggerKeywords: keywordResult.next } : {}),
        }

        if (idx >= 0) {
          nextGroups[idx] = {
            ...nextGroups[idx]!,
            observerCriteria: mergedGroupCriteria,
          }
        }
        else {
          nextGroups.push({
            chatId: targetChatId,
            observerCriteria: mergedGroupCriteria,
          })
        }
        updatedRaw = normalizeChatConfig({
          ...current,
          groups: nextGroups,
          updatedAt: now(),
        })
        const savedGroup = updatedRaw.groups.find(group => group.chatId === targetChatId)
        afterSnapshot = savedGroup?.observerCriteria ? { ...savedGroup.observerCriteria } : {}
      }
      else {
        beforeSnapshot = {
          instructions: current.observer.criteria.instructions,
          focusTopics: [...current.observer.criteria.focusTopics],
          ignoreTopics: [...current.observer.criteria.ignoreTopics],
          ...(current.observer.criteria.triggerKeywords?.length ? { triggerKeywords: [...current.observer.criteria.triggerKeywords] } : {}),
        }
        const focusResult = (replaceFocusTopics !== undefined || addFocusTopics !== undefined || removeFocusTopics !== undefined)
          ? applyTopicPatch({
              existing: current.observer.criteria.focusTopics,
              add: addFocusTopics,
              remove: removeFocusTopics,
              replace: replaceFocusTopics,
              label: '关注主题',
            })
          : null
        const ignoreResult = (replaceIgnoreTopics !== undefined || addIgnoreTopics !== undefined || removeIgnoreTopics !== undefined)
          ? applyTopicPatch({
              existing: current.observer.criteria.ignoreTopics,
              add: addIgnoreTopics,
              remove: removeIgnoreTopics,
              replace: replaceIgnoreTopics,
              label: '忽略主题',
            })
          : null
        const keywordResult = (replaceTriggerKeywords !== undefined || addTriggerKeywords !== undefined || removeTriggerKeywords !== undefined)
          ? applyTopicPatch({
              existing: current.observer.criteria.triggerKeywords ?? [],
              add: addTriggerKeywords,
              remove: removeTriggerKeywords,
              replace: replaceTriggerKeywords,
              label: '立即触发关键词',
            })
          : null

        updatedRaw = normalizeChatConfig({
          ...current,
          observer: {
            ...current.observer,
            criteria: {
              instructions: input.instructions !== undefined ? input.instructions : current.observer.criteria.instructions,
              focusTopics: focusResult ? focusResult.next : current.observer.criteria.focusTopics,
              ignoreTopics: ignoreResult ? ignoreResult.next : current.observer.criteria.ignoreTopics,
              triggerKeywords: keywordResult ? keywordResult.next : (current.observer.criteria.triggerKeywords ?? []),
            },
          },
          updatedAt: now(),
        })
        afterSnapshot = {
          instructions: updatedRaw.observer.criteria.instructions,
          focusTopics: [...updatedRaw.observer.criteria.focusTopics],
          ignoreTopics: [...updatedRaw.observer.criteria.ignoreTopics],
          ...(updatedRaw.observer.criteria.triggerKeywords?.length ? { triggerKeywords: [...updatedRaw.observer.criteria.triggerKeywords] } : {}),
        }
      }

      await storage.setItem(key, updatedRaw)
      return updatedRaw
    })

    const change: ChatObserverCriteriaChangeRecord = {
      id: randomUUID(),
      channelId: targetChannelId,
      ...(targetChatId ? { chatId: targetChatId } : {}),
      scope: targetChatId ? 'group' : 'channel',
      actor: input.actor ?? 'human',
      reason: (input.reason?.trim() || (input.actor === 'orchestrator' || input.actor === 'reception' ? '代理自主调优旁听规则' : '人工更新旁听规则')).slice(0, 300),
      at: now(),
      before: beforeSnapshot,
      after: afterSnapshot,
    }
    await recordObserverCriteriaChange(targetChannelId, change)

    const summary = await buildChannelObserverSummary(targetChannelId, {
      targetChatId,
      includeRuns: false,
      runLimit: 10,
      nowMs: Date.now(),
    })
    return {
      ...summary,
      change,
      ...(notes.length > 0 ? { notes } : {}),
    }
  },

  async listRooms(query?: ChatRoomListQuery): Promise<ChatRoomListResult> {
    ensureBooted()
    if (query?.channelId !== undefined && (!isChatChannelId(query.channelId) || isPrivateChatChannel(query.channelId)))
      throw new TypeError('channel_unsupported')

    const nowMs = Date.now()
    const channelIds: readonly ChatChannelId[] = query?.channelId ? [query.channelId] : listCollaborativeChatChannelIds()
    const perChannel = await Promise.all(channelIds.map(id => buildChannelOverviewAndRooms(id, nowMs)))
    const channels = perChannel.map(item => item.overview)
    let rooms = perChannel.flatMap(item => item.rooms)

    const scopeFilter = query?.scope ?? 'group'
    if (scopeFilter !== 'all')
      rooms = rooms.filter(room => room.scope === scopeFilter)

    const needle = query?.query?.trim().toLowerCase()
    if (needle) {
      rooms = rooms.filter(room =>
        room.title.toLowerCase().includes(needle)
        || room.chatId.toLowerCase().includes(needle)
        || (room.lastMessagePreview?.toLowerCase().includes(needle) ?? false)
        || (room.lastSenderName?.toLowerCase().includes(needle) ?? false),
      )
    }

    rooms.sort((a, b) => {
      const aEval = a.live.phase === 'evaluating' ? 1 : 0
      const bEval = b.live.phase === 'evaluating' ? 1 : 0
      if (aEval !== bEval)
        return bEval - aEval
      const aTime = a.lastMessageAt ?? ''
      const bTime = b.lastMessageAt ?? ''
      if (aTime !== bTime)
        return bTime.localeCompare(aTime)
      return a.chatId.localeCompare(b.chatId)
    })

    return { channels, rooms }
  },

  async getRoomDetail(
    channelId: ChatChannelId,
    chatId: string,
    query?: ChatRoomDetailQuery,
  ): Promise<ChatRoomDetailResult> {
    ensureBooted()
    if (!isChatChannelId(channelId))
      throw new TypeError('channel_unsupported')
    const targetChatId = chatId.trim()
    if (!targetChatId)
      throw new TypeError('invalid_chat_id')

    const nowMs = Date.now()
    const runLimit = Math.max(1, Math.min(100, Math.trunc(query?.runLimit ?? 100)))
    const [
      { overview, config, rooms },
      archived,
      buffer,
      dismissedRanges,
      runs,
      changes,
      roomMeta,
      lastSpeakAtMs,
    ] = await Promise.all([
      buildChannelOverviewAndRooms(channelId, nowMs),
      readChatArchive(channelId, targetChatId),
      readPassiveBuffer(channelId, targetChatId),
      readDismissedRanges(channelId, targetChatId),
      readObserverRuns(channelId, targetChatId, runLimit),
      readObserverCriteriaChanges(channelId, targetChatId, 50),
      readChatRoomMeta(channelId, targetChatId),
      readLastSpeakAtMs(channelId, targetChatId),
    ])

    const policy = resolveGroupPolicy(config, targetChatId)
    const groupOverride = config.groups.find(group => group.chatId === targetChatId)
    const runtimeState = await getRuntimeStateSafe(channelId, config, nowMs)
    const existingRoom = rooms.find(item => item.chatId === targetChatId)
    const scope: ChatScope = existingRoom?.scope ?? roomMeta?.scope ?? (groupOverride ? 'group' : 'group')
    const listened = scope === 'group' ? isGroupListened(config, targetChatId) : true
    const fallbackPlatformNames = !existingRoom && scope === 'group'
      ? (await resolvePlatformGroupNames(channelId, [targetChatId], { includeListed: false })).names
      : new Map<string, string>()

    const room: ChatRoomSummary = existingRoom ?? {
      channelId,
      chatId: targetChatId,
      scope,
      title: pickBestRoomTitle({
        overrideName: groupOverride?.name,
        platformName: fallbackPlatformNames.get(targetChatId),
        metaTitle: roomMeta?.title,
      }) || targetChatId,
      configured: Boolean(groupOverride),
      listened,
      passiveGroupEnabled: scope === 'group' ? policy.passiveGroupEnabled : false,
      passiveTicketPolicy: policy.passiveTicketPolicy,
      ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
      archivedCount: archived.length,
      ...(roomMeta?.lastMessageAt ? { lastMessageAt: roomMeta.lastMessageAt } : {}),
      ...(roomMeta?.lastMessagePreview ? { lastMessagePreview: sanitizeChatText(roomMeta.lastMessagePreview) } : {}),
      ...(roomMeta?.lastSenderName ? { lastSenderName: roomMeta.lastSenderName } : {}),
      live: buildLiveState({
        channelEnabled: overview.enabled,
        scope,
        listened,
        policy,
        buffer,
        evaluating: runtimeState.evaluating[targetChatId],
        lastSpeakAtMs,
        lastRun: runs[0],
        nowMs,
      }),
    }

    const bufferedIds = new Set((buffer?.messages ?? []).map(item => item.messageId))
    const dismissedByIndex = mapDismissedIndices(archived, dismissedRanges)

    const notifyRuns = runs.filter(run => run.outcome === 'notify' && run.fromMessageId && run.toMessageId)
    const idToIndex = new Map<string, number>()
    archived.forEach((msg, index) => idToIndex.set(msg.messageId, index))
    const notifiedByIndex = new Map<number, ChatObserverRunRecord>()
    for (const run of notifyRuns) {
      const start = idToIndex.get(run.fromMessageId!)
      const end = idToIndex.get(run.toMessageId!)
      if (start !== undefined && end !== undefined && end >= start) {
        for (let i = start; i <= end; i++) {
          if (!notifiedByIndex.has(i))
            notifiedByIndex.set(i, run)
        }
      }
    }

    const opaqueMsgSenders = archived
      .filter(msg => !msg.isBot && (!msg.senderName || msg.senderName === msg.senderId || isOpaqueIdentifier(msg.senderName)))
      .map(msg => ({ userId: msg.senderId, chatId: targetChatId }))
    const resolvedMsgUserNames = opaqueMsgSenders.length > 0
      ? await resolvePlatformUserNames(channelId, opaqueMsgSenders)
      : new Map<string, string>()

    let dismissedCount = 0
    const allMessages: ChatRoomMessageItem[] = archived.map((msg, index) => {
      const dismissed = dismissedByIndex.get(index)
      const notifyRun = notifiedByIndex.get(index)
      const isDirect = Boolean(msg.mentionedBot || msg.scope === 'direct' || scope === 'direct')
      let status: ChatMessageStatus
      if (msg.isBot)
        status = 'bot'
      else if (bufferedIds.has(msg.messageId))
        status = 'buffered'
      else if (isDirect)
        status = 'direct'
      else if (notifyRun)
        status = 'notified'
      else if (msg.triggerId)
        status = 'followed'
      else if (dismissed)
        status = 'dismissed'
      else
        status = 'archived'

      if (status === 'dismissed')
        dismissedCount += 1

      const resolvedTriggerId = msg.triggerId ?? notifyRun?.triggerId
      const resolvedThreadId = msg.threadId ?? notifyRun?.threadId ?? (resolvedTriggerId ? resolvedTriggerId.split(':msg:')[0]?.split(':batch:')[0] : undefined)
      const rawSenderName = msg.senderName || msg.senderId
      const resolvedSenderName = !msg.isBot && (!msg.senderName || msg.senderName === msg.senderId || isOpaqueIdentifier(msg.senderName))
        ? (resolvedMsgUserNames.get(msg.senderId) ?? rawSenderName)
        : rawSenderName

      return {
        messageId: msg.messageId,
        senderId: msg.senderId,
        senderName: resolvedSenderName,
        isBot: Boolean(msg.isBot),
        text: msg.text,
        createdAt: msg.createdAt,
        status,
        ...(msg.kind ? { kind: msg.kind } : {}),
        ...(msg.imagePaths?.length ? { imagePaths: msg.imagePaths } : {}),
        ...(msg.attachments?.length ? { attachments: msg.attachments } : {}),
        ...(msg.replyToMessageId ? { replyToMessageId: msg.replyToMessageId } : {}),
        ...(msg.rootId ? { rootId: msg.rootId } : {}),
        ...(dismissed ? { dismissedReason: dismissed.reason } : {}),
        ...(notifyRun ? { runId: notifyRun.id, ...(notifyRun.title ? { runTitle: notifyRun.title } : {}) } : {}),
        ...(resolvedTriggerId ? { triggerId: resolvedTriggerId } : {}),
        ...(resolvedThreadId ? { threadId: resolvedThreadId } : {}),
      }
    })

    const includeDismissed = query?.includeDismissed !== false
    const statusFilter = query?.status ?? 'all'
    const needle = query?.query?.trim().toLowerCase()
    const messages = allMessages.filter((msg) => {
      if (!includeDismissed && msg.status === 'dismissed' && statusFilter !== 'dismissed')
        return false
      if (statusFilter !== 'all' && msg.status !== statusFilter)
        return false
      if (needle) {
        const hitText = msg.text.toLowerCase().includes(needle)
        const hitSender = msg.senderName.toLowerCase().includes(needle) || msg.senderId.toLowerCase().includes(needle)
        const hitAttachment = msg.attachments?.some(item => item.fileName?.toLowerCase().includes(needle)) ?? false
        const hitReason = (msg.dismissedReason?.toLowerCase().includes(needle) ?? false) || (msg.runTitle?.toLowerCase().includes(needle) ?? false)
        if (!hitText && !hitSender && !hitAttachment && !hitReason)
          return false
      }
      return true
    })

    const ownFocusTopics = [...(groupOverride?.observerCriteria?.focusTopics ?? [])]
    const ownIgnoreTopics = [...(groupOverride?.observerCriteria?.ignoreTopics ?? [])]
    const ownTriggerKeywords = [...(groupOverride?.observerCriteria?.triggerKeywords ?? [])]
    const ownFocusKeys = new Set(ownFocusTopics.map(item => item.toLowerCase()))
    const ownIgnoreKeys = new Set(ownIgnoreTopics.map(item => item.toLowerCase()))
    const ownKeywordKeys = new Set(ownTriggerKeywords.map(item => item.toLowerCase()))
    const inheritedFocusTopics = config.observer.criteria.focusTopics.filter(item => !ownFocusKeys.has(item.toLowerCase()) && !ownIgnoreKeys.has(item.toLowerCase()))
    const inheritedIgnoreTopics = config.observer.criteria.ignoreTopics.filter(item => !ownIgnoreKeys.has(item.toLowerCase()) && !ownFocusKeys.has(item.toLowerCase()))
    const inheritedTriggerKeywords = (config.observer.criteria.triggerKeywords ?? []).filter(item => !ownKeywordKeys.has(item.toLowerCase()))

    return {
      room,
      channel: overview,
      policy: {
        directEnabled: policy.directEnabled,
        passiveGroupEnabled: policy.passiveGroupEnabled,
        passiveIntervalSeconds: policy.passiveIntervalSeconds,
        passiveMessageCount: policy.passiveMessageCount,
        passiveTicketPolicy: policy.passiveTicketPolicy,
        ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
        observer: {
          enabled: policy.observer.enabled,
          quietSeconds: policy.observer.quietSeconds,
          forceMessageCount: policy.observer.forceMessageCount,
          forceWaitSeconds: policy.observer.forceWaitSeconds,
          cooldownSeconds: policy.observer.cooldownSeconds,
          hourlyBudget: policy.observer.hourlyBudget,
        },
      },
      rules: {
        channelCriteria: {
          instructions: config.observer.criteria.instructions,
          focusTopics: [...config.observer.criteria.focusTopics],
          ignoreTopics: [...config.observer.criteria.ignoreTopics],
          ...(config.observer.criteria.triggerKeywords?.length ? { triggerKeywords: [...config.observer.criteria.triggerKeywords] } : {}),
        },
        groupCriteria: groupOverride?.observerCriteria
          ? {
              ...(groupOverride.observerCriteria.instructions !== undefined ? { instructions: groupOverride.observerCriteria.instructions } : {}),
              ...(groupOverride.observerCriteria.focusTopics !== undefined ? { focusTopics: [...groupOverride.observerCriteria.focusTopics] } : {}),
              ...(groupOverride.observerCriteria.ignoreTopics !== undefined ? { ignoreTopics: [...groupOverride.observerCriteria.ignoreTopics] } : {}),
              ...(groupOverride.observerCriteria.triggerKeywords !== undefined ? { triggerKeywords: [...groupOverride.observerCriteria.triggerKeywords] } : {}),
            }
          : {},
        effectiveCriteria: policy.observer.criteria,
        inheritedFocusTopics,
        ownFocusTopics,
        inheritedIgnoreTopics,
        ownIgnoreTopics,
        inheritedTriggerKeywords,
        ownTriggerKeywords,
        changes,
      },
      totalMessages: allMessages.length,
      dismissedCount,
      messages,
      runs,
    }
  },

  async triggerRoomObserver(
    channelId: ChatChannelId,
    chatId: string,
    signal?: AbortSignal,
  ): Promise<ChatManualObserveResponse> {
    ensureBooted()
    if (!isChatChannelId(channelId) || isPrivateChatChannel(channelId))
      throw new TypeError('channel_unsupported')
    if (channelId === 'ds-bot')
      throw new TypeError('channel_unsupported')
    const instance = instances.get(channelId)
    if (!instance)
      throw new TypeError('channel_unsupported')
    return instance.triggerManualObserver(chatId, signal)
  },

  async getCredentialsSummary(id: ChatChannelId): Promise<ChatCredentialsSummary> {
    if (id === 'ds-bot') {
      const { appId, hasCredential } = await channel.meshBot()
      return { hasCredential, appId }
    }
    const creds = tryCredentials()
    if (!creds)
      return { hasCredential: false, appId: '' }
    const keys = credentialKeys(id)
    const [appIdRef, appSecretRef] = await Promise.all([
      creds.resolve(keys.appId),
      creds.resolve(keys.appSecret),
    ])
    const appId = appIdRef?.value?.trim() ?? ''
    const appSecret = appSecretRef?.value?.trim() ?? ''
    return {
      hasCredential: Boolean(appId && appSecret),
      appId,
    }
  },

  statusOf(id: ChatChannelId): ChatDriverStatus {
    ensureBooted()
    return instances.get(id)?.connectionStatus() ?? { status: 'disconnected' }
  },

  async saveConfig(id: ChatChannelId, patch: ChannelConfiguration): Promise<ChannelView> {
    ensureBooted()
    if (!isChatChannelId(id))
      throw new TypeError('channel_unsupported')
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      throw new TypeError('invalid_channel_config')

    const native = chatPlatformOf(id) === 'ds-bot'
    const allowedKeys = new Set(native
      ? ['enabled', 'createMeshBot', 'meshBotName', 'chatConfig']
      : ['host', 'enabled', 'appId', 'appSecret', 'chatConfig', 'commitName', 'commitEmail'])
    if (Object.keys(patch).some(key => !allowedKeys.has(key)))
      throw new TypeError('invalid_channel_config')
    if (patch.enabled !== undefined && typeof patch.enabled !== 'boolean')
      throw new TypeError('invalid_channel_config')
    if (patch.createMeshBot !== undefined && (patch.createMeshBot !== true || patch.enabled !== true || patch.chatConfig !== undefined))
      throw new TypeError('invalid_channel_config')
    if (patch.meshBotName !== undefined && !patch.createMeshBot)
      throw new TypeError('invalid_channel_config')
    const meshBotName = patch.meshBotName === undefined ? 'Mesh' : typeof patch.meshBotName === 'string' ? patch.meshBotName.trim() : ''
    if (!meshBotName || meshBotName.length > 40 || /[@`\r\n]/.test(meshBotName) || ['all', 'everyone', '所有人', '全体', 'user', 'you'].includes(meshBotName.toLowerCase()))
      throw new TypeError('invalid_mesh_bot_name')
    if (patch.host !== undefined && typeof patch.host !== 'string')
      throw new TypeError('invalid_channel_config')
    if (patch.appId !== undefined && typeof patch.appId !== 'string')
      throw new TypeError('invalid_channel_config')
    if (patch.appSecret !== undefined && typeof patch.appSecret !== 'string')
      throw new TypeError('invalid_channel_config')

    if (native && patch.enabled === false && patch.chatConfig === undefined)
      return chat.removeCredentials(id)
    const instance = ensureInstance(id)!
    const existingRow = await db.channel.findById(id)
    const platformKind = chatPlatformOf(id) ?? id
    const ownerMainAgentId = existingRow?.mainAgentId ?? DEFAULT_MAIN_AGENT_ID
    const storedCreds = await resolveStoredCredentials(id)
    const nextHost = native ? null : normalizeOptionalHost(id, patch.host, existingRow?.host ?? null)
    const hostChanged = (existingRow?.host ?? null) !== nextHost

    let probed: ChatBotProfile | undefined
    if (native && !storedCreds) {
      if (!patch.createMeshBot)
        throw new TypeError('channel_account_required')
      try {
        probed = await createMeshBot(meshBotName)
      }
      catch (error) {
        if (error instanceof ChannelError && error.code === 'bot_name_taken')
          throw new TypeError('bot_name_taken')
        if (error instanceof ChannelError && (error.code === 'not_logged_in' || error.code === 'not_found'))
          throw new TypeError('channel_account_required')
        throw new Error('channel_save_failed')
      }
    }
    const updatingCreds = patch.appId !== undefined || patch.appSecret !== undefined
    const nextAppId = probed?.botId ?? patch.appId?.trim() ?? storedCreds?.appId ?? ''
    const nextAppSecret = patch.appSecret?.trim() ?? storedCreds?.appSecret ?? ''
    const hasEffectiveCreds = Boolean(nextAppId && (native || nextAppSecret))
    if (updatingCreds && (!hasEffectiveCreds || nextAppId.length > 512 || nextAppSecret.length > 2048 || /[\r\n]/.test(`${nextAppId}${nextAppSecret}`)))
      throw new TypeError('invalid_channel_token')

    if (!native && (updatingCreds || (hostChanged && hasEffectiveCreds))) {
      try {
        probed = await instance.driver.probe(
          { appId: nextAppId, appSecret: nextAppSecret, ...(nextHost ? { domain: nextHost } : {}) },
          AbortSignal.timeout(15_000),
        )
      }
      catch (error) {
        const message = error instanceof Error ? error.message.toLowerCase() : ''
        if (message.includes('auth') || message.includes('401') || message.includes('secret') || message.includes('invalid') || message.includes('99991663'))
          throw new Error('channel_auth_failed')
        throw new Error('channel_verification_failed')
      }
    }

    const enabled = patch.enabled ?? (Boolean(probed) || Boolean(existingRow?.enabled))
    if (enabled && !hasEffectiveCreds)
      throw new TypeError('channel_account_required')

    const chatConfigPatch = patch.chatConfig
    if (chatConfigPatch !== undefined) {
      if (!chatConfigPatch || typeof chatConfigPatch !== 'object' || Array.isArray(chatConfigPatch))
        throw new TypeError('invalid_chat_config')
      mergeChatConfigPatch(await loadStoredConfig(id), chatConfigPatch)
    }

    const backup = updatingCreds && !native ? await storeCredentialPair(id, nextAppId, nextAppSecret) : undefined
    try {
      const existingAccount = await db.channelAccount.findById(`${id}:bot`)
      const providerId = probed?.botId ?? nextAppId
      const botAccount = probed
        ? { name: probed.botName, avatar: probed.botAvatar ?? null, providerId: probed.botId }
        : (!existingAccount && hasEffectiveCreds ? { name: instance.driver.name, avatar: null, providerId: nextAppId } : undefined)

      await db.channel.saveConfiguration(
        id,
        existingRow?.name ?? instance.driver.name,
        nextHost,
        enabled,
        { commitName: '', commitEmail: '', providerId, ...(native ? { meshBot: true as const } : {}) },
        botAccount,
        hostChanged,
        { kind: platformKind, mainAgentId: ownerMainAgentId },
      )
      if (native && !enabled)
        await instance.stop()

      if (chatConfigPatch !== undefined) {
        const recordedChanges: ChatObserverCriteriaChangeRecord[] = []
        await serializeConfigWrite(id, async () => {
          const key = await configStorageKey(id)
          const latestConfig = await loadStoredConfig(id, key)
          const mergedConfig = native
            ? sanitizeDsBotConfig(mergeChatConfigPatch(latestConfig, chatConfigPatch))
            : mergeChatConfigPatch(latestConfig, chatConfigPatch)
          await storage.setItem(key, mergedConfig)

          const changeTime = now()
          if (!criteriaEqual(latestConfig.observer.criteria, mergedConfig.observer.criteria)) {
            recordedChanges.push({
              id: randomUUID(),
              channelId: id,
              scope: 'channel',
              actor: 'human',
              reason: '通过渠道配置更新',
              at: changeTime,
              before: latestConfig.observer.criteria,
              after: mergedConfig.observer.criteria,
            })
          }
          const prevGroups = new Map(latestConfig.groups.map(group => [group.chatId, group]))
          const nextGroups = new Map(mergedConfig.groups.map(group => [group.chatId, group]))
          for (const chatIdKey of new Set([...prevGroups.keys(), ...nextGroups.keys()])) {
            const before = prevGroups.get(chatIdKey)?.observerCriteria
            const after = nextGroups.get(chatIdKey)?.observerCriteria
            if (!criteriaEqual(before, after)) {
              recordedChanges.push({
                id: randomUUID(),
                channelId: id,
                chatId: chatIdKey,
                scope: 'group',
                actor: 'human',
                reason: '通过渠道配置更新',
                at: changeTime,
                before: before ?? {},
                after: after ?? {},
              })
            }
          }
        })
        for (const change of recordedChanges)
          await recordObserverCriteriaChange(id, change)
      }
    }
    catch (error) {
      if (backup && !native)
        await restoreCredentialPair(id, backup).catch(() => undefined)
      if (error instanceof TypeError)
        throw error
      throw new Error('channel_save_failed')
    }

    if (!native || enabled)
      await instance.reconcile().catch(() => undefined)
    await accountLocks.get(id)
    return (await channel.list(id))[0]!
  },

  deleteMeshBot(botId: string): Promise<ChannelView> {
    return channel.serialize(async () => {
      ensureBooted()
      const mesh = await channel.meshBot()
      if (!mesh.dsBotAvailable)
        throw new ChannelError('mesh_bot_unavailable')
      if (!mesh.hasCredential || mesh.appId !== botId)
        throw new ChannelError('mesh_bot_changed')
      await deleteMeshBot(botId)
      await instances.get('ds-bot')!.stop()
      await accountLocks.get('ds-bot')
      await db.channel.removeMeshBinding()
      return (await channel.list('ds-bot'))[0]!
    })
  },

  async removeCredentials(id: ChatChannelId): Promise<ChannelView> {
    ensureBooted()
    if (!isChatChannelId(id))
      throw new TypeError('channel_unsupported')
    const instance = ensureInstance(id)!
    if (chatPlatformOf(id) === 'ds-bot') {
      await db.channel.removeCredentials(id)
      await instance.stop()
      await accountLocks.get(id)
      return (await channel.list(id))[0]!
    }
    await instance.stop()

    const creds = requireCredentials()
    const keys = credentialKeys(id)
    const [prevId, prevSecret] = await Promise.all([
      creds.resolve(keys.appId),
      creds.resolve(keys.appSecret),
    ])
    await creds.unset(keys.appId)
    await creds.unset(keys.appSecret)
    try {
      await db.channel.removeCredentials(id)
    }
    catch {
      await restoreCredentialPair(id, { previousAppId: prevId?.value, previousAppSecret: prevSecret?.value }).catch(() => undefined)
      throw new Error('channel_credentials_delete_failed')
    }
    if (chatPlatformOf(id) === 'wechat')
      await wechatDriver.stateStore.clearSessionData().catch(() => undefined)
    return (await channel.list(id))[0]!
  },

  async startAuth(id: ChatChannelId): Promise<ChannelAuthentication> {
    ensureBooted()
    const platform = chatPlatformOf(id)
    if (platform !== 'qq' && platform !== 'wechat')
      throw new TypeError('channel_unsupported')

    const existing = activeAuthByChannel.get(id)
    if (existing)
      cancelAuthSession(existing)

    pruneAuthSessions()
    const ctx = getServerContext<Context>(server)
    const session: ChatAuthSession = {
      view: {
        id: randomUUID(),
        channelId: id,
        status: 'pending',
        output: platform === 'wechat' ? '正在生成微信扫码登录二维码…' : 'Generating QQ Bot QR code...',
      },
      controller: new AbortController(),
    }

    const disposeEffect = ctx.effect(() => () => cancelAuthSession(session), 'supermesh:chat:auth')
    authById.set(session.view.id, session)
    activeAuthByChannel.set(id, session)

    let settleFirstEvent: (() => void) | null = null
    const firstEventReady = new Promise<void>((resolve) => {
      settleFirstEvent = resolve
    })

    const finishSession = (): void => {
      session.finishedAt ??= Date.now()
      if (activeAuthByChannel.get(id) === session)
        activeAuthByChannel.delete(id)
      disposeEffect()
      settleFirstEvent?.()
    }

    if (platform === 'wechat') {
      session.stopQr = startWechatQrBind(
        {
          onQr: ({ qrUrl, qrCodeDataUrl }) => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              qrUrl,
              qrCodeDataUrl,
              qrStatus: 'wait',
              output: '请使用微信扫描二维码登录。',
            }
            settleFirstEvent?.()
          },
          onScanned: () => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              qrStatus: 'scanned',
              output: '已扫码，请在手机微信中确认登录。',
            }
            settleFirstEvent?.()
          },
          onExpired: () => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              qrStatus: 'wait',
              output: '二维码已过期，正在刷新二维码…',
            }
          },
          onSuccess: (creds) => {
            if (session.controller.signal.aborted)
              return
            void (async () => {
              try {
                const accountId = creds.accountId.trim()
                const token = creds.token.trim()
                const host = normalizeOptionalHost('wechat', creds.baseUrl, null)
                await storeCredentialPair('wechat', accountId, token)
                await wechatDriver.stateStore.resetForRelogin().catch(() => undefined)
                const instance = instances.get('wechat')!
                const profile = await instance.driver.probe(
                  { appId: accountId, appSecret: token, ...(host ? { domain: host } : {}) },
                  AbortSignal.timeout(15_000),
                ).catch(() => ({
                  botId: accountId,
                  botName: '微信 ClawBot',
                  botAvatar: null,
                }))
                await db.channel.saveConfiguration(
                  'wechat',
                  '微信',
                  host,
                  true,
                  { commitName: '', commitEmail: '', providerId: profile.botId },
                  { name: profile.botName, avatar: profile.botAvatar ?? null, providerId: profile.botId },
                )
                await instance.reconcile().catch(() => undefined)
                session.view = {
                  ...session.view,
                  status: 'succeeded',
                  output: '微信已登录并连接。',
                  account: { login: profile.botName },
                }
              }
              catch (error) {
                const message = error instanceof Error ? error.message : 'qr_save_failed'
                session.view = {
                  ...session.view,
                  status: 'failed',
                  error: message,
                  output: `微信登录保存失败：${message}`,
                }
              }
              finally {
                finishSession()
              }
            })()
          },
          onFailure: (error) => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              status: 'failed',
              error: error.message || 'qr_bind_failed',
              output: error.message === 'qr_expired'
                ? '二维码多次过期，请重新生成二维码。'
                : (error.message || '微信扫码登录失败。'),
            }
            finishSession()
          },
        },
        { signal: session.controller.signal },
      )
    }
    else {
      session.stopQr = startQqQrBind(
        {
          onQr: ({ qrUrl, qrCodeDataUrl }) => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              qrUrl,
              qrCodeDataUrl,
              output: 'Scan the QR code with mobile QQ to bind the bot.',
            }
            settleFirstEvent?.()
          },
          onSuccess: (creds) => {
            if (session.controller.signal.aborted)
              return
            void (async () => {
              try {
                const appId = creds.appId.trim()
                const appSecret = creds.appSecret.trim()
                await storeCredentialPair('qq', appId, appSecret)
                const instance = instances.get('qq')!
                const profile = await instance.driver.probe({ appId, appSecret }, AbortSignal.timeout(15_000)).catch(() => ({
                  botId: appId,
                  botName: 'QQ Bot',
                  botAvatar: null,
                }))
                await db.channel.saveConfiguration(
                  'qq',
                  'QQ',
                  null,
                  true,
                  { commitName: '', commitEmail: '', providerId: profile.botId },
                  { name: profile.botName, avatar: profile.botAvatar ?? null, providerId: profile.botId },
                )
                await instance.reconcile().catch(() => undefined)
                session.view = {
                  ...session.view,
                  status: 'succeeded',
                  output: 'QQ Bot bound and connected.',
                  account: { login: profile.botName },
                }
              }
              catch (error) {
                const message = error instanceof Error ? error.message : 'qr_save_failed'
                session.view = {
                  ...session.view,
                  status: 'failed',
                  error: message,
                  output: `QQ Bot binding failed: ${message}`,
                }
              }
              finally {
                finishSession()
              }
            })()
          },
          onExpired: () => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              status: 'failed',
              error: 'qr_expired',
              output: 'QR code expired. Please generate a new QR code.',
            }
            finishSession()
          },
          onFailure: (error) => {
            if (session.controller.signal.aborted || session.view.status !== 'pending')
              return
            session.view = {
              ...session.view,
              status: 'failed',
              error: error.message || 'qr_bind_failed',
              output: error.message || 'QR code binding failed.',
            }
            finishSession()
          },
        },
        session.controller.signal,
      )
    }

    await Promise.race([
      firstEventReady,
      new Promise<void>(resolve => setTimeout(resolve, INITIAL_QR_WAIT_MS)),
    ])

    return snapshotAuth(session)
  },

  lookupAuth(id: ChatChannelId, authId: string): ChannelAuthentication | null {
    pruneAuthSessions()
    const session = authById.get(authId)
    return session?.view.channelId === id ? snapshotAuth(session) : null
  },

  async updateGroupPreset(
    channelId: ChatChannelId,
    chatId: string,
    targetPreset: ChatGroupScenarioPreset,
    options?: { actor?: 'human' | 'orchestrator' | 'reception', reason?: string, chatName?: string },
  ): Promise<ChatChannelConfig> {
    if (!isChatChannelId(channelId))
      throw new TypeError('channel_unsupported')
    const trimmedChatId = chatId.trim()
    if (!trimmedChatId)
      throw new TypeError('invalid_group_target')
    if (!['inherit', 'quiet', 'smart', 'active', 'custom'].includes(targetPreset))
      throw new TypeError('invalid_scenario_preset')

    const key = await configStorageKey(channelId)
    return serializeConfigWrite(channelId, async () => {
      const current = await loadStoredConfig(channelId, key)
      const existing = current.groups.find(item => item.chatId === trimmedChatId)
      const nextGroup: ChatGroupOverride = existing
        ? { ...existing }
        : { chatId: trimmedChatId, ...(options?.chatName?.trim() ? { name: options.chatName.trim() } : {}) }
      if (targetPreset === 'inherit') {
        delete nextGroup.scenarioPreset
        delete nextGroup.passiveGroupEnabled
        delete nextGroup.passiveIntervalSeconds
        delete nextGroup.passiveMessageCount
      }
      else {
        nextGroup.scenarioPreset = targetPreset
        if (targetPreset !== 'custom') {
          delete nextGroup.passiveGroupEnabled
          delete nextGroup.passiveIntervalSeconds
          delete nextGroup.passiveMessageCount
        }
      }
      const nextGroups = existing
        ? current.groups.map(item => item.chatId === trimmedChatId ? nextGroup : item)
        : [...current.groups, nextGroup]
      const updated = normalizeChatConfig({
        ...current,
        groups: nextGroups,
        updatedAt: now(),
      })
      await storage.setItem(key, updated)
      const label = CHAT_SCENARIO_PRESET_LABELS[targetPreset]
      await recordObserverCriteriaChange(channelId, {
        id: randomUUID(),
        channelId,
        chatId: trimmedChatId,
        scope: 'group',
        actor: options?.actor ?? 'reception',
        reason: (options?.reason?.trim() || `群聊场景预设已切换为「${label}」`).slice(0, 300),
        at: now(),
        before: {},
        after: {},
      }).catch(() => undefined)
      return updated
    })
  },

  async cancelAuth(id: ChatChannelId): Promise<void> {
    if (!isChatChannelId(id))
      throw new TypeError('channel_unsupported')
    const session = activeAuthByChannel.get(id)
    if (session)
      cancelAuthSession(session)
  },
})
