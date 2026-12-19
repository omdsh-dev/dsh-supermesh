import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { decideTicketApproval, lookupTicketApproval, parseApprovalTextReply } from '@/channel/chat'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { inbox } from '@/service/inbox'

interface AnswerBody {
  answer?: string
  decision?: 'approve' | 'reject'
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<AnswerBody>(event)
  const validDecision = body?.decision === undefined || body?.decision === 'approve' || body?.decision === 'reject'
  const validAnswer = body?.answer === undefined || typeof body.answer === 'string'
  const rawAnswer = typeof body?.answer === 'string' ? body.answer.trim() : ''
  if (
    !id?.trim()
    || !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'answer' && key !== 'decision')
    || !validDecision
    || !validAnswer
    || (!rawAnswer && !body.decision)
  ) {
    throw new HTTPError({ status: 400, message: 'answer_required' })
  }

  const current = await db.inbox.findById(id)
  if (!current)
    throw new HTTPError({ status: 404, message: 'not_found' })
  if (current.type !== 'user' || current.kind !== 'ask')
    throw new HTTPError({ status: 403, message: 'scope_denied' })
  if (!['worker', 'manager', 'supervisor', 'orchestrator', 'reception'].includes(current.origin))
    throw new HTTPError({ status: 409, message: 'unsupported_reply_target' })
  if (!isOpenAsk(current))
    throw new HTTPError({ status: 409, message: 'already_answered' })

  const approval = await lookupTicketApproval(id)
  if (approval && approval.status === 'pending') {
    const decision = body.decision ?? parseApprovalTextReply(rawAnswer)?.decision
    if (decision) {
      const result = await decideTicketApproval({
        askId: id,
        decision,
        origin: 'web',
        actorName: 'Web 用户',
        answerText: rawAnswer || undefined,
      })
      if (!result.ok)
        throw new HTTPError({ status: 409, message: result.reason ?? 'already_answered' })
      const updated = await db.inbox.findById(id)
      return updated ?? current
    }
  }

  if (!rawAnswer)
    throw new HTTPError({ status: 400, message: 'answer_required' })

  const answer = await db.inbox.answerByUser(id, rawAnswer, new Date().toISOString())
  if (!answer)
    throw new HTTPError({ status: 409, message: 'already_answered' })
  await inbox.deliverAnswers()
  return answer
})
