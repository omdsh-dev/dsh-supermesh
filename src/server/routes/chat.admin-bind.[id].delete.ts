import type { ChatAdminBindRevokeResult } from '@/service/chat.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { chat } from '@/service/chat'

export default defineHandler(async (event): Promise<ChatAdminBindRevokeResult> => {
  const id = getRouterParam(event, 'id')?.trim() ?? ''
  if (!id)
    throw new HTTPError({ status: 400, message: 'invalid_token_id' })
  return chat.revokeAdminBindToken(id)
})
