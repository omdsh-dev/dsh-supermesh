import type { ChatRoomListResult } from '@/service/chat.types'
import type { ChatScope } from '@/types/chat'
import { defineHandler, getQuery, HTTPError } from 'h3'
import { isBotChannelId, listBotChannelIds } from '@/channel/bot'
import { isChatChannelId, isPrivateChatChannel } from '@/channel/chat'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'

export default defineHandler(async (event): Promise<ChatRoomListResult> => {
  const query = getQuery<{ channel?: string, scope?: string, query?: string }>(event)
  const rawChannel = query.channel?.trim()
  const rawScope = query.scope?.trim()
  const scope: ChatScope | 'all' = rawScope === 'direct' || rawScope === 'all' ? rawScope : 'group'
  const search = query.query ? { query: query.query } : {}

  if (rawChannel && rawChannel !== 'all') {
    if (isBotChannelId(rawChannel))
      return bot.listRoomsOverview(rawChannel, { scope, ...search })
    if (!isChatChannelId(rawChannel) || isPrivateChatChannel(rawChannel))
      throw new HTTPError({ status: 400, message: 'channel_unsupported' })
    return chat.listRooms({ channelId: rawChannel, scope, ...search })
  }

  const [chatResult, ...botResults] = await Promise.all([
    chat.listRooms({ scope, ...search }),
    ...listBotChannelIds().map(id => bot.listRoomsOverview(id, { scope, ...search })),
  ])
  const channels = [...chatResult.channels, ...botResults.flatMap(result => result.channels)]
  const rooms = [...chatResult.rooms, ...botResults.flatMap(result => result.rooms)]
  rooms.sort((left, right) => {
    const leftTime = left.lastMessageAt ?? ''
    const rightTime = right.lastMessageAt ?? ''
    if (leftTime !== rightTime)
      return rightTime.localeCompare(leftTime)
    return left.chatId.localeCompare(right.chatId)
  })
  return { channels, rooms }
})
