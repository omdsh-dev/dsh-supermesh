import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { subscription } from '@/service/subscription'

interface UnsubscribeBody {
  threadId?: string
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<UnsubscribeBody>(event)
  const allowed = ['threadId']
  if (!id?.trim() || !body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => !allowed.includes(key))
    || typeof body.threadId !== 'string' || !body.threadId.trim()) {
    throw new HTTPError({ status: 400, message: 'invalid_unsubscribe' })
  }
  try {
    return await subscription.unsubscribeTicket(id, body.threadId.trim())
  }
  catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'ticket_not_found' || code === 'thread_not_found')
      throw new HTTPError({ status: 404, message: code })
    throw error
  }
})
