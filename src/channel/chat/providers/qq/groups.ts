import type { QQBot } from '@tencent-connect/qqbot-nodejs'
import type { ChatCredentials } from '@/channel/chat/types'
import { ApiError } from '@tencent-connect/qqbot-nodejs'

const GROUP_NAME_TTL_MS = 60 * 60_000
const NEGATIVE_TTL_MS = 30 * 60_000
const TRANSIENT_NEGATIVE_TTL_MS = 5 * 60_000
const MAX_ENTRIES = 2000
const QQ_NO_PERMISSION_CODE = 11253

interface CachedName {
  name: string
  expiresAt: number
}

interface QqGroupInfoPayload {
  group_openid?: string
  group_name?: string
}

export type QqGroupInfoFetcher = (groupOpenid: string) => Promise<QqGroupInfoPayload | null>

export function createQqBotGroupInfoFetcher(bot: QQBot): QqGroupInfoFetcher {
  return async (groupOpenid: string) => {
    const data = await bot.api.get<QqGroupInfoPayload>(`/v2/groups/${encodeURIComponent(groupOpenid)}/info`)
    return data && typeof data === 'object' ? data : null
  }
}

function isPermanentQqGroupError(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.httpStatus === 400 || error.httpStatus === 403 || error.httpStatus === 404)
      return true
    if (error.bizCode === QQ_NO_PERMISSION_CODE)
      return true
  }
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  return message.includes('11253') || message.includes('not in group') || message.includes('permission')
}

export class QqGroupNameCache {
  private readonly names = new Map<string, CachedName>()
  private readonly negativeUntil = new Map<string, number>()
  private readonly inFlight = new Map<string, Promise<string | undefined>>()

  get(groupOpenid: string, nowMs = Date.now()): string | undefined {
    const trimmed = groupOpenid.trim()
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

  set(groupOpenid: string, name: string, nowMs = Date.now()): void {
    const trimmedId = groupOpenid.trim()
    const trimmedName = name.trim()
    if (!trimmedId || !trimmedName || trimmedName === trimmedId)
      return
    this.negativeUntil.delete(trimmedId)
    if (this.names.size >= MAX_ENTRIES && !this.names.has(trimmedId)) {
      const oldest = this.names.keys().next().value
      if (oldest !== undefined)
        this.names.delete(oldest)
    }
    this.names.set(trimmedId, { name: trimmedName, expiresAt: nowMs + GROUP_NAME_TTL_MS })
  }

  markNegative(groupOpenid: string, ttlMs = NEGATIVE_TTL_MS, nowMs = Date.now()): void {
    const trimmedId = groupOpenid.trim()
    if (!trimmedId)
      return
    if (this.negativeUntil.size >= MAX_ENTRIES && !this.negativeUntil.has(trimmedId)) {
      const oldest = this.negativeUntil.keys().next().value
      if (oldest !== undefined)
        this.negativeUntil.delete(oldest)
    }
    this.negativeUntil.set(trimmedId, nowMs + ttlMs)
  }

  isNegativelyCached(groupOpenid: string, nowMs = Date.now()): boolean {
    const trimmedId = groupOpenid.trim()
    const until = this.negativeUntil.get(trimmedId)
    if (until === undefined)
      return false
    if (until <= nowMs) {
      this.negativeUntil.delete(trimmedId)
      return false
    }
    return true
  }

  async resolveGroupName(
    groupOpenid: string,
    fetcher: QqGroupInfoFetcher,
  ): Promise<string | undefined> {
    const trimmedId = groupOpenid.trim()
    if (!trimmedId || /\s/.test(trimmedId))
      return undefined
    const cached = this.get(trimmedId)
    if (cached)
      return cached
    if (this.isNegativelyCached(trimmedId))
      return undefined

    let pending = this.inFlight.get(trimmedId)
    if (!pending) {
      pending = (async () => {
        try {
          const payload = await fetcher(trimmedId)
          const name = typeof payload?.group_name === 'string' ? payload.group_name.trim() : ''
          const nowMs = Date.now()
          if (name) {
            this.set(trimmedId, name, nowMs)
            return name
          }
          this.markNegative(trimmedId, NEGATIVE_TTL_MS, nowMs)
          return undefined
        }
        catch (error) {
          this.markNegative(trimmedId, isPermanentQqGroupError(error) ? NEGATIVE_TTL_MS : TRANSIENT_NEGATIVE_TTL_MS)
          return undefined
        }
      })().finally(() => {
        this.inFlight.delete(trimmedId)
      })
      this.inFlight.set(trimmedId, pending)
    }

    return pending
  }
}

const cachesByApp = new Map<string, QqGroupNameCache>()

function cacheFor(credentials: ChatCredentials): QqGroupNameCache {
  const key = `${credentials.domain?.trim() ?? ''}\0${credentials.appId.trim()}`
  let cache = cachesByApp.get(key)
  if (!cache) {
    if (cachesByApp.size >= 32) {
      const oldest = cachesByApp.keys().next().value
      if (oldest !== undefined)
        cachesByApp.delete(oldest)
    }
    cache = new QqGroupNameCache()
    cachesByApp.set(key, cache)
  }
  return cache
}

export function resolveQqGroupNameCached(
  bot: QQBot,
  credentials: ChatCredentials,
  groupOpenid: string,
): Promise<string | undefined> {
  return cacheFor(credentials).resolveGroupName(groupOpenid, createQqBotGroupInfoFetcher(bot))
}
