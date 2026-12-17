import { defineHandler, HTTPError, readBody } from 'h3'
import { delivery } from '@/service/delivery'

interface AcknowledgeBody {
  ids?: unknown
}

export default defineHandler(async (event): Promise<{ acknowledged: number }> => {
  const body = await readBody<AcknowledgeBody>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || !Array.isArray(body.ids) || body.ids.length === 0
    || body.ids.some(id => typeof id !== 'string' || !id.trim())) {
    throw new HTTPError({ status: 400, message: 'invalid_delivery_ids' })
  }
  return { acknowledged: await delivery.acknowledge(body.ids as string[]) }
})
