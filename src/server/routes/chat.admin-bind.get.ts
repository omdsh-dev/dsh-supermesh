import type { ChatAdminBindListResult } from '@/service/chat.types'
import { defineHandler, getQuery, HTTPError } from 'h3'
import { isChatChannelId, isPrivateChatChannel } from '@/channel/chat'
import { chat } from '@/service/chat'

export default defineHandler(async (event): Promise<ChatAdminBindListResult> => {
  const query = getQuery<{ channel?: string }>(event)
  const rawChannel = query.channel?.trim()
  if (rawChannel !== undefined && rawChannel !== '') {
    if (!isChatChannelId(rawChannel) || isPrivateChatChannel(rawChannel))
      throw new HTTPError({ status: 400, message: 'channel_unsupported' })
    return chat.listAdminBindTokens(rawChannel)
  }
  return chat.listAdminBindTokens()
})
