import type { ChatCredentials, ChatGroupInfo } from '@/channel/chat/types'
import type { ChatGroupMode } from '@/types/chat'
import { FeishuApiError, fetchFeishuChatInfo, fetchFeishuChatMembers, fetchFeishuChats, fetchFeishuUserName } from '@/channel/chat/providers/feishu/api'

const NAME_TTL_MS = 24 * 60 * 60_000
const GROUP_NAME_TTL_MS = 60 * 60_000
const GROUP_LIST_TTL_MS = 5 * 60_000
const NEGATIVE_TTL_MS = 30 * 60_000
const TRANSIENT_NEGATIVE_TTL_MS = 5 * 60_000
const MAX_ENTRIES = 2000

interface CachedName {
  name: string
  expiresAt: number
}

interface CachedGroupEntry {
  name: string
  chatMode?: ChatGroupMode
  expiresAt: number
}

interface CachedGroupList {
  items: ChatGroupInfo[]
  expiresAt: number
}

/**
 * 飞书成员昵称缓存（按 appId 隔离）：
 * 飞书事件回调的 sender 经常只带 open_id（ou_xxx）而省略姓名，通过群成员列表接口
 * 批量预热真实昵称，遇到权限不足（403 / 99991672）时缓存负结果优雅降级。
 */
export class FeishuNameCache {
  private readonly names = new Map<string, CachedName>()
  private readonly syncedChats = new Map<string, number>()
  private readonly inFlightChats = new Map<string, Promise<void>>()
  private readonly negativeUsers = new Map<string, number>()
  private readonly inFlightUsers = new Map<string, Promise<string | undefined>>()
  private contactScopeBlockedUntil = 0

  get(userId: string, nowMs = Date.now()): string | undefined {
    const entry = this.names.get(userId)
    if (!entry)
      return undefined
    if (entry.expiresAt <= nowMs) {
      this.names.delete(userId)
      return undefined
    }
    return entry.name
  }

  set(userId: string, name: string, nowMs = Date.now()): void {
    const trimmedId = userId.trim()
    const trimmedName = name.trim()
    if (!trimmedId || !trimmedName || trimmedName === trimmedId)
      return
    this.negativeUsers.delete(trimmedId)
    if (this.names.size >= MAX_ENTRIES && !this.names.has(trimmedId)) {
      const oldest = this.names.keys().next().value
      if (oldest !== undefined)
        this.names.delete(oldest)
    }
    this.names.set(trimmedId, { name: trimmedName, expiresAt: nowMs + NAME_TTL_MS })
  }

  async resolveUserName(
    credentials: ChatCredentials,
    userId: string,
    signal?: AbortSignal,
    fetcher: (credentials: ChatCredentials, userId: string, signal?: AbortSignal) => Promise<string | null> = fetchFeishuUserName,
  ): Promise<string | undefined> {
    const trimmedId = userId.trim()
    if (!trimmedId || !trimmedId.startsWith('ou_'))
      return undefined
    const cached = this.get(trimmedId)
    if (cached)
      return cached
    const nowMs = Date.now()
    if (this.contactScopeBlockedUntil > nowMs)
      return undefined
    const negUntil = this.negativeUsers.get(trimmedId)
    if (negUntil !== undefined) {
      if (negUntil > nowMs)
        return undefined
      this.negativeUsers.delete(trimmedId)
    }

    let pending = this.inFlightUsers.get(trimmedId)
    if (!pending) {
      pending = (async () => {
        try {
          const name = await fetcher(credentials, trimmedId, signal)
          const resolvedAt = Date.now()
          if (name?.trim()) {
            this.set(trimmedId, name, resolvedAt)
            return name.trim()
          }
          this.negativeUsers.set(trimmedId, resolvedAt + NEGATIVE_TTL_MS)
          return undefined
        }
        catch (error) {
          const failedAt = Date.now()
          if (error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403 || error.feishuCode === 99991672)) {
            this.contactScopeBlockedUntil = failedAt + NEGATIVE_TTL_MS
            return undefined
          }
          this.negativeUsers.set(trimmedId, failedAt + TRANSIENT_NEGATIVE_TTL_MS)
          return undefined
        }
      })().finally(() => {
        this.inFlightUsers.delete(trimmedId)
      })
      this.inFlightUsers.set(trimmedId, pending)
    }

    return pending
  }

  async resolveMemberName(
    credentials: ChatCredentials,
    chatId: string,
    userId: string,
    signal?: AbortSignal,
    options?: {
      fetchMembers?: (credentials: ChatCredentials, chatId: string, signal?: AbortSignal) => Promise<{ memberId: string, name: string }[]>
      fetchUser?: (credentials: ChatCredentials, userId: string, signal?: AbortSignal) => Promise<string | null>
    },
  ): Promise<string | undefined> {
    const cached = this.get(userId)
    if (cached)
      return cached
    if (!userId.startsWith('ou_'))
      return undefined

    if (chatId && chatId.startsWith('oc_')) {
      const nowMs = Date.now()
      const lastSync = this.syncedChats.get(chatId)
      if (lastSync === undefined || lastSync <= nowMs) {
        let pending = this.inFlightChats.get(chatId)
        if (!pending) {
          const membersFetcher = options?.fetchMembers ?? fetchFeishuChatMembers
          pending = (async () => {
            try {
              const members = await membersFetcher(credentials, chatId, signal)
              const syncedAt = Date.now()
              for (const member of members)
                this.set(member.memberId, member.name, syncedAt)
              this.syncedChats.set(chatId, syncedAt + NAME_TTL_MS)
            }
            catch (error) {
              const ttl = error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403 || error.feishuCode === 99991672)
                ? NEGATIVE_TTL_MS
                : TRANSIENT_NEGATIVE_TTL_MS
              this.syncedChats.set(chatId, Date.now() + ttl)
            }
          })().finally(() => {
            this.inFlightChats.delete(chatId)
          })
          this.inFlightChats.set(chatId, pending)
        }
        await pending.catch(() => undefined)
      }
      const fromMembers = this.get(userId)
      if (fromMembers)
        return fromMembers
    }

    return this.resolveUserName(credentials, userId, signal, options?.fetchUser)
  }
}

export class FeishuGroupCache {
  private readonly names = new Map<string, CachedGroupEntry>()
  private readonly modes = new Map<string, { chatMode: ChatGroupMode, expiresAt: number }>()
  private readonly negativeUntil = new Map<string, number>()
  private readonly inFlightChats = new Map<string, Promise<ChatGroupInfo | undefined>>()
  private listCache: CachedGroupList | null = null
  private listNegativeUntil = 0
  private inFlightList: Promise<ChatGroupInfo[]> | null = null

  get(chatId: string, nowMs = Date.now()): string | undefined {
    const trimmed = chatId.trim()
    if (!trimmed)
      return undefined
    const entry = this.names.get(trimmed)
    if (!entry)
      return undefined
    if (entry.expiresAt <= nowMs) {
      this.names.delete(trimmed)
      return undefined
    }
    return entry.name
  }

  getMode(chatId: string, nowMs = Date.now()): ChatGroupMode | undefined {
    const trimmed = chatId.trim()
    if (!trimmed)
      return undefined
    const modeEntry = this.modes.get(trimmed)
    if (modeEntry) {
      if (modeEntry.expiresAt > nowMs)
        return modeEntry.chatMode
      this.modes.delete(trimmed)
    }
    const entry = this.names.get(trimmed)
    if (entry && entry.expiresAt > nowMs)
      return entry.chatMode
    return undefined
  }

  setMode(chatId: string, chatMode: ChatGroupMode, nowMs = Date.now()): void {
    const trimmedId = chatId.trim()
    if (!trimmedId)
      return
    if (this.modes.size >= MAX_ENTRIES && !this.modes.has(trimmedId)) {
      const oldest = this.modes.keys().next().value
      if (oldest !== undefined)
        this.modes.delete(oldest)
    }
    this.modes.set(trimmedId, { chatMode, expiresAt: nowMs + GROUP_NAME_TTL_MS })
    const existing = this.names.get(trimmedId)
    if (existing)
      existing.chatMode = chatMode
  }

  set(chatId: string, name: string, nowMs = Date.now(), chatMode?: ChatGroupMode): void {
    const trimmedId = chatId.trim()
    const trimmedName = name.trim()
    if (chatMode && trimmedId)
      this.setMode(trimmedId, chatMode, nowMs)
    if (!trimmedId || !trimmedName || trimmedName === trimmedId)
      return
    this.negativeUntil.delete(trimmedId)
    if (this.names.size >= MAX_ENTRIES && !this.names.has(trimmedId)) {
      const oldest = this.names.keys().next().value
      if (oldest !== undefined)
        this.names.delete(oldest)
    }
    const resolvedMode = chatMode ?? this.getMode(trimmedId, nowMs)
    this.names.set(trimmedId, {
      name: trimmedName,
      ...(resolvedMode ? { chatMode: resolvedMode } : {}),
      expiresAt: nowMs + GROUP_NAME_TTL_MS,
    })
  }

  markNegative(chatId: string, ttlMs = NEGATIVE_TTL_MS, nowMs = Date.now()): void {
    const trimmedId = chatId.trim()
    if (!trimmedId)
      return
    if (this.negativeUntil.size >= MAX_ENTRIES && !this.negativeUntil.has(trimmedId)) {
      const oldest = this.negativeUntil.keys().next().value
      if (oldest !== undefined)
        this.negativeUntil.delete(oldest)
    }
    this.negativeUntil.set(trimmedId, nowMs + ttlMs)
  }

  isNegativelyCached(chatId: string, nowMs = Date.now()): boolean {
    const until = this.negativeUntil.get(chatId.trim())
    if (until === undefined)
      return false
    if (until <= nowMs) {
      this.negativeUntil.delete(chatId.trim())
      return false
    }
    return true
  }

  async resolveChatInfo(
    credentials: ChatCredentials,
    chatId: string,
    signal?: AbortSignal,
    fetcher: (credentials: ChatCredentials, chatId: string, signal?: AbortSignal) => Promise<ChatGroupInfo | null> = fetchFeishuChatInfo,
  ): Promise<ChatGroupInfo | undefined> {
    const trimmedId = chatId.trim()
    if (!trimmedId)
      return undefined
    const cachedName = this.get(trimmedId)
    const cachedMode = this.getMode(trimmedId)
    if (cachedName)
      return { chatId: trimmedId, name: cachedName, ...(cachedMode ? { chatMode: cachedMode } : {}) }
    if (this.isNegativelyCached(trimmedId))
      return cachedMode ? { chatId: trimmedId, name: '', chatMode: cachedMode } : undefined

    let pending = this.inFlightChats.get(trimmedId)
    if (!pending) {
      pending = (async () => {
        try {
          const info = await fetcher(credentials, trimmedId, signal)
          const nowMs = Date.now()
          if (info?.name?.trim()) {
            this.set(trimmedId, info.name, nowMs, info.chatMode)
            return {
              chatId: trimmedId,
              name: info.name.trim(),
              ...(info.chatMode ? { chatMode: info.chatMode } : {}),
            }
          }
          if (info?.chatMode)
            this.setMode(trimmedId, info.chatMode, nowMs)
          this.markNegative(trimmedId, NEGATIVE_TTL_MS, nowMs)
          return info?.chatMode ? { chatId: trimmedId, name: '', chatMode: info.chatMode } : undefined
        }
        catch (error) {
          const isPermanent = error instanceof FeishuApiError
            && (error.code === 'forbidden' || error.httpStatus === 403 || error.httpStatus === 400 || error.httpStatus === 404)
          this.markNegative(trimmedId, isPermanent ? NEGATIVE_TTL_MS : TRANSIENT_NEGATIVE_TTL_MS)
          return undefined
        }
      })().finally(() => {
        this.inFlightChats.delete(trimmedId)
      })
      this.inFlightChats.set(trimmedId, pending)
    }

    return pending
  }

  async resolveChatName(
    credentials: ChatCredentials,
    chatId: string,
    signal?: AbortSignal,
    fetcher: (credentials: ChatCredentials, chatId: string, signal?: AbortSignal) => Promise<ChatGroupInfo | null> = fetchFeishuChatInfo,
  ): Promise<string | undefined> {
    const info = await this.resolveChatInfo(credentials, chatId, signal, fetcher)
    return info?.name?.trim() || undefined
  }

  async listChats(
    credentials: ChatCredentials,
    signal?: AbortSignal,
    fetcher: (credentials: ChatCredentials, signal?: AbortSignal) => Promise<ChatGroupInfo[]> = fetchFeishuChats,
  ): Promise<ChatGroupInfo[]> {
    const nowMs = Date.now()
    if (this.listCache && this.listCache.expiresAt > nowMs)
      return [...this.listCache.items]
    if (this.listNegativeUntil > nowMs)
      return []

    if (!this.inFlightList) {
      this.inFlightList = (async () => {
        try {
          const items = await fetcher(credentials, signal)
          const syncedAt = Date.now()
          for (const item of items)
            this.set(item.chatId, item.name, syncedAt, item.chatMode)
          this.listCache = { items: [...items], expiresAt: syncedAt + GROUP_LIST_TTL_MS }
          this.listNegativeUntil = 0
          return items
        }
        catch (error) {
          const isPermanent = error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403)
          this.listNegativeUntil = Date.now() + (isPermanent ? NEGATIVE_TTL_MS : TRANSIENT_NEGATIVE_TTL_MS)
          return []
        }
      })().finally(() => {
        this.inFlightList = null
      })
    }

    const result = await this.inFlightList
    return [...result]
  }
}

const groupCachesByApp = new Map<string, FeishuGroupCache>()
const nameCachesByApp = new Map<string, FeishuNameCache>()

function nameCacheFor(credentials: ChatCredentials): FeishuNameCache {
  const key = `${credentials.domain?.trim() ?? ''}\0${credentials.appId.trim()}`
  let cache = nameCachesByApp.get(key)
  if (!cache) {
    if (nameCachesByApp.size >= 32) {
      const oldest = nameCachesByApp.keys().next().value
      if (oldest !== undefined)
        nameCachesByApp.delete(oldest)
    }
    cache = new FeishuNameCache()
    nameCachesByApp.set(key, cache)
  }
  return cache
}

export function getFeishuNameCache(credentials: ChatCredentials): FeishuNameCache {
  return nameCacheFor(credentials)
}

export function resolveFeishuMemberNameCached(
  credentials: ChatCredentials,
  userId: string,
  chatId = '',
  signal?: AbortSignal,
): Promise<string | undefined> {
  return nameCacheFor(credentials).resolveMemberName(credentials, chatId, userId, signal)
}

function groupCacheFor(credentials: ChatCredentials): FeishuGroupCache {
  const key = `${credentials.domain?.trim() ?? ''}\0${credentials.appId.trim()}`
  let cache = groupCachesByApp.get(key)
  if (!cache) {
    if (groupCachesByApp.size >= 32) {
      const oldest = groupCachesByApp.keys().next().value
      if (oldest !== undefined)
        groupCachesByApp.delete(oldest)
    }
    cache = new FeishuGroupCache()
    groupCachesByApp.set(key, cache)
  }
  return cache
}

export function resolveFeishuChatInfo(
  credentials: ChatCredentials,
  chatId: string,
  signal?: AbortSignal,
): Promise<ChatGroupInfo | undefined> {
  return groupCacheFor(credentials).resolveChatInfo(credentials, chatId, signal)
}

export function rememberFeishuChatMode(
  credentials: ChatCredentials,
  chatId: string,
  chatMode: ChatGroupMode,
): void {
  groupCacheFor(credentials).setMode(chatId, chatMode)
}

export function resolveFeishuChatName(
  credentials: ChatCredentials,
  chatId: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  return groupCacheFor(credentials).resolveChatName(credentials, chatId, signal)
}

export function listFeishuChatsCached(
  credentials: ChatCredentials,
  signal?: AbortSignal,
): Promise<ChatGroupInfo[]> {
  return groupCacheFor(credentials).listChats(credentials, signal)
}
