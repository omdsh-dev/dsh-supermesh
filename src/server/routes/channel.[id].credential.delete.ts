import type { ChannelView } from '@/service/channel.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler(async (event): Promise<{ channel: ChannelView }> => {
  const id = getRouterParam(event, 'id')
  if (!id)
    throw new HTTPError({ status: 400, message: 'channel_unsupported' })
  try {
    await channel.cancelAuth(id)
    return { channel: await channel.removeCredentials(id) }
  }
  catch (error) {
    const unsupported = error instanceof TypeError && error.message === 'channel_unsupported'
    throw new HTTPError({ status: unsupported ? 400 : 502, message: unsupported ? 'channel_unsupported' : 'channel_credentials_delete_failed' })
  }
})
