import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { authorization } from '@/service/authorization'

interface ConfirmBody {
  confirm?: boolean
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<ConfirmBody>(event)
  const validShape = body && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).every(key => key === 'confirm')
    && body.confirm === true
  if (!id?.trim() || !validShape)
    throw new HTTPError({ status: 400, message: 'confirmation_required' })
  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  try {
    await authorization.confirm(id)
  }
  catch (error) {
    if (error instanceof Error && error.message === '工单已结束')
      throw new HTTPError({ status: 409, message: 'ticket_closed' })
    throw error
  }
  return { authorizations: await db.ticketAuthorization.listByTicket(id) }
})
