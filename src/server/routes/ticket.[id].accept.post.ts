import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { db } from '@/database'
import { result } from '@/service/result'

export default defineHandler(async (event): Promise<{ ok: true, ticket: Selectable<DB['ticket']> }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  if (ticket.status === 'cancelled')
    throw new HTTPError({ status: 409, message: 'ticket_closed' })
  try {
    await result.accept(id)
    const updated = (await db.ticket.findById(id))!
    return { ok: true, ticket: updated }
  }
  catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'ticket_not_found')
      throw new HTTPError({ status: 404, message: reason })
    if (reason === 'ticket_closed' || reason === 'ticket_cancelled')
      throw new HTTPError({ status: 409, message: reason })
    throw error
  }
})
