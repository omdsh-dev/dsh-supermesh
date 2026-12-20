import type { MessageResponse, RefEntry, ResolvedQuote } from '@tencent-connect/qqbot-nodejs'
import type { ChatAttachment, ChatInboundMessage } from '@/channel/chat/types'
import type { ChatScope } from '@/types/chat'
import { parseRefIndices } from '@tencent-connect/qqbot-nodejs/protocol'
import { stripQqMentions } from '@/utils/display'

export interface QqRawAttachmentLike {
  content_type?: string
  url?: string
  filename?: string
  size?: number
  [key: string]: unknown
}

export interface QqMsgElementLike {
  msg_idx?: string
  content?: string
  attachments?: QqRawAttachmentLike[]
}

export interface QqMentionLike {
  id?: string
  user_openid?: string
  member_openid?: string
  bot?: boolean
  is_you?: boolean
}

export interface QqInboundMessageLike {
  rawEventType?: string
  kind?: 'c2c' | 'group' | 'guild' | 'dm' | string
  senderId?: string
  senderName?: string
  senderIsBot?: boolean
  author?: {
    id?: string
    name?: string
    avatar?: string
    isBot?: boolean
  }
  content?: string
  messageId?: string
  timestamp?: string
  channelId?: string
  guildId?: string
  groupOpenid?: string
  attachments?: QqRawAttachmentLike[]
  refMsgIdx?: string
  msgIdx?: string
  mentions?: QqMentionLike[]
  msgElements?: QqMsgElementLike[]
  raw?: unknown
}

export interface QqNormalizeContext {
  message: QqInboundMessageLike
  state?: {
    quote?: Partial<ResolvedQuote>
    mention?: {
      wasMentioned?: boolean
    }
    [key: string]: unknown
  }
  bot?: {
    readonly appId?: string
  }
}

export interface SyncRefLookup {
  get: (key: string) => RefEntry | undefined
}

export interface QqNormalizeOptions {
  ownMessageIds?: ReadonlySet<string>
  refStore?: SyncRefLookup
  botAppId?: string
}

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string')
    return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined
  return value as Record<string, unknown>
}

function normalizeAttachmentUrl(url: string | undefined): string | undefined {
  const trimmed = nonEmpty(url)
  if (!trimmed)
    return undefined
  return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed
}

function classifyAttachmentKind(contentType: string | undefined): ChatAttachment['kind'] {
  const lower = contentType?.trim().toLowerCase() ?? ''
  if (!lower)
    return 'file'
  if (lower === 'image' || lower.startsWith('image/'))
    return 'image'
  if (lower === 'audio' || lower.startsWith('audio/') || lower === 'voice' || lower.startsWith('voice/'))
    return 'audio'
  if (lower === 'video' || lower.startsWith('video/'))
    return 'video'
  return 'file'
}

function hasBotMentionInText(content: string | undefined, botAppId: string | undefined): boolean {
  if (!content || !botAppId)
    return false
  const escaped = botAppId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`<@!?${escaped}>`).test(content)
}

const ALL_MENTION_IDS = new Set(['all', 'all_members', 'everyone'])

function isAllMention(mention: QqMentionLike): boolean {
  return [mention.id, mention.user_openid, mention.member_openid].some(value => typeof value === 'string' && ALL_MENTION_IDS.has(value.toLowerCase()))
}

/** 只有明确指向 bot 的 @ 才算点名：is_you 是平台确认，其余按 botAppId 比对，确认不了就返回 false。 */
function isBotMention(mention: QqMentionLike, botAppId: string | undefined): boolean {
  if (mention.is_you === true)
    return true
  if (!botAppId)
    return false
  return mention.id === botAppId || mention.user_openid === botAppId || mention.member_openid === botAppId
}

function formatQuoteBlock(quoteText: string): string {
  const lines = quoteText
    .split(/\r?\n/)
    .map(line => line.trimEnd())
  while (lines.length > 0 && !lines[0]!.trim())
    lines.shift()
  while (lines.length > 0 && !lines.at(-1)!.trim())
    lines.pop()
  if (lines.length === 0)
    return ''
  return lines.map(line => `> ${line}`).join('\n')
}

function extractQuoteInfo(
  mCtx: QqNormalizeContext,
  rawRecord: Record<string, unknown> | undefined,
  opts?: QqNormalizeOptions,
): {
  quoteText?: string
  replyToMessageId?: string
  refKey?: string
  quotedBotEntry: boolean
} {
  const msg = mCtx.message
  const stateQuote = mCtx.state?.quote
  const rawRef = asRecord(rawRecord?.message_reference)
  const explicitRefMessageId = nonEmpty(rawRef?.message_id)

  const rawElements = Array.isArray(msg.msgElements)
    ? msg.msgElements
    : (Array.isArray(rawRecord?.msg_elements) ? rawRecord.msg_elements as QqMsgElementLike[] : undefined)

  const ext = asRecord(rawRecord?.message_scene)?.ext
  const messageType = typeof rawRecord?.message_type === 'number' ? rawRecord.message_type : undefined
  const refKey = nonEmpty(stateQuote?.refKey)
    ?? nonEmpty(msg.refMsgIdx)
    ?? nonEmpty(parseRefIndices(Array.isArray(ext) ? ext : undefined, messageType, rawElements).refMsgIdx)
    ?? (messageType === undefined ? nonEmpty(rawElements?.[0]?.msg_idx) : undefined)
    ?? explicitRefMessageId

  const entryFromState = stateQuote?.entry
  const entryFromStore = !entryFromState && refKey ? opts?.refStore?.get(refKey) : undefined
  const resolvedEntry = entryFromState ?? entryFromStore

  const replyToMessageId = nonEmpty(resolvedEntry?.messageId)
    ?? explicitRefMessageId
    ?? refKey

  let quoteText = nonEmpty(stateQuote?.text)
    ?? nonEmpty(stateQuote?.rawContent)
    ?? nonEmpty(resolvedEntry?.content)

  if (!quoteText && refKey && rawElements && rawElements.length > 0)
    quoteText = nonEmpty(rawElements[0]?.content)

  if (quoteText === '[empty message]')
    quoteText = undefined

  const quotedBotEntry = resolvedEntry?.isBot === true

  return {
    ...(quoteText ? { quoteText } : {}),
    ...(replyToMessageId ? { replyToMessageId } : {}),
    ...(refKey ? { refKey } : {}),
    quotedBotEntry,
  }
}

function extractAttachments(
  msg: QqInboundMessageLike,
  rawRecord: Record<string, unknown> | undefined,
  messageId: string,
): ChatAttachment[] {
  const rawList = Array.isArray(msg.attachments)
    ? msg.attachments
    : (Array.isArray(rawRecord?.attachments) ? rawRecord.attachments as QqRawAttachmentLike[] : [])

  const attachments: ChatAttachment[] = []
  for (const item of rawList) {
    if (!item || typeof item !== 'object')
      continue
    const kind = classifyAttachmentKind(item.content_type)
    const url = normalizeAttachmentUrl(item.url)
    const fileName = nonEmpty(item.filename)
    const mimeType = nonEmpty(item.content_type)
    const size = typeof item.size === 'number' && Number.isFinite(item.size) && item.size >= 0 ? item.size : undefined
    if (!url && !fileName && !mimeType && size === undefined)
      continue
    attachments.push({
      kind,
      ...(url ? { url } : {}),
      messageId,
      ...(fileName ? { fileName } : {}),
      ...(mimeType && mimeType.includes('/') ? { mimeType } : {}),
      ...(size !== undefined ? { size } : {}),
    })
  }
  return attachments
}

export function normalizeQqMessage(
  mCtx: QqNormalizeContext,
  opts?: QqNormalizeOptions,
): ChatInboundMessage | null {
  const msg = mCtx.message
  const rawRecord = asRecord(msg.raw)
  const rawAuthor = asRecord(rawRecord?.author)

  const messageId = nonEmpty(msg.messageId) ?? nonEmpty(rawRecord?.id)
  if (!messageId)
    return null

  const eventType = nonEmpty(msg.rawEventType)
  const kind = nonEmpty(msg.kind)?.toLowerCase()
  const isDirectKind = kind === 'c2c'
    || kind === 'dm'
    || eventType === 'C2C_MESSAGE_CREATE'
    || eventType === 'DIRECT_MESSAGE_CREATE'
  const scope: ChatScope = isDirectKind ? 'direct' : 'group'

  const memberOpenid = nonEmpty(rawAuthor?.member_openid)
  const userOpenid = nonEmpty(rawAuthor?.user_openid)
  const authorId = nonEmpty(rawAuthor?.id) ?? nonEmpty(msg.author?.id) ?? nonEmpty(msg.senderId)

  const senderId = scope === 'direct'
    ? (userOpenid ?? memberOpenid ?? authorId)
    : (memberOpenid ?? userOpenid ?? authorId)
  if (!senderId)
    return null

  const groupOpenid = nonEmpty(msg.groupOpenid)
    ?? nonEmpty(rawRecord?.group_openid)
    ?? nonEmpty(msg.channelId)
    ?? nonEmpty(rawRecord?.channel_id)
    ?? nonEmpty(msg.guildId)
    ?? nonEmpty(rawRecord?.guild_id)

  if (scope === 'group' && !groupOpenid)
    return null

  const chatId = scope === 'group' ? groupOpenid! : senderId
  const senderName = nonEmpty(msg.author?.name)
    ?? nonEmpty(msg.senderName)
    ?? nonEmpty(rawAuthor?.username)
    ?? nonEmpty(rawAuthor?.nickname)
    ?? senderId

  const isBot = Boolean(msg.author?.isBot ?? msg.senderIsBot ?? rawAuthor?.bot)
  const botAppId = nonEmpty(opts?.botAppId) ?? nonEmpty(mCtx.bot?.appId)

  const quote = extractQuoteInfo(mCtx, rawRecord, opts)
  const ownIds = opts?.ownMessageIds
  const quotedOwnMessage = Boolean(
    quote.quotedBotEntry
    || (ownIds && quote.replyToMessageId && ownIds.has(quote.replyToMessageId))
    || (ownIds && quote.refKey && ownIds.has(quote.refKey)),
  )

  const mentions = Array.isArray(msg.mentions)
    ? msg.mentions
    : (Array.isArray(rawRecord?.mentions) ? rawRecord.mentions as QqMentionLike[] : [])

  const mentionedBotInArray = mentions.some(m => Boolean(m) && isBotMention(m, botAppId))
  const mentionedOthers = mentions.some(m => Boolean(m) && !isBotMention(m, botAppId) && !isAllMention(m))

  const rawTextContent = typeof rawRecord?.content === 'string' ? rawRecord.content : undefined
  // event 类型只说明这条消息带 @，不说明 @ 了谁；引用 bot 也只在没有 @ 别人时按对 bot 说话处理。
  const mentionedBot = scope === 'direct'
    || mentionedBotInArray
    || hasBotMentionInText(msg.content, botAppId)
    || hasBotMentionInText(rawTextContent, botAppId)
    || (quotedOwnMessage && !mentionedOthers)

  const botMentionIds = [
    botAppId,
    ...mentions
      .filter(m => m && (m.is_you === true || m.bot === true))
      .flatMap(m => [m.id, m.user_openid, m.member_openid]),
  ]
  const cleanedText = stripQqMentions(msg.content ?? rawTextContent ?? '', botMentionIds)
  const cleanedQuote = quote.quoteText ? stripQqMentions(quote.quoteText, botMentionIds) : ''
  const quoteBlock = cleanedQuote ? formatQuoteBlock(cleanedQuote) : ''
  const text = quoteBlock && cleanedText
    ? `${quoteBlock}\n${cleanedText}`
    : (cleanedText || quoteBlock)

  const attachments = extractAttachments(msg, rawRecord, messageId)
  const refId = scope === 'direct' ? `c2c:${senderId}` : `group:${groupOpenid!}`
  const createdAt = nonEmpty(msg.timestamp) ?? nonEmpty(rawRecord?.timestamp) ?? new Date().toISOString()

  return {
    messageId,
    scope,
    chatId,
    senderId,
    senderName,
    isBot,
    mentionedBot,
    ...(mentionedOthers ? { mentionedOthers: true } : {}),
    text,
    ...(quote.replyToMessageId || quoteBlock ? { replyText: cleanedText } : {}),
    ...(attachments.length > 0 ? { attachments } : {}),
    ...(quote.replyToMessageId ? { replyToMessageId: quote.replyToMessageId } : {}),
    refId,
    createdAt,
    ...(rawRecord ? { raw: rawRecord } : {}),
  }
}

export function normalizeQqOutboundResult(response: MessageResponse) {
  const refIdx = nonEmpty(response.ext_info?.ref_idx)
  const remoteId = nonEmpty(response.id) ?? refIdx ?? ''
  return {
    remoteId,
    ...(refIdx && refIdx !== remoteId ? { remoteIdAliases: [refIdx] } : {}),
  }
}

export function sanitizeQqPlainText(raw: string): string {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const cleaned = normalized
    .replace(/^```[^\n`]*\n?/gm, '')
    .replace(/```/g, '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\[([^\]\n]+)\]\(https?:\/\/[^)\s]+\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/(^|[\s(（])__([^_\n]+)__(?=$|[\s.,!?，。！？)）])/g, '$1$2')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleaned || normalized.trim()
}
