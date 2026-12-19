import type { ChannelAuthentication } from '@/service/devops.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler((event): ChannelAuthentication => {
  const id = getRouterParam(event, 'id')
  const authenticationId = getRouterParam(event, 'authenticationId')
  if (!id || !authenticationId)
    throw new HTTPError({ status: 400, message: 'invalid_authentication' })
  const authentication = channel.lookupAuth(id, authenticationId)
  if (!authentication)
    throw new HTTPError({ status: 404, message: 'channel_auth_not_found' })
  return authentication
})
