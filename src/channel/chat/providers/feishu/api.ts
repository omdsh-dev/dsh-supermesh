import type { ChatBotProfile, ChatCredentials, ChatGroupInfo } from '@/channel/chat/types'
import { createHash } from 'node:crypto'
import { ChannelError } from '@/channel/_shared/error'
import { CHAT_FILE_MAX_BYTES, CHAT_FILE_TIMEOUT_MS, CHAT_IMAGE_MAX_BYTES, CHAT_IMAGE_TIMEOUT_MS } from '@/channel/chat/media'

const DEFAULT_FEISHU_DOMAIN = 'https://open.feishu.cn'
const DEFAULT_LARK_DOMAIN = 'https://open.larksuite.com'
const REQUEST_TIMEOUT_MS = 15_000
const FEISHU_FILE_UPLOAD_TIMEOUT_MS = 60_000
const TOKEN_SAFETY_MARGIN_MS = 60_000
const TOKEN_FALLBACK_EXPIRE_SEC = 7_200
const TOKEN_CACHE_MAX_ENTRIES = 32
const HISTORY_PAGE_MAX = 50
const UUID_MAX_LENGTH = 50

const GONE_ERROR_CODES = new Set([
  230002,
  230011,
  230013,
  230017,
  230020,
  234001,
])

const TOKEN_INVALID_CODES = new Set([
  99991661,
  99991663,
  99991664,
  99991668,
])

const AUTH_REJECTED_CODES = new Set([
  10003,
  10014,
  ...TOKEN_INVALID_CODES,
])

const FORBIDDEN_CODES = new Set([
  99991672,
  230006,
  230027,
])

const RATE_LIMITED_CODES = new Set([
  99991400,
  99991401,
])

interface CachedTokenEntry {
  value: string
  expiresAt: number
}

const tokenCache = new Map<string, CachedTokenEntry>()
const inFlightTokens = new Map<string, Promise<string>>()

export interface FeishuEnvelope {
  code: number
  msg?: string
}

export interface FeishuMentionWire {
  key?: string
  id?: string | {
    open_id?: string
    user_id?: string
    union_id?: string
  }
  name?: string
  tenant_key?: string
}

export interface FeishuApiMessage {
  message_id: string
  upper_message_id?: string
  root_id?: string
  parent_id?: string
  thread_id?: string
  chat_id?: string
  msg_type?: string
  create_time?: string
  update_time?: string
  deleted?: boolean
  updated?: boolean
  message_app_link?: string
  sender?: {
    id?: string
    id_type?: string
    sender_type?: string
  }
  body?: {
    content?: string
  }
  mentions?: FeishuMentionWire[]
}

export interface FeishuSendOptions {
  chatId: string
  msgType: 'text' | 'post' | 'interactive' | 'image' | 'file' | 'media'
  content: unknown
  inboxId?: string
  uuid?: string
  receiveIdType?: 'chat_id' | 'open_id' | 'union_id' | 'user_id' | 'email'
}

export interface FeishuReplyOptions {
  messageId: string
  msgType: 'text' | 'post' | 'interactive' | 'image' | 'file' | 'media'
  content: unknown
  replyInThread?: boolean
  inboxId?: string
  uuid?: string
}

export interface FeishuSendResponse {
  messageId: string
  rootId?: string
  parentId?: string
  threadId?: string
  chatId?: string
}

export interface FeishuListMessagesOptions {
  containerType?: 'chat' | 'thread'
  limit?: number
  sortType?: 'ByCreateTimeAsc' | 'ByCreateTimeDesc'
  startTime?: string
  endTime?: string
  pageToken?: string
}

export class FeishuApiError extends ChannelError {
  override readonly name = 'FeishuApiError'

  constructor(
    readonly path: string,
    readonly feishuCode: number,
    readonly httpStatus: number,
    readonly description: string,
    channelCode: string,
    retryAfterSeconds?: number,
  ) {
    super(channelCode, retryAfterSeconds, path)
    this.message = `feishu ${path} failed (${feishuCode || httpStatus}): ${description}`
  }
}

export class FeishuTransportError extends Error {
  override readonly name = 'FeishuTransportError'

  constructor(
    readonly path: string,
    readonly description: string,
  ) {
    super(`feishu ${path} transport failed: ${description}`)
  }
}

export function resolveFeishuBaseUrl(domain?: string): string {
  const trimmed = domain?.trim() ?? ''
  if (!trimmed || trimmed.toLowerCase() === 'feishu')
    return DEFAULT_FEISHU_DOMAIN
  if (trimmed.toLowerCase() === 'lark')
    return DEFAULT_LARK_DOMAIN

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  }
  catch {
    throw new FeishuApiError('domain', 0, 400, 'invalid_domain_url', 'remote_rejected')
  }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.username || parsed.password)
    throw new FeishuApiError('domain', 0, 400, 'invalid_domain_protocol', 'remote_rejected')

  const cleanPath = parsed.pathname.replace(/\/+$/, '')
  return `${parsed.origin}${cleanPath}`
}

export function deriveFeishuUuid(inboxId: string, suffix = ''): string {
  const seed = suffix ? `${inboxId}:${suffix}` : inboxId
  const trimmed = seed.trim()
  if (!trimmed)
    return createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 40)
  if (trimmed.length <= UUID_MAX_LENGTH && /^[\w-]+$/.test(trimmed))
    return trimmed
  const hash = createHash('sha256').update(trimmed).digest('hex').slice(0, 40)
  return `sm-${hash}`
}

export function isFeishuGoneError(error: unknown): boolean {
  if (!error || typeof error !== 'object')
    return false

  if (error instanceof FeishuApiError) {
    if (error.code === 'gone' || GONE_ERROR_CODES.has(error.feishuCode))
      return true
    return isGoneDescription(error.description)
  }

  if (error instanceof ChannelError && error.code === 'gone')
    return true

  const candidate = error as Record<string, unknown>
  const numericCode = typeof candidate.feishuCode === 'number'
    ? candidate.feishuCode
    : (typeof candidate.code === 'number' ? candidate.code : undefined)
  if (numericCode !== undefined && GONE_ERROR_CODES.has(numericCode))
    return true

  const message = typeof candidate.message === 'string'
    ? candidate.message
    : (typeof candidate.msg === 'string' ? candidate.msg : '')
  return isGoneDescription(message)
}

function isGoneDescription(text: string): boolean {
  if (!text)
    return false
  return /withdrawn|recalled|message.*(?:deleted|not\s*found|not\s*exist)|not\s+in\s+chat|chat.*(?:disband|dissolv)/i.test(text)
    || /已撤回|消息不存在|消息已被删除|不在群聊中|群聊已解散/.test(text)
}

function classifyChannelCode(feishuCode: number, httpStatus: number, description: string): string {
  if (GONE_ERROR_CODES.has(feishuCode) || isGoneDescription(description))
    return 'gone'
  if (AUTH_REJECTED_CODES.has(feishuCode) || httpStatus === 401)
    return 'not_logged_in'
  if (RATE_LIMITED_CODES.has(feishuCode) || httpStatus === 429)
    return 'rate_limited'
  if (FORBIDDEN_CODES.has(feishuCode) || httpStatus === 403)
    return 'forbidden'
  if (httpStatus === 404)
    return 'not_found'
  return 'remote_rejected'
}

function parseRetryAfterSeconds(headers: Headers): number | undefined {
  const raw = headers.get('retry-after') ?? headers.get('x-ogw-ratelimit-reset')
  if (!raw)
    return undefined
  const seconds = Number(raw)
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined
}

function credentialCacheKey(credentials: ChatCredentials): string {
  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  const secretDigest = createHash('sha256').update(credentials.appSecret).digest('hex')
  return `${baseUrl}\0${credentials.appId.trim()}\0${secretDigest}`
}

export function invalidateTenantAccessToken(credentials: ChatCredentials): void {
  tokenCache.delete(credentialCacheKey(credentials))
}

export function clearFeishuTokenCache(): void {
  tokenCache.clear()
  inFlightTokens.clear()
}

function composeSignal(timeoutMs: number, signal?: AbortSignal): { signal: AbortSignal, cleanup: () => void } {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('request_timeout')), timeoutMs)
  if (!signal) {
    return {
      signal: controller.signal,
      cleanup: () => clearTimeout(timer),
    }
  }
  return {
    signal: AbortSignal.any([signal, controller.signal]),
    cleanup: () => clearTimeout(timer),
  }
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal)
    return promise
  signal.throwIfAborted()
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason instanceof Error ? signal.reason : new DOMException('The operation was aborted.', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

async function rawFetch(
  baseUrl: string,
  path: string,
  init: RequestInit,
  timeoutMs: number,
  callerSignal?: AbortSignal,
): Promise<Response> {
  callerSignal?.throwIfAborted()
  const { signal, cleanup } = composeSignal(timeoutMs, callerSignal)
  try {
    return await fetch(`${baseUrl}${path}`, {
      ...init,
      redirect: init.redirect ?? 'error',
      signal,
    })
  }
  catch (error) {
    if (callerSignal?.aborted) {
      if (error instanceof Error && error.name === 'AbortError')
        throw error
      throw new DOMException('The operation was aborted.', 'AbortError')
    }
    const reason = signal.aborted
      ? `timed out after ${timeoutMs}ms`
      : (error instanceof Error ? error.message : 'network_error')
    throw new FeishuTransportError(path, reason)
  }
  finally {
    cleanup()
  }
}

async function unwrapEnvelope<T extends FeishuEnvelope>(path: string, response: Response): Promise<T> {
  const retryAfter = parseRetryAfterSeconds(response.headers)
  let parsed: unknown
  try {
    parsed = await response.json()
  }
  catch {
    const channelCode = classifyChannelCode(0, response.status, '')
    throw new FeishuApiError(path, 0, response.status, `non-json response (HTTP ${response.status})`, channelCode, retryAfter)
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new FeishuApiError(path, 0, response.status, 'invalid json envelope', 'remote_rejected', retryAfter)

  const envelope = parsed as T
  if (typeof envelope.code !== 'number') {
    const channelCode = classifyChannelCode(0, response.status, '')
    throw new FeishuApiError(path, 0, response.status, 'missing code in response', channelCode, retryAfter)
  }

  if (envelope.code !== 0) {
    const description = typeof envelope.msg === 'string' && envelope.msg.trim() ? envelope.msg.trim() : 'feishu_api_error'
    const channelCode = classifyChannelCode(envelope.code, response.status, description)
    throw new FeishuApiError(path, envelope.code, response.status, description, channelCode, retryAfter)
  }

  return envelope
}

export async function getTenantAccessToken(credentials: ChatCredentials, signal?: AbortSignal): Promise<string> {
  const appId = credentials.appId.trim()
  const appSecret = credentials.appSecret.trim()
  if (!appId || !appSecret)
    throw new ChannelError('not_logged_in')

  const key = credentialCacheKey(credentials)
  const cached = tokenCache.get(key)
  if (cached && cached.expiresAt > Date.now())
    return cached.value

  let pending = inFlightTokens.get(key)
  if (!pending) {
    const baseUrl = resolveFeishuBaseUrl(credentials.domain)
    const path = '/open-apis/auth/v3/tenant_access_token/internal'
    pending = (async () => {
      const response = await rawFetch(
        baseUrl,
        path,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
        },
        REQUEST_TIMEOUT_MS,
      )
      const data = await unwrapEnvelope<FeishuEnvelope & { tenant_access_token?: string, expire?: number }>(path, response)
      const token = data.tenant_access_token?.trim() ?? ''
      if (!token)
        throw new FeishuApiError(path, data.code || -1, response.status, 'missing tenant_access_token', 'not_logged_in')

      const expireSec = typeof data.expire === 'number' && data.expire > 0 ? data.expire : TOKEN_FALLBACK_EXPIRE_SEC
      const ttlMs = Math.max(expireSec * 1000 - TOKEN_SAFETY_MARGIN_MS, 5_000)
      if (tokenCache.size >= TOKEN_CACHE_MAX_ENTRIES) {
        const oldestKey = tokenCache.keys().next().value
        if (oldestKey !== undefined)
          tokenCache.delete(oldestKey)
      }
      tokenCache.set(key, {
        value: token,
        expiresAt: Date.now() + ttlMs,
      })
      return token
    })().finally(() => {
      inFlightTokens.delete(key)
    })
    inFlightTokens.set(key, pending)
  }

  return raceWithSignal(pending, signal)
}

async function requestJson<T extends FeishuEnvelope>(
  credentials: ChatCredentials,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getTenantAccessToken(credentials, signal)
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
    }
    let serializedBody: string | undefined
    if (body !== undefined) {
      headers['content-type'] = 'application/json; charset=utf-8'
      serializedBody = JSON.stringify(body)
    }

    const response = await rawFetch(
      baseUrl,
      path,
      {
        method,
        headers,
        ...(serializedBody !== undefined ? { body: serializedBody } : {}),
      },
      REQUEST_TIMEOUT_MS,
      signal,
    )

    try {
      return await unwrapEnvelope<T>(path, response)
    }
    catch (error) {
      if (attempt === 0 && error instanceof FeishuApiError && TOKEN_INVALID_CODES.has(error.feishuCode)) {
        invalidateTenantAccessToken(credentials)
        continue
      }
      throw error
    }
  }
  throw new FeishuApiError(path, -1, 401, 'token_refresh_exhausted', 'not_logged_in')
}

export function inferReceiveIdType(targetId: string): 'chat_id' | 'open_id' | 'union_id' | 'email' | 'user_id' {
  if (targetId.startsWith('oc_'))
    return 'chat_id'
  if (targetId.startsWith('ou_'))
    return 'open_id'
  if (targetId.startsWith('on_'))
    return 'union_id'
  if (targetId.includes('@'))
    return 'email'
  return 'chat_id'
}

export async function fetchBotInfo(credentials: ChatCredentials, signal?: AbortSignal): Promise<ChatBotProfile> {
  interface BotInfoPayload {
    open_id?: string
    app_name?: string
    avatar_url?: string
    activate_status?: number
  }
  const path = '/open-apis/bot/v3/info'
  const answer = await requestJson<FeishuEnvelope & { bot?: BotInfoPayload, data?: { bot?: BotInfoPayload } }>(
    credentials,
    'GET',
    path,
    undefined,
    signal,
  )
  const bot = answer.bot ?? answer.data?.bot
  const openId = bot?.open_id?.trim() ?? ''
  if (!openId)
    throw new FeishuApiError(path, -1, 200, 'bot capability is not enabled on this Feishu app', 'remote_rejected')

  return {
    botId: openId,
    botName: bot?.app_name?.trim() || openId,
    botAvatar: bot?.avatar_url?.trim() || null,
  }
}

export function formatFeishuTextOrPost(
  text: string,
  mentionUserIds?: readonly string[],
): { msgType: 'text' | 'post', content: Record<string, unknown> } {
  const uniqueMentions = [...new Set((mentionUserIds ?? []).map(id => id.trim()).filter(Boolean))]
  const mentionPrefix = uniqueMentions.map(id => `<at user_id="${id}"></at>`).join(' ')
  const composed = mentionPrefix ? `${mentionPrefix} ${text}` : text
  const hasMarkdown = /```|`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\)|^#{1,6}\s|^[-*]\s/m.test(text)
  if (hasMarkdown) {
    const mdText = uniqueMentions.length > 0
      ? `${uniqueMentions.map(id => `<at id="${id}"></at>`).join(' ')}\n${text}`
      : text
    return {
      msgType: 'post',
      content: {
        zh_cn: {
          title: '',
          content: [[{ tag: 'md', text: mdText }]],
        },
      },
    }
  }
  return {
    msgType: 'text',
    content: { text: composed },
  }
}

export async function updateFeishuMessage(
  credentials: ChatCredentials,
  messageId: string,
  card: unknown,
  signal?: AbortSignal,
): Promise<void> {
  const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}`
  const serializedContent = typeof card === 'string' ? card : JSON.stringify(card)
  await requestJson<FeishuEnvelope>(
    credentials,
    'PATCH',
    path,
    { content: serializedContent },
    signal,
  )
}

export async function createFeishuCardEntity(
  credentials: ChatCredentials,
  card: unknown,
  signal?: AbortSignal,
): Promise<string> {
  const path = '/open-apis/cardkit/v1/cards'
  const serialized = typeof card === 'string' ? card : JSON.stringify(card)
  const answer = await requestJson<FeishuEnvelope & { data?: { card_id?: string } }>(
    credentials,
    'POST',
    path,
    {
      type: 'card_json',
      data: serialized,
    },
    signal,
  )
  const cardId = answer.data?.card_id?.trim() ?? ''
  if (!cardId)
    throw new FeishuApiError(path, -1, 200, 'missing card_id in cardkit create response', 'remote_rejected')
  return cardId
}

export async function streamFeishuCardContent(
  credentials: ChatCredentials,
  cardId: string,
  elementId: string,
  content: string,
  sequence: number,
  options?: { uuid?: string },
  signal?: AbortSignal,
): Promise<void> {
  const path = `/open-apis/cardkit/v1/cards/${encodeURIComponent(cardId)}/elements/${encodeURIComponent(elementId)}/content`
  await requestJson<FeishuEnvelope>(
    credentials,
    'PUT',
    path,
    {
      content,
      sequence,
      ...(options?.uuid ? { uuid: options.uuid.slice(0, UUID_MAX_LENGTH) } : {}),
    },
    signal,
  )
}

export async function updateFeishuCardEntity(
  credentials: ChatCredentials,
  cardId: string,
  card: unknown,
  sequence: number,
  options?: { uuid?: string },
  signal?: AbortSignal,
): Promise<void> {
  const path = `/open-apis/cardkit/v1/cards/${encodeURIComponent(cardId)}`
  const serialized = typeof card === 'string' ? card : JSON.stringify(card)
  await requestJson<FeishuEnvelope>(
    credentials,
    'PUT',
    path,
    {
      card: {
        type: 'card_json',
        data: serialized,
      },
      sequence,
      ...(options?.uuid ? { uuid: options.uuid.slice(0, UUID_MAX_LENGTH) } : {}),
    },
    signal,
  )
}

export async function updateFeishuCardSettings(
  credentials: ChatCredentials,
  cardId: string,
  settings: Record<string, unknown>,
  sequence: number,
  options?: { uuid?: string },
  signal?: AbortSignal,
): Promise<void> {
  const path = `/open-apis/cardkit/v1/cards/${encodeURIComponent(cardId)}/settings`
  await requestJson<FeishuEnvelope>(
    credentials,
    'PATCH',
    path,
    {
      settings: JSON.stringify(settings),
      sequence,
      ...(options?.uuid ? { uuid: options.uuid.slice(0, UUID_MAX_LENGTH) } : {}),
    },
    signal,
  )
}

export async function addFeishuReaction(
  credentials: ChatCredentials,
  messageId: string,
  emojiType: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}/reactions`
  const answer = await requestJson<FeishuEnvelope & { data?: { reaction_id?: string } }>(
    credentials,
    'POST',
    path,
    { reaction_type: { emoji_type: emojiType } },
    signal,
  )
  return answer.data?.reaction_id?.trim() || null
}

export async function deleteFeishuReaction(
  credentials: ChatCredentials,
  messageId: string,
  reactionId: string,
  signal?: AbortSignal,
): Promise<void> {
  const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(reactionId)}`
  await requestJson<FeishuEnvelope>(credentials, 'DELETE', path, undefined, signal)
}

export interface FeishuChatMemberInfo {
  memberId: string
  name: string
}

const FEISHU_INVALID_CHAT_ID_CODE = 99992356

export const FEISHU_THREAD_REPLY_UNSUPPORTED_CODE = 230071

export function isFeishuReplyInThreadFallbackError(error: unknown): boolean {
  if (!(error instanceof FeishuApiError))
    return false
  if (error.feishuCode === FEISHU_THREAD_REPLY_UNSUPPORTED_CODE)
    return true
  return /not support reply in thread|reply_in_thread|不支持.*话题.*回复/i.test(error.description)
}

export async function fetchFeishuChatInfo(
  credentials: ChatCredentials,
  chatId: string,
  signal?: AbortSignal,
): Promise<ChatGroupInfo | null> {
  const trimmedId = chatId.trim()
  if (!trimmedId)
    return null
  const path = `/open-apis/im/v1/chats/${encodeURIComponent(trimmedId)}`
  try {
    const answer = await requestJson<FeishuEnvelope & {
      data?: {
        name?: string
        chat_mode?: string
        group_message_type?: string
      }
    }>(credentials, 'GET', path, undefined, signal)
    const name = answer.data?.name?.trim() ?? ''
    const chatMode: 'group' | 'topic' = answer.data?.chat_mode === 'topic' || answer.data?.group_message_type === 'thread'
      ? 'topic'
      : 'group'
    return name ? { chatId: trimmedId, name, chatMode } : null
  }
  catch (error) {
    if (
      isFeishuGoneError(error)
      || (error instanceof FeishuApiError && (error.httpStatus === 404 || error.feishuCode === FEISHU_INVALID_CHAT_ID_CODE))
    ) {
      return null
    }
    throw error
  }
}

export async function fetchFeishuChats(
  credentials: ChatCredentials,
  signal?: AbortSignal,
): Promise<ChatGroupInfo[]> {
  const chats: ChatGroupInfo[] = []
  const seen = new Set<string>()
  let pageToken = ''
  for (let page = 0; page < 5; page++) {
    const params = new URLSearchParams({ page_size: '100' })
    if (pageToken)
      params.set('page_token', pageToken)
    const path = `/open-apis/im/v1/chats?${params.toString()}`
    const answer = await requestJson<FeishuEnvelope & {
      data?: {
        items?: { chat_id?: string, name?: string, chat_mode?: string }[]
        has_more?: boolean
        page_token?: string
      }
    }>(credentials, 'GET', path, undefined, signal)
    for (const item of answer.data?.items ?? []) {
      const chatId = item.chat_id?.trim() ?? ''
      const name = item.name?.trim() ?? ''
      if (!chatId || !name || seen.has(chatId))
        continue
      seen.add(chatId)
      const chatMode: 'group' | 'topic' = item.chat_mode === 'topic' ? 'topic' : 'group'
      chats.push({ chatId, name, chatMode })
    }
    if (!answer.data?.has_more || !answer.data.page_token)
      break
    pageToken = answer.data.page_token
  }
  return chats
}

export async function fetchFeishuUserName(
  credentials: ChatCredentials,
  userId: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const trimmedId = userId.trim()
  if (!trimmedId || !trimmedId.startsWith('ou_'))
    return null
  const path = `/open-apis/contact/v3/users/${encodeURIComponent(trimmedId)}?user_id_type=open_id`
  try {
    const answer = await requestJson<FeishuEnvelope & {
      data?: {
        user?: {
          name?: string
          nickname?: string
          en_name?: string
        }
      }
    }>(credentials, 'GET', path, undefined, signal)
    const user = answer.data?.user
    const resolved = user?.name?.trim() || user?.nickname?.trim() || user?.en_name?.trim() || ''
    return resolved || null
  }
  catch (error) {
    if (isFeishuGoneError(error) || (error instanceof FeishuApiError && error.httpStatus === 404))
      return null
    throw error
  }
}

export async function fetchFeishuChatMembers(
  credentials: ChatCredentials,
  chatId: string,
  signal?: AbortSignal,
): Promise<FeishuChatMemberInfo[]> {
  const members: FeishuChatMemberInfo[] = []
  let pageToken = ''
  for (let page = 0; page < 3; page++) {
    const params = new URLSearchParams({ member_id_type: 'open_id', page_size: '100' })
    if (pageToken)
      params.set('page_token', pageToken)
    const path = `/open-apis/im/v1/chats/${encodeURIComponent(chatId)}/members?${params.toString()}`
    const answer = await requestJson<FeishuEnvelope & {
      data?: {
        items?: { member_id?: string, name?: string }[]
        has_more?: boolean
        page_token?: string
      }
    }>(credentials, 'GET', path, undefined, signal)
    for (const item of answer.data?.items ?? []) {
      const memberId = item.member_id?.trim() ?? ''
      const name = item.name?.trim() ?? ''
      if (memberId && name)
        members.push({ memberId, name })
    }
    if (!answer.data?.has_more || !answer.data.page_token)
      break
    pageToken = answer.data.page_token
  }
  return members
}

export async function sendFeishuMessage(
  credentials: ChatCredentials,
  options: FeishuSendOptions,
  signal?: AbortSignal,
): Promise<FeishuSendResponse> {
  const receiveIdType = options.receiveIdType ?? inferReceiveIdType(options.chatId)
  const path = `/open-apis/im/v1/messages?receive_id_type=${encodeURIComponent(receiveIdType)}`
  const uuid = options.uuid
    ? options.uuid.slice(0, UUID_MAX_LENGTH)
    : (options.inboxId ? deriveFeishuUuid(options.inboxId) : undefined)
  const serializedContent = typeof options.content === 'string' ? options.content : JSON.stringify(options.content)

  const answer = await requestJson<FeishuEnvelope & {
    data?: {
      message_id?: string
      root_id?: string
      parent_id?: string
      thread_id?: string
      chat_id?: string
    }
  }>(
    credentials,
    'POST',
    path,
    {
      receive_id: options.chatId,
      msg_type: options.msgType,
      content: serializedContent,
      ...(uuid ? { uuid } : {}),
    },
    signal,
  )

  const messageId = answer.data?.message_id?.trim() ?? ''
  if (!messageId)
    throw new FeishuApiError(path, -1, 200, 'missing message_id in send response', 'remote_rejected')

  return {
    messageId,
    rootId: answer.data?.root_id,
    parentId: answer.data?.parent_id,
    threadId: answer.data?.thread_id,
    chatId: answer.data?.chat_id,
  }
}

export async function replyFeishuMessage(
  credentials: ChatCredentials,
  options: FeishuReplyOptions,
  signal?: AbortSignal,
): Promise<FeishuSendResponse> {
  const path = `/open-apis/im/v1/messages/${encodeURIComponent(options.messageId)}/reply`
  const uuid = options.uuid
    ? options.uuid.slice(0, UUID_MAX_LENGTH)
    : (options.inboxId ? deriveFeishuUuid(options.inboxId) : undefined)
  const serializedContent = typeof options.content === 'string' ? options.content : JSON.stringify(options.content)

  const answer = await requestJson<FeishuEnvelope & {
    data?: {
      message_id?: string
      root_id?: string
      parent_id?: string
      thread_id?: string
      chat_id?: string
    }
  }>(
    credentials,
    'POST',
    path,
    {
      msg_type: options.msgType,
      content: serializedContent,
      reply_in_thread: Boolean(options.replyInThread),
      ...(uuid ? { uuid } : {}),
    },
    signal,
  )

  const messageId = answer.data?.message_id?.trim() ?? ''
  if (!messageId)
    throw new FeishuApiError(path, -1, 200, 'missing message_id in reply response', 'remote_rejected')

  return {
    messageId,
    rootId: answer.data?.root_id,
    parentId: answer.data?.parent_id,
    threadId: answer.data?.thread_id,
    chatId: answer.data?.chat_id,
  }
}

export async function replyFeishuMessageSafe(
  credentials: ChatCredentials,
  options: FeishuReplyOptions & { fallbackRootId?: string },
  signal?: AbortSignal,
): Promise<FeishuSendResponse> {
  const { fallbackRootId, ...replyOpts } = options
  const retryFlat = (targetId: string, suffix: string) => replyFeishuMessage(
    credentials,
    {
      ...replyOpts,
      messageId: targetId,
      replyInThread: false,
      ...(replyOpts.inboxId ? { inboxId: `${replyOpts.inboxId}:${suffix}` } : {}),
      ...(replyOpts.uuid ? { uuid: deriveFeishuUuid(replyOpts.uuid, suffix) } : {}),
    },
    signal,
  )

  try {
    return await replyFeishuMessage(credentials, replyOpts, signal)
  }
  catch (error) {
    if (replyOpts.replyInThread && isFeishuReplyInThreadFallbackError(error))
      return retryFlat(replyOpts.messageId, 'flat')

    const cleanRootId = fallbackRootId?.trim()
    if (
      cleanRootId
      && cleanRootId !== replyOpts.messageId
      && error instanceof FeishuApiError
      && (isFeishuGoneError(error) || error.feishuCode === 230037)
    ) {
      try {
        return await replyFeishuMessage(
          credentials,
          {
            ...replyOpts,
            messageId: cleanRootId,
            ...(replyOpts.inboxId ? { inboxId: `${replyOpts.inboxId}:root` } : {}),
            ...(replyOpts.uuid ? { uuid: deriveFeishuUuid(replyOpts.uuid, 'root') } : {}),
          },
          signal,
        )
      }
      catch (rootError) {
        if (replyOpts.replyInThread && isFeishuReplyInThreadFallbackError(rootError))
          return retryFlat(cleanRootId, 'root-flat')
        throw rootError
      }
    }
    throw error
  }
}

export async function fetchFeishuMessageItems(
  credentials: ChatCredentials,
  messageId: string,
  signal?: AbortSignal,
): Promise<FeishuApiMessage[]> {
  const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}`
  try {
    const answer = await requestJson<FeishuEnvelope & { data?: { items?: FeishuApiMessage[] } }>(
      credentials,
      'GET',
      path,
      undefined,
      signal,
    )
    return answer.data?.items ? [...answer.data.items] : []
  }
  catch (error) {
    if (isFeishuGoneError(error) || (error instanceof FeishuApiError && error.httpStatus === 404))
      return []
    throw error
  }
}

export async function fetchFeishuMessage(
  credentials: ChatCredentials,
  messageId: string,
  signal?: AbortSignal,
): Promise<FeishuApiMessage | null> {
  const items = await fetchFeishuMessageItems(credentials, messageId, signal)
  return items.find(item => item.message_id === messageId) ?? items[0] ?? null
}

export async function fetchFeishuMessages(
  credentials: ChatCredentials,
  containerId: string,
  options: FeishuListMessagesOptions = {},
  signal?: AbortSignal,
): Promise<FeishuApiMessage[]> {
  const containerType = options.containerType ?? 'chat'
  const pageSize = Math.max(1, Math.min(options.limit ?? HISTORY_PAGE_MAX, HISTORY_PAGE_MAX))
  const params = new URLSearchParams({
    container_id_type: containerType,
    container_id: containerId,
    page_size: String(pageSize),
    sort_type: options.sortType ?? 'ByCreateTimeDesc',
  })
  if (options.startTime)
    params.set('start_time', options.startTime)
  if (options.endTime)
    params.set('end_time', options.endTime)
  if (options.pageToken)
    params.set('page_token', options.pageToken)

  const path = `/open-apis/im/v1/messages?${params.toString()}`
  try {
    const answer = await requestJson<FeishuEnvelope & { data?: { items?: FeishuApiMessage[] } }>(
      credentials,
      'GET',
      path,
      undefined,
      signal,
    )
    return answer.data?.items ? [...answer.data.items] : []
  }
  catch (error) {
    if (isFeishuGoneError(error) || (error instanceof FeishuApiError && error.httpStatus === 404))
      return []
    throw error
  }
}

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = response.headers.get('content-length')
  if (declared !== null) {
    const length = Number(declared)
    if (Number.isFinite(length) && length > maxBytes)
      throw new Error('attachment_too_large')
  }

  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength > maxBytes)
      throw new Error('attachment_too_large')
    return bytes
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done)
        break
      if (value) {
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined)
          throw new Error('attachment_too_large')
        }
        chunks.push(value)
      }
    }
  }
  finally {
    reader.releaseLock()
  }

  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

export const FEISHU_FILE_MAX_BYTES = CHAT_FILE_MAX_BYTES

export async function downloadFeishuResource(
  credentials: ChatCredentials,
  messageId: string,
  fileKey: string,
  type: 'image' | 'file' = 'image',
  maxBytes = type === 'image' ? CHAT_IMAGE_MAX_BYTES : FEISHU_FILE_MAX_BYTES,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}/resources/${encodeURIComponent(fileKey)}?type=${encodeURIComponent(type)}`
  const timeoutMs = type === 'image' ? CHAT_IMAGE_TIMEOUT_MS : CHAT_FILE_TIMEOUT_MS

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getTenantAccessToken(credentials, signal)
    let response = await rawFetch(
      baseUrl,
      path,
      {
        method: 'GET',
        headers: { authorization: `Bearer ${token}` },
        redirect: 'manual',
      },
      timeoutMs,
      signal,
    )

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location)
        throw new FeishuApiError(path, 0, response.status, 'redirect without location', 'remote_rejected')
      const targetUrl = new URL(location, `${baseUrl}${path}`)
      if ((targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') || targetUrl.username || targetUrl.password)
        throw new FeishuApiError(path, 0, 400, 'invalid redirect target', 'remote_rejected')

      const { signal: redirectSignal, cleanup } = composeSignal(timeoutMs, signal)
      try {
        response = await fetch(targetUrl, { method: 'GET', redirect: 'follow', signal: redirectSignal })
      }
      finally {
        cleanup()
      }
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
    if (!response.ok || (type === 'image' && contentType.includes('application/json'))) {
      try {
        await unwrapEnvelope(path, response)
      }
      catch (error) {
        if (attempt === 0 && error instanceof FeishuApiError && TOKEN_INVALID_CODES.has(error.feishuCode)) {
          invalidateTenantAccessToken(credentials)
          continue
        }
        throw error
      }
      throw new FeishuApiError(path, 0, response.status, `unexpected json response for ${type} download`, 'remote_rejected')
    }

    return readBoundedBytes(response, maxBytes)
  }

  throw new FeishuApiError(path, -1, 401, 'token_refresh_exhausted', 'not_logged_in')
}

export async function downloadFeishuAttachment(
  credentials: ChatCredentials,
  messageId: string,
  fileKey: string,
  signal?: AbortSignal,
  resourceType: 'image' | 'file' = 'image',
): Promise<Uint8Array> {
  return downloadFeishuResource(credentials, messageId, fileKey, resourceType, undefined, signal)
}

export async function downloadFeishuImage(
  credentials: ChatCredentials,
  messageId: string,
  fileKey: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  return downloadFeishuResource(credentials, messageId, fileKey, 'image', CHAT_IMAGE_MAX_BYTES, signal)
}

export async function uploadFeishuFile(
  credentials: ChatCredentials,
  options: { fileName: string, data: Uint8Array, fileType?: 'opus' | 'mp4' | 'pdf' | 'doc' | 'xls' | 'ppt' | 'stream' },
  signal?: AbortSignal,
): Promise<string> {
  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  const path = '/open-apis/im/v1/files'
  const fileType = options.fileType ?? 'stream'

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getTenantAccessToken(credentials, signal)
    const form = new FormData()
    form.set('file_type', fileType)
    form.set('file_name', options.fileName)
    const copy = new Uint8Array(options.data.byteLength)
    copy.set(options.data)
    form.set('file', new Blob([copy]), options.fileName)

    const response = await rawFetch(
      baseUrl,
      path,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: form,
      },
      FEISHU_FILE_UPLOAD_TIMEOUT_MS,
      signal,
    )
    try {
      const answer = await unwrapEnvelope<FeishuEnvelope & { data?: { file_key?: string } }>(path, response)
      const fileKey = answer.data?.file_key?.trim() ?? ''
      if (!fileKey)
        throw new FeishuApiError(path, -1, 200, 'missing file_key in upload response', 'remote_rejected')
      return fileKey
    }
    catch (error) {
      if (attempt === 0 && error instanceof FeishuApiError && TOKEN_INVALID_CODES.has(error.feishuCode)) {
        invalidateTenantAccessToken(credentials)
        continue
      }
      throw error
    }
  }
  throw new FeishuApiError(path, -1, 401, 'token_refresh_exhausted', 'not_logged_in')
}

export async function uploadFeishuImage(
  credentials: ChatCredentials,
  data: Uint8Array,
  signal?: AbortSignal,
  fileName = 'image.png',
): Promise<string> {
  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  const path = '/open-apis/im/v1/images'
  const safeName = fileName.trim() || 'image.png'
  const lower = safeName.toLowerCase()
  const mimeType = lower.endsWith('.jpg') || lower.endsWith('.jpeg')
    ? 'image/jpeg'
    : lower.endsWith('.webp')
      ? 'image/webp'
      : lower.endsWith('.gif')
        ? 'image/gif'
        : 'image/png'

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getTenantAccessToken(credentials, signal)
    const form = new FormData()
    form.set('image_type', 'message')
    const copy = new Uint8Array(data.byteLength)
    copy.set(data)
    form.set('image', new Blob([copy], { type: mimeType }), safeName)

    const response = await rawFetch(
      baseUrl,
      path,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: form,
      },
      CHAT_IMAGE_TIMEOUT_MS,
      signal,
    )
    try {
      const answer = await unwrapEnvelope<FeishuEnvelope & { data?: { image_key?: string } }>(path, response)
      const imageKey = answer.data?.image_key?.trim() ?? ''
      if (!imageKey)
        throw new FeishuApiError(path, -1, 200, 'missing image_key in upload response', 'remote_rejected')
      return imageKey
    }
    catch (error) {
      if (attempt === 0 && error instanceof FeishuApiError && TOKEN_INVALID_CODES.has(error.feishuCode)) {
        invalidateTenantAccessToken(credentials)
        continue
      }
      throw error
    }
  }
  throw new FeishuApiError(path, -1, 401, 'token_refresh_exhausted', 'not_logged_in')
}
