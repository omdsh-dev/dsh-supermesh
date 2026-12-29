import type { ChannelItem } from '@/channel/_shared/types'
import type { BufferedChatMessage } from '@/channel/chat/buffer'
import type { ChatAttachmentRecord, ChatHistoryItem, ChatReadOptions } from '@/channel/chat/types'
import type {
  ChatDismissedRange,
  ChatKnownMember,
  ChatObserverCriteria,
  ChatObserverCriteriaChangeRecord,
  ChatObserverRunRecord,
  ChatRoomMeta,
  ChatScope,
  MessagingChannelId,
} from '@/types/chat'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { formatAttachmentLines } from '@/channel/chat/media'
import { db } from '@/database'
import { isSyntheticChatTitle, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export const MAX_CHAT_ARCHIVE_MESSAGES = 400
export const MAX_WATERMARK_TAIL = 2
export const MAX_DISMISSED_RANGES = 100
export const MAX_SEARCH_REGEX_LENGTH = 200
export const MAX_OBSERVER_RUNS = 100
export const MAX_OBSERVER_CRITERIA_CHANGES = 50
export const MAX_KNOWN_MEMBERS = 500

const ARCHIVE_KEY_PREFIX = 'chat_archive:'
const ROOM_META_KEY_PREFIX = 'chat_meta:'
const KNOWN_MEMBERS_KEY = 'chat_members'
const WATERMARK_KEY_PREFIX = 'observer_watermark:'
const DISMISSED_KEY_PREFIX = 'chat_dismissed:'
const OBSERVER_RUNS_KEY_PREFIX = 'observer_runs:'
const OBSERVER_CRITERIA_CHANGES_KEY = 'observer_criteria_changes'
const MAX_DISMISSED_REASON_LENGTH = 160
const MAX_PREVIEW_LENGTH = 140

const stateLocks = new Map<string, Promise<unknown>>()

export interface ArchivedChatMessage {
  messageId: string
  senderId: string
  senderName: string
  isBot?: boolean
  scope?: ChatScope
  mentionedBot?: boolean
  triggerId?: string
  threadId?: string
  kind?: 'notice' | 'ask' | 'approval'
  text: string
  createdAt: string
  replyToMessageId?: string
  rootId?: string
  parentId?: string
  url?: string
  imagePaths?: string[]
  attachments?: ChatAttachmentRecord[]
}

export interface ChatObserverWatermark {
  lastMessageId: string
  lastAt: string
  tail: BufferedChatMessage[]
}

export interface RenderChatHistoryOptions extends ChatReadOptions {
  fallbackUrl?: string
}

function serializeArchiveState<T>(channelId: MessagingChannelId, chatId: string, fn: () => Promise<T>): Promise<T> {
  const lockKey = `${channelId}:${chatId}`
  const prev = stateLocks.get(lockKey) ?? Promise.resolve()
  const task = prev.then(fn)
  const barrier = task.then(() => undefined, () => undefined)
  stateLocks.set(lockKey, barrier)
  return task.finally(() => {
    if (stateLocks.get(lockKey) === barrier)
      stateLocks.delete(lockKey)
  })
}

function normalizeIso(value: string | undefined): string {
  if (!value)
    return now()
  const numeric = Number(value)
  if (Number.isFinite(numeric) && numeric > 0) {
    const ms = numeric < 10_000_000_000 ? numeric * 1000 : numeric
    return new Date(ms).toISOString()
  }
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value
}

function parseAttachmentRecords(value: unknown): ChatAttachmentRecord[] | undefined {
  if (!Array.isArray(value))
    return undefined
  const records: ChatAttachmentRecord[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      continue
    const obj = entry as Record<string, unknown>
    const kind: ChatAttachmentRecord['kind'] = obj.kind === 'audio' || obj.kind === 'video' ? obj.kind : 'file'
    const fileName = typeof obj.fileName === 'string' && obj.fileName.trim() ? obj.fileName.trim() : undefined
    const mimeType = typeof obj.mimeType === 'string' && obj.mimeType.trim() ? obj.mimeType.trim() : undefined
    const size = typeof obj.size === 'number' && Number.isFinite(obj.size) && obj.size >= 0 ? obj.size : undefined
    const localPath = typeof obj.localPath === 'string' && obj.localPath.trim() ? obj.localPath.trim() : undefined
    const error = typeof obj.error === 'string' && obj.error.trim() ? obj.error.trim() : undefined
    if (!fileName && !localPath && !error)
      continue
    records.push({
      kind,
      ...(fileName ? { fileName } : {}),
      ...(mimeType ? { mimeType } : {}),
      ...(size !== undefined ? { size } : {}),
      ...(localPath ? { localPath } : {}),
      ...(error ? { error } : {}),
    })
  }
  return records.length > 0 ? records : undefined
}

function parseArchiveArray(raw: string): ArchivedChatMessage[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    const items: ArchivedChatMessage[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        continue
      const obj = entry as Record<string, unknown>
      if (typeof obj.messageId !== 'string' || !obj.messageId || typeof obj.createdAt !== 'string')
        continue
      const attachments = parseAttachmentRecords(obj.attachments)
      items.push({
        messageId: obj.messageId,
        senderId: typeof obj.senderId === 'string' ? obj.senderId : '',
        senderName: typeof obj.senderName === 'string' ? obj.senderName : '',
        ...(typeof obj.isBot === 'boolean' ? { isBot: obj.isBot } : {}),
        ...(obj.scope === 'group' || obj.scope === 'direct' ? { scope: obj.scope } : {}),
        ...(typeof obj.mentionedBot === 'boolean' ? { mentionedBot: obj.mentionedBot } : {}),
        ...(typeof obj.triggerId === 'string' && obj.triggerId ? { triggerId: obj.triggerId } : {}),
        ...(typeof obj.threadId === 'string' && obj.threadId ? { threadId: obj.threadId } : {}),
        ...(obj.kind === 'notice' || obj.kind === 'ask' || obj.kind === 'approval' ? { kind: obj.kind } : {}),
        text: typeof obj.text === 'string' ? obj.text : '',
        createdAt: obj.createdAt,
        ...(typeof obj.replyToMessageId === 'string' && obj.replyToMessageId ? { replyToMessageId: obj.replyToMessageId } : {}),
        ...(typeof obj.rootId === 'string' && obj.rootId ? { rootId: obj.rootId } : {}),
        ...(typeof obj.parentId === 'string' && obj.parentId ? { parentId: obj.parentId } : {}),
        ...(typeof obj.url === 'string' && obj.url ? { url: obj.url } : {}),
        ...(Array.isArray(obj.imagePaths) ? { imagePaths: obj.imagePaths.filter((p): p is string => typeof p === 'string') } : {}),
        ...(attachments ? { attachments } : {}),
      })
    }
    return items
  }
  catch {
    return []
  }
}

async function readArchiveUnlocked(channelId: MessagingChannelId, chatId: string): Promise<ArchivedChatMessage[]> {
  const row = await db.sourceState.find(channelId, `${ARCHIVE_KEY_PREFIX}${chatId}`)
  if (!row)
    return []
  return parseArchiveArray(row.value)
}

function mergeIntoArchive(
  existing: readonly ArchivedChatMessage[],
  incoming: readonly ArchivedChatMessage[],
  maxMessages: number,
): ArchivedChatMessage[] {
  const byId = new Map<string, ArchivedChatMessage>()
  for (const item of existing)
    byId.set(item.messageId, item)
  for (const item of incoming) {
    if (!item.messageId)
      continue
    const prior = byId.get(item.messageId)
    byId.set(item.messageId, {
      ...prior,
      ...item,
      createdAt: normalizeIso(item.createdAt),
    })
  }
  const sorted = [...byId.values()].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.messageId.localeCompare(b.messageId),
  )
  return sorted.length > maxMessages ? sorted.slice(sorted.length - maxMessages) : sorted
}

export async function readChatArchive(channelId: MessagingChannelId, chatId: string): Promise<ArchivedChatMessage[]> {
  return readArchiveUnlocked(channelId, chatId)
}

export async function recordChatArchiveMessage(
  channelId: MessagingChannelId,
  chatId: string,
  message: ArchivedChatMessage,
  maxMessages = MAX_CHAT_ARCHIVE_MESSAGES,
): Promise<ArchivedChatMessage[]> {
  return recordChatArchiveBatch(channelId, chatId, [message], maxMessages)
}

export async function recordChatArchiveBatch(
  channelId: MessagingChannelId,
  chatId: string,
  messages: readonly ArchivedChatMessage[],
  maxMessages = MAX_CHAT_ARCHIVE_MESSAGES,
): Promise<ArchivedChatMessage[]> {
  if (messages.length === 0)
    return readArchiveUnlocked(channelId, chatId)
  return serializeArchiveState(channelId, chatId, async () => {
    const current = await readArchiveUnlocked(channelId, chatId)
    const next = mergeIntoArchive(current, messages, maxMessages)
    await db.sourceState.set(channelId, `${ARCHIVE_KEY_PREFIX}${chatId}`, JSON.stringify(next), now())
    return next
  })
}

export async function listArchivedChatIds(channelId: MessagingChannelId): Promise<string[]> {
  const rows = await db.sourceState.listByChannel(channelId)
  const ids: string[] = []
  for (const row of rows) {
    if (!row.name.startsWith(ARCHIVE_KEY_PREFIX))
      continue
    const chatId = row.name.slice(ARCHIVE_KEY_PREFIX.length).trim()
    if (chatId)
      ids.push(chatId)
  }
  return ids
}

function parseRoomMeta(raw: string, fallbackChatId: string): ChatRoomMeta | undefined {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return undefined
    const obj = parsed as Record<string, unknown>
    const chatId = typeof obj.chatId === 'string' && obj.chatId.trim() ? obj.chatId.trim() : fallbackChatId
    const scope: ChatScope = obj.scope === 'direct' ? 'direct' : 'group'
    const chatMode = obj.chatMode === 'topic' ? 'topic' as const : (obj.chatMode === 'group' ? 'group' as const : undefined)
    return {
      chatId,
      scope,
      ...(chatMode ? { chatMode } : {}),
      ...(typeof obj.title === 'string' && obj.title.trim() ? { title: obj.title.trim() } : {}),
      ...(typeof obj.lastMessageAt === 'string' && obj.lastMessageAt ? { lastMessageAt: obj.lastMessageAt } : {}),
      ...(typeof obj.lastMessagePreview === 'string' && obj.lastMessagePreview ? { lastMessagePreview: obj.lastMessagePreview } : {}),
      ...(typeof obj.lastSenderName === 'string' && obj.lastSenderName ? { lastSenderName: obj.lastSenderName } : {}),
    }
  }
  catch {
    return undefined
  }
}

export async function readChatRoomMeta(channelId: MessagingChannelId, chatId: string): Promise<ChatRoomMeta | undefined> {
  const row = await db.sourceState.find(channelId, `${ROOM_META_KEY_PREFIX}${chatId}`)
  if (!row)
    return undefined
  return parseRoomMeta(row.value, chatId)
}

export async function listChatRoomMetas(channelId: MessagingChannelId): Promise<ChatRoomMeta[]> {
  const rows = await db.sourceState.listByChannel(channelId)
  const items: ChatRoomMeta[] = []
  for (const row of rows) {
    if (!row.name.startsWith(ROOM_META_KEY_PREFIX))
      continue
    const chatId = row.name.slice(ROOM_META_KEY_PREFIX.length)
    const parsed = parseRoomMeta(row.value, chatId)
    if (parsed)
      items.push(parsed)
  }
  return items
}

export async function recordChatRoomMeta(channelId: MessagingChannelId, meta: ChatRoomMeta): Promise<ChatRoomMeta> {
  const chatId = meta.chatId.trim()
  return serializeArchiveState(channelId, `meta:${chatId}`, async () => {
    const existing = await readChatRoomMeta(channelId, chatId)
    const incomingAt = meta.lastMessageAt ? normalizeIso(meta.lastMessageAt) : undefined
    const keepIncomingMessage = Boolean(
      incomingAt && (!existing?.lastMessageAt || incomingAt >= existing.lastMessageAt),
    )
    const preview = meta.lastMessagePreview ? sanitizeChatText(meta.lastMessagePreview).replace(/\s+/g, ' ').trim().slice(0, MAX_PREVIEW_LENGTH) : undefined
    const incomingTitle = meta.title ? sanitizeChatTitle(meta.title) : ''
    const existingTitle = existing?.title ? sanitizeChatTitle(existing.title) : ''
    const mergedTitle = incomingTitle && (!isSyntheticChatTitle(incomingTitle) || isSyntheticChatTitle(existingTitle))
      ? incomingTitle
      : (existingTitle || incomingTitle)
    const mergedChatMode = meta.chatMode ?? existing?.chatMode
    const merged: ChatRoomMeta = {
      chatId,
      scope: meta.scope ?? existing?.scope ?? 'group',
      ...(mergedChatMode ? { chatMode: mergedChatMode } : {}),
      ...(mergedTitle ? { title: mergedTitle } : {}),
      ...(keepIncomingMessage
        ? {
            lastMessageAt: incomingAt,
            ...(preview ? { lastMessagePreview: preview } : existing?.lastMessagePreview ? { lastMessagePreview: existing.lastMessagePreview } : {}),
            ...(meta.lastSenderName?.trim() ? { lastSenderName: meta.lastSenderName.trim() } : existing?.lastSenderName ? { lastSenderName: existing.lastSenderName } : {}),
          }
        : {
            ...(existing?.lastMessageAt ? { lastMessageAt: existing.lastMessageAt } : {}),
            ...(existing?.lastMessagePreview ? { lastMessagePreview: existing.lastMessagePreview } : {}),
            ...(existing?.lastSenderName ? { lastSenderName: existing.lastSenderName } : {}),
          }),
    }
    await db.sourceState.set(channelId, `${ROOM_META_KEY_PREFIX}${chatId}`, JSON.stringify(merged), now())
    return merged
  })
}

function parseObserverRunArray(raw: string): ChatObserverRunRecord[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    const items: ChatObserverRunRecord[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        continue
      const obj = entry as Record<string, unknown>
      if (
        typeof obj.id !== 'string'
        || typeof obj.channelId !== 'string'
        || typeof obj.chatId !== 'string'
        || typeof obj.startedAt !== 'string'
        || typeof obj.finishedAt !== 'string'
        || typeof obj.outcome !== 'string'
      ) {
        continue
      }
      items.push({
        id: obj.id,
        channelId: obj.channelId as MessagingChannelId,
        chatId: obj.chatId,
        ...(typeof obj.chatTitle === 'string' && obj.chatTitle ? { chatTitle: obj.chatTitle } : {}),
        startedAt: obj.startedAt,
        finishedAt: obj.finishedAt,
        durationMs: typeof obj.durationMs === 'number' && Number.isFinite(obj.durationMs) ? Math.max(0, Math.trunc(obj.durationMs)) : 0,
        triggerReason: (['count', 'interval', 'force_count', 'force_wait', 'manual'].includes(String(obj.triggerReason))
          ? obj.triggerReason
          : 'count') as ChatObserverRunRecord['triggerReason'],
        messageCount: typeof obj.messageCount === 'number' && Number.isFinite(obj.messageCount) ? Math.max(0, Math.trunc(obj.messageCount)) : 0,
        ...(typeof obj.fromMessageId === 'string' && obj.fromMessageId ? { fromMessageId: obj.fromMessageId } : {}),
        ...(typeof obj.toMessageId === 'string' && obj.toMessageId ? { toMessageId: obj.toMessageId } : {}),
        ...(typeof obj.fromAt === 'string' && obj.fromAt ? { fromAt: obj.fromAt } : {}),
        ...(typeof obj.toAt === 'string' && obj.toAt ? { toAt: obj.toAt } : {}),
        ...(typeof obj.model === 'string' && obj.model ? { model: obj.model } : {}),
        outcome: (['ignore', 'notify', 'suppressed', 'error'].includes(obj.outcome) ? obj.outcome : 'ignore') as ChatObserverRunRecord['outcome'],
        ...(obj.verdict === 'ignore' || obj.verdict === 'notify' ? { verdict: obj.verdict } : {}),
        ...(obj.urgency === 'normal' || obj.urgency === 'urgent' ? { urgency: obj.urgency } : {}),
        ...(typeof obj.suppressionReason === 'string' && obj.suppressionReason ? { suppressionReason: obj.suppressionReason } : {}),
        ...(typeof obj.title === 'string' && obj.title ? { title: obj.title } : {}),
        ...(typeof obj.summary === 'string' && obj.summary ? { summary: obj.summary } : {}),
        ...(Array.isArray(obj.keyQuotes) ? { keyQuotes: obj.keyQuotes.filter((q): q is string => typeof q === 'string') } : {}),
        reason: typeof obj.reason === 'string' ? obj.reason : '',
        ...(typeof obj.triggerId === 'string' && obj.triggerId ? { triggerId: obj.triggerId } : {}),
        ...(typeof obj.threadId === 'string' && obj.threadId ? { threadId: obj.threadId } : {}),
        ...(typeof obj.error === 'string' && obj.error ? { error: obj.error } : {}),
      })
    }
    return items
  }
  catch {
    return []
  }
}

async function readObserverRunsUnlocked(channelId: MessagingChannelId, chatId: string): Promise<ChatObserverRunRecord[]> {
  const row = await db.sourceState.find(channelId, `${OBSERVER_RUNS_KEY_PREFIX}${chatId}`)
  if (!row)
    return []
  return parseObserverRunArray(row.value)
}

export async function recordObserverRun(
  channelId: MessagingChannelId,
  chatId: string,
  run: ChatObserverRunRecord,
  maxRuns = MAX_OBSERVER_RUNS,
): Promise<ChatObserverRunRecord[]> {
  return serializeArchiveState(channelId, `runs:${chatId}`, async () => {
    const current = await readObserverRunsUnlocked(channelId, chatId)
    const next = [...current.filter(item => item.id !== run.id), run].sort(
      (a, b) => a.startedAt.localeCompare(b.startedAt),
    )
    const trimmed = next.length > maxRuns ? next.slice(next.length - maxRuns) : next
    await db.sourceState.set(channelId, `${OBSERVER_RUNS_KEY_PREFIX}${chatId}`, JSON.stringify(trimmed), now())
    return trimmed
  })
}

export async function readObserverRuns(
  channelId: MessagingChannelId,
  chatId: string,
  limit = MAX_OBSERVER_RUNS,
): Promise<ChatObserverRunRecord[]> {
  const items = await readObserverRunsUnlocked(channelId, chatId)
  const desc = [...items].reverse()
  return limit > 0 ? desc.slice(0, limit) : desc
}

export async function listRecentObserverRuns(
  channelId: MessagingChannelId,
  limit = 20,
): Promise<ChatObserverRunRecord[]> {
  const rows = await db.sourceState.listByChannel(channelId)
  const all: ChatObserverRunRecord[] = []
  for (const row of rows) {
    if (!row.name.startsWith(OBSERVER_RUNS_KEY_PREFIX))
      continue
    all.push(...parseObserverRunArray(row.value))
  }
  all.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  return limit > 0 ? all.slice(0, limit) : all
}

function parsePartialCriteria(raw: unknown): Partial<ChatObserverCriteria> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return {}
  const obj = raw as Record<string, unknown>
  const out: Partial<ChatObserverCriteria> = {}
  if (typeof obj.instructions === 'string')
    out.instructions = obj.instructions
  if (Array.isArray(obj.focusTopics))
    out.focusTopics = obj.focusTopics.filter((item): item is string => typeof item === 'string')
  if (Array.isArray(obj.ignoreTopics))
    out.ignoreTopics = obj.ignoreTopics.filter((item): item is string => typeof item === 'string')
  return out
}

function parseCriteriaChangeArray(raw: string): ChatObserverCriteriaChangeRecord[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    const items: ChatObserverCriteriaChangeRecord[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        continue
      const obj = entry as Record<string, unknown>
      if (typeof obj.id !== 'string' || typeof obj.channelId !== 'string' || typeof obj.at !== 'string')
        continue
      items.push({
        id: obj.id,
        channelId: obj.channelId as MessagingChannelId,
        ...(typeof obj.chatId === 'string' && obj.chatId ? { chatId: obj.chatId } : {}),
        scope: obj.scope === 'group' ? 'group' : 'channel',
        actor: obj.actor === 'reception' ? 'reception' : (obj.actor === 'orchestrator' || obj.actor === 'main' ? 'orchestrator' : 'human'),
        reason: typeof obj.reason === 'string' ? obj.reason : '',
        at: obj.at,
        before: parsePartialCriteria(obj.before),
        after: parsePartialCriteria(obj.after),
      })
    }
    return items
  }
  catch {
    return []
  }
}

export async function recordObserverCriteriaChange(
  channelId: MessagingChannelId,
  record: ChatObserverCriteriaChangeRecord,
  maxRecords = MAX_OBSERVER_CRITERIA_CHANGES,
): Promise<ChatObserverCriteriaChangeRecord[]> {
  return serializeArchiveState(channelId, 'criteria_changes', async () => {
    const row = await db.sourceState.find(channelId, OBSERVER_CRITERIA_CHANGES_KEY)
    const current = row ? parseCriteriaChangeArray(row.value) : []
    const next = [...current.filter(item => item.id !== record.id), record].sort(
      (a, b) => a.at.localeCompare(b.at),
    )
    const trimmed = next.length > maxRecords ? next.slice(next.length - maxRecords) : next
    await db.sourceState.set(channelId, OBSERVER_CRITERIA_CHANGES_KEY, JSON.stringify(trimmed), now())
    return trimmed
  })
}

export async function readObserverCriteriaChanges(
  channelId: MessagingChannelId,
  chatId?: string,
  limit = MAX_OBSERVER_CRITERIA_CHANGES,
): Promise<ChatObserverCriteriaChangeRecord[]> {
  const row = await db.sourceState.find(channelId, OBSERVER_CRITERIA_CHANGES_KEY)
  if (!row)
    return []
  const items = parseCriteriaChangeArray(row.value)
  const target = chatId?.trim()
  const filtered = target
    ? items.filter(item => item.scope === 'channel' || item.chatId === target)
    : items
  const desc = [...filtered].reverse()
  return limit > 0 ? desc.slice(0, limit) : desc
}

function parseWatermark(raw: string): ChatObserverWatermark | undefined {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return undefined
    const obj = parsed as Record<string, unknown>
    if (typeof obj.lastMessageId !== 'string' || typeof obj.lastAt !== 'string')
      return undefined
    const tail = Array.isArray(obj.tail)
      ? (obj.tail as BufferedChatMessage[]).slice(-MAX_WATERMARK_TAIL)
      : []
    return {
      lastMessageId: obj.lastMessageId,
      lastAt: obj.lastAt,
      tail,
    }
  }
  catch {
    return undefined
  }
}

async function readWatermarkUnlocked(channelId: MessagingChannelId, chatId: string): Promise<ChatObserverWatermark | undefined> {
  const row = await db.sourceState.find(channelId, `${WATERMARK_KEY_PREFIX}${chatId}`)
  if (!row)
    return undefined
  return parseWatermark(row.value)
}

export async function readObserverWatermark(
  channelId: MessagingChannelId,
  chatId: string,
): Promise<ChatObserverWatermark | undefined> {
  return readWatermarkUnlocked(channelId, chatId)
}

export async function advanceObserverWatermark(
  channelId: MessagingChannelId,
  chatId: string,
  messages: readonly BufferedChatMessage[],
): Promise<ChatObserverWatermark | undefined> {
  if (messages.length === 0)
    return readWatermarkUnlocked(channelId, chatId)
  return serializeArchiveState(channelId, chatId, async () => {
    const current = await readWatermarkUnlocked(channelId, chatId)
    const byId = new Map<string, BufferedChatMessage>()
    for (const item of current?.tail ?? [])
      byId.set(item.messageId, item)
    for (const item of messages) {
      if (item.messageId)
        byId.set(item.messageId, { ...item, createdAt: normalizeIso(item.createdAt) })
    }
    const combined = [...byId.values()].sort(
      (a, b) => normalizeIso(a.createdAt).localeCompare(normalizeIso(b.createdAt)) || a.messageId.localeCompare(b.messageId),
    )
    const last = combined.at(-1)
    if (!last)
      return current
    const watermark: ChatObserverWatermark = {
      lastMessageId: last.messageId,
      lastAt: normalizeIso(last.createdAt),
      tail: combined.slice(-MAX_WATERMARK_TAIL),
    }
    await db.sourceState.set(channelId, `${WATERMARK_KEY_PREFIX}${chatId}`, JSON.stringify(watermark), now())
    return watermark
  })
}

function parseDismissedRanges(raw: string): ChatDismissedRange[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    const ranges: ChatDismissedRange[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        continue
      const obj = entry as Record<string, unknown>
      if (
        typeof obj.fromMessageId !== 'string'
        || typeof obj.toMessageId !== 'string'
        || typeof obj.fromAt !== 'string'
        || typeof obj.toAt !== 'string'
        || typeof obj.count !== 'number'
        || typeof obj.reason !== 'string'
      ) {
        continue
      }
      ranges.push({
        fromMessageId: obj.fromMessageId,
        toMessageId: obj.toMessageId,
        fromAt: obj.fromAt,
        toAt: obj.toAt,
        count: obj.count,
        reason: obj.reason,
      })
    }
    return ranges
  }
  catch {
    return []
  }
}

async function readDismissedUnlocked(channelId: MessagingChannelId, chatId: string): Promise<ChatDismissedRange[]> {
  const row = await db.sourceState.find(channelId, `${DISMISSED_KEY_PREFIX}${chatId}`)
  if (!row)
    return []
  return parseDismissedRanges(row.value)
}

function mergeDismissedReasons(left: string, right: string): string {
  const a = left.trim()
  const b = right.trim()
  if (!b || a === b || a.includes(b))
    return a || '无关闲聊'
  if (!a || b.includes(a))
    return b
  const combined = `${a}；${b}`
  return combined.length > MAX_DISMISSED_REASON_LENGTH
    ? `${combined.slice(0, MAX_DISMISSED_REASON_LENGTH - 1)}…`
    : combined
}

function areDismissedRangesAdjacent(
  prev: ChatDismissedRange,
  next: ChatDismissedRange,
  archive: readonly ArchivedChatMessage[],
): boolean {
  const prevEndIdx = archive.findIndex(item => item.messageId === prev.toMessageId)
  const nextStartIdx = archive.findIndex(item => item.messageId === next.fromMessageId)
  if (prevEndIdx >= 0 && nextStartIdx >= 0)
    return nextStartIdx === prevEndIdx + 1
  if (next.fromAt < prev.toAt)
    return false
  const hasIntervening = archive.some(item =>
    item.messageId !== prev.toMessageId
    && item.messageId !== next.fromMessageId
    && item.createdAt >= prev.toAt
    && item.createdAt <= next.fromAt,
  )
  return !hasIntervening
}

export async function readDismissedRanges(
  channelId: MessagingChannelId,
  chatId: string,
): Promise<ChatDismissedRange[]> {
  return readDismissedUnlocked(channelId, chatId)
}

export async function recordDismissedChitchat(
  channelId: MessagingChannelId,
  chatId: string,
  messages: readonly Pick<ArchivedChatMessage, 'messageId' | 'createdAt'>[],
  reason: string,
): Promise<ChatDismissedRange[]> {
  const valid = messages.filter(item => Boolean(item.messageId))
  if (valid.length === 0)
    return readDismissedUnlocked(channelId, chatId)

  return serializeArchiveState(channelId, chatId, async () => {
    const [existing, archive] = await Promise.all([
      readDismissedUnlocked(channelId, chatId),
      readArchiveUnlocked(channelId, chatId),
    ])
    const sorted = [...valid].sort(
      (a, b) => normalizeIso(a.createdAt).localeCompare(normalizeIso(b.createdAt)) || a.messageId.localeCompare(b.messageId),
    )
    const first = sorted[0]!
    const last = sorted.at(-1)!
    const incoming: ChatDismissedRange = {
      fromMessageId: first.messageId,
      toMessageId: last.messageId,
      fromAt: normalizeIso(first.createdAt),
      toAt: normalizeIso(last.createdAt),
      count: sorted.length,
      reason: (reason.trim() || '无关闲聊').slice(0, MAX_DISMISSED_REASON_LENGTH),
    }

    if (existing.some(r => r.fromMessageId === incoming.fromMessageId && r.toMessageId === incoming.toMessageId))
      return existing
    if (archive.length > 0) {
      const inStart = archive.findIndex(item => item.messageId === incoming.fromMessageId)
      const inEnd = archive.findIndex(item => item.messageId === incoming.toMessageId)
      if (inStart >= 0 && inEnd >= inStart) {
        const covered = existing.some((r) => {
          const rStart = archive.findIndex(item => item.messageId === r.fromMessageId)
          const rEnd = archive.findIndex(item => item.messageId === r.toMessageId)
          return rStart >= 0 && rEnd >= rStart && inStart >= rStart && inEnd <= rEnd
        })
        if (covered)
          return existing
      }
    }

    const prev = existing.at(-1)

    let nextRanges: ChatDismissedRange[]
    if (prev && areDismissedRangesAdjacent(prev, incoming, archive)) {
      const coalesced: ChatDismissedRange = {
        fromMessageId: prev.fromMessageId,
        toMessageId: incoming.toMessageId,
        fromAt: prev.fromAt <= incoming.fromAt ? prev.fromAt : incoming.fromAt,
        toAt: prev.toAt >= incoming.toAt ? prev.toAt : incoming.toAt,
        count: prev.count + incoming.count,
        reason: mergeDismissedReasons(prev.reason, incoming.reason),
      }
      nextRanges = [...existing.slice(0, -1), coalesced]
    }
    else {
      nextRanges = [...existing, incoming]
    }

    if (nextRanges.length > MAX_DISMISSED_RANGES)
      nextRanges = nextRanges.slice(nextRanges.length - MAX_DISMISSED_RANGES)

    await db.sourceState.set(channelId, `${DISMISSED_KEY_PREFIX}${chatId}`, JSON.stringify(nextRanges), now())
    return nextRanges
  })
}

export function compileSafeSearchRegex(pattern: string): RegExp {
  if (typeof pattern !== 'string' || pattern.trim().length === 0 || pattern.length > MAX_SEARCH_REGEX_LENGTH) {
    throw new ChannelError(
      'invalid_regex',
      undefined,
      undefined,
      `搜索正则不能为空且长度不得超过 ${MAX_SEARCH_REGEX_LENGTH} 字符`,
    )
  }
  try {
    return new RegExp(pattern, 'iu')
  }
  catch (error) {
    throw new ChannelError(
      'invalid_regex',
      undefined,
      undefined,
      error instanceof Error ? error.message : '无效的正则表达式',
    )
  }
}

export function formatChatMessageBody(message: Pick<ArchivedChatMessage, 'text' | 'imagePaths' | 'attachments'> | ChatHistoryItem): string {
  const imagePaths = 'imagePaths' in message ? message.imagePaths : undefined
  const attachments = 'attachments' in message ? message.attachments : undefined
  const lines = [
    ...(imagePaths?.length ? imagePaths.map(path => `[图片附件: ${path}]`) : []),
    formatAttachmentLines(attachments),
  ].filter(Boolean)
  if (lines.length === 0)
    return message.text
  return message.text.trim() ? `${message.text}\n${lines.join('\n')}` : lines.join('\n')
}

function toChannelItem(message: ArchivedChatMessage | ChatHistoryItem, fallbackUrl: string): ChannelItem {
  const ts = normalizeIso(message.createdAt)
  const replyTo = message.replyToMessageId ?? message.parentId
  return {
    id: message.messageId,
    kind: 'message',
    actor: message.senderName || message.senderId,
    body: formatChatMessageBody(message),
    url: message.url ?? fallbackUrl,
    createdAt: ts,
    updatedAt: ts,
    ...(replyTo ? { replyTo } : {}),
  }
}

export function mapDismissedIndices(
  messages: readonly (ArchivedChatMessage | ChatHistoryItem)[],
  dismissedRanges: readonly ChatDismissedRange[],
): Map<number, ChatDismissedRange> {
  const indexToRange = new Map<number, ChatDismissedRange>()
  if (messages.length === 0 || dismissedRanges.length === 0)
    return indexToRange

  const idToIndex = new Map<string, number>()
  messages.forEach((msg, idx) => {
    idToIndex.set(msg.messageId, idx)
  })

  for (const range of dismissedRanges) {
    const fromIdx = idToIndex.get(range.fromMessageId)
    const toIdx = idToIndex.get(range.toMessageId)
    if (fromIdx !== undefined && toIdx !== undefined && toIdx >= fromIdx) {
      for (let i = fromIdx; i <= toIdx; i++)
        indexToRange.set(i, range)
      continue
    }
    if (fromIdx === undefined && toIdx !== undefined) {
      for (let i = 0; i <= toIdx; i++) {
        const ts = normalizeIso(messages[i]!.createdAt)
        if (ts >= range.fromAt && ts <= range.toAt)
          indexToRange.set(i, range)
      }
      indexToRange.set(toIdx, range)
      continue
    }
    if (fromIdx !== undefined && toIdx === undefined) {
      indexToRange.set(fromIdx, range)
      for (let i = fromIdx + 1; i < messages.length; i++) {
        const ts = normalizeIso(messages[i]!.createdAt)
        if (ts >= range.fromAt && ts <= range.toAt)
          indexToRange.set(i, range)
      }
    }
  }
  return indexToRange
}

export function renderChatHistoryItems(
  messages: readonly (ArchivedChatMessage | ChatHistoryItem)[],
  dismissedRanges: readonly ChatDismissedRange[],
  options?: RenderChatHistoryOptions,
): ChannelItem[] {
  const includeDismissed = Boolean(options?.includeDismissed)
  const fallbackUrl = options?.fallbackUrl ?? ''
  const regex = options?.pattern !== undefined ? compileSafeSearchRegex(options.pattern) : null
  const dismissedByIndex = mapDismissedIndices(messages, dismissedRanges)

  if (regex) {
    const matched: ChannelItem[] = []
    for (let i = 0; i < messages.length; i++) {
      if (!includeDismissed && dismissedByIndex.has(i))
        continue
      const msg = messages[i]!
      const body = formatChatMessageBody(msg)
      const actor = msg.senderName || msg.senderId
      if (regex.test(body) || regex.test(actor))
        matched.push(toChannelItem(msg, fallbackUrl))
    }
    return matched
  }

  if (includeDismissed)
    return messages.map(msg => toChannelItem(msg, fallbackUrl))

  const items: ChannelItem[] = []
  let i = 0
  while (i < messages.length) {
    const firstRange = dismissedByIndex.get(i)
    if (!firstRange) {
      items.push(toChannelItem(messages[i]!, fallbackUrl))
      i += 1
      continue
    }

    const startIdx = i
    const distinctRanges: ChatDismissedRange[] = []
    const seenRanges = new Set<ChatDismissedRange>()
    while (i < messages.length && dismissedByIndex.has(i)) {
      const r = dismissedByIndex.get(i)!
      if (!seenRanges.has(r)) {
        seenRanges.add(r)
        distinctRanges.push(r)
      }
      i += 1
    }
    const endIdx = i - 1
    const runCount = endIdx - startIdx + 1
    const rangeCount = distinctRanges.reduce((sum, item) => sum + item.count, 0)
    const skippedCount = Math.max(runCount, rangeCount)
    const firstMsg = messages[startIdx]!
    const lastMsg = messages[endIdx]!
    const fromAt = distinctRanges[0]?.fromAt ?? normalizeIso(firstMsg.createdAt)
    const toAt = distinctRanges.at(-1)?.toAt ?? normalizeIso(lastMsg.createdAt)
    let mergedReason = ''
    for (const r of distinctRanges)
      mergedReason = mergedReason ? mergeDismissedReasons(mergedReason, r.reason) : r.reason
    const reason = mergedReason || '无关闲聊'

    items.push({
      id: `dismissed:${firstMsg.messageId}:${lastMsg.messageId}`,
      kind: 'message',
      actor: 'observer',
      body: `[已跳过 ${skippedCount} 条闲聊消息（${fromAt} ~ ${toAt}）：${reason}]`,
      url: fallbackUrl,
      createdAt: normalizeIso(fromAt),
      updatedAt: normalizeIso(toAt),
    })
  }

  return items
}

function parseKnownMembers(raw: string): ChatKnownMember[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    const items: ChatKnownMember[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        continue
      const obj = entry as Record<string, unknown>
      const senderId = typeof obj.senderId === 'string' ? obj.senderId.trim() : ''
      const chatId = typeof obj.chatId === 'string' ? obj.chatId.trim() : ''
      if (!senderId || !chatId)
        continue
      const senderName = typeof obj.senderName === 'string' && obj.senderName.trim() ? obj.senderName.trim() : senderId
      const scope: ChatScope = obj.scope === 'direct' ? 'direct' : 'group'
      const lastSeenAt = typeof obj.lastSeenAt === 'string' && obj.lastSeenAt ? obj.lastSeenAt : now()
      const lastDroppedReason = obj.lastDroppedReason === 'user_denied' || obj.lastDroppedReason === 'user_not_allowed'
        ? obj.lastDroppedReason
        : undefined
      items.push({
        senderId,
        senderName,
        scope,
        chatId,
        ...(typeof obj.chatTitle === 'string' && obj.chatTitle.trim() ? { chatTitle: obj.chatTitle.trim() } : {}),
        lastSeenAt,
        ...(lastDroppedReason ? { lastDroppedReason } : {}),
      })
    }
    return items
  }
  catch {
    return []
  }
}

function mergeKnownMember(existing: ChatKnownMember | undefined, incoming: ChatKnownMember): ChatKnownMember {
  const incomingAt = normalizeIso(incoming.lastSeenAt)
  const incomingName = incoming.senderName.trim() || incoming.senderId
  const incomingIsFallbackName = incomingName === incoming.senderId
  const existingHasRealName = Boolean(existing && existing.senderName && existing.senderName !== existing.senderId)
  const senderName = incomingIsFallbackName && existingHasRealName ? existing!.senderName : incomingName
  const isNewer = !existing || incomingAt >= existing.lastSeenAt
  const chatId = isNewer ? incoming.chatId : existing.chatId
  const scope = isNewer ? incoming.scope : existing.scope
  const chatTitle = (isNewer ? incoming.chatTitle?.trim() : undefined)
    || (chatId === existing?.chatId ? existing?.chatTitle : undefined)
    || incoming.chatTitle?.trim()
    || existing?.chatTitle

  return {
    senderId: incoming.senderId,
    senderName,
    scope,
    chatId,
    ...(chatTitle ? { chatTitle } : {}),
    lastSeenAt: isNewer ? incomingAt : existing.lastSeenAt,
    ...(isNewer
      ? (incoming.lastDroppedReason ? { lastDroppedReason: incoming.lastDroppedReason } : {})
      : (existing.lastDroppedReason ? { lastDroppedReason: existing.lastDroppedReason } : {})),
  }
}

export async function recordChatKnownMember(
  channelId: MessagingChannelId,
  member: ChatKnownMember,
  maxMembers = MAX_KNOWN_MEMBERS,
): Promise<ChatKnownMember[]> {
  const senderId = member.senderId.trim()
  const chatId = member.chatId.trim()
  if (!senderId || !chatId)
    return []
  return serializeArchiveState(channelId, 'known_members', async () => {
    const row = await db.sourceState.find(channelId, KNOWN_MEMBERS_KEY)
    const current = row ? parseKnownMembers(row.value) : []
    const byId = new Map<string, ChatKnownMember>()
    for (const item of current)
      byId.set(item.senderId.toLowerCase(), item)
    const key = senderId.toLowerCase()
    const merged = mergeKnownMember(byId.get(key), {
      ...member,
      senderId,
      chatId,
    })
    byId.set(key, merged)
    const sorted = [...byId.values()].sort(
      (a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.senderId.localeCompare(b.senderId),
    )
    const trimmed = sorted.length > maxMembers ? sorted.slice(0, maxMembers) : sorted
    await db.sourceState.set(channelId, KNOWN_MEMBERS_KEY, JSON.stringify(trimmed), now())
    return trimmed
  })
}

export async function readChatKnownMembers(channelId: MessagingChannelId): Promise<ChatKnownMember[]> {
  const rows = await db.sourceState.listByChannel(channelId)
  const roomMetaById = new Map<string, ChatRoomMeta>()
  const byId = new Map<string, ChatKnownMember>()

  for (const row of rows) {
    if (row.name.startsWith(ROOM_META_KEY_PREFIX)) {
      const chatId = row.name.slice(ROOM_META_KEY_PREFIX.length)
      const meta = parseRoomMeta(row.value, chatId)
      if (meta)
        roomMetaById.set(chatId, meta)
    }
  }

  for (const row of rows) {
    if (row.name === KNOWN_MEMBERS_KEY) {
      for (const item of parseKnownMembers(row.value)) {
        const meta = roomMetaById.get(item.chatId)
        byId.set(item.senderId.toLowerCase(), {
          ...item,
          ...(!item.chatTitle && meta?.title ? { chatTitle: meta.title } : {}),
        })
      }
    }
  }

  for (const row of rows) {
    if (!row.name.startsWith(ARCHIVE_KEY_PREFIX))
      continue
    const chatId = row.name.slice(ARCHIVE_KEY_PREFIX.length).trim()
    if (!chatId)
      continue
    const meta = roomMetaById.get(chatId)
    for (const msg of parseArchiveArray(row.value)) {
      if (msg.isBot || !msg.senderId.trim())
        continue
      const senderId = msg.senderId.trim()
      const key = senderId.toLowerCase()
      const candidate: ChatKnownMember = {
        senderId,
        senderName: msg.senderName.trim() || senderId,
        scope: msg.scope ?? meta?.scope ?? 'group',
        chatId,
        ...(meta?.title ? { chatTitle: meta.title } : {}),
        lastSeenAt: normalizeIso(msg.createdAt),
      }
      byId.set(key, mergeKnownMember(byId.get(key), candidate))
    }
  }

  return [...byId.values()].sort(
    (a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.senderId.localeCompare(b.senderId),
  )
}
