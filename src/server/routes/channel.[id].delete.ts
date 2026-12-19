import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { isChatChannelId } from '@/channel/chat'
import { chat } from '@/service/chat'

export default defineHandler(async (event): Promise<{ removed: boolean }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim() || !isChatChannelId(id))
    throw new HTTPError({ status: 400, message: 'channel_unsupported' })
  try {
    const removed = await chat.deleteInstance(id)
    if (!removed)
      throw new HTTPError({ status: 404, message: 'channel_not_found' })
    return { removed }
  }
  catch (error) {
    if (error instanceof HTTPError)
      throw error
    const message = error instanceof Error ? error.message : 'channel_delete_failed'
    throw new HTTPError({
      status: error instanceof TypeError ? 400 : 500,
      message,
    })
  }
})
