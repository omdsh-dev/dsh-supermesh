import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { worker } from '@/service/worker'

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  try {
    return await worker.retryTicket(id)
  }
  catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'ticket_not_found' || code === 'worker_not_found')
      throw new HTTPError({ status: 404, message: code })
    if (code === 'ticket_closed' || code === 'ticket_paused' || code === 'ticket_not_retryable' || code === 'processing_paused' || code.startsWith('authorization_denied'))
      throw new HTTPError({ status: 409, message: code })
    throw error
  }
})
