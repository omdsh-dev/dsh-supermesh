import type { TicketResultView } from '@/service/result.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { db } from '@/database'
import { result } from '@/service/result'

export default defineHandler(async (event): Promise<TicketResultView> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  const existing = await db.ticket.findById(id)
  if (!existing)
    throw new HTTPError({ status: 404, message: 'not_found' })
  try {
    const view = await result.getTicketResult(id)
    if (!/^https?:\/\//i.test(view.resultUrl) && event.url.origin && event.url.origin !== 'null') {
      return {
        ...view,
        resultUrl: result.buildResultUrl(id, event.url.origin),
      }
    }
    return view
  }
  catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'ticket_not_found' || reason === 'not_found')
      throw new HTTPError({ status: 404, message: 'not_found' })
    throw error
  }
})
