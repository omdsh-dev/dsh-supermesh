import type { MergeAllResult, MergeMethod } from '@/service/result.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { result } from '@/service/result'

interface TicketMergeBody {
  repositoryId?: string
  method?: MergeMethod
}

const VALID_METHODS: readonly MergeMethod[] = ['merge', 'squash', 'pr']

export default defineHandler(async (event): Promise<MergeAllResult> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  const rawBody = await readBody<TicketMergeBody>(event).catch(() => undefined)
  const body = rawBody ?? {}
  if (
    typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'repositoryId' && key !== 'method')
    || (body.repositoryId !== undefined && (typeof body.repositoryId !== 'string' || !body.repositoryId.trim()))
    || (body.method !== undefined && !VALID_METHODS.includes(body.method))
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_merge_request' })
  }
  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  if (ticket.status === 'done' || ticket.status === 'cancelled')
    throw new HTTPError({ status: 409, message: 'ticket_closed' })

  try {
    if (body.repositoryId) {
      const single = await result.mergeRepository(id, body.repositoryId.trim(), body.method ? { method: body.method } : undefined)
      return {
        ok: single.ok,
        results: [single],
        ticketDone: single.ticketDone,
      }
    }
    return await result.mergeAll(id, body.method ? { method: body.method } : undefined)
  }
  catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'ticket_not_found' || reason === 'repository_not_found' || reason === 'ticket_repository_not_found')
      throw new HTTPError({ status: 404, message: reason })
    if (reason === 'pull_request_url_missing' || reason === 'unsupported_pull_request_url')
      throw new HTTPError({ status: 400, message: reason })
    if (reason === 'ticket_closed' || reason === 'ticket_cancelled' || reason === 'repository_already_settled' || reason === 'merge_not_supported')
      throw new HTTPError({ status: 409, message: reason })
    throw error
  }
})
