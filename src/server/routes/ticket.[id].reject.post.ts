import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import type { RejectTicketInput } from '@/service/result.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { result } from '@/service/result'

export default defineHandler(async (event): Promise<{ ok: true, ticket: Selectable<DB['ticket']> }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<RejectTicketInput>(event)
  if (
    !id?.trim()
    || !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'feedback' && key !== 'repositoryIds' && key !== 'resolveConflict')
    || (body.feedback !== undefined && typeof body.feedback !== 'string')
    || (body.repositoryIds !== undefined && (!Array.isArray(body.repositoryIds) || body.repositoryIds.some(item => typeof item !== 'string' || !item.trim())))
    || (body.resolveConflict !== undefined && typeof body.resolveConflict !== 'boolean')
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_reject_request' })
  }
  const feedback = body.feedback?.trim() || (body.resolveConflict ? '合入出现冲突，请拉取最新目标分支并解决冲突后重新提交。' : '')
  if (!feedback)
    throw new HTTPError({ status: 400, message: 'feedback_required' })

  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  if (ticket.status === 'done' || ticket.status === 'cancelled')
    throw new HTTPError({ status: 409, message: 'ticket_closed' })

  try {
    await result.reject(id, {
      feedback,
      ...(body.repositoryIds?.length ? { repositoryIds: body.repositoryIds } : {}),
      ...(body.resolveConflict !== undefined ? { resolveConflict: body.resolveConflict } : {}),
    })
    const updated = (await db.ticket.findById(id))!
    return { ok: true, ticket: updated }
  }
  catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'reject_feedback_required')
      throw new HTTPError({ status: 400, message: reason })
    if (reason === 'ticket_not_found')
      throw new HTTPError({ status: 404, message: reason })
    if (reason === 'ticket_closed' || reason === 'ticket_cancelled')
      throw new HTTPError({ status: 409, message: reason })
    throw error
  }
})
