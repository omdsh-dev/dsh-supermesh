import type { ChatRoomDetailResult } from '@/service/chat.types'
import type { ChatMessageStatus } from '@/types/chat'
import { defineHandler, getQuery, getRouterParam, HTTPError } from 'h3'
import { isBotChannelId } from '@/channel/bot'
import { isChatChannelId, isPrivateChatChannel } from '@/channel/chat'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'

const MESSAGE_STATUSES = new Set<string>(['all', 'buffered', 'dismissed', 'notified', 'direct', 'followed', 'bot', 'archived'])

export default defineHandler(async (event): Promise<ChatRoomDetailResult> => {
  const channelId = getRouterParam(event, 'channelId')?.trim() ?? ''
  const rawChatId = getRouterParam(event, 'chatId') ?? ''
  let chatId: string
  try {
    chatId = decodeURIComponent(rawChatId).trim()
  }
  catch {
    chatId = rawChatId.trim()
  }
  const isBot = isBotChannelId(channelId)
  if (!isBot && (!isChatChannelId(channelId) || isPrivateChatChannel(channelId)))
    throw new HTTPError({ status: 400, message: 'channel_unsupported' })
  if (!chatId)
    throw new HTTPError({ status: 400, message: 'invalid_chat_id' })

  const query = getQuery<{ query?: string, status?: string, includeDismissed?: string }>(event)
  const status = query.status && MESSAGE_STATUSES.has(query.status)
    ? query.status as 'all' | ChatMessageStatus
    : 'all'
  const includeDismissed = query.includeDismissed !== 'false'
  const detailQuery = {
    ...(query.query ? { query: query.query } : {}),
    status,
    includeDismissed,
  }

  return isBot
    ? bot.getRoomDetail(channelId, chatId, detailQuery)
    : chat.getRoomDetail(channelId, chatId, detailQuery)
})
