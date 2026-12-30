import type { FeishuApiMessage, FeishuMentionWire } from '@/channel/chat/providers/feishu/api'
import type {
  ChatAttachment,
  ChatHistoryItem,
  ChatInboundMessage,
} from '@/channel/chat/types'
import type { ChatGroupMode, ChatScope } from '@/types/chat'

const MENTION_PLACEHOLDER_RE = /@_user_\d+/g
const MENTION_ALL_RE = /@_all\b/g

export interface FeishuNormalizeContext {
  botOpenId?: string
  botAppId?: string
  ownMessageIds?: ReadonlySet<string>
}

export interface FlattenedFeishuPost {
  text: string
  imageKeys: string[]
  attachments: ChatAttachment[]
}

interface ParsedMention {
  key: string
  openId?: string
  userId?: string
  unionId?: string
  name?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (isRecord(raw))
    return raw
  if (typeof raw !== 'string' || !raw.trim())
    return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isRecord(parsed) ? parsed : null
  }
  catch {
    return null
  }
}

function extractMentions(rawMentions: unknown): ParsedMention[] {
  if (!Array.isArray(rawMentions))
    return []
  const out: ParsedMention[] = []
  for (const item of rawMentions) {
    if (!isRecord(item))
      continue
    const key = typeof item.key === 'string' ? item.key : ''
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : undefined
    let openId: string | undefined
    let userId: string | undefined
    let unionId: string | undefined
    if (typeof item.id === 'string' && item.id.trim()) {
      openId = item.id.trim()
    }
    else if (isRecord(item.id)) {
      openId = typeof item.id.open_id === 'string' && item.id.open_id.trim() ? item.id.open_id.trim() : undefined
      userId = typeof item.id.user_id === 'string' && item.id.user_id.trim() ? item.id.user_id.trim() : undefined
      unionId = typeof item.id.union_id === 'string' && item.id.union_id.trim() ? item.id.union_id.trim() : undefined
    }
    out.push({ key, openId, userId, unionId, name })
  }
  return out
}

function resolveMentionPlaceholders(text: string, mentions: readonly ParsedMention[]): string {
  if (!text)
    return ''
  let resolved = text.replace(MENTION_ALL_RE, '@all')
  if (mentions.length === 0)
    return resolved
  resolved = resolved.replace(MENTION_PLACEHOLDER_RE, (placeholder) => {
    const match = mentions.find(m => m.key === placeholder)
    if (!match)
      return placeholder
    const label = match.name || match.openId || match.userId || match.unionId
    if (!label)
      return placeholder
    return label.startsWith('@') ? label : `@${label}`
  })
  return resolved
}

function unwrapPostLocale(obj: Record<string, unknown>): { title: string, content: unknown[] } {
  const candidate = isRecord(obj.post) ? obj.post : obj
  if (Array.isArray(candidate.content) || typeof candidate.title === 'string') {
    return {
      title: typeof candidate.title === 'string' ? candidate.title : '',
      content: Array.isArray(candidate.content) ? candidate.content : [],
    }
  }

  const preferredLocales = ['zh_cn', 'en_us', 'ja_jp']
  for (const locale of preferredLocales) {
    const block = candidate[locale]
    if (isRecord(block) && (Array.isArray(block.content) || typeof block.title === 'string')) {
      return {
        title: typeof block.title === 'string' ? block.title : '',
        content: Array.isArray(block.content) ? block.content : [],
      }
    }
  }

  for (const value of Object.values(candidate)) {
    if (isRecord(value) && (Array.isArray(value.content) || typeof value.title === 'string')) {
      return {
        title: typeof value.title === 'string' ? value.title : '',
        content: Array.isArray(value.content) ? value.content : [],
      }
    }
  }

  return { title: '', content: [] }
}

export function flattenFeishuPost(
  content: unknown,
  rawMentions?: readonly FeishuMentionWire[],
  messageId?: string,
): FlattenedFeishuPost {
  const parsed = parseJsonObject(content)
  if (!parsed)
    return { text: '', imageKeys: [], attachments: [] }

  const mentions = extractMentions(rawMentions)
  const { title, content: paragraphs } = unwrapPostLocale(parsed)
  const imageKeys: string[] = []
  const attachments: ChatAttachment[] = []
  const lines: string[] = []

  const trimmedTitle = resolveMentionPlaceholders(title, mentions).trim()
  if (trimmedTitle)
    lines.push(trimmedTitle)

  for (const paragraph of paragraphs) {
    if (!Array.isArray(paragraph))
      continue
    const parts: string[] = []
    for (const rawEl of paragraph) {
      if (!isRecord(rawEl))
        continue
      const tag = typeof rawEl.tag === 'string' ? rawEl.tag : ''
      if (tag === 'text' || tag === 'md') {
        const text = typeof rawEl.text === 'string' ? rawEl.text : ''
        parts.push(resolveMentionPlaceholders(text, mentions))
        continue
      }
      if (tag === 'a') {
        const href = typeof rawEl.href === 'string' ? rawEl.href.trim() : ''
        const rawText = typeof rawEl.text === 'string' ? resolveMentionPlaceholders(rawEl.text, mentions).trim() : ''
        if (href && rawText && rawText !== href)
          parts.push(`[${rawText}](${href})`)
        else
          parts.push(href || rawText)
        continue
      }
      if (tag === 'at') {
        const userId = typeof rawEl.user_id === 'string' ? rawEl.user_id.trim() : ''
        const userName = typeof rawEl.user_name === 'string' ? rawEl.user_name.trim() : ''
        if (userId === 'all' || userId === 'all_members') {
          parts.push('@all')
          continue
        }
        if (userId && MENTION_PLACEHOLDER_RE.test(userId)) {
          MENTION_PLACEHOLDER_RE.lastIndex = 0
          parts.push(resolveMentionPlaceholders(userId, mentions))
          continue
        }
        const matched = userId
          ? mentions.find(m => m.openId === userId || m.userId === userId || m.unionId === userId || m.key === userId)
          : undefined
        const label = userName || matched?.name || userId
        if (label)
          parts.push(label.startsWith('@') ? label : `@${label}`)
        continue
      }
      if (tag === 'img') {
        const imageKey = typeof rawEl.image_key === 'string' ? rawEl.image_key.trim() : ''
        if (imageKey) {
          imageKeys.push(imageKey)
          attachments.push({
            kind: 'image',
            fileKey: imageKey,
            ...(messageId ? { messageId } : {}),
          })
        }
        parts.push('[图片]')
        continue
      }
      if (tag === 'media') {
        const fileKey = typeof rawEl.file_key === 'string' ? rawEl.file_key.trim() : ''
        const fileName = typeof rawEl.file_name === 'string' && rawEl.file_name.trim() ? rawEl.file_name.trim() : undefined
        if (fileKey) {
          attachments.push({
            kind: 'video',
            fileKey,
            ...(fileName ? { fileName } : {}),
            ...(messageId ? { messageId } : {}),
          })
        }
        parts.push('[视频]')
        continue
      }
      if (tag === 'code_block') {
        const lang = typeof rawEl.language === 'string' ? rawEl.language.trim() : ''
        const code = typeof rawEl.text === 'string' ? rawEl.text : ''
        parts.push(`\n\`\`\`${lang}\n${code}\n\`\`\`\n`)
        continue
      }
      if (tag === 'hr') {
        parts.push('\n---\n')
        continue
      }
      if (tag === 'emotion') {
        const emoji = typeof rawEl.emoji_type === 'string' && rawEl.emoji_type ? rawEl.emoji_type : '表情'
        parts.push(`[${emoji}]`)
        continue
      }
      if (typeof rawEl.text === 'string' && rawEl.text)
        parts.push(resolveMentionPlaceholders(rawEl.text, mentions))
    }

    const joined = parts.join('').trim()
    if (joined)
      lines.push(joined)
  }

  return {
    text: lines.join('\n').trim(),
    imageKeys,
    attachments,
  }
}

function flattenFeishuContent(
  messageType: string,
  rawContent: unknown,
  mentions: readonly ParsedMention[],
  rawMentions: readonly FeishuMentionWire[] | undefined,
  messageId: string,
): { text: string, attachments: ChatAttachment[], drop?: boolean } {
  if (messageType === 'system')
    return { text: '', attachments: [], drop: true }

  if (messageType === 'text') {
    const parsed = parseJsonObject(rawContent)
    const rawText = typeof parsed?.text === 'string' ? parsed.text : ''
    return {
      text: resolveMentionPlaceholders(rawText, mentions).trim(),
      attachments: [],
    }
  }

  if (messageType === 'post') {
    const flattened = flattenFeishuPost(rawContent, rawMentions, messageId)
    return {
      text: flattened.text,
      attachments: flattened.attachments,
    }
  }

  if (messageType === 'image') {
    const parsed = parseJsonObject(rawContent)
    const imageKey = typeof parsed?.image_key === 'string' ? parsed.image_key.trim() : ''
    if (!imageKey)
      return { text: '', attachments: [], drop: true }
    return {
      text: '',
      attachments: [{
        kind: 'image',
        fileKey: imageKey,
        messageId,
      }],
    }
  }

  if (messageType === 'file') {
    const parsed = parseJsonObject(rawContent)
    const fileKey = typeof parsed?.file_key === 'string' ? parsed.file_key.trim() : ''
    const fileName = typeof parsed?.file_name === 'string' && parsed.file_name.trim() ? parsed.file_name.trim() : undefined
    return {
      text: `[文件: ${fileName ?? '未命名'}]`,
      attachments: fileKey
        ? [{ kind: 'file', fileKey, ...(fileName ? { fileName } : {}), messageId }]
        : [],
    }
  }

  if (messageType === 'audio') {
    const parsed = parseJsonObject(rawContent)
    const fileKey = typeof parsed?.file_key === 'string' ? parsed.file_key.trim() : ''
    return {
      text: '[语音]',
      attachments: fileKey ? [{ kind: 'audio', fileKey, messageId }] : [],
    }
  }

  if (messageType === 'media') {
    const parsed = parseJsonObject(rawContent)
    const fileKey = typeof parsed?.file_key === 'string' ? parsed.file_key.trim() : ''
    const fileName = typeof parsed?.file_name === 'string' && parsed.file_name.trim() ? parsed.file_name.trim() : undefined
    return {
      text: '[视频]',
      attachments: fileKey
        ? [{ kind: 'video', fileKey, ...(fileName ? { fileName } : {}), messageId }]
        : [],
    }
  }

  if (messageType === 'sticker')
    return { text: '[表情]', attachments: [] }

  if (messageType === 'merge_forward')
    return { text: '[合并转发]', attachments: [] }

  if (messageType === 'share_chat')
    return { text: '[群名片]', attachments: [] }

  if (messageType === 'share_user')
    return { text: '[名片]', attachments: [] }

  if (messageType === 'interactive') {
    const parsed = parseJsonObject(rawContent)
    const title = isRecord(parsed?.header) && isRecord(parsed.header.title) && typeof parsed.header.title.content === 'string'
      ? parsed.header.title.content.trim()
      : (typeof parsed?.title === 'string' ? parsed.title.trim() : '')
    return {
      text: title ? `[卡片: ${title}]` : '[卡片]',
      attachments: [],
    }
  }

  return {
    text: `[未支持的消息类型: ${messageType}]`,
    attachments: [],
  }
}

function toIsoTimestamp(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const ms = raw < 10_000_000_000 ? raw * 1000 : raw
    return new Date(ms).toISOString()
  }
  if (typeof raw === 'string' && raw.trim()) {
    const numeric = Number(raw.trim())
    if (Number.isFinite(numeric) && numeric > 0) {
      const ms = numeric < 10_000_000_000 ? numeric * 1000 : numeric
      return new Date(ms).toISOString()
    }
    const parsed = Date.parse(raw)
    if (Number.isFinite(parsed))
      return new Date(parsed).toISOString()
  }
  return new Date().toISOString()
}

function isBotMention(mention: ParsedMention, ctx: FeishuNormalizeContext): boolean {
  if (ctx.botOpenId) {
    if (mention.openId === ctx.botOpenId || mention.unionId === ctx.botOpenId || mention.userId === ctx.botOpenId)
      return true
  }
  if (ctx.botAppId) {
    if (mention.openId === ctx.botAppId || mention.userId === ctx.botAppId)
      return true
  }
  return false
}

const ALL_MENTION_KEYS = new Set(['@_all', 'all', 'all_members', 'everyone'])

function isAllMention(mention: ParsedMention): boolean {
  return [mention.key, mention.openId, mention.userId, mention.unionId].some(value => typeof value === 'string' && ALL_MENTION_KEYS.has(value.toLowerCase()))
}

export function resolveFeishuThreadRefId(scope: ChatScope, chatId: string, rootId: string | undefined, messageId: string): string {
  if (scope === 'direct')
    return `dm:${chatId}`
  return `${chatId}:${rootId || messageId}`
}

export function normalizeFeishuMessage(
  event: unknown,
  ctx: FeishuNormalizeContext = {},
): ChatInboundMessage | null {
  if (!isRecord(event))
    return null

  const header = isRecord(event.header) ? event.header : undefined
  if (header && typeof header.event_type === 'string' && header.event_type !== 'im.message.receive_v1')
    return null

  const body = isRecord(event.event) ? event.event : event
  const message = isRecord(body.message) ? body.message : undefined
  if (!message)
    return null

  const messageId = typeof message.message_id === 'string' ? message.message_id.trim() : ''
  const chatId = typeof message.chat_id === 'string' ? message.chat_id.trim() : ''
  const messageType = typeof message.message_type === 'string' ? message.message_type.trim() : ''
  if (!messageId || !chatId || !messageType)
    return null

  const chatType = typeof message.chat_type === 'string' ? message.chat_type.trim() : 'group'
  const scope: ChatScope = chatType === 'p2p' ? 'direct' : 'group'

  const sender = isRecord(body.sender) ? body.sender : undefined
  const senderIds = isRecord(sender?.sender_id) ? sender.sender_id : undefined
  const senderType = typeof sender?.sender_type === 'string' ? sender.sender_type.trim() : ''
  const isBot = senderType === 'app' || senderType === 'bot'

  const openId = typeof senderIds?.open_id === 'string' ? senderIds.open_id.trim() : ''
  const userId = typeof senderIds?.user_id === 'string' ? senderIds.user_id.trim() : ''
  const unionId = typeof senderIds?.union_id === 'string' ? senderIds.union_id.trim() : ''
  const senderId = openId || userId || unionId || (isBot ? 'bot' : '')
  if (!senderId)
    return null

  const senderName = (typeof sender?.name === 'string' && sender.name.trim()) ? sender.name.trim() : senderId
  const isSelf = Boolean(
    (ctx.botOpenId && (openId === ctx.botOpenId || senderId === ctx.botOpenId))
    || (ctx.botAppId && (userId === ctx.botAppId || senderId === ctx.botAppId)),
  )

  const rawMentions = Array.isArray(message.mentions) ? (message.mentions as FeishuMentionWire[]) : undefined
  const mentions = extractMentions(rawMentions)
  const flattened = flattenFeishuContent(messageType, message.content, mentions, rawMentions, messageId)
  if (flattened.drop)
    return null
  if (!flattened.text && flattened.attachments.length === 0)
    return null

  const parentId = typeof message.parent_id === 'string' && message.parent_id.trim() ? message.parent_id.trim() : undefined
  const rawRootId = typeof message.root_id === 'string' && message.root_id.trim() ? message.root_id.trim() : undefined
  const platformThreadId = typeof message.thread_id === 'string' && message.thread_id.trim() ? message.thread_id.trim() : undefined
  const rootId = rawRootId ?? (platformThreadId && parentId ? parentId : undefined)
  const replyToMessageId = parentId ?? rootId
  const chatMode: ChatGroupMode | undefined = scope === 'group'
    ? (chatType === 'topic_group' || (Boolean(platformThreadId) && !rawRootId && !parentId) ? 'topic' : undefined)
    : undefined

  const directMention = mentions.some(m => isBotMention(m, ctx))
  const mentionedOthers = mentions.some(m => !isBotMention(m, ctx) && !isAllMention(m))
  const quotedOwnMessage = Boolean(
    ctx.ownMessageIds
    && ((parentId && ctx.ownMessageIds.has(parentId)) || (rootId && ctx.ownMessageIds.has(rootId))),
  )
  // 引用 bot 只在没有 @ 别人时按对 bot 说话处理；@all 不算点名。
  const mentionedBot = directMention || (quotedOwnMessage && !mentionedOthers)

  const eventIdRaw = typeof header?.event_id === 'string'
    ? header.event_id.trim()
    : (typeof event.event_id === 'string' ? event.event_id.trim() : '')

  const refId = resolveFeishuThreadRefId(scope, chatId, rootId, messageId)
  const createdAt = toIsoTimestamp(message.create_time ?? header?.create_time ?? event.create_time)

  return {
    ...(eventIdRaw ? { eventId: eventIdRaw } : {}),
    messageId,
    scope,
    chatId,
    ...(chatMode ? { chatMode } : {}),
    senderId,
    senderName,
    ...(isBot ? { isBot: true } : {}),
    ...(isSelf ? { isSelf: true } : {}),
    mentionedBot,
    ...(mentionedOthers ? { mentionedOthers: true } : {}),
    text: flattened.text,
    ...(flattened.attachments.length > 0 ? { attachments: flattened.attachments } : {}),
    ...(replyToMessageId ? { replyToMessageId } : {}),
    ...(rootId ? { rootId } : {}),
    ...(parentId ? { parentId } : {}),
    ...(platformThreadId ? { platformThreadId } : {}),
    refId,
    createdAt,
  }
}

export function normalizeFeishuHistoryItem(
  item: FeishuApiMessage,
  subMessages?: readonly FeishuApiMessage[],
): ChatHistoryItem | null {
  const messageId = typeof item.message_id === 'string' ? item.message_id.trim() : ''
  if (!messageId)
    return null

  const senderId = item.sender?.id?.trim() || 'unknown'
  const isBot = item.sender?.sender_type === 'app' || item.sender?.sender_type === 'bot'
  const parentId = item.parent_id?.trim() || undefined
  const rootId = item.root_id?.trim() || undefined
  const createdAt = toIsoTimestamp(item.create_time)
  const url = item.message_app_link?.trim() || undefined

  if (item.deleted) {
    return {
      messageId,
      senderId,
      senderName: senderId,
      ...(isBot ? { isBot: true } : {}),
      text: '[消息已撤回]',
      createdAt,
      ...(parentId ?? rootId ? { replyToMessageId: parentId ?? rootId } : {}),
      ...(rootId ? { rootId } : {}),
      ...(parentId ? { parentId } : {}),
      ...(url ? { url } : {}),
    }
  }

  const mentions = extractMentions(item.mentions)
  const msgType = item.msg_type?.trim() || 'text'
  let text: string
  if (msgType === 'merge_forward' && subMessages && subMessages.length > 0) {
    const childLines = subMessages
      .filter(sub => sub.message_id !== messageId && !sub.deleted)
      .map((sub) => {
        const subMentions = extractMentions(sub.mentions)
        const subFlat = flattenFeishuContent(sub.msg_type ?? 'text', sub.body?.content ?? '', subMentions, sub.mentions, sub.message_id)
        const subText = subFlat.text || (subFlat.attachments.length > 0 ? '[图片]' : '')
        const actor = sub.sender?.id?.trim() || 'unknown'
        return subText ? `${actor}: ${subText}` : ''
      })
      .filter(Boolean)
    text = childLines.length > 0 ? `[合并转发]\n${childLines.join('\n')}` : '[合并转发]'
  }
  else {
    const flattened = flattenFeishuContent(msgType, item.body?.content ?? '', mentions, item.mentions, messageId)
    text = flattened.text || (flattened.attachments.length > 0 ? '[图片]' : '')
  }

  return {
    messageId,
    senderId,
    senderName: senderId,
    ...(isBot ? { isBot: true } : {}),
    text,
    createdAt,
    ...(parentId ?? rootId ? { replyToMessageId: parentId ?? rootId } : {}),
    ...(rootId ? { rootId } : {}),
    ...(parentId ? { parentId } : {}),
    ...(url ? { url } : {}),
  }
}
