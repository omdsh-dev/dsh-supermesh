import type {
  CDNMedia,
  IncomingMessage,
  QuotedMessage,
  WireMessage,
  WireMessageItem,
} from '@wechatbot/wechatbot'
import type { ChatAttachment, ChatInboundMessage } from '@/channel/chat/types'
import { MessageItemType, MessageType } from '@wechatbot/wechatbot'

export interface WechatAttachmentDescriptor {
  media: CDNMedia
  aeskey?: string
}

export interface WechatNormalizeOptions {
  ownMessageIds?: ReadonlySet<string>
  botAccountId?: string
}

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string')
    return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

export function encodeWechatMediaKey(descriptor: WechatAttachmentDescriptor): string {
  return JSON.stringify(descriptor)
}

export function decodeWechatMediaKey(fileKey: string | undefined): WechatAttachmentDescriptor | null {
  const trimmed = nonEmpty(fileKey)
  if (!trimmed)
    return null
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null
    const obj = parsed as Record<string, unknown>
    const media = obj.media
    if (!media || typeof media !== 'object' || Array.isArray(media))
      return null
    const mediaObj = media as Record<string, unknown>
    const encryptQueryParam = typeof mediaObj.encrypt_query_param === 'string' ? mediaObj.encrypt_query_param : ''
    const aesKey = typeof mediaObj.aes_key === 'string' ? mediaObj.aes_key : ''
    const fullUrl = typeof mediaObj.full_url === 'string' ? mediaObj.full_url : undefined
    if (!encryptQueryParam && !fullUrl)
      return null
    const aeskey = typeof obj.aeskey === 'string' && obj.aeskey.trim() ? obj.aeskey.trim() : undefined
    return {
      media: {
        encrypt_query_param: encryptQueryParam,
        aes_key: aesKey,
        ...(mediaObj.encrypt_type === 0 || mediaObj.encrypt_type === 1 ? { encrypt_type: mediaObj.encrypt_type } : {}),
        ...(fullUrl ? { full_url: fullUrl } : {}),
      },
      ...(aeskey ? { aeskey } : {}),
    }
  }
  catch {
    return null
  }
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

function resolveQuoteDetails(
  items: readonly WireMessageItem[],
  quoted?: QuotedMessage,
): {
  quoteText?: string
  replyToMessageId?: string
} {
  const wireRef = items.find(item => item.ref_msg)?.ref_msg
  const replyToMessageId = nonEmpty(quoted?.messageId)
    ?? nonEmpty(wireRef?.svr_id)
    ?? nonEmpty(wireRef?.message_item?.msg_id)

  const quotedBody = nonEmpty(quoted?.text)
    ?? nonEmpty(wireRef?.message_item?.text_item?.text)
    ?? nonEmpty(wireRef?.message_item?.voice_item?.text)
    ?? (wireRef?.message_item?.file_item?.file_name ? `[文件: ${wireRef.message_item.file_item.file_name}]` : undefined)
    ?? (wireRef?.message_item?.type === MessageItemType.IMAGE ? '[图片]' : undefined)
    ?? (wireRef?.message_item?.type === MessageItemType.VIDEO ? '[视频]' : undefined)

  const title = nonEmpty(quoted?.title) ?? nonEmpty(wireRef?.title)
  let quoteText = quotedBody
  if (title && quoteText && title !== quoteText)
    quoteText = `${title}: ${quoteText}`
  else if (!quoteText && title)
    quoteText = title

  return {
    ...(quoteText ? { quoteText } : {}),
    ...(replyToMessageId ? { replyToMessageId } : {}),
  }
}

function extractBodyAndAttachments(
  items: readonly WireMessageItem[],
  messageId: string,
): {
  textParts: string[]
  attachments: ChatAttachment[]
} {
  const textParts: string[] = []
  const attachments: ChatAttachment[] = []

  for (const item of items) {
    if (item.type === MessageItemType.TEXT || item.text_item) {
      const text = nonEmpty(item.text_item?.text)
      if (text)
        textParts.push(text)
    }

    if (item.type === MessageItemType.IMAGE || item.image_item) {
      const img = item.image_item
      const media = img?.media
      const url = nonEmpty(img?.url)
      const fileKey = media ? encodeWechatMediaKey({ media, ...(img?.aeskey ? { aeskey: img.aeskey } : {}) }) : undefined
      if (fileKey || url) {
        const sizeNum = img?.hd_size ?? img?.mid_size
        const parsedSize = typeof sizeNum === 'number'
          ? sizeNum
          : (typeof sizeNum === 'string' && /^\d+$/.test(sizeNum) ? Number(sizeNum) : undefined)
        attachments.push({
          kind: 'image',
          messageId,
          ...(fileKey ? { fileKey } : {}),
          ...(url ? { url } : {}),
          ...(parsedSize !== undefined && Number.isFinite(parsedSize) && parsedSize >= 0 ? { size: parsedSize } : {}),
        })
      }
    }

    if (item.type === MessageItemType.VOICE || item.voice_item) {
      const voice = item.voice_item
      const transcript = nonEmpty(voice?.text)
      textParts.push(transcript ?? '[语音消息]')
      if (voice?.media) {
        attachments.push({
          kind: 'audio',
          messageId,
          fileKey: encodeWechatMediaKey({ media: voice.media }),
        })
      }
    }

    if (item.type === MessageItemType.FILE || item.file_item) {
      const file = item.file_item
      const fileName = nonEmpty(file?.file_name)
      textParts.push(fileName ? `[文件: ${fileName}]` : '[文件]')
      if (file?.media) {
        const parsedSize = file.len && /^\d+$/.test(file.len) ? Number(file.len) : undefined
        attachments.push({
          kind: 'file',
          messageId,
          fileKey: encodeWechatMediaKey({ media: file.media }),
          ...(fileName ? { fileName } : {}),
          ...(parsedSize !== undefined && Number.isFinite(parsedSize) && parsedSize >= 0 ? { size: parsedSize } : {}),
        })
      }
    }

    if (item.type === MessageItemType.VIDEO || item.video_item) {
      const video = item.video_item
      textParts.push('[视频]')
      if (video?.media) {
        const parsedSize = typeof video.video_size === 'number'
          ? video.video_size
          : (typeof video.video_size === 'string' && /^\d+$/.test(video.video_size) ? Number(video.video_size) : undefined)
        attachments.push({
          kind: 'video',
          messageId,
          fileKey: encodeWechatMediaKey({ media: video.media }),
          ...(parsedSize !== undefined && Number.isFinite(parsedSize) && parsedSize >= 0 ? { size: parsedSize } : {}),
        })
      }
    }
  }

  return { textParts, attachments }
}

function resolveMessageId(wire: WireMessage, fallbackMessageId?: string): string {
  const fromIncoming = nonEmpty(fallbackMessageId)
  if (fromIncoming)
    return fromIncoming
  const fromWire = nonEmpty(wire.message_id)
  if (fromWire)
    return fromWire
  const fromClient = nonEmpty(wire.client_id)
  if (fromClient)
    return fromClient
  if (typeof wire.seq === 'number' && Number.isFinite(wire.seq))
    return `seq:${wire.seq}`
  return `wechat:${wire.from_user_id}:${wire.create_time_ms || 0}`
}

function normalizeWireCore(
  wire: WireMessage,
  quoted: QuotedMessage | undefined,
  explicitMessageId: string | undefined,
  opts?: WechatNormalizeOptions,
): ChatInboundMessage | null {
  if (wire.message_type !== MessageType.USER)
    return null

  const senderId = nonEmpty(wire.from_user_id)
  if (!senderId)
    return null

  const messageId = resolveMessageId(wire, explicitMessageId)
  const isSelf = Boolean(
    (opts?.ownMessageIds && opts.ownMessageIds.has(messageId))
    || (opts?.botAccountId && senderId === opts.botAccountId),
  )

  const items = Array.isArray(wire.item_list) ? wire.item_list : []
  const { textParts, attachments } = extractBodyAndAttachments(items, messageId)
  const quote = resolveQuoteDetails(items, quoted)
  const quoteBlock = quote.quoteText ? formatQuoteBlock(quote.quoteText) : ''
  const body = textParts.join('\n').trim()
  const text = quoteBlock && body
    ? `${quoteBlock}\n${body}`
    : (body || quoteBlock)

  const createdAt = Number.isFinite(wire.create_time_ms) && wire.create_time_ms > 0
    ? new Date(wire.create_time_ms).toISOString()
    : new Date().toISOString()

  return {
    messageId,
    scope: 'direct',
    chatId: senderId,
    senderId,
    senderName: senderId,
    isBot: false,
    ...(isSelf ? { isSelf: true } : {}),
    mentionedBot: true,
    text,
    ...(attachments.length > 0 ? { attachments } : {}),
    ...(quote.replyToMessageId ? { replyToMessageId: quote.replyToMessageId } : {}),
    refId: `dm:${senderId}`,
    createdAt,
    raw: wire as unknown as Record<string, unknown>,
  }
}

export function normalizeWechatWireMessage(
  wire: WireMessage,
  opts?: WechatNormalizeOptions,
): ChatInboundMessage | null {
  return normalizeWireCore(wire, undefined, wire.message_id, opts)
}

export function normalizeWechatMessage(
  incoming: IncomingMessage,
  opts?: WechatNormalizeOptions,
): ChatInboundMessage | null {
  return normalizeWireCore(incoming.raw, incoming.quotedMessage, incoming.messageId, opts)
}
