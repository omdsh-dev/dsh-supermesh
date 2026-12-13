import type { ChannelView } from '@/service/channel.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { ChannelError } from '@/channel/_shared/error'
import { chat } from '@/service/chat'

export default defineHandler(async (event): Promise<{ channel: ChannelView }> => {
  const botId = getRouterParam(event, 'botId')
  if (!botId)
    throw new HTTPError({ status: 400, message: 'invalid_channel_config' })
  try {
    return { channel: await chat.deleteMeshBot(botId) }
  }
  catch (error) {
    if (error instanceof ChannelError) {
      if (error.code === 'mesh_bot_changed' || error.code === 'mesh_bot_main')
        throw new HTTPError({ status: 409, message: error.code })
      if (error.code === 'mesh_bot_unavailable')
        throw new HTTPError({ status: 503, message: error.code })
    }
    throw new HTTPError({ status: 502, message: 'mesh_bot_delete_failed' })
  }
})
