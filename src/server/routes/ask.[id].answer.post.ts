import type { InboxRow } from '@/database/inbox-roles'
import type { RepoActionOutcome } from '@/service/repository.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { decideTicketApproval, isChatChannelId, lookupTicketApproval, parseApprovalTextReply, parseRepoActionPayload } from '@/channel/chat'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { chat } from '@/service/chat'
import { inbox } from '@/service/inbox'

interface AnswerBody {
  answer?: string
  decision?: 'approve' | 'reject' | 'dismiss'
}

export type AnswerAskResponse = InboxRow & {
  repoAction?: RepoActionOutcome
}

export default defineHandler(async (event): Promise<AnswerAskResponse> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<AnswerBody>(event)
  const validDecision = body?.decision === undefined || body?.decision === 'approve' || body?.decision === 'reject' || body?.decision === 'dismiss'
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
  if (!['worker', 'manager', 'orchestrator', 'reception'].includes(current.origin))
    throw new HTTPError({ status: 409, message: 'unsupported_reply_target' })
  if (!isOpenAsk(current))
    throw new HTTPError({ status: 409, message: 'already_answered' })

  if (body.decision === 'dismiss') {
    const approval = await lookupTicketApproval(id)
    if (approval && approval.status === 'pending') {
      const result = await decideTicketApproval({
        askId: id,
        decision: 'reject',
        origin: 'web',
        actorName: 'Web 用户',
        answerText: rawAnswer || '已关闭',
      })
      if (!result.ok)
        throw new HTTPError({ status: 409, message: result.reason ?? 'already_answered' })
      const updated = await db.inbox.findById(id)
      return updated ?? current
    }
    const dismissed = await inbox.dismissAskByUser(id, rawAnswer || '已在 Web 面板关闭', new Date().toISOString())
    if (!dismissed)
      throw new HTTPError({ status: 409, message: 'already_answered' })
    if (current.externalMessageId && current.channelId && isChatChannelId(current.channelId)) {
      const channelInstance = chat.getChannel(current.channelId)
      if (current.actionKind === 'repo_add') {
        const payload = parseRepoActionPayload(current.actionPayload)
        const buildRepoDecision = channelInstance?.driver.facets.interactive?.buildRepoAddDecisionCard
        if (payload && buildRepoDecision && channelInstance?.updateMessage) {
          await channelInstance.updateMessage(
            current.externalMessageId,
            buildRepoDecision(payload, 'rejected', '已在 Web 面板关闭仓库变更确认'),
          ).catch(() => undefined)
        }
      }
      else if (channelInstance?.updateMessage) {
        const buildAskClosed = channelInstance.driver.facets.interactive?.buildAskClosedCard
        if (buildAskClosed) {
          await channelInstance.updateMessage(
            current.externalMessageId,
            buildAskClosed({
              question: current.message,
              status: 'dismissed',
              note: rawAnswer ? `已在 Web 面板关闭：${rawAnswer}` : '已在 Web 面板关闭该提问',
            }),
          ).catch(() => undefined)
        }
      }
    }
    return dismissed
  }

  if (current.actionKind === 'repo_add') {
    const decision = body.decision ?? parseApprovalTextReply(rawAnswer)?.decision
    const resolvedAnswer = rawAnswer || (decision === 'approve' ? '批准' : decision === 'reject' ? '拒绝' : '')
    if (!resolvedAnswer)
      throw new HTTPError({ status: 400, message: 'answer_required' })
    const answered = await inbox.answerAskByUser(id, resolvedAnswer, new Date().toISOString())
    if (!answered)
      throw new HTTPError({ status: 409, message: 'already_answered' })
    const payload = parseRepoActionPayload(current.actionPayload)
    if (payload && current.externalMessageId && current.channelId && isChatChannelId(current.channelId)) {
      const channelInstance = chat.getChannel(current.channelId)
      const buildRepoDecision = channelInstance?.driver.facets.interactive?.buildRepoAddDecisionCard
      if (buildRepoDecision && channelInstance?.updateMessage) {
        const status = decision === 'reject'
          ? 'rejected'
          : answered.repoAction?.ok === false
            ? 'failed'
            : 'approved'
        const note = status === 'approved'
          ? '已在 Web 面板批准并完成仓库落地'
          : status === 'rejected'
            ? '已在 Web 面板拒绝仓库变更'
            : `仓库落地失败：${answered.repoAction?.error ?? '未知错误'}`
        await channelInstance.updateMessage(
          current.externalMessageId,
          buildRepoDecision(payload, status, note),
        ).catch(() => undefined)
      }
    }
    await inbox.deliverAnswers()
    return {
      ...answered.inbox,
      ...(answered.repoAction ? { repoAction: answered.repoAction } : {}),
    }
  }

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

  const answered = await inbox.answerAskByUser(id, rawAnswer, new Date().toISOString())
  if (!answered)
    throw new HTTPError({ status: 409, message: 'already_answered' })
  if (current.externalMessageId && current.channelId && isChatChannelId(current.channelId)) {
    const channelInstance = chat.getChannel(current.channelId)
    const buildAskClosed = channelInstance?.driver.facets.interactive?.buildAskClosedCard
    if (buildAskClosed && channelInstance?.updateMessage) {
      await channelInstance.updateMessage(
        current.externalMessageId,
        buildAskClosed({
          question: current.message,
          status: 'answered',
          answer: rawAnswer,
          note: '已在 Web 面板回答',
        }),
      ).catch(() => undefined)
    }
  }
  await inbox.deliverAnswers()
  return {
    ...answered.inbox,
    ...(answered.repoAction ? { repoAction: answered.repoAction } : {}),
  }
})
