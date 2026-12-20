import type { DeliveryPackage } from '@/service/deliverable.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { db } from '@/database'
import { deliverable } from '@/service/deliverable'

export default defineHandler(async (event): Promise<{ deliverables: DeliveryPackage | null }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  const existing = await db.ticket.findById(id)
  if (!existing)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const deliverables = await deliverable.exportNow(id)
  return { deliverables }
})
