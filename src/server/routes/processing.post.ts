import { defineHandler, HTTPError, readBody } from 'h3'
import { courier } from '@/service/courier'
import { processing } from '@/service/processing'

interface ProcessingBody {
  paused?: boolean
}

export default defineHandler(async (event) => {
  const body = await readBody<ProcessingBody>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'paused')
    || typeof body.paused !== 'boolean') {
    throw new HTTPError({ status: 400, message: 'invalid_processing' })
  }
  const update = await processing.setPaused(body.paused)
  const resumedTriggers = update.state.paused ? 0 : await courier.resumeDeferred()
  return {
    paused: update.state.paused,
    updatedAt: update.state.updatedAt,
    changed: update.changed,
    resumedTriggers,
  }
})
