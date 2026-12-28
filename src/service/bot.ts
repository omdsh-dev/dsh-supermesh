import type { Context } from '@deepseek-ai/cordis'
import type { Selectable } from 'kysely'
import type { DeliveryResult } from '@/channel/_shared/types'
import type {
  BotChannelInstance,
  BotChannelStatus,
  BotCredentials,
  BotDriver,
} from '@/channel/bot/types'
import type { DB } from '@/database/types'
import type { ChannelConfiguration, ChannelDrop, ChannelView } from '@/service/channel.types'
import type { BotChannelId } from '@/types/bot'
import type {
  ChatChannelConfig,
  ChatGroupOverride,
  ChatKnownMember,
  ChatMessageStatus,
  ChatScope,
} from '@/types/chat'
import { getServerContext } from 'dsh-h3/utils'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import {
  botPlatformOf,
  checkBotUserAccess,
  createDsBotChannel,
  createMeshBot,
  deleteMeshBot,
  dsBotDriver,
  evaluateBotAccess,
  extractBotScopeAndId,
  getBotDriver,
  isBotChannelId,
  isDirectBotDelegation,
  isDsBotAvailable,
  isMeshBotSender,
  listBotCapabilities,
  listBotDrivers,
  listDsBots,
  listMeshRooms,
  meshRoomContext,
  meshRoomProject,
  meshWorkspaceDirectories,
  parseDsBotChatId,
  readDsBotDirectory,
  readDsBotGroupHistory,
  registerBotDriver,
  sanitizeDsBotConfig,
} from '@/channel/bot'
import {
  listArchivedChatIds,
  listChatRoomMetas,
  mapDismissedIndices,
  readChatArchive,
  readChatKnownMembers,
  readChatRoomMeta,
  readDismissedRanges,
} from '@/channel/chat/archive'
import {
  isGroupListened,
  normalizeChatConfig,
  resolveBoundAccount,
  resolveGroupPolicy,
} from '@/channel/chat/config'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { server } from '@/server'
import { administrator } from '@/service/administrator'
import { inbox } from '@/service/inbox'
import { mainAgent } from '@/service/main-agent'
import { storage } from '@/storage'
import { formatChannelName, isOpaqueIdentifier, isSyntheticChatTitle, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'
import { defineService } from '@/utils/service'
import { workspaceDirectory } from '@/utils/workspace'

interface MeshBotState {
  configured: boolean
  dsBotAvailable: boolean
  appId: string
  hasCredential: boolean
  botName?: string
}

const instances = new Map<BotChannelId, BotChannelInstance>()
const configLocks = new Map<BotChannelId, Promise<void>>()
const accountLocks = new Map<BotChannelId, Promise<void>>()
let roleWriteLock: Promise<unknown> = Promise.resolve()
let booted = false

function ensureBooted(): void {
  if (booted)
    return
  registerBotDriver(dsBotDriver)
  for (const driver of listBotDrivers()) {
    if (!instances.has(driver.id))
      instances.set(driver.id, buildBotInstance(driver))
  }
  booted = true
}

function ensureInstance(id: BotChannelId): BotChannelInstance | undefined {
  ensureBooted()
  const existing = instances.get(id)
  if (existing)
    return existing
  const driver = getBotDriver(id)
  if (!driver)
    return undefined
  const instance = buildBotInstance(id === driver.id ? driver : { ...driver, id })
  instances.set(id, instance)
  return instance
}

function serializeRoleWrite<T>(action: () => Promise<T>): Promise<T> {
  const next = roleWriteLock.then(action)
  roleWriteLock = next.then(() => undefined, () => undefined)
  return next
}

function serializeConfigWrite<T>(id: BotChannelId, fn: () => Promise<T>): Promise<T> {
  const prev = configLocks.get(id) ?? Promise.resolve()
  const task = prev.then(fn)
  const barrier = task.then(() => undefined, () => undefined)
  configLocks.set(id, barrier)
  return task.finally(() => {
    if (configLocks.get(id) === barrier)
      configLocks.delete(id)
  })
}

function serializeAccountSync(id: BotChannelId, fn: () => Promise<void>): Promise<void> {
  const prev = accountLocks.get(id) ?? Promise.resolve()
  const task = prev.then(fn, fn)
  const barrier = task.then(() => undefined, () => undefined)
  accountLocks.set(id, barrier)
  return task.finally(() => {
    if (accountLocks.get(id) === barrier)
      accountLocks.delete(id)
  })
}

function readConfigurationMetadata(raw: string | undefined): { commitName: string, commitEmail: string, providerId: string, meshBot: boolean } {
  if (!raw)
    return { commitName: '', commitEmail: '', providerId: '', meshBot: false }
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== 'object' || !('commitName' in value) || !('commitEmail' in value)
    || typeof value.commitName !== 'string' || typeof value.commitEmail !== 'string'
    || ('providerId' in value && value.providerId !== undefined && typeof value.providerId !== 'string')) {
    throw new Error('invalid_channel_metadata')
  }
  return {
    commitName: value.commitName,
    commitEmail: value.commitEmail,
    providerId: 'providerId' in value && typeof value.providerId === 'string' ? value.providerId : '',
    meshBot: 'meshBot' in value && value.meshBot === true,
  }
}

async function resolveMeshBot(): Promise<MeshBotState> {
  const stored = await db.sourceState.find('ds-bot', 'configuration')
  const metadata = readConfigurationMetadata(stored?.value)
  const providerId = metadata.meshBot ? metadata.providerId : ''
  const dsBotAvailable = isDsBotAvailable()
  const current = providerId && dsBotAvailable ? listDsBots().find(item => item.botId === providerId) : undefined
  const appId = dsBotAvailable ? current?.botId ?? '' : providerId
  return {
    configured: Boolean(providerId),
    dsBotAvailable,
    appId,
    hasCredential: Boolean(appId),
    botName: current?.botName,
  }
}

async function configStorageKey(id: BotChannelId): Promise<string> {
  const { appId } = await resolveMeshBot()
  return `chat-config:${id}:${encodeURIComponent(appId)}.json`
}

async function loadStoredConfig(id: BotChannelId, key?: string): Promise<ChatChannelConfig> {
  const value: unknown = await storage.getItem(key ?? await configStorageKey(id))
  return sanitizeDsBotConfig(normalizeChatConfig(value))
}

function mergeConfigPatch(
  currentConfig: ChatChannelConfig,
  chatPatch: NonNullable<ChannelConfiguration['chatConfig']>,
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

async function resolveStoredCredentials(): Promise<BotCredentials | null> {
  const { appId } = await resolveMeshBot()
  return appId ? { appId, appSecret: '' } : null
}

async function isChannelEnabled(id: BotChannelId): Promise<boolean> {
  const [row, mesh] = await Promise.all([db.channel.findById(id), resolveMeshBot()])
  return Boolean(row?.enabled) && mesh.hasCredential
}

async function syncBotAccountStatus(id: BotChannelId, status: BotChannelStatus): Promise<void> {
  await serializeAccountSync(id, async () => {
    const existing = await db.channelAccount.findById(`${id}:bot`)
    if (!existing)
      return
    const nextStatus = status.status === 'connected' ? 'online' : 'offline'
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
  })
}

function buildBotInstance(driver: BotDriver): BotChannelInstance {
  return createDsBotChannel(driver, {
    loadCredentials: () => resolveStoredCredentials(),
    loadConfig: () => loadStoredConfig(driver.id),
    isEnabled: () => isChannelEnabled(driver.id),
    resolveMainAgentId: () => mainAgent.resolveChannelOwner(driver.id),
    onStatusChange: (status) => {
      void syncBotAccountStatus(driver.id, status)
    },
    wakeInbox: async () => {
      await inbox.deliverAnswers().catch(() => undefined)
      await inbox.deliver().catch(() => undefined)
    },
  })
}

function validateMeshBotName(raw: unknown): string {
  const meshBotName = raw === undefined ? 'Mesh' : typeof raw === 'string' ? raw.trim() : ''
  if (!meshBotName || meshBotName.length > 40 || /[@`\r\n]/.test(meshBotName)
    || ['all', 'everyone', '所有人', '全体', 'user', 'you'].includes(meshBotName.toLowerCase())) {
    throw new TypeError('invalid_mesh_bot_name')
  }
  return meshBotName
}

function listWorkspaceDirectories(): string[] {
  try {
    const registry = getServerContext<Context>(server).workspaceRegistry
    return registry.list()
      .map(item => workspaceDirectory(registry, item))
      .filter((dir): dir is string => dir !== undefined)
  }
  catch {
    return []
  }
}

async function latestDropOf(id: BotChannelId): Promise<ChannelDrop | null> {
  const rejected = await db.triggerDisposition.latestRejected(id)
  if (!rejected)
    return null
  let senderId: string | undefined
  const meta = await db.sourceState.find(id, `trigger_meta:${rejected.triggerId}`)
  if (meta) {
    try {
      const parsed: unknown = JSON.parse(meta.value)
      if (parsed && typeof parsed === 'object' && 'senderId' in parsed && typeof parsed.senderId === 'string' && parsed.senderId.trim())
        senderId = parsed.senderId.trim()
    }
    catch {}
  }
  return {
    reason: rejected.outcome,
    actor: rejected.actorName?.trim() || 'unknown',
    ...(senderId ? { senderId } : {}),
    at: rejected.at,
  }
}

function pickBestRoomTitle(candidates: {
  overrideName?: string
  platformName?: string
  metaTitle?: string
  threadTitle?: string
}): string {
  const values = [
    candidates.overrideName,
    candidates.platformName,
    candidates.metaTitle,
    candidates.threadTitle,
  ]
  for (const value of values) {
    const clean = value ? sanitizeChatTitle(value) : ''
    if (clean && !isOpaqueIdentifier(clean) && !isSyntheticChatTitle(clean))
      return clean
  }
  for (const value of values) {
    const clean = value ? sanitizeChatTitle(value) : ''
    if (clean)
      return clean
  }
  return ''
}

async function buildChannelViewInternal(
  id: BotChannelId,
  row?: Selectable<DB['channel']>,
  members?: ChannelView['accounts'],
): Promise<ChannelView> {
  ensureBooted()
  const resolvedRow = row ?? await db.channel.findById(id)
  const resolvedMembers = members ?? (await db.channelAccount.findByChannel(id))
    .map(({ id: accountId, channelId, role, name, avatar, status, createdAt }) => ({ id: accountId, channelId, role, name, avatar, status, createdAt }))

  const platform = botPlatformOf(id) ?? 'ds-bot'
  const [mesh, chatConfig, lastDrop] = await Promise.all([
    resolveMeshBot(),
    loadStoredConfig(id).catch(() => sanitizeDsBotConfig(normalizeChatConfig(null))),
    latestDropOf(id),
  ])
  const driverStatus = instances.get(id)?.connectionStatus() ?? { status: 'disconnected' as const }
  const driver = getBotDriver(id)
  const enabled = Boolean(resolvedRow?.enabled) && mesh.hasCredential
  const configured = mesh.configured
  const isOnline = driverStatus.status === 'connected'
  const accounts = resolvedMembers
    .filter(member => mesh.hasCredential && member.role === 'bot')
    .map(member => ({ ...member, name: mesh.botName ?? member.name }))
  const meshRoomList = mesh.dsBotAvailable && mesh.appId ? listMeshRooms(mesh.appId) : undefined
  const workspaceDirectories = meshRoomList?.length ? listWorkspaceDirectories() : []
  const meshRooms = meshRoomList
    ? (await Promise.all(meshRoomList.map(async room => meshRoomProject(
        room.chatId,
        resolveGroupPolicy(chatConfig, room.chatId).defaultProjectId,
        workspaceDirectories,
      )))).flatMap(room => room ? [room] : [])
    : undefined

  return {
    id,
    kind: platform,
    category: 'bot',
    mainAgentId: resolvedRow?.mainAgentId ?? DEFAULT_MAIN_AGENT_ID,
    name: resolvedRow?.name ?? driver?.name ?? 'DS Bot',
    host: resolvedRow?.host ?? null,
    enabled,
    createdAt: resolvedRow?.createdAt ?? '',
    accounts,
    configured,
    supported: true,
    hasCredential: mesh.hasCredential,
    status: !configured || !mesh.hasCredential ? 'unconfigured' : !enabled ? 'disabled' : isOnline ? 'online' : 'offline',
    commitName: '',
    commitEmail: '',
    commitEmailSuggestion: '',
    providerId: mesh.appId,
    lastDrop: lastDrop && lastDrop.senderId !== `ds-bot:${mesh.appId}:user` && !lastDrop.senderId?.startsWith(`ds-bot:${mesh.appId}:bot:`) ? null : lastDrop,
    capabilities: driver ? listBotCapabilities(driver) : [],
    authMethods: ['native'],
    supportsMultiInstance: false,
    appId: mesh.appId,
    dsBotAvailable: mesh.dsBotAvailable,
    ...(meshRooms ? { meshRooms } : {}),
    chatConfig,
    connectionStatus: !enabled ? 'disconnected' : driverStatus.status,
    connectionError: !enabled ? null : driverStatus.lastError ?? null,
  }
}

async function buildRoomsOverviewInternal(id: BotChannelId) {
  ensureBooted()
  const driver = instances.get(id)?.driver ?? getBotDriver(id)
  const [row, config, metas, archivedIds, threads, mesh] = await Promise.all([
    db.channel.findById(id),
    loadStoredConfig(id),
    listChatRoomMetas(id),
    listArchivedChatIds(id),
    db.thread.listByChannel(id),
    resolveMeshBot(),
  ])
  const channelEnabled = Boolean(row?.enabled) && mesh.hasCredential
  const connectionStatus = instances.get(id)?.connectionStatus().status ?? 'disconnected'

  const overview = {
    channelId: id,
    name: row?.name ?? driver?.name ?? formatChannelName(id),
    enabled: channelEnabled,
    connectionStatus,
    observerEnabled: false,
    budget: { used: 0, limit: 0, remaining: null as number | null, windowResetAt: null as string | null },
    criteria: { instructions: '', focusTopics: [] as string[], ignoreTopics: [] as string[] },
  }

  const groupMap = new Map<string, ChatGroupOverride>()
  for (const group of config.groups)
    groupMap.set(group.chatId, group)

  const metaMap = new Map<string, typeof metas[number]>()
  for (const meta of metas)
    metaMap.set(meta.chatId, meta)

  const liveRoomNames = new Map<string, string>()
  if (mesh.dsBotAvailable && mesh.appId) {
    for (const room of listMeshRooms(mesh.appId))
      liveRoomNames.set(room.chatId, room.name)
  }

  const threadMetaByChat = new Map<string, { scope: ChatScope, title?: string, updatedAt?: string }>()
  for (const thread of threads) {
    if (thread.kind !== 'chat')
      continue
    const { scope, chatId } = extractBotScopeAndId(id, thread.refId)
    if (!chatId)
      continue
    const prev = threadMetaByChat.get(chatId)
    if (!prev || thread.updatedAt > (prev.updatedAt ?? '')) {
      threadMetaByChat.set(chatId, {
        scope,
        ...(thread.title ? { title: thread.title } : {}),
        updatedAt: thread.updatedAt,
      })
    }
  }

  const allChatIds = new Set<string>([
    ...groupMap.keys(),
    ...metaMap.keys(),
    ...archivedIds,
    ...threadMetaByChat.keys(),
    ...liveRoomNames.keys(),
  ])

  const rooms = await Promise.all([...allChatIds].map(async (chatId) => {
    const override = groupMap.get(chatId)
    const meta = metaMap.get(chatId)
    const threadInfo = threadMetaByChat.get(chatId)
    const archived = await readChatArchive(id, chatId)
    const lastArchived = archived.at(-1)
    const parsed = parseDsBotChatId(chatId)
    const scope: ChatScope = override
      ? 'group'
      : parsed?.scope ?? meta?.scope ?? threadInfo?.scope ?? lastArchived?.scope ?? 'group'
    const policy = resolveGroupPolicy(config, chatId)
    const listened = scope === 'group' ? isGroupListened(config, chatId) : true
    const title = pickBestRoomTitle({
      overrideName: override?.name,
      platformName: scope === 'group' ? liveRoomNames.get(chatId) : undefined,
      metaTitle: meta?.title,
      threadTitle: threadInfo?.title,
    }) || chatId
    const lastMessageAt = meta?.lastMessageAt || lastArchived?.createdAt || threadInfo?.updatedAt
    const rawPreview = meta?.lastMessagePreview || lastArchived?.text || ''
    const lastMessagePreview = sanitizeChatText(rawPreview).replace(/\s+/g, ' ').trim().slice(0, 140) || undefined
    const lastSenderName = meta?.lastSenderName || lastArchived?.senderName

    return {
      channelId: id,
      chatId,
      scope,
      title,
      configured: Boolean(override),
      listened,
      passiveGroupEnabled: false,
      passiveTicketPolicy: policy.passiveTicketPolicy,
      ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
      archivedCount: archived.length,
      ...(lastMessageAt ? { lastMessageAt } : {}),
      ...(lastMessagePreview ? { lastMessagePreview } : {}),
      ...(lastSenderName ? { lastSenderName } : {}),
      live: {
        phase: (!channelEnabled || !listened ? 'disabled' : 'idle') as 'disabled' | 'idle',
        bufferedCount: 0,
        readinessReason: 'empty' as const,
        nextEvaluateAt: null,
        cooldownUntil: null,
      },
    }
  }))

  rooms.sort((a, b) => {
    const aTime = a.lastMessageAt ?? ''
    const bTime = b.lastMessageAt ?? ''
    if (aTime !== bTime)
      return bTime.localeCompare(aTime)
    return a.chatId.localeCompare(b.chatId)
  })

  return { overview, config, rooms, liveRoomNames }
}

export const bot = defineService({
  async start(signal?: AbortSignal): Promise<void> {
    ensureBooted()
    for (const instance of instances.values())
      await instance.start(signal).catch(() => undefined)
  },

  async stop(): Promise<void> {
    for (const instance of instances.values())
      await instance.stop().catch(() => undefined)
  },

  async reconcile(id: BotChannelId = 'ds-bot', signal?: AbortSignal): Promise<void> {
    ensureBooted()
    if (!isBotChannelId(id))
      throw new TypeError('channel_unsupported')
    await ensureInstance(id)?.reconcile(signal)
  },

  async flushAll(signal?: AbortSignal): Promise<({ channelId: BotChannelId, id: string } & DeliveryResult)[]> {
    ensureBooted()
    const results: ({ channelId: BotChannelId, id: string } & DeliveryResult)[] = []
    for (const instance of instances.values()) {
      signal?.throwIfAborted()
      const flushed = await instance.flush(signal)
      for (const item of flushed)
        results.push({ channelId: instance.id, ...item })
    }
    return results
  },

  getChannel(id: BotChannelId = 'ds-bot'): BotChannelInstance | undefined {
    return isBotChannelId(id) ? ensureInstance(id) : undefined
  },

  statusOf(id: BotChannelId = 'ds-bot'): BotChannelStatus {
    ensureBooted()
    return instances.get(id)?.connectionStatus() ?? { status: 'disconnected' }
  },

  meshBot(): Promise<MeshBotState> {
    return resolveMeshBot()
  },

  isAvailable(): boolean {
    return isDsBotAvailable()
  },

  listBots(): { botId: string, botName: string }[] {
    return listDsBots()
  },

  listRooms(botId: string): { chatId: string, name: string }[] {
    return listMeshRooms(botId)
  },

  readDirectory(botId: string) {
    return readDsBotDirectory(botId)
  },

  workspaceDirectories(): Set<string> {
    return meshWorkspaceDirectories()
  },

  async createRole(name = 'Mesh'): Promise<{ botId: string, botName: string }> {
    return createMeshBot(validateMeshBotName(name))
  },

  deleteRole(botId: string): Promise<ChannelView> {
    return serializeRoleWrite(async () => {
      ensureBooted()
      const mesh = await resolveMeshBot()
      if (!mesh.dsBotAvailable)
        throw new ChannelError('mesh_bot_unavailable')
      if (!mesh.hasCredential || mesh.appId !== botId)
        throw new ChannelError('mesh_bot_changed')
      await deleteMeshBot(botId)
      await instances.get('ds-bot')?.stop()
      await accountLocks.get('ds-bot')
      await db.channel.removeMeshBinding()
      return buildChannelViewInternal('ds-bot')
    })
  },

  isMeshBotSender(channelId: string | undefined, userId: string): boolean {
    return isMeshBotSender(channelId, userId)
  },

  async administratorsFor(channelId: BotChannelId, senderId?: string): Promise<string[]> {
    const identities = await administrator.identities(channelId)
    if (senderId) {
      if (isMeshBotSender(channelId, senderId))
        return []
      const { appId } = await resolveMeshBot()
      if (appId && senderId === `ds-bot:${appId}:user`)
        return [...identities, senderId]
    }
    return identities
  },

  checkAccess(
    config: ChatChannelConfig,
    userId: string,
    administrators: readonly string[] = [],
    channelId: BotChannelId = 'ds-bot',
  ) {
    return checkBotUserAccess(config, userId, administrators, channelId)
  },

  evaluateAccess(
    config: ChatChannelConfig,
    input: {
      channelId?: BotChannelId
      userId: string
      scope: ChatScope
      chatId?: string
      administrators?: readonly string[]
    },
  ) {
    return evaluateBotAccess(config, input)
  },

  async getCredentialsSummary(): Promise<{ hasCredential: boolean, appId: string }> {
    const { appId, hasCredential } = await resolveMeshBot()
    return { hasCredential, appId }
  },

  loadConfig(id: BotChannelId = 'ds-bot'): Promise<ChatChannelConfig> {
    return loadStoredConfig(id)
  },

  async saveConfig(id: BotChannelId, patch: ChannelConfiguration): Promise<ChannelView> {
    ensureBooted()
    if (!isBotChannelId(id))
      throw new TypeError('channel_unsupported')
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      throw new TypeError('invalid_channel_config')

    const allowedKeys = new Set(['enabled', 'createMeshBot', 'meshBotName', 'chatConfig'])
    if (Object.keys(patch).some(key => !allowedKeys.has(key)))
      throw new TypeError('invalid_channel_config')
    if (patch.enabled !== undefined && typeof patch.enabled !== 'boolean')
      throw new TypeError('invalid_channel_config')
    if (patch.createMeshBot !== undefined && (patch.createMeshBot !== true || patch.enabled !== true || patch.chatConfig !== undefined))
      throw new TypeError('invalid_channel_config')
    if (patch.meshBotName !== undefined && !patch.createMeshBot)
      throw new TypeError('invalid_channel_config')
    const meshBotName = validateMeshBotName(patch.meshBotName)

    if (patch.enabled === false && patch.chatConfig === undefined)
      return bot.removeCredentials(id)

    const instance = ensureInstance(id)!
    const existingRow = await db.channel.findById(id)
    const platformKind = botPlatformOf(id) ?? id
    const ownerMainAgentId = existingRow?.mainAgentId ?? DEFAULT_MAIN_AGENT_ID
    const storedCreds = await resolveStoredCredentials()

    let probed: { botId: string, botName: string } | undefined
    if (!storedCreds) {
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

    const nextAppId = probed?.botId ?? storedCreds?.appId ?? ''
    const hasEffectiveCreds = Boolean(nextAppId)
    const enabled = patch.enabled ?? (Boolean(probed) || Boolean(existingRow?.enabled))
    if (enabled && !hasEffectiveCreds)
      throw new TypeError('channel_account_required')

    const chatConfigPatch = patch.chatConfig
    if (chatConfigPatch !== undefined) {
      if (!chatConfigPatch || typeof chatConfigPatch !== 'object' || Array.isArray(chatConfigPatch))
        throw new TypeError('invalid_chat_config')
      mergeConfigPatch(await loadStoredConfig(id), chatConfigPatch)
    }

    try {
      const existingAccount = await db.channelAccount.findById(`${id}:bot`)
      const providerId = probed?.botId ?? nextAppId
      const botAccount = probed
        ? { name: probed.botName, avatar: null, providerId: probed.botId }
        : (!existingAccount && hasEffectiveCreds ? { name: instance.driver.name, avatar: null, providerId: nextAppId } : undefined)

      await db.channel.saveConfiguration(
        id,
        existingRow?.name ?? instance.driver.name,
        null,
        enabled,
        { commitName: '', commitEmail: '', providerId, meshBot: true as const },
        botAccount,
        false,
        { kind: platformKind, mainAgentId: ownerMainAgentId },
      )
      if (!enabled)
        await instance.stop()

      if (chatConfigPatch !== undefined) {
        await serializeConfigWrite(id, async () => {
          const key = await configStorageKey(id)
          const latestConfig = await loadStoredConfig(id, key)
          const mergedConfig = sanitizeDsBotConfig(mergeConfigPatch(latestConfig, chatConfigPatch))
          await storage.setItem(key, mergedConfig)
        })
      }
    }
    catch (error) {
      if (error instanceof TypeError)
        throw error
      throw new Error('channel_save_failed')
    }

    if (enabled)
      await instance.reconcile().catch(() => undefined)
    await accountLocks.get(id)
    return buildChannelViewInternal(id)
  },

  async removeCredentials(id: BotChannelId = 'ds-bot'): Promise<ChannelView> {
    ensureBooted()
    if (!isBotChannelId(id))
      throw new TypeError('channel_unsupported')
    const instance = ensureInstance(id)!
    await db.channel.removeCredentials(id)
    await instance.stop()
    await accountLocks.get(id)
    return buildChannelViewInternal(id)
  },

  buildChannelView(
    id: BotChannelId,
    row?: Selectable<DB['channel']>,
    members?: ChannelView['accounts'],
  ): Promise<ChannelView> {
    return buildChannelViewInternal(id, row, members)
  },

  async listMembers(id: BotChannelId = 'ds-bot'): Promise<{ channelId: BotChannelId, members: (ChatKnownMember & { boundAccount?: string })[] }> {
    ensureBooted()
    if (!isBotChannelId(id))
      throw new TypeError('channel_unsupported')
    const [config, rawMembers, metas, mesh] = await Promise.all([
      loadStoredConfig(id),
      readChatKnownMembers(id),
      listChatRoomMetas(id),
      resolveMeshBot(),
    ])
    const groupNames = new Map<string, string>()
    for (const group of config.groups) {
      if (group.name?.trim())
        groupNames.set(group.chatId, group.name.trim())
    }
    const liveRoomNames = new Map<string, string>()
    if (mesh.dsBotAvailable && mesh.appId) {
      for (const room of listMeshRooms(mesh.appId))
        liveRoomNames.set(room.chatId, room.name)
    }
    const metaTitles = new Map<string, string>()
    for (const meta of metas) {
      if (meta.title?.trim())
        metaTitles.set(meta.chatId, meta.title.trim())
    }
    const currentMembers = rawMembers.filter(item =>
      item.senderId === `ds-bot:${mesh.appId}:user` || item.senderId.startsWith(`ds-bot:${mesh.appId}:bot:`),
    )
    const members = currentMembers.map((item) => {
      const chatTitle = pickBestRoomTitle({
        overrideName: groupNames.get(item.chatId),
        platformName: item.scope === 'group' ? liveRoomNames.get(item.chatId) : undefined,
        metaTitle: metaTitles.get(item.chatId),
        threadTitle: item.chatTitle,
      }) || undefined
      const boundAccount = resolveBoundAccount(config, item.senderId)
      return {
        ...item,
        ...(chatTitle ? { chatTitle } : {}),
        ...(boundAccount ? { boundAccount } : {}),
      }
    })
    return { channelId: id, members }
  },

  async listRoomsOverview(
    id: BotChannelId = 'ds-bot',
    query?: { scope?: ChatScope | 'all', query?: string },
  ) {
    if (!isBotChannelId(id))
      throw new TypeError('channel_unsupported')
    const { overview, rooms } = await buildRoomsOverviewInternal(id)
    const scopeFilter = query?.scope ?? 'all'
    const needle = query?.query?.trim().toLowerCase()
    const filtered = rooms.filter((room) => {
      if (scopeFilter !== 'all' && room.scope !== scopeFilter)
        return false
      if (needle) {
        const hitTitle = room.title.toLowerCase().includes(needle)
        const hitId = room.chatId.toLowerCase().includes(needle)
        const hitPreview = room.lastMessagePreview?.toLowerCase().includes(needle) ?? false
        if (!hitTitle && !hitId && !hitPreview)
          return false
      }
      return true
    })
    return { channels: [overview], rooms: filtered }
  },

  async getRoomDetail(
    id: BotChannelId,
    chatId: string,
    query?: { query?: string, status?: 'all' | ChatMessageStatus, includeDismissed?: boolean, runLimit?: number },
  ) {
    ensureBooted()
    if (!isBotChannelId(id))
      throw new TypeError('channel_unsupported')
    const targetChatId = chatId.trim()
    if (!targetChatId)
      throw new TypeError('invalid_chat_id')

    const [{ overview, config, rooms, liveRoomNames }, archived, dismissedRanges, roomMeta] = await Promise.all([
      buildRoomsOverviewInternal(id),
      readChatArchive(id, targetChatId),
      readDismissedRanges(id, targetChatId),
      readChatRoomMeta(id, targetChatId),
    ])

    const policy = resolveGroupPolicy(config, targetChatId)
    const groupOverride = config.groups.find(group => group.chatId === targetChatId)
    const existingRoom = rooms.find(item => item.chatId === targetChatId)
    const parsed = parseDsBotChatId(targetChatId)
    const scope: ChatScope = existingRoom?.scope ?? parsed?.scope ?? roomMeta?.scope ?? 'group'
    const listened = scope === 'group' ? isGroupListened(config, targetChatId) : true

    const room = existingRoom ?? {
      channelId: id,
      chatId: targetChatId,
      scope,
      title: pickBestRoomTitle({
        overrideName: groupOverride?.name,
        platformName: scope === 'group' ? liveRoomNames.get(targetChatId) : undefined,
        metaTitle: roomMeta?.title,
      }) || targetChatId,
      configured: Boolean(groupOverride),
      listened,
      passiveGroupEnabled: false,
      passiveTicketPolicy: policy.passiveTicketPolicy,
      ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
      archivedCount: archived.length,
      ...(roomMeta?.lastMessageAt ? { lastMessageAt: roomMeta.lastMessageAt } : {}),
      ...(roomMeta?.lastMessagePreview ? { lastMessagePreview: sanitizeChatText(roomMeta.lastMessagePreview) } : {}),
      ...(roomMeta?.lastSenderName ? { lastSenderName: roomMeta.lastSenderName } : {}),
      live: {
        phase: (!overview.enabled || !listened ? 'disabled' : 'idle') as 'disabled' | 'idle',
        bufferedCount: 0,
        readinessReason: 'empty' as const,
        nextEvaluateAt: null,
        cooldownUntil: null,
      },
    }

    const dismissedByIndex = mapDismissedIndices(archived, dismissedRanges)
    let dismissedCount = 0
    const allMessages = archived.map((msg, index) => {
      const dismissed = dismissedByIndex.get(index)
      const isDirect = Boolean(msg.mentionedBot || msg.scope === 'direct' || scope === 'direct')
      let status: ChatMessageStatus
      if (msg.isBot)
        status = 'bot'
      else if (isDirect)
        status = 'direct'
      else if (msg.triggerId)
        status = 'followed'
      else if (dismissed)
        status = 'dismissed'
      else
        status = 'archived'

      if (status === 'dismissed')
        dismissedCount += 1

      const resolvedTriggerId = msg.triggerId
      const resolvedThreadId = msg.threadId ?? (resolvedTriggerId ? resolvedTriggerId.split(':msg:')[0]?.split(':batch:')[0] : undefined)
      return {
        messageId: msg.messageId,
        senderId: msg.senderId,
        senderName: msg.senderName || msg.senderId,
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
        const hitReason = msg.dismissedReason?.toLowerCase().includes(needle) ?? false
        if (!hitText && !hitSender && !hitReason)
          return false
      }
      return true
    })

    const emptyCriteria = { instructions: '', focusTopics: [] as string[], ignoreTopics: [] as string[] }
    return {
      room,
      channel: overview,
      policy: {
        directEnabled: policy.directEnabled,
        passiveGroupEnabled: false,
        passiveIntervalSeconds: 0,
        passiveMessageCount: 0,
        passiveTicketPolicy: policy.passiveTicketPolicy,
        ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
        observer: {
          enabled: false,
          quietSeconds: policy.observer.quietSeconds,
          forceMessageCount: policy.observer.forceMessageCount,
          forceWaitSeconds: policy.observer.forceWaitSeconds,
          cooldownSeconds: policy.observer.cooldownSeconds,
          hourlyBudget: policy.observer.hourlyBudget,
        },
      },
      rules: {
        channelCriteria: emptyCriteria,
        groupCriteria: {},
        effectiveCriteria: emptyCriteria,
        inheritedFocusTopics: [] as string[],
        ownFocusTopics: [] as string[],
        inheritedIgnoreTopics: [] as string[],
        ownIgnoreTopics: [] as string[],
        changes: [],
      },
      totalMessages: allMessages.length,
      dismissedCount,
      messages,
      runs: [],
    }
  },

  async roomContext(chatId: string, defaultProjectId?: string) {
    const resolvedDefault = defaultProjectId ?? resolveGroupPolicy(await loadStoredConfig('ds-bot'), chatId).defaultProjectId
    return meshRoomContext(chatId, resolvedDefault)
  },

  readGroupHistory(roomId: string, botId?: string) {
    return readDsBotGroupHistory(roomId, botId)
  },

  parseChatId(chatId: string) {
    return parseDsBotChatId(chatId)
  },

  isDirectBotDelegation(thread: string | { refId?: string, id?: string }): boolean {
    return isDirectBotDelegation(thread)
  },
})
