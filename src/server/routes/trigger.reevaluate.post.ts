import { defineHandler, HTTPError, readBody } from 'h3'
import { courier } from '@/service/courier'

interface ReevaluateBody {
  triggerId?: string
}

export default defineHandler(async (event) => {
  const body = await readBody<ReevaluateBody>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'triggerId')
    || typeof body.triggerId !== 'string' || !body.triggerId.trim()) {
    throw new HTTPError({ status: 400, message: 'invalid_trigger' })
  }
  try {
    return await courier.reevaluate(body.triggerId.trim())
  }
  catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'trigger_not_found')
      throw new HTTPError({ status: 404, message: code })
    if (code === 'trigger_not_reevaluatable' || code === 'processing_paused')
      throw new HTTPError({ status: 409, message: code })
    throw error
  }
})
