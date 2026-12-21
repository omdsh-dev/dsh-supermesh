import type { TicketDeliveryMode } from '@/database/types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { authorization } from '@/service/authorization'
import { result } from '@/service/result'
import { worker } from '@/service/worker'

interface TicketPatch {
  paused?: boolean
  status?: 'cancelled'
  deliveryMode?: TicketDeliveryMode
  reason?: string
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<TicketPatch>(event)
  const allowed = ['reason', 'paused', 'status', 'deliveryMode']
  const validShape = body && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).every(key => allowed.includes(key))
    && (body.paused === undefined || typeof body.paused === 'boolean')
    && (body.status === undefined || body.status === 'cancelled')
    && (body.deliveryMode === undefined || body.deliveryMode === 'code' || body.deliveryMode === 'task')
    && (body.reason === undefined || (typeof body.reason === 'string' && body.reason.trim().length > 0))
    && (body.paused !== undefined || body.status !== undefined || body.deliveryMode !== undefined)
  if (!id?.trim() || !validShape)
    throw new HTTPError({ status: 400, message: 'invalid_ticket_patch' })
  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  if (['done', 'cancelled'].includes(ticket.status))
    throw new HTTPError({ status: 409, message: 'ticket_closed' })
  const now = new Date().toISOString()
  if (body.status === 'cancelled') {
    await result.dismiss(id, body.reason ?? 'cancelled_by_user')
    return await db.ticket.findById(id)
  }
  if (body.deliveryMode !== undefined) {
    const modeUpdated = await db.ticket.setDeliveryMode(id, body.deliveryMode, now)
    if (!modeUpdated)
      throw new HTTPError({ status: 409, message: 'ticket_closed' })
    if (body.paused === undefined)
      return modeUpdated
  }
  if (body.paused === false) {
    const decision = await authorization.recheck(id)
    if (!decision.allowed)
      throw new HTTPError({ status: 409, message: `authorization_denied:${decision.reason ?? 'invalid'}` })
  }
  const updated = await db.ticket.setPausedIfOpen(id, body.paused!, now)
  if (!updated)
    throw new HTTPError({ status: 409, message: 'ticket_closed' })
  if (body.paused) {
    await worker.cancelPendingRetry(id)
    return (await db.ticket.findById(id)) ?? updated
  }
  return updated
})
