import type { ChannelView } from '@/service/channel.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler(async (event): Promise<{ channel: ChannelView, account: { id: string, login: string } }> => {
  const id = getRouterParam(event, 'id')
  if (!id)
    throw new HTTPError({ status: 400, message: 'invalid_channel' })
  try {
    return await channel.importHostAccount(id)
  }
  catch (error) {
    const allowed = ['channel_unsupported', 'gh_missing', 'host_gh_not_logged_in', 'channel_auth_failed', 'channel_verification_failed']
    const message = error instanceof Error && allowed.includes(error.message) ? error.message : 'channel_import_failed'
    throw new HTTPError({
      status: error instanceof TypeError ? 400 : message === 'channel_auth_failed' || message === 'host_gh_not_logged_in' ? 422 : 502,
      message,
    })
  }
})
