import { defineHandler, HTTPError, readBody } from 'h3'
import { subscription } from '@/service/subscription'

interface UnsubscribeBody {
  threadId?: string
}

export default defineHandler(async (event) => {
  const body = await readBody<UnsubscribeBody>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'threadId')
    || typeof body.threadId !== 'string' || !body.threadId.trim()) {
    throw new HTTPError({ status: 400, message: 'invalid_thread' })
  }
  try {
    return await subscription.unsubscribeThread(body.threadId.trim())
  }
  catch (error) {
    if (error instanceof Error && error.message === 'thread_not_found')
      throw new HTTPError({ status: 404, message: 'thread_not_found' })
    throw error
  }
})
