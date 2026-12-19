import type { ChatAdminBindCreateResult } from '@/service/chat.types'
import type { ChatChannelId } from '@/types/chat'
import { defineHandler, HTTPError, readBody } from 'h3'
import { isChatChannelId, isPrivateChatChannel } from '@/channel/chat'
import { chat } from '@/service/chat'

export interface ChatAdminBindCreateBody {
  channelId?: string
  account?: string
  ttlSeconds?: number
}

export default defineHandler(async (event): Promise<ChatAdminBindCreateResult> => {
  const body = await readBody<ChatAdminBindCreateBody | undefined>(event).catch(() => undefined)
  if (body !== undefined && (typeof body !== 'object' || Array.isArray(body)))
    throw new HTTPError({ status: 400, message: 'invalid_body' })

  const rawChannel = typeof body?.channelId === 'string' ? body.channelId.trim() : ''
  let channelId: ChatChannelId | undefined
  if (rawChannel) {
    if (!isChatChannelId(rawChannel) || isPrivateChatChannel(rawChannel))
      throw new HTTPError({ status: 400, message: 'channel_unsupported' })
    channelId = rawChannel
  }

  const account = typeof body?.account === 'string' ? body.account.trim() : undefined
  if (account && (account.length > 100 || /\s/.test(account)))
    throw new HTTPError({ status: 400, message: 'invalid_account' })

  const ttlSeconds = typeof body?.ttlSeconds === 'number' && Number.isFinite(body.ttlSeconds)
    ? body.ttlSeconds
    : undefined

  return chat.createAdminBindToken({
    ...(channelId ? { channelId } : {}),
    ...(account ? { account } : {}),
    ...(ttlSeconds !== undefined ? { ttlSeconds } : {}),
  })
})
