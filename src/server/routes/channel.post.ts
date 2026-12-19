import type { ChannelView } from '@/service/channel.types'
import type { ChatPlatformId } from '@/types/chat'
import { defineHandler, HTTPError, readBody } from 'h3'
import { isChatPlatformId } from '@/channel/chat'
import { chat } from '@/service/chat'

interface CreateChannelInstanceBody {
  platform: ChatPlatformId
  name?: string
  mainAgentId: string
}

export default defineHandler(async (event): Promise<{ channel: ChannelView }> => {
  const body = await readBody<CreateChannelInstanceBody>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.platform !== 'string' || typeof body.mainAgentId !== 'string')
    throw new HTTPError({ status: 400, message: 'invalid_channel_instance' })
  if (!isChatPlatformId(body.platform))
    throw new HTTPError({ status: 400, message: 'channel_unsupported' })
  try {
    return { channel: await chat.createInstance(body) }
  }
  catch (error) {
    const message = error instanceof Error ? error.message : 'channel_create_failed'
    throw new HTTPError({
      status: error instanceof TypeError ? 400 : message === 'main_agent_not_found' ? 404 : 500,
      message,
    })
  }
})
