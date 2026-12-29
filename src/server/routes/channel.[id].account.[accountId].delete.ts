import type { ChannelView } from '@/service/channel.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler(async (event): Promise<{ channel: ChannelView }> => {
  const id = getRouterParam(event, 'id')
  const accountId = getRouterParam(event, 'accountId')
  if (!id || !accountId)
    throw new HTTPError({ status: 400, message: 'invalid_channel_account' })
  try {
    return { channel: await channel.removePoolAccount(id, decodeURIComponent(accountId)) }
  }
  catch (error) {
    const allowed = ['channel_unsupported', 'account_not_found', 'channel_account_required', 'channel_credentials_delete_failed']
    const message = error instanceof Error && allowed.includes(error.message) ? error.message : 'channel_account_delete_failed'
    throw new HTTPError({
      status: error instanceof TypeError ? 400 : 502,
      message,
    })
  }
})
