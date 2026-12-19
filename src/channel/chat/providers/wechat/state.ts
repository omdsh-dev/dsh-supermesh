import type { Credentials, Storage } from '@wechatbot/wechatbot'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DSH_PLUGIN_HOME } from '@/config/paths'

export const WECHAT_CONTEXT_TOKEN_TTL_MS = 24 * 60 * 60 * 1000
export const WECHAT_DELIVERED_LIMIT = 512

const STATE_FILE_NAME = 'state.json'

export interface WechatContextTokenEntry {
  token: string
  updatedAtMs: number
}

export interface WechatPersistedState {
  accountId?: string
  cursor: string
  contextTokens: Record<string, WechatContextTokenEntry>
  typingTickets: Record<string, string>
  deliveredMessageIds: string[]
}

export interface WechatStateStoreOptions {
  stateDir?: string
  now?: () => number
  deliveredLimit?: number
  contextTokenTtlMs?: number
}

function defaultState(): WechatPersistedState {
  return {
    cursor: '',
    contextTokens: {},
    typingTickets: {},
    deliveredMessageIds: [],
  }
}

function parsePersistedState(raw: string): WechatPersistedState {
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new TypeError('invalid_wechat_state')

  const src = parsed as Record<string, unknown>
  const cursor = typeof src.cursor === 'string' ? src.cursor : ''
  const accountId = typeof src.accountId === 'string' && src.accountId.trim()
    ? src.accountId.trim()
    : undefined

  const contextTokens: Record<string, WechatContextTokenEntry> = {}
  if (src.contextTokens && typeof src.contextTokens === 'object' && !Array.isArray(src.contextTokens)) {
    for (const [userId, value] of Object.entries(src.contextTokens as Record<string, unknown>)) {
      if (!userId.trim() || !value || typeof value !== 'object' || Array.isArray(value))
        continue
      const item = value as Record<string, unknown>
      if (typeof item.token === 'string' && item.token.trim() && typeof item.updatedAtMs === 'number' && Number.isFinite(item.updatedAtMs)) {
        contextTokens[userId] = {
          token: item.token,
          updatedAtMs: item.updatedAtMs,
        }
      }
    }
  }

  const typingTickets: Record<string, string> = {}
  if (src.typingTickets && typeof src.typingTickets === 'object' && !Array.isArray(src.typingTickets)) {
    for (const [userId, value] of Object.entries(src.typingTickets as Record<string, unknown>)) {
      if (userId.trim() && typeof value === 'string' && value.trim())
        typingTickets[userId] = value
    }
  }

  const deliveredMessageIds: string[] = []
  const seen = new Set<string>()
  if (Array.isArray(src.deliveredMessageIds)) {
    for (const item of src.deliveredMessageIds) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item)
        deliveredMessageIds.push(item)
      }
    }
  }

  return {
    ...(accountId ? { accountId } : {}),
    cursor,
    contextTokens,
    typingTickets,
    deliveredMessageIds,
  }
}

export class WechatStateStore {
  readonly stateDir: string
  readonly filePath: string
  private readonly now: () => number
  private readonly deliveredLimit: number
  private readonly contextTokenTtlMs: number
  private state: WechatPersistedState = defaultState()
  private deliveredSet = new Set<string>()
  private loaded = false
  private loading: Promise<void> | null = null
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(options?: WechatStateStoreOptions) {
    this.stateDir = options?.stateDir ?? join(DSH_PLUGIN_HOME, 'wechat')
    this.filePath = join(this.stateDir, STATE_FILE_NAME)
    this.now = options?.now ?? (() => Date.now())
    this.deliveredLimit = options?.deliveredLimit ?? WECHAT_DELIVERED_LIMIT
    this.contextTokenTtlMs = options?.contextTokenTtlMs ?? WECHAT_CONTEXT_TOKEN_TTL_MS
  }

  async load(): Promise<void> {
    if (this.loaded)
      return
    if (this.loading)
      return this.loading

    this.loading = (async () => {
      let raw: string
      try {
        raw = await readFile(this.filePath, 'utf8')
      }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          this.state = defaultState()
          this.deliveredSet = new Set()
          this.loaded = true
          return
        }
        throw error
      }
      this.state = parsePersistedState(raw)
      if (this.state.deliveredMessageIds.length > this.deliveredLimit)
        this.state.deliveredMessageIds = this.state.deliveredMessageIds.slice(-this.deliveredLimit)
      this.deliveredSet = new Set(this.state.deliveredMessageIds)
      this.loaded = true
    })().finally(() => {
      this.loading = null
    })

    return this.loading
  }

  async flush(): Promise<void> {
    await this.writeQueue
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2)
    const run = this.writeQueue.then(async () => {
      await mkdir(this.stateDir, { recursive: true, mode: 0o700 })
      const tempPath = join(this.stateDir, `.tmp-${randomUUID()}-${STATE_FILE_NAME}`)
      try {
        await writeFile(tempPath, snapshot, { encoding: 'utf8', mode: 0o600 })
        await rename(tempPath, this.filePath)
      }
      catch (error) {
        await rm(tempPath, { force: true }).catch(() => undefined)
        throw error
      }
    })
    this.writeQueue = run.then(() => undefined, () => undefined)
    return run
  }

  getAccountId(): string | undefined {
    return this.state.accountId
  }

  async prepareForAccount(accountId: string): Promise<void> {
    await this.load()
    const normalized = accountId.trim()
    if (!normalized)
      return
    if (this.state.accountId && this.state.accountId !== normalized) {
      this.state.cursor = ''
      this.state.contextTokens = {}
      this.state.typingTickets = {}
    }
    this.state.accountId = normalized
    await this.persist()
  }

  getCursor(): string {
    return this.state.cursor
  }

  async advanceCursor(nextCursor: string): Promise<void> {
    await this.load()
    if (!nextCursor || nextCursor === this.state.cursor)
      return
    this.state.cursor = nextCursor
    await this.persist()
  }

  async resetCursor(): Promise<void> {
    await this.load()
    if (!this.state.cursor)
      return
    this.state.cursor = ''
    await this.persist()
  }

  async setContextToken(userId: string, token: string, atMs = this.now()): Promise<void> {
    await this.load()
    const trimmedUser = userId.trim()
    const trimmedToken = token.trim()
    if (!trimmedUser || !trimmedToken)
      return
    this.state.contextTokens[trimmedUser] = {
      token: trimmedToken,
      updatedAtMs: atMs,
    }
    await this.persist()
  }

  getContextToken(userId: string, nowMs = this.now()): string | undefined {
    const trimmedUser = userId.trim()
    if (!trimmedUser)
      return undefined
    const entry = this.state.contextTokens[trimmedUser]
    if (!entry)
      return undefined
    if (nowMs - entry.updatedAtMs >= this.contextTokenTtlMs)
      return undefined
    return entry.token
  }

  getContextTokenEntry(userId: string): WechatContextTokenEntry | undefined {
    const entry = this.state.contextTokens[userId.trim()]
    return entry ? { ...entry } : undefined
  }

  async pruneExpiredContextTokens(nowMs = this.now()): Promise<string[]> {
    await this.load()
    const expired: string[] = []
    for (const [userId, entry] of Object.entries(this.state.contextTokens)) {
      if (nowMs - entry.updatedAtMs >= this.contextTokenTtlMs) {
        delete this.state.contextTokens[userId]
        expired.push(userId)
      }
    }
    if (expired.length > 0)
      await this.persist()
    return expired
  }

  getActiveContextTokens(nowMs = this.now()): Record<string, string> {
    const active: Record<string, string> = {}
    for (const [userId, entry] of Object.entries(this.state.contextTokens)) {
      if (nowMs - entry.updatedAtMs < this.contextTokenTtlMs)
        active[userId] = entry.token
    }
    return active
  }

  hasDelivered(messageId: string): boolean {
    const trimmed = messageId.trim()
    return trimmed ? this.deliveredSet.has(trimmed) : false
  }

  async markDelivered(messageId: string): Promise<boolean> {
    await this.load()
    const trimmed = messageId.trim()
    if (!trimmed || this.deliveredSet.has(trimmed))
      return false
    this.deliveredSet.add(trimmed)
    this.state.deliveredMessageIds.push(trimmed)
    while (this.state.deliveredMessageIds.length > this.deliveredLimit) {
      const oldest = this.state.deliveredMessageIds.shift()
      if (oldest !== undefined)
        this.deliveredSet.delete(oldest)
    }
    await this.persist()
    return true
  }

  async resetForRelogin(): Promise<void> {
    await this.load()
    this.state.cursor = ''
    this.state.typingTickets = {}
    await this.persist()
  }

  async clearSessionData(): Promise<void> {
    await this.load()
    this.state = {
      cursor: '',
      contextTokens: {},
      typingTickets: {},
      deliveredMessageIds: [...this.state.deliveredMessageIds],
    }
    await this.persist()
  }

  createSdkStorage(initialCredentials?: Credentials): Storage {
    // Credentials stay in memory only; durable secrets live exclusively in host credentials storage.
    let memoryCredentials: Credentials | undefined = initialCredentials ? { ...initialCredentials } : undefined
    const extras = new Map<string, unknown>()

    return {
      get: async <T>(key: string): Promise<T | undefined> => {
        await this.load()
        if (key === 'credentials')
          return memoryCredentials as T | undefined
        if (key === 'cursor')
          return (this.state.cursor || undefined) as T | undefined
        if (key === 'context_tokens')
          return this.getActiveContextTokens() as T
        if (key === 'typing_tickets')
          return ({ ...this.state.typingTickets }) as T
        return extras.get(key) as T | undefined
      },
      set: async <T>(key: string, value: T): Promise<void> => {
        await this.load()
        if (key === 'credentials') {
          memoryCredentials = value as Credentials | undefined
          return
        }
        if (key === 'cursor') {
          if (typeof value === 'string')
            await this.advanceCursor(value)
          return
        }
        if (key === 'context_tokens') {
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            const nowMs = this.now()
            for (const [userId, token] of Object.entries(value as Record<string, unknown>)) {
              if (typeof token !== 'string' || !token.trim())
                continue
              const existing = this.state.contextTokens[userId]
              if (existing && existing.token === token)
                continue
              this.state.contextTokens[userId] = { token, updatedAtMs: nowMs }
            }
            await this.persist()
          }
          return
        }
        if (key === 'typing_tickets') {
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            const nextTickets: Record<string, string> = {}
            for (const [userId, ticket] of Object.entries(value as Record<string, unknown>)) {
              if (userId.trim() && typeof ticket === 'string' && ticket.trim())
                nextTickets[userId] = ticket
            }
            this.state.typingTickets = nextTickets
            await this.persist()
          }
          return
        }
        extras.set(key, value)
      },
      delete: async (key: string): Promise<void> => {
        await this.load()
        if (key === 'credentials') {
          memoryCredentials = undefined
          return
        }
        if (key === 'cursor') {
          await this.resetCursor()
          return
        }
        if (key === 'context_tokens') {
          if (Object.keys(this.state.contextTokens).length > 0) {
            this.state.contextTokens = {}
            await this.persist()
          }
          return
        }
        if (key === 'typing_tickets') {
          if (Object.keys(this.state.typingTickets).length > 0) {
            this.state.typingTickets = {}
            await this.persist()
          }
          return
        }
        extras.delete(key)
      },
      has: async (key: string): Promise<boolean> => {
        await this.load()
        if (key === 'credentials')
          return memoryCredentials !== undefined
        if (key === 'cursor')
          return Boolean(this.state.cursor)
        if (key === 'context_tokens')
          return Object.keys(this.getActiveContextTokens()).length > 0
        if (key === 'typing_tickets')
          return Object.keys(this.state.typingTickets).length > 0
        return extras.has(key)
      },
      clear: async (): Promise<void> => {
        memoryCredentials = undefined
        extras.clear()
        await this.resetForRelogin()
      },
    }
  }
}
