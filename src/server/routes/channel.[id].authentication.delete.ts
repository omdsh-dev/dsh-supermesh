import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler(async (event): Promise<{ cancelled: true }> => {
  const id = getRouterParam(event, 'id')
  if (!id)
    throw new HTTPError({ status: 400, message: 'invalid_channel' })
  try {
    await channel.cancelAuth(id)
    return { cancelled: true }
  }
  catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'channel_unsupported')
      throw new HTTPError({ status: 400, message })
    throw new HTTPError({ status: 500, message: 'channel_auth_cancel_failed' })
  }
})
