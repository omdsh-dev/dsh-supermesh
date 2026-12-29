import type { ChatAttachmentRecord } from '@/channel/chat/types'
import type { ChatChannelId, ChatObserverConfig, ChatTriggerPolicy } from '@/types/chat'
import { now } from '@/channel/_shared/primitives'
import { formatAttachmentLines } from '@/channel/chat/media'
import { db } from '@/database'
import { formatActorDisplay, middleEllipsis, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

const BUFFER_KEY_PREFIX = 'passive_buffer:'
const TOPIC_BUFFER_SEPARATOR = '::topic:'
const DEFAULT_MAX_BUFFER_SIZE = 200
const DEFAULT_KEYWORD_COALESCE_SECONDS = 3
const KEYWORD_MAX_WAIT_MS = 8_000

export function passiveBufferKeyForMessage(message: {
  chatId: string
  chatMode?: 'group' | 'topic'
  platformThreadId?: string
  rootId?: string
  messageId: string
}): { bufferKey: string, topicKey?: string } {
  if (message.chatMode === 'topic' || message.platformThreadId) {
    const topicKey = (message.rootId || message.messageId).trim()
    if (topicKey)
      return { bufferKey: `${message.chatId}${TOPIC_BUFFER_SEPARATOR}${topicKey}`, topicKey }
  }
  return { bufferKey: message.chatId }
}

export function extractChatIdFromBufferKey(bufferKey: string): string {
  const sepIndex = bufferKey.indexOf(TOPIC_BUFFER_SEPARATOR)
  return sepIndex >= 0 ? bufferKey.slice(0, sepIndex) : bufferKey
}

export interface BufferedChatMessage {
  messageId: string
  senderId: string
  senderName: string
  text: string
  createdAt: string
  rootId?: string
  replyToMessageId?: string
  platformThreadId?: string
  imagePaths?: string[]
  attachments?: ChatAttachmentRecord[]
}

export interface PassiveGroupBufferState {
  chatId: string
  bufferKey?: string
  topicKey?: string
  platformThreadId?: string
  chatTitle?: string
  firstAtMs: number
  lastAtMs: number
  anchorMessageId: string
  anchorRootId?: string
  keywordMatchedAtMs?: number
  matchedKeywords?: string[]
  messages: BufferedChatMessage[]
}

export interface BufferReadinessPolicy {
  passiveIntervalSeconds: number
  passiveMessageCount: number
  observer?: Partial<Pick<ChatObserverConfig, 'quietSeconds' | 'forceMessageCount' | 'forceWaitSeconds' | 'keywordCoalesceSeconds'>>
  quietSeconds?: number
  forceMessageCount?: number
  forceWaitSeconds?: number
  keywordCoalesceSeconds?: number
}

export type BufferReadinessReason
  = | 'empty'
    | 'below_threshold'
    | 'quiet_debounce'
    | 'keyword_coalesce'
    | 'keyword'
    | 'count'
    | 'interval'
    | 'force_count'
    | 'force_wait'

export interface BufferReadiness {
  ready: boolean
  forced: boolean
  reason: BufferReadinessReason
}

function parseAtMs(iso: string): number {
  const parsed = Date.parse(iso)
  return Number.isFinite(parsed) ? parsed : Date.now()
}

export function appendBufferedMessage(
  state: PassiveGroupBufferState | undefined,
  message: BufferedChatMessage,
  options?: { chatTitle?: string, maxBufferSize?: number },
): PassiveGroupBufferState {
  const maxSize = options?.maxBufferSize ?? DEFAULT_MAX_BUFFER_SIZE
  const msgMs = parseAtMs(message.createdAt)

  if (!state || state.messages.length === 0) {
    const anchorRootId = message.rootId ?? state?.topicKey
    const platformThreadId = message.platformThreadId ?? state?.platformThreadId
    return {
      chatId: state?.chatId ?? '',
      ...(state?.bufferKey ? { bufferKey: state.bufferKey } : {}),
      ...(state?.topicKey ? { topicKey: state.topicKey } : {}),
      ...(platformThreadId ? { platformThreadId } : {}),
      ...(options?.chatTitle || state?.chatTitle ? { chatTitle: options?.chatTitle ?? state?.chatTitle } : {}),
      firstAtMs: msgMs,
      lastAtMs: msgMs,
      anchorMessageId: message.messageId,
      ...(anchorRootId ? { anchorRootId } : {}),
      messages: [message],
    }
  }

  if (state.messages.some(existing => existing.messageId === message.messageId)) {
    return {
      ...state,
      ...(options?.chatTitle ? { chatTitle: options.chatTitle } : {}),
    }
  }

  const nextMessages = [...state.messages, message]
  const trimmed = nextMessages.length > maxSize ? nextMessages.slice(nextMessages.length - maxSize) : nextMessages
  const platformThreadId = message.platformThreadId ?? state.platformThreadId
  return {
    chatId: state.chatId,
    ...(state.bufferKey ? { bufferKey: state.bufferKey } : {}),
    ...(state.topicKey ? { topicKey: state.topicKey } : {}),
    ...(platformThreadId ? { platformThreadId } : {}),
    ...(options?.chatTitle || state.chatTitle ? { chatTitle: options?.chatTitle ?? state.chatTitle } : {}),
    firstAtMs: state.firstAtMs,
    lastAtMs: Math.max(state.lastAtMs, msgMs),
    anchorMessageId: message.messageId,
    anchorRootId: message.rootId ?? state.anchorRootId ?? state.topicKey,
    ...(state.keywordMatchedAtMs !== undefined ? { keywordMatchedAtMs: state.keywordMatchedAtMs } : {}),
    ...(state.matchedKeywords?.length ? { matchedKeywords: [...state.matchedKeywords] } : {}),
    messages: trimmed,
  }
}

export function isBufferDue(
  state: PassiveGroupBufferState | undefined,
  policy: Pick<ChatTriggerPolicy, 'passiveIntervalSeconds' | 'passiveMessageCount'>,
  nowMs = Date.now(),
): boolean {
  if (!state || state.messages.length === 0)
    return false
  return (
    (policy.passiveMessageCount > 0 && state.messages.length >= policy.passiveMessageCount)
    || (policy.passiveIntervalSeconds > 0 && nowMs - state.firstAtMs >= policy.passiveIntervalSeconds * 1000)
  )
}

export function evaluateBufferReadiness(
  state: PassiveGroupBufferState | undefined,
  policy: BufferReadinessPolicy,
  nowMs = Date.now(),
): BufferReadiness {
  if (!state || state.messages.length === 0)
    return { ready: false, forced: false, reason: 'empty' }

  const count = state.messages.length
  const quietSeconds = policy.observer?.quietSeconds ?? policy.quietSeconds ?? 0
  const forceMessageCount = policy.observer?.forceMessageCount ?? policy.forceMessageCount ?? 0
  const forceWaitSeconds = policy.observer?.forceWaitSeconds ?? policy.forceWaitSeconds ?? 0
  const keywordCoalesceSeconds = policy.observer?.keywordCoalesceSeconds ?? policy.keywordCoalesceSeconds ?? DEFAULT_KEYWORD_COALESCE_SECONDS

  if (state.keywordMatchedAtMs !== undefined) {
    const coalesceMs = Math.max(0, keywordCoalesceSeconds) * 1000
    const maxWaitMs = Math.max(coalesceMs, KEYWORD_MAX_WAIT_MS)
    if (coalesceMs === 0 || nowMs - state.lastAtMs >= coalesceMs || nowMs - state.keywordMatchedAtMs >= maxWaitMs)
      return { ready: true, forced: true, reason: 'keyword' }
    return { ready: false, forced: false, reason: 'keyword_coalesce' }
  }

  if (forceMessageCount > 0 && count >= forceMessageCount)
    return { ready: true, forced: true, reason: 'force_count' }

  const countEligible = policy.passiveMessageCount > 0 && count >= policy.passiveMessageCount
  const intervalEligible = policy.passiveIntervalSeconds > 0 && nowMs - state.firstAtMs >= policy.passiveIntervalSeconds * 1000
  if (!countEligible && !intervalEligible)
    return { ready: false, forced: false, reason: 'below_threshold' }

  if (forceWaitSeconds > 0) {
    const forceWaitMs = countEligible
      ? forceWaitSeconds * 1000
      : Math.max(policy.passiveIntervalSeconds, forceWaitSeconds) * 1000
    if (nowMs - state.firstAtMs >= forceWaitMs)
      return { ready: true, forced: true, reason: 'force_wait' }
  }

  if (quietSeconds > 0 && nowMs - state.lastAtMs < quietSeconds * 1000)
    return { ready: false, forced: false, reason: 'quiet_debounce' }

  return {
    ready: true,
    forced: false,
    reason: countEligible ? 'count' : 'interval',
  }
}

export function removeSnapshotMessages(
  state: PassiveGroupBufferState,
  consumedMessageIds: Iterable<string>,
): PassiveGroupBufferState {
  const consumed = consumedMessageIds instanceof Set
    ? consumedMessageIds
    : new Set(consumedMessageIds)
  const remaining = state.messages.filter(item => !consumed.has(item.messageId))
  if (remaining.length === 0) {
    return {
      chatId: state.chatId,
      ...(state.bufferKey ? { bufferKey: state.bufferKey } : {}),
      ...(state.topicKey ? { topicKey: state.topicKey } : {}),
      ...(state.platformThreadId ? { platformThreadId: state.platformThreadId } : {}),
      ...(state.chatTitle ? { chatTitle: state.chatTitle } : {}),
      firstAtMs: 0,
      lastAtMs: 0,
      anchorMessageId: '',
      messages: [],
    }
  }

  let firstAtMs = Number.POSITIVE_INFINITY
  let lastAtMs = Number.NEGATIVE_INFINITY
  let anchorRootId: string | undefined = state.topicKey
  let platformThreadId: string | undefined = state.platformThreadId
  for (const item of remaining) {
    const ms = parseAtMs(item.createdAt)
    if (ms < firstAtMs)
      firstAtMs = ms
    if (ms > lastAtMs)
      lastAtMs = ms
    if (item.rootId)
      anchorRootId = item.rootId
    if (item.platformThreadId)
      platformThreadId = item.platformThreadId
  }
  const lastMsg = remaining.at(-1)!
  return {
    chatId: state.chatId,
    ...(state.bufferKey ? { bufferKey: state.bufferKey } : {}),
    ...(state.topicKey ? { topicKey: state.topicKey } : {}),
    ...(platformThreadId ? { platformThreadId } : {}),
    ...(state.chatTitle ? { chatTitle: state.chatTitle } : {}),
    firstAtMs,
    lastAtMs,
    anchorMessageId: lastMsg.messageId,
    ...(anchorRootId ? { anchorRootId } : {}),
    messages: remaining,
  }
}

export function formatPassiveBatchText(state: PassiveGroupBufferState): string {
  const fallbackGroup = middleEllipsis(state.chatId, { head: 8, tail: 6 })
  const groupLabel = state.chatTitle ? sanitizeChatTitle(state.chatTitle, fallbackGroup) : fallbackGroup
  const header = `[群聊被动聚合：${groupLabel}，共 ${state.messages.length} 条消息]`

  const lines = state.messages.map((item) => {
    const actor = formatActorDisplay(item.senderName, item.senderId)
    const cleanText = sanitizeChatText(item.text).trim()
    const parts: string[] = []
    if (cleanText)
      parts.push(`[${item.createdAt}] ${actor}: ${cleanText}`)
    else
      parts.push(`[${item.createdAt}] ${actor}:`)
    if (item.imagePaths?.length) {
      for (const path of item.imagePaths)
        parts.push(`[图片附件: ${path}]`)
    }
    if (item.attachments?.length) {
      const lines = formatAttachmentLines(item.attachments)
      if (lines)
        parts.push(lines)
    }
    return parts.join('\n')
  })

  return [header, ...lines].join('\n')
}

function parseStoredBuffer(raw: string, fallbackKey: string): PassiveGroupBufferState | undefined {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return undefined
    const obj = parsed as Record<string, unknown>
    if (!Array.isArray(obj.messages) || typeof obj.firstAtMs !== 'number' || typeof obj.anchorMessageId !== 'string')
      return undefined
    const bufferKey = typeof obj.bufferKey === 'string' && obj.bufferKey ? obj.bufferKey : fallbackKey
    const chatId = typeof obj.chatId === 'string' && obj.chatId ? obj.chatId : extractChatIdFromBufferKey(bufferKey)
    const sepIdx = bufferKey.indexOf(TOPIC_BUFFER_SEPARATOR)
    const derivedTopicKey = sepIdx >= 0 ? bufferKey.slice(sepIdx + TOPIC_BUFFER_SEPARATOR.length) : undefined
    const topicKey = typeof obj.topicKey === 'string' && obj.topicKey ? obj.topicKey : derivedTopicKey
    return {
      chatId,
      ...(bufferKey !== chatId ? { bufferKey } : {}),
      ...(topicKey ? { topicKey } : {}),
      ...(typeof obj.platformThreadId === 'string' && obj.platformThreadId ? { platformThreadId: obj.platformThreadId } : {}),
      ...(typeof obj.chatTitle === 'string' && obj.chatTitle ? { chatTitle: obj.chatTitle } : {}),
      firstAtMs: obj.firstAtMs,
      lastAtMs: typeof obj.lastAtMs === 'number' ? obj.lastAtMs : obj.firstAtMs,
      anchorMessageId: obj.anchorMessageId,
      ...(typeof obj.anchorRootId === 'string' && obj.anchorRootId ? { anchorRootId: obj.anchorRootId } : (topicKey ? { anchorRootId: topicKey } : {})),
      ...(typeof obj.keywordMatchedAtMs === 'number' && Number.isFinite(obj.keywordMatchedAtMs) ? { keywordMatchedAtMs: obj.keywordMatchedAtMs } : {}),
      ...(Array.isArray(obj.matchedKeywords) && obj.matchedKeywords.length > 0
        ? { matchedKeywords: obj.matchedKeywords.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) }
        : {}),
      messages: obj.messages as BufferedChatMessage[],
    }
  }
  catch {
    return undefined
  }
}

export async function readPassiveBuffer(
  channelId: ChatChannelId,
  bufferKey: string,
): Promise<PassiveGroupBufferState | undefined> {
  const row = await db.sourceState.find(channelId, `${BUFFER_KEY_PREFIX}${bufferKey}`)
  if (!row)
    return undefined
  return parseStoredBuffer(row.value, bufferKey)
}

export async function writePassiveBuffer(
  channelId: ChatChannelId,
  bufferKey: string,
  state: PassiveGroupBufferState,
): Promise<void> {
  const chatId = state.chatId || extractChatIdFromBufferKey(bufferKey)
  const normalized: PassiveGroupBufferState = {
    ...state,
    chatId,
    ...(bufferKey !== chatId ? { bufferKey } : {}),
  }
  await db.sourceState.set(channelId, `${BUFFER_KEY_PREFIX}${bufferKey}`, JSON.stringify(normalized), now())
}

export async function clearPassiveBuffer(channelId: ChatChannelId, bufferKey: string): Promise<void> {
  await db.sourceState.remove(channelId, `${BUFFER_KEY_PREFIX}${bufferKey}`)
}

export async function listBufferedChats(channelId: ChatChannelId): Promise<PassiveGroupBufferState[]> {
  const rows = await db.sourceState.listByChannel(channelId)
  const result: PassiveGroupBufferState[] = []
  for (const row of rows) {
    if (!row.name.startsWith(BUFFER_KEY_PREFIX))
      continue
    const bufferKey = row.name.slice(BUFFER_KEY_PREFIX.length)
    const parsed = parseStoredBuffer(row.value, bufferKey)
    if (parsed && parsed.messages.length > 0)
      result.push(parsed)
  }
  return result
}
