import { defineHandler, getQuery } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler(async (event) => {
  const query = getQuery(event)
  const mainAgentId = typeof query.mainAgentId === 'string' && query.mainAgentId.trim() ? query.mainAgentId.trim() : undefined
  return channel.list(undefined, mainAgentId)
})
