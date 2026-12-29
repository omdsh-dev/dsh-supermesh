import type { BufferedChatMessage, PassiveGroupBufferState } from '@/channel/chat/buffer'
import type { ChatAccessDecision, ChatInboundAccessDecision } from '@/channel/chat/config'
import type { createChatObserverRunner } from '@/channel/chat/observer-runner'
import type {
  ChatRuntimeContext,
  ChatTriggerMeta,
  PendingInboundDebounce,
  StoredAskMessageRef,
} from '@/channel/chat/state'
import type {
  ChatChannelDeps,
  ChatInboundMessage,
  ChatInboundOutcome,
  ChatInteractionAction,
  ChatInteractionResult,
} from '@/channel/chat/types'
import type { ChatScope } from '@/types/chat'
import { resolveQuestionReply } from '@/channel/_shared/answers'
import { now } from '@/channel/_shared/primitives'
import { recordThread } from '@/channel/_shared/thread'
import { extractAdminBindCode } from '@/channel/chat/admin-bind'
import { decideTicketApproval, lookupTicketApproval, parseApprovalTextReply } from '@/channel/chat/approval'
import {
  advanceObserverWatermark,
  recordChatArchiveMessage,
  recordChatKnownMember,
  recordChatRoomMeta,
} from '@/channel/chat/archive'
import {
  appendBufferedMessage,
  clearPassiveBuffer,
  evaluateBufferReadiness,
  passiveBufferKeyForMessage,
  readPassiveBuffer,
  writePassiveBuffer,
} from '@/channel/chat/buffer'
import {
  DEFAULT_KEYWORD_COALESCE_SECONDS,
  evaluateChatAccess,
  extractChatScopeAndId,
  isGroupListened,
  matchTriggerKeywords,
  resolveGroupPolicy,
} from '@/channel/chat/config'
import { formatAttachmentPreview } from '@/channel/chat/media'
import {
  buildResultCardData,
  parseNaturalResultReply,
  parseRepoActionPayload,
} from '@/channel/chat/result-card'
import {
  chatTriggerId,
  dispatchTriggerToInbox,
  formatGroupRef,
  formatInboundAttachmentLines,
  INBOUND_DEBOUNCE_MAX_WINDOW_MS,
  landInboundAttachments,
  lookupAskMessageRef,
  normalizeIsoTimestamp,
  resolveEffectiveProjectId,
  resolveThreadRef,
} from '@/channel/chat/state'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { chatAdministratorsFor } from '@/service/admission'
import { courier } from '@/service/courier'
import { inbox } from '@/service/inbox'
import { result as resultService } from '@/service/result'
import { triggerRouting } from '@/service/trigger-routing'
import { sanitizeChatTitle } from '@/utils/display'

const ASK_DISMISS_KEYWORDS = /^(?:忽略|关闭|不用了|算了|取消|不需要|ignore|dismiss|close)$/i

function isAskDismissText(value: string): boolean {
  const cleaned = value
    .trim()
    .replace(/^(?:@\S+\s+)+/, '')
    .replace(/[。.!！,，~～]+$/g, '')
    .trim()
  return Boolean(cleaned) && ASK_DISMISS_KEYWORDS.test(cleaned)
}

export interface ChatInboundHelpers {
  addTypingReaction: (messageId: string) => Promise<void>
  sendSystemReply: (
    message: ChatInboundMessage,
    refId: string,
    threadId: string,
    inboxId: string,
    text: string,
    signal?: AbortSignal,
  ) => Promise<void>
  sendRejectionReply: (
    message: ChatInboundMessage,
    refId: string,
    threadId: string,
    reason: 'user_denied' | 'user_not_allowed',
    signal?: AbortSignal,
  ) => Promise<void>
  updateCardMessage: (messageId: string, card: unknown, signal?: AbortSignal) => Promise<void>
  observerRunner: ReturnType<typeof createChatObserverRunner>
}

export function createChatInbound(ctx: ChatRuntimeContext, helpers: ChatInboundHelpers) {
  const passiveSupported = !ctx.privateOnly && ctx.driver.facets.group?.passiveSupported !== false

  async function recordRejectedChatTrigger(
    message: ChatInboundMessage,
    resolvedRef: ReturnType<typeof resolveThreadRef>,
    threadId: string,
    actorLabel: string,
    reason: string,
    mentioned: boolean,
    createdAt: string,
  ): Promise<void> {
    const existingThread = await db.thread.findByRef(ctx.driver.id, resolvedRef.refId)
    const url = resolvedRef.url ?? `thread/${threadId}`
    const thread = existingThread ?? await recordThread({
      channel: ctx.driver.id,
      refId: resolvedRef.refId,
      kind: 'chat',
      title: resolvedRef.title,
      url,
      createdAt,
      updatedAt: createdAt,
      projectId: null,
    })
    const triggerId = chatTriggerId(thread.id, 'msg', message.messageId)
    await db.trigger.ingest({
      id: triggerId,
      channelId: ctx.driver.id,
      threadId: thread.id,
      kind: existingThread ? 'comment' : 'open',
      actorName: actorLabel,
      human: message.isBot ? 0 : 1,
      mentioned: Number(mentioned),
      text: message.text,
      url: thread.url ?? url,
      at: createdAt,
      ref: message.messageId,
    })
    const meta: ChatTriggerMeta = {
      messageId: message.messageId,
      rootId: message.rootId ?? (ctx.driver.facets.threading?.perMessageRoot && message.scope === 'group' ? message.messageId : undefined),
      parentId: message.parentId,
      replyToMessageId: message.replyToMessageId,
      ...(message.platformThreadId ? { platformThreadId: message.platformThreadId } : {}),
      chatId: message.chatId,
      scope: message.scope,
      ...(message.chatMode ? { chatMode: message.chatMode } : {}),
      senderId: message.senderId,
    }
    await courier.record(ctx.driver.id, 'trigger_meta', triggerId, meta)
    await triggerRouting.recordRejected(triggerId, reason, now())
  }

  async function tryResolveAnswerOrApproval(
    message: ChatInboundMessage,
    threadId: string,
    quotedRef: StoredAskMessageRef | undefined,
    effectiveMentioned: boolean,
    config: Awaited<ReturnType<ChatChannelDeps['loadConfig']>> | undefined,
    canDispatch: boolean,
  ): Promise<ChatInboundOutcome | null> {
    const text = (message.replyText ?? message.text).trim()
    if (!text || message.mentionedOthers)
      return null
    const parsed = parseApprovalTextReply(text)
    if (!effectiveMentioned && !parsed?.isExplicitAnswerCommand)
      return null
    if (quotedRef && (quotedRef.threadId !== threadId || (parsed?.askId && parsed.askId !== quotedRef.askId)))
      return { action: 'ignored', reason: 'wrong_thread', threadId }
    let askId = quotedRef?.askId ?? parsed?.askId
    let answer = parsed?.isExplicitAnswerCommand ? parsed.answerText : text
    if (!askId) {
      const isExplicitOtherReply = Boolean(
        message.replyToMessageId
        && !quotedRef
        && message.replyToMessageId !== message.rootId
        && !ctx.ownMessageIds.has(message.replyToMessageId),
      )
      if (isExplicitOtherReply || /(?:^|\s)\/[a-z][\w-]*(?:\s|$)/i.test(text) || text.startsWith('>'))
        return null
      const pending = (await db.inbox.listPendingAsk()).filter(ask => ask.threadId === threadId)
      const reply = resolveQuestionReply(answer, pending)
      if (!reply)
        return null
      askId = reply.ask.id
      answer = reply.answer
    }
    const ask = await db.inbox.findById(askId)
    if (!ask || ask.type !== 'user' || !isOpenAsk(ask))
      return null
    const target = ask.threadId ?? (ask.triggerId && (await db.trigger.findById(ask.triggerId))?.threadId)
    const approval = await lookupTicketApproval(askId, ctx.driver.id)
    const crossThreadAdminApproval = Boolean(
      approval
      && canDispatch
      && (quotedRef?.askId === approval.askId || parsed?.askId === approval.askId),
    )
    if (target !== threadId && !crossThreadAdminApproval)
      return { action: 'ignored', reason: 'wrong_thread', threadId }
    if (approval) {
      const decision = !/[\r\n]/.test(answer) && parseApprovalTextReply(answer)?.decision
      if (!decision || (approval.threadId !== threadId && !crossThreadAdminApproval))
        return null
      const decided = await decideTicketApproval({
        askId,
        decision,
        origin: 'channel',
        channelId: ctx.driver.id,
        actorId: message.senderId,
        actorName: message.senderName,
        config,
        wakeAnswers: ctx.wakeAnswerMailboxes,
      })
      if (!decided.ok)
        return { action: 'dropped', reason: decided.reason ?? 'user_not_allowed', askId, threadId }
      return { action: decision === 'approve' ? 'approved' : 'rejected', askId, threadId, triggerId: approval.triggerId }
    }
    if (ask.actionKind === 'repo_add') {
      if (!canDispatch)
        return { action: 'dropped', reason: 'user_not_allowed', askId, threadId }
      const decision = !/[\r\n]/.test(answer) && parseApprovalTextReply(answer)?.decision
      if (!decision)
        return null
      const answered = await inbox.answerAskByUser(askId, decision === 'approve' ? '批准' : '拒绝', now())
      if (!answered)
        return { action: 'ignored', reason: 'already_answered', threadId }
      const payload = parseRepoActionPayload(ask.actionPayload)
      const buildRepoDecision = ctx.driver.facets.interactive?.buildRepoAddDecisionCard
      if (payload && ask.externalMessageId && buildRepoDecision) {
        const status = decision === 'reject'
          ? 'rejected'
          : answered.repoAction?.ok === false
            ? 'failed'
            : 'approved'
        const note = status === 'approved'
          ? `已批准并完成仓库落地 · 操作人：${message.senderName || message.senderId}`
          : status === 'rejected'
            ? `已拒绝仓库变更 · 操作人：${message.senderName || message.senderId}`
            : `仓库落地失败：${answered.repoAction?.error ?? '未知错误'}`
        await helpers.updateCardMessage(ask.externalMessageId, buildRepoDecision(payload, status, note)).catch(() => undefined)
      }
      await ctx.wakeAnswerMailboxes()
      return { action: decision === 'approve' ? 'approved' : 'rejected', askId, threadId }
    }
    if (quotedRef?.kind === 'approval')
      return null
    if (!canDispatch) {
      const askMeta = ask.triggerId ? await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', ask.triggerId) : undefined
      const isRequester = Boolean(askMeta?.senderId && askMeta.senderId.trim().toLowerCase() === message.senderId.trim().toLowerCase())
      if (!isRequester)
        return null
    }
    const actor = message.senderName || message.senderId
    const buildAskClosed = ctx.driver.facets.interactive?.buildAskClosedCard
    if (isAskDismissText(answer)) {
      const dismissed = await inbox.dismissAskByUser(askId, `用户关闭/忽略：${answer}`, now())
      if (!dismissed)
        return { action: 'ignored', reason: 'already_answered', threadId }
      if (ask.externalMessageId && buildAskClosed) {
        const card = buildAskClosed({
          question: ask.message,
          status: 'dismissed',
          note: `已关闭 / 已忽略 · 操作人：${actor}`,
        })
        await helpers.updateCardMessage(ask.externalMessageId, card).catch(() => undefined)
      }
      await ctx.wakeAnswerMailboxes()
      return { action: 'rejected', reason: 'ask_dismissed', askId, threadId }
    }
    if (!await db.inbox.answerByUser(askId, answer, now()))
      return { action: 'ignored', reason: 'already_answered', threadId }
    if (ask.externalMessageId && buildAskClosed) {
      const card = buildAskClosed({
        question: ask.message,
        status: 'answered',
        answer,
        note: `已回答 · 操作人：${actor}`,
      })
      await helpers.updateCardMessage(ask.externalMessageId, card).catch(() => undefined)
    }
    await ctx.wakeAnswerMailboxes()
    return { action: 'answered', askId, threadId }
  }

  async function tryResolveResultReply(
    message: ChatInboundMessage,
    resolvedRef: ReturnType<typeof resolveThreadRef>,
    threadId: string,
    quotedIds: readonly string[],
    effectiveMentioned: boolean,
    canDispatch: boolean,
    signal?: AbortSignal,
  ): Promise<ChatInboundOutcome | null> {
    if (!canDispatch || message.mentionedOthers)
      return null
    const text = (message.replyText ?? message.text).trim()
    const parsed = parseNaturalResultReply(text)
    if (!parsed)
      return null

    let targetTicketId: string | null = null
    for (const remoteId of quotedIds) {
      const row = await db.inbox.findByExternalMessageId(remoteId)
      if (row?.replyPurpose === 'result' && row.ticketId) {
        targetTicketId = row.ticketId
        break
      }
    }

    if (!targetTicketId && effectiveMentioned) {
      const linkedTicketIds = await db.ticketThread.listTicketIds(threadId)
      const candidates = (await Promise.all(linkedTicketIds.map(id => db.ticket.findById(id))))
        .filter((ticket): ticket is NonNullable<typeof ticket> => Boolean(
          ticket && (ticket.status === 'ready' || (parsed.action === 'reject' && ticket.status === 'done')),
        ))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      if (candidates.length > 0)
        targetTicketId = candidates[0]!.id
    }

    if (!targetTicketId)
      return null

    const ticket = await db.ticket.findById(targetTicketId)
    if (!ticket)
      return null
    const canHandleNatural = parsed.action === 'reject'
      ? (ticket.status === 'ready' || ticket.status === 'done')
      : ticket.status === 'ready'
    if (!canHandleNatural)
      return null

    if (parsed.action === 'merge') {
      const repos = await db.ticketRepository.listByTicket(ticket.id)
      if (ticket.deliveryMode === 'task' || repos.length === 0) {
        await resultService.accept(ticket.id)
        await helpers.sendSystemReply(message, resolvedRef.refId, threadId, `result-accept:${message.messageId}`, `已确认完成工单 ${ticket.id}（${ticket.title}）。`, signal)
        return { action: 'answered', reason: 'result_accepted', threadId }
      }
      const outcome = await resultService.mergeAll(
        ticket.id,
        parsed.mergeMethod ? { method: parsed.mergeMethod } : undefined,
      )
      if (outcome.ok) {
        await helpers.sendSystemReply(message, resolvedRef.refId, threadId, `result-merge:${message.messageId}`, `已完成工单 ${ticket.id}（${ticket.title}）的全部仓库合入。`, signal)
      }
      else {
        const conflicts = outcome.results.flatMap(item => item.conflictFiles)
        const errors = outcome.results.filter(item => !item.ok).map(item => `${item.repositoryName}: ${item.error ?? '合入失败'}`)
        const url = resultService.buildResultUrl(ticket.id)
        const detail = conflicts.length
          ? `存在合并冲突（${conflicts.slice(0, 5).join(', ')}），请前往结果页解冲突或回复「修改：帮我解冲突」：${url}`
          : `${errors.join('；')}。请前往结果页查看：${url}`
        await helpers.sendSystemReply(message, resolvedRef.refId, threadId, `result-conflict:${message.messageId}`, `工单 ${ticket.id} 合入未完成：${detail}`, signal)
      }
      return { action: 'answered', reason: outcome.ok ? 'result_merged' : 'result_conflict', threadId }
    }

    if (parsed.action === 'dismiss') {
      await resultService.dismiss(ticket.id, 'dismissed_from_chat')
      await helpers.sendSystemReply(message, resolvedRef.refId, threadId, `result-dismiss:${message.messageId}`, `已放弃工单 ${ticket.id}（${ticket.title}）并清理工作区。`, signal)
      return { action: 'answered', reason: 'result_dismissed', threadId }
    }

    if (parsed.action === 'reject' && parsed.feedback) {
      await resultService.reject(ticket.id, { feedback: parsed.feedback })
      await helpers.sendSystemReply(message, resolvedRef.refId, threadId, `result-reject:${message.messageId}`, `已将修改意见打回给 ${ticket.id} 的 Worker 继续处理。`, signal)
      return { action: 'answered', reason: 'result_rejected', threadId }
    }

    return null
  }

  async function handleInteraction(action: ChatInteractionAction): Promise<ChatInteractionResult> {
    if (!(await ctx.isEnabled()))
      return { ok: false, status: 'denied', reason: 'channel_disabled' }
    if (action.actionId) {
      const added = await ctx.seenInboundIds.add(`act:${action.actionId}`)
      if (!added) {
        const existing = await lookupTicketApproval(action.askId, ctx.driver.id)
        return { ok: true, status: 'already_decided', summary: existing }
      }
    }
    const config = ctx.privateOnly ? undefined : await ctx.deps.loadConfig()
    const extractedInteraction = action.threadId ? extractChatScopeAndId(ctx.driver.id, action.threadId) : undefined
    const interactionScope: ChatScope = extractedInteraction?.scope ?? (ctx.privateOnly ? 'direct' : 'group')
    const interactionChatId = action.chatId?.trim() || extractedInteraction?.chatId || undefined
    let userAccess: ChatAccessDecision = { allowed: true, denied: false, isAdmin: true }
    if (action.senderId && config) {
      const evaluated = evaluateChatAccess(config, {
        channelId: ctx.driver.id,
        userId: action.senderId,
        scope: interactionScope,
        chatId: interactionChatId,
        administrators: await chatAdministratorsFor(ctx.driver.id, action.senderId),
      })
      userAccess = {
        allowed: evaluated.allowed,
        denied: evaluated.denied,
        isAdmin: evaluated.role === 'admin',
        ...(evaluated.reason ? { reason: evaluated.reason } : {}),
        ...(evaluated.account ? { account: evaluated.account } : {}),
      }
    }
    if (action.senderId && interactionChatId) {
      await recordChatKnownMember(ctx.driver.id, {
        senderId: action.senderId,
        senderName: action.senderName || action.senderId,
        scope: interactionScope,
        chatId: interactionChatId,
        lastSeenAt: normalizeIsoTimestamp(action.createdAt),
        ...(!userAccess.allowed ? { lastDroppedReason: userAccess.reason ?? 'user_not_allowed' } : {}),
      })
    }
    if (action.decision === 'result_merge' || action.decision === 'result_dismiss' || action.decision === 'result_reject') {
      if (!userAccess.isAdmin)
        return { ok: false, status: 'denied', reason: userAccess.reason ?? 'user_not_allowed' }
      const ticketId = action.ticketId || action.askId
      const ticket = await db.ticket.findById(ticketId)
      if (!ticket)
        return { ok: false, status: 'not_found' }
      const canActOnResult = action.decision === 'result_reject'
        ? (ticket.status === 'ready' || ticket.status === 'done')
        : ticket.status === 'ready'
      if (!canActOnResult) {
        const cardData = await buildResultCardData(ticket.id)
        return { ok: true, status: 'already_decided', ...(cardData ? { resultCard: cardData } : {}) }
      }
      if (action.decision === 'result_reject') {
        const feedback = action.answerText?.trim() ?? ''
        if (!feedback)
          return { ok: false, status: 'failed', reason: 'reject_feedback_required' }
        try {
          await resultService.reject(ticket.id, { feedback })
          const cardData = await buildResultCardData(ticket.id)
          return { ok: true, status: 'rejected', answerText: feedback, ...(cardData ? { resultCard: cardData } : {}) }
        }
        catch (error) {
          const cardData = await buildResultCardData(ticket.id).catch(() => null)
          return {
            ok: false,
            status: 'failed',
            reason: error instanceof Error ? error.message : String(error),
            ...(cardData ? { resultCard: cardData } : {}),
          }
        }
      }
      if (action.decision === 'result_merge') {
        try {
          const repos = await db.ticketRepository.listByTicket(ticket.id)
          if (ticket.deliveryMode === 'task' || repos.length === 0) {
            await resultService.accept(ticket.id)
            const cardData = await buildResultCardData(ticket.id)
            return { ok: true, status: 'merged', ...(cardData ? { resultCard: cardData } : {}) }
          }
          const outcome = await resultService.mergeAll(
            ticket.id,
            action.mergeMethod ? { method: action.mergeMethod } : undefined,
          )
          const cardData = await buildResultCardData(ticket.id)
          if (outcome.ok)
            return { ok: true, status: 'merged', ...(cardData ? { resultCard: cardData } : {}) }
          const conflictFiles = outcome.results.flatMap(item => item.conflictFiles)
          const hasConflict = outcome.results.some(item => item.conflict)
          const firstError = outcome.results.find(item => !item.ok)?.error ?? 'merge_failed'
          return {
            ok: false,
            status: hasConflict ? 'conflict' : 'failed',
            reason: firstError,
            ...(conflictFiles.length ? { conflictFiles } : {}),
            ...(cardData ? { resultCard: cardData } : {}),
          }
        }
        catch (error) {
          const cardData = await buildResultCardData(ticket.id).catch(() => null)
          return {
            ok: false,
            status: 'failed',
            reason: error instanceof Error ? error.message : String(error),
            ...(cardData ? { resultCard: cardData } : {}),
          }
        }
      }
      try {
        await resultService.dismiss(ticket.id, 'dismissed_from_card')
        const cardData = await buildResultCardData(ticket.id)
        return { ok: true, status: 'dismissed', ...(cardData ? { resultCard: cardData } : {}) }
      }
      catch (error) {
        const cardData = await buildResultCardData(ticket.id).catch(() => null)
        return {
          ok: false,
          status: 'failed',
          reason: error instanceof Error ? error.message : String(error),
          ...(cardData ? { resultCard: cardData } : {}),
        }
      }
    }

    if (action.decision === 'repo_add_approve' || action.decision === 'repo_add_reject') {
      if (!userAccess.isAdmin)
        return { ok: false, status: 'denied', reason: userAccess.reason ?? 'user_not_allowed' }
      const ask = await db.inbox.findById(action.askId)
      if (!ask || ask.type !== 'user' || ask.kind !== 'ask' || ask.actionKind !== 'repo_add')
        return { ok: false, status: 'not_found' }
      const repoPayload = parseRepoActionPayload(ask.actionPayload) ?? undefined
      if (ask.status !== 'pending')
        return { ok: true, status: 'already_decided', ...(repoPayload ? { repoPayload } : {}) }
      const answerText = action.decision === 'repo_add_approve' ? '批准' : '拒绝'
      const answered = await inbox.answerAskByUser(ask.id, answerText, now())
      if (!answered)
        return { ok: true, status: 'already_decided', ...(repoPayload ? { repoPayload } : {}) }
      await ctx.wakeAnswerMailboxes()
      if (action.decision === 'repo_add_reject')
        return { ok: true, status: 'rejected', ...(repoPayload ? { repoPayload } : {}) }
      if (answered.repoAction && !answered.repoAction.ok) {
        return {
          ok: false,
          status: 'failed',
          reason: answered.repoAction.error ?? 'repo_add_failed',
          repoAction: answered.repoAction,
          ...(repoPayload ? { repoPayload } : {}),
        }
      }
      return {
        ok: true,
        status: 'approved',
        ...(answered.repoAction ? { repoAction: answered.repoAction } : {}),
        ...(repoPayload ? { repoPayload } : {}),
      }
    }

    if (action.decision === 'ask_dismiss') {
      const ask = await db.inbox.findById(action.askId)
      if (!ask || ask.type !== 'user' || ask.kind !== 'ask')
        return { ok: false, status: 'not_found' }
      if (!userAccess.isAdmin) {
        if (userAccess.denied)
          return { ok: false, status: 'denied', reason: 'user_denied' }
        const askMeta = ask.triggerId ? await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', ask.triggerId) : undefined
        const isRequester = Boolean(askMeta?.senderId && action.senderId && askMeta.senderId.trim().toLowerCase() === action.senderId.trim().toLowerCase())
        if (!isRequester)
          return { ok: false, status: 'denied', reason: userAccess.reason ?? 'user_not_allowed' }
      }
      if (ask.status !== 'pending')
        return { ok: true, status: 'already_decided', question: ask.message }
      const actor = action.senderName || action.senderId
      const dismissed = await inbox.dismissAskByUser(ask.id, `用户已关闭该提问（${actor}）`, now())
      if (!dismissed)
        return { ok: true, status: 'already_decided', question: ask.message }
      const buildAskClosed = ctx.driver.facets.interactive?.buildAskClosedCard
      if (ask.externalMessageId && ask.externalMessageId !== action.messageId && buildAskClosed) {
        const card = buildAskClosed({
          question: ask.message,
          status: 'dismissed',
          note: `已关闭 / 已忽略 · 操作人：${actor}`,
        })
        await helpers.updateCardMessage(ask.externalMessageId, card).catch(() => undefined)
      }
      await ctx.wakeAnswerMailboxes()
      return { ok: true, status: 'dismissed', question: ask.message }
    }

    if (action.decision === 'answer') {
      const ask = await db.inbox.findById(action.askId)
      if (!ask || ask.type !== 'user' || ask.kind !== 'ask')
        return { ok: false, status: 'not_found' }
      if (!userAccess.isAdmin) {
        if (userAccess.denied)
          return { ok: false, status: 'denied', reason: 'user_denied' }
        const askMeta = ask.triggerId ? await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', ask.triggerId) : undefined
        const isRequester = Boolean(askMeta?.senderId && action.senderId && askMeta.senderId.trim().toLowerCase() === action.senderId.trim().toLowerCase())
        if (!isRequester)
          return { ok: false, status: 'denied', reason: userAccess.reason ?? 'user_not_allowed' }
      }
      if (ask.status !== 'pending')
        return { ok: true, status: 'already_decided', question: ask.message }
      const answerText = action.answerText?.trim() ?? ''
      if (!answerText)
        return { ok: false, status: 'not_found' }
      if (!await db.inbox.answerByUser(ask.id, answerText, now()))
        return { ok: true, status: 'already_decided', question: ask.message }
      const buildAskClosed = ctx.driver.facets.interactive?.buildAskClosedCard
      if (ask.externalMessageId && ask.externalMessageId !== action.messageId && buildAskClosed) {
        const actor = action.senderName || action.senderId
        const card = buildAskClosed({
          question: ask.message,
          status: 'answered',
          answer: answerText,
          note: `已回答 · 操作人：${actor}`,
        })
        await helpers.updateCardMessage(ask.externalMessageId, card).catch(() => undefined)
      }
      await ctx.wakeAnswerMailboxes()
      return { ok: true, status: 'answered', answerText, question: ask.message }
    }
    return decideTicketApproval({
      askId: action.askId,
      decision: action.decision,
      origin: 'channel',
      channelId: ctx.driver.id,
      actorId: action.senderId,
      actorName: action.senderName,
      config,
      ...(action.messageId ? { excludeMessageId: action.messageId } : {}),
      wakeAnswers: ctx.wakeAnswerMailboxes,
    })
  }

  async function handleInbound(message: ChatInboundMessage, signal?: AbortSignal): Promise<ChatInboundOutcome> {
    if (!(await ctx.isEnabled()))
      return { action: 'ignored', reason: 'channel_disabled' }

    await Promise.all([ctx.ownMessageIds.hydrate(), ctx.seenInboundIds.hydrate(), ctx.participatedThreadIds.hydrate()])

    const statusState = ctx.getStatusState()
    if (message.isSelf || (statusState.botId && message.senderId === statusState.botId)) {
      if (message.messageId)
        await ctx.ownMessageIds.add(message.messageId)
      return { action: 'ignored', reason: 'self_message' }
    }

    if (message.eventId) {
      const freshEvent = await ctx.seenInboundIds.add(`evt:${message.eventId}`)
      if (!freshEvent)
        return { action: 'deduped', reason: 'duplicate_event' }
    }
    if (message.messageId) {
      const freshMsg = await ctx.seenInboundIds.add(`msg:${message.messageId}`)
      if (!freshMsg)
        return { action: 'deduped', reason: 'duplicate_message' }
    }

    if (message.isBot)
      return { action: 'ignored', reason: 'bot_message' }

    if (ctx.privateOnly && message.scope !== 'direct')
      return { action: 'ignored', reason: 'group_unsupported' }

    const config = await ctx.deps.loadConfig()
    const quotedIds = [message.replyToMessageId, message.parentId].filter((id): id is string => Boolean(id))
    const quotedBot = quotedIds.some(id => ctx.ownMessageIds.has(id))
    const quotedAskRef = quotedIds.length > 0 ? await lookupAskMessageRef(ctx.driver.id, quotedIds) : undefined
    const quotedBotAddressed = !message.mentionedOthers
    let effectiveMentioned = message.scope === 'direct' || message.mentionedBot || (quotedBotAddressed && (quotedBot || Boolean(quotedAskRef)))

    if (!ctx.privateOnly && effectiveMentioned && ctx.deps.redeemAdminBind) {
      const bindCode = extractAdminBindCode(message.text)
      if (bindCode) {
        const resolvedBindRef = resolveThreadRef(ctx.driver, message)
        const bindThreadId = `${ctx.driver.id}:${resolvedBindRef.refId}`
        const seenAt = normalizeIsoTimestamp(message.createdAt)
        const baseCheck = evaluateChatAccess(config, {
          channelId: ctx.driver.id,
          userId: message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          administrators: await chatAdministratorsFor(ctx.driver.id, message.senderId),
        })
        await recordChatKnownMember(ctx.driver.id, {
          senderId: message.senderId,
          senderName: message.senderName || message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          ...(message.chatTitle ? { chatTitle: message.chatTitle } : {}),
          lastSeenAt: seenAt,
          ...(baseCheck.denied ? { lastDroppedReason: 'user_denied' } : {}),
        })
        if (baseCheck.denied) {
          await helpers.sendRejectionReply(message, resolvedBindRef.refId, bindThreadId, 'user_denied', signal)
          return { action: 'dropped', reason: 'user_denied', threadId: bindThreadId }
        }
        const outcome = await ctx.deps.redeemAdminBind({
          code: bindCode,
          channelId: ctx.driver.id,
          senderId: message.senderId,
          senderName: message.senderName || message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          ...(message.chatTitle ? { chatTitle: message.chatTitle } : {}),
        })
        if (outcome.status === 'bound') {
          const boundLabel = outcome.token.account
            ? `${outcome.token.boundSenderName || message.senderName || message.senderId} → 账号 ${outcome.token.account}`
            : (outcome.token.boundSenderName || message.senderName || message.senderId)
          await helpers.sendSystemReply(
            message,
            resolvedBindRef.refId,
            bindThreadId,
            `bind:${message.messageId}`,
            `已成功绑定为管理员（${boundLabel}），现在可以直接 @ 我建单、派活和审批。`,
            signal,
          )
          return { action: 'answered', reason: 'admin_bound', threadId: bindThreadId }
        }
        const errorText = outcome.status === 'expired'
          ? '该管理员绑定密钥已过期，请在面板重新生成。'
          : outcome.status === 'used'
            ? '该管理员绑定密钥已被使用，每次绑定需在面板生成新的密钥。'
            : outcome.status === 'wrong_channel'
              ? '该管理员绑定密钥仅限指定渠道使用，请向对应机器人发送或在面板重新生成。'
              : '该管理员绑定密钥无效或已撤销，请在面板重新生成。'
        await helpers.sendSystemReply(
          message,
          resolvedBindRef.refId,
          bindThreadId,
          `bind-err:${message.messageId}`,
          errorText,
          signal,
        )
        return { action: 'ignored', reason: `admin_bind_${outcome.status}`, threadId: bindThreadId }
      }
    }

    if (!ctx.privateOnly && message.scope === 'group' && !isGroupListened(config, message.chatId))
      return { action: 'ignored', reason: 'group_not_listened' }

    const resolvedRef = resolveThreadRef(ctx.driver, message)
    const threadId = `${ctx.driver.id}:${resolvedRef.refId}`
    if (
      !effectiveMentioned
      && message.scope === 'group'
      && !message.mentionedOthers
      && ctx.driver.facets.threading?.engagedThreadAutoTrigger
      && (message.platformThreadId || message.rootId)
    ) {
      let engaged = Boolean(
        (message.platformThreadId && ctx.participatedThreadIds.has(message.platformThreadId))
        || (message.rootId && ctx.participatedThreadIds.has(message.rootId)),
      )
      if (!engaged) {
        const existingThread = await db.thread.findByRef(ctx.driver.id, resolvedRef.refId)
        if (existingThread) {
          const [linkedTickets, triggers] = await Promise.all([
            db.ticketThread.listTicketIds(existingThread.id),
            db.trigger.listByThread(existingThread.id),
          ])
          engaged = linkedTickets.length > 0 || triggers.some(item => item.mentioned === 1 || item.human === 0)
        }
      }
      if (engaged)
        effectiveMentioned = true
    }
    const access: ChatInboundAccessDecision = ctx.privateOnly
      ? { allowed: true, denied: false, role: 'admin', permission: 'admin', canReadRepo: true, canPropose: true, canDispatch: true }
      : evaluateChatAccess(config, {
          channelId: ctx.driver.id,
          userId: message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          administrators: await chatAdministratorsFor(ctx.driver.id, message.senderId),
        })
    const actorLabel = access.account || message.senderName || message.senderId
    const seenAt = normalizeIsoTimestamp(message.createdAt)

    await recordChatKnownMember(ctx.driver.id, {
      senderId: message.senderId,
      senderName: message.senderName || message.senderId,
      scope: message.scope,
      chatId: message.chatId,
      ...(message.chatTitle ? { chatTitle: message.chatTitle } : {}),
      lastSeenAt: seenAt,
      ...(!access.allowed ? { lastDroppedReason: access.reason ?? 'user_not_allowed' } : {}),
    })

    if (!access.allowed) {
      const reason = access.reason ?? 'user_not_allowed'
      if (access.denied || effectiveMentioned)
        await recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, reason, effectiveMentioned, seenAt)
      if (effectiveMentioned)
        await helpers.sendRejectionReply(message, resolvedRef.refId, threadId, reason, signal)
      return { action: 'dropped', reason, threadId }
    }

    const answered = await tryResolveAnswerOrApproval(message, threadId, quotedAskRef, effectiveMentioned, ctx.privateOnly ? undefined : config, access.canDispatch)
    if (answered) {
      if (message.text.trim()) {
        const answeredAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(ctx.driver.id, message.chatId, {
          messageId: message.messageId,
          senderId: message.senderId,
          senderName: actorLabel,
          scope: message.scope,
          mentionedBot: effectiveMentioned,
          text: message.text,
          createdAt: answeredAt,
          ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
          ...(message.rootId ? { rootId: message.rootId } : {}),
          ...(message.parentId ? { parentId: message.parentId } : {}),
          ...(message.url ? { url: message.url } : {}),
        })
        await recordChatRoomMeta(ctx.driver.id, {
          chatId: message.chatId,
          scope: message.scope,
          ...(message.chatMode ? { chatMode: message.chatMode } : {}),
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          lastMessageAt: answeredAt,
          lastMessagePreview: message.text,
          lastSenderName: actorLabel,
        })
      }
      return answered
    }

    const resultAction = await tryResolveResultReply(message, resolvedRef, threadId, quotedIds, effectiveMentioned, access.canDispatch, signal)
    if (resultAction) {
      if (message.text.trim()) {
        const actedAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(ctx.driver.id, message.chatId, {
          messageId: message.messageId,
          senderId: message.senderId,
          senderName: actorLabel,
          scope: message.scope,
          mentionedBot: effectiveMentioned,
          text: message.text,
          createdAt: actedAt,
          ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
          ...(message.rootId ? { rootId: message.rootId } : {}),
          ...(message.parentId ? { parentId: message.parentId } : {}),
          ...(message.url ? { url: message.url } : {}),
        })
        await recordChatRoomMeta(ctx.driver.id, {
          chatId: message.chatId,
          scope: message.scope,
          ...(message.chatMode ? { chatMode: message.chatMode } : {}),
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          lastMessageAt: actedAt,
          lastMessagePreview: message.text,
          lastSenderName: actorLabel,
        })
      }
      return resultAction
    }

    if (effectiveMentioned) {
      const groupPolicy = message.scope === 'group' ? resolveGroupPolicy(config, message.chatId) : undefined
      const directAllowed = ctx.privateOnly
        ? true
        : message.scope === 'direct'
          ? config.directEnabled
          : groupPolicy!.directEnabled
      if (!directAllowed) {
        await recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, 'direct_disabled', effectiveMentioned, seenAt)
        return { action: 'ignored', reason: 'direct_disabled', threadId }
      }

      const debounceSec = config.inboundDebounceSeconds ?? ctx.deps.defaultInboundDebounceSeconds ?? 0
      const debounceMs = Math.round(Math.max(0, debounceSec) * 1000)

      const executeDirectMessage = async (effectiveMessage: ChatInboundMessage): Promise<ChatInboundOutcome> => {
        const landed = await landInboundAttachments(ctx, effectiveMessage, signal)
        const parts = [
          effectiveMessage.text.trim(),
          formatInboundAttachmentLines(landed),
        ].filter(Boolean)
        const fullText = parts.join('\n')
        if (!fullText)
          return { action: 'ignored', reason: 'empty_message', threadId }

        void helpers.addTypingReaction(effectiveMessage.messageId)

        const createdAt = normalizeIsoTimestamp(effectiveMessage.createdAt)
        const directTriggerId = chatTriggerId(threadId, 'msg', effectiveMessage.messageId)
        await recordChatArchiveMessage(ctx.driver.id, effectiveMessage.chatId, {
          messageId: effectiveMessage.messageId,
          senderId: effectiveMessage.senderId,
          senderName: actorLabel,
          scope: effectiveMessage.scope,
          mentionedBot: effectiveMentioned,
          triggerId: directTriggerId,
          text: effectiveMessage.text,
          createdAt,
          ...(effectiveMessage.replyToMessageId ? { replyToMessageId: effectiveMessage.replyToMessageId } : {}),
          ...(effectiveMessage.rootId ? { rootId: effectiveMessage.rootId } : {}),
          ...(effectiveMessage.parentId ? { parentId: effectiveMessage.parentId } : {}),
          ...(effectiveMessage.url ? { url: effectiveMessage.url } : {}),
          ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
          ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
        })
        await recordChatRoomMeta(ctx.driver.id, {
          chatId: effectiveMessage.chatId,
          scope: effectiveMessage.scope,
          ...(effectiveMessage.chatMode ? { chatMode: effectiveMessage.chatMode } : {}),
          ...(effectiveMessage.chatTitle ? { title: effectiveMessage.chatTitle } : {}),
          lastMessageAt: createdAt,
          lastMessagePreview: fullText,
          lastSenderName: actorLabel,
        })

        if (effectiveMessage.scope === 'group') {
          const { bufferKey } = passiveBufferKeyForMessage(effectiveMessage)
          ctx.clearKeywordTimer(bufferKey)
          ctx.directTriggerEpoch.set(bufferKey, (ctx.directTriggerEpoch.get(bufferKey) ?? 0) + 1)
          await ctx.serializeChatFlush(bufferKey, async () => {
            const pendingBuf = await readPassiveBuffer(ctx.driver.id, bufferKey)
            const directBufferedItem: BufferedChatMessage = {
              messageId: effectiveMessage.messageId,
              senderId: effectiveMessage.senderId,
              senderName: actorLabel,
              text: effectiveMessage.text,
              createdAt,
              ...(effectiveMessage.rootId ? { rootId: effectiveMessage.rootId } : {}),
              ...(effectiveMessage.replyToMessageId ? { replyToMessageId: effectiveMessage.replyToMessageId } : {}),
              ...(effectiveMessage.platformThreadId ? { platformThreadId: effectiveMessage.platformThreadId } : {}),
              ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
              ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
            }
            await advanceObserverWatermark(ctx.driver.id, bufferKey, [
              ...(pendingBuf?.messages ?? []),
              directBufferedItem,
            ])
            await clearPassiveBuffer(ctx.driver.id, bufferKey)
          })
        }

        const existingThread = await db.thread.findByRef(ctx.driver.id, resolvedRef.refId)
        const url = resolvedRef.url ?? `thread/${threadId}`
        const projectId = await resolveEffectiveProjectId(
          existingThread?.projectId,
          groupPolicy?.defaultProjectId,
        )
        const cleanExistingTitle = existingThread?.title ? sanitizeChatTitle(existingThread.title) : ''
        const mainAgentId = existingThread?.mainAgentId ?? await ctx.resolveMainAgentId()
        const thread = await recordThread({
          channel: ctx.driver.id,
          refId: resolvedRef.refId,
          kind: 'chat',
          title: cleanExistingTitle || resolvedRef.title,
          url,
          createdAt: existingThread?.createdAt ?? createdAt,
          updatedAt: createdAt,
          projectId,
          mainAgentId,
        })

        const triggerId = thread.id === threadId ? directTriggerId : chatTriggerId(thread.id, 'msg', effectiveMessage.messageId)

        if (effectiveMessage.scope === 'group') {
          for (const id of [effectiveMessage.platformThreadId, effectiveMessage.rootId ?? effectiveMessage.messageId]) {
            if (id)
              await ctx.participatedThreadIds.add(id)
          }
        }

        await db.trigger.ingest({
          id: triggerId,
          channelId: ctx.driver.id,
          threadId: thread.id,
          kind: existingThread ? 'comment' : 'open',
          actorName: actorLabel,
          human: 1,
          mentioned: Number(effectiveMentioned),
          text: fullText,
          url: thread.url ?? url,
          at: createdAt,
          ref: effectiveMessage.messageId,
        })

        const meta: ChatTriggerMeta = {
          messageId: effectiveMessage.messageId,
          rootId: effectiveMessage.rootId ?? (ctx.driver.facets.threading?.perMessageRoot && effectiveMessage.scope === 'group' ? effectiveMessage.messageId : undefined),
          parentId: effectiveMessage.parentId,
          replyToMessageId: effectiveMessage.replyToMessageId,
          ...(effectiveMessage.platformThreadId ? { platformThreadId: effectiveMessage.platformThreadId } : {}),
          chatId: effectiveMessage.chatId,
          scope: effectiveMessage.scope,
          ...(effectiveMessage.chatMode ? { chatMode: effectiveMessage.chatMode } : {}),
          senderId: effectiveMessage.senderId,
          senderRole: access.role,
        }
        await courier.record(ctx.driver.id, 'trigger_meta', triggerId, meta)
        await dispatchTriggerToInbox(
          ctx,
          thread,
          triggerId,
          fullText,
          createdAt,
          effectiveMentioned,
          false,
          effectiveMessage.chatId,
          effectiveMessage.scope === 'direct' ? '私聊消息，通过渠道准入' : '群聊 @ 提及，通过渠道准入',
        )

        return { action: 'triggered', triggerId, threadId: thread.id }
      }

      if (debounceMs <= 0)
        return executeDirectMessage(message)

      const topicScopeKey = message.scope === 'group'
        ? (message.platformThreadId ?? (message.chatMode === 'topic' ? (message.rootId ?? message.messageId) : message.rootId) ?? '')
        : ''
      const debounceKey = topicScopeKey
        ? `${message.chatId}:${topicScopeKey}:${message.senderId.toLowerCase()}`
        : `${message.chatId}:${message.senderId.toLowerCase()}`
      const mergeMessages = (items: ChatInboundMessage[]): ChatInboundMessage => {
        const latest = items.at(-1)!
        const first = items[0]!
        const mergedText = items.map(item => item.text.trim()).filter(Boolean).join('\n')
        const mergedAttachments = items.flatMap(item => item.attachments ?? [])
        return {
          ...latest,
          text: mergedText,
          ...(mergedAttachments.length > 0 ? { attachments: mergedAttachments } : {}),
          ...(first.rootId && !latest.rootId ? { rootId: first.rootId } : {}),
          ...(first.replyToMessageId && !latest.replyToMessageId ? { replyToMessageId: first.replyToMessageId } : {}),
          ...(first.platformThreadId && !latest.platformThreadId ? { platformThreadId: first.platformThreadId } : {}),
          ...(first.chatMode && !latest.chatMode ? { chatMode: first.chatMode } : {}),
        }
      }

      const existingBatch = ctx.inboundDebounceGroups.get(debounceKey)
      if (existingBatch) {
        existingBatch.messages.push(message)
        clearTimeout(existingBatch.timer)
        const elapsed = Date.now() - existingBatch.firstAtMs
        const remainingDelay = Math.max(0, Math.min(debounceMs, INBOUND_DEBOUNCE_MAX_WINDOW_MS - elapsed))
        existingBatch.timer = setTimeout(() => {
          ctx.inboundDebounceGroups.delete(debounceKey)
          void executeDirectMessage(mergeMessages(existingBatch.messages)).then(existingBatch.resolve, existingBatch.reject)
        }, remainingDelay)
        existingBatch.timer.unref?.()
        return { action: 'buffered', reason: 'inbound_debounce', threadId }
      }

      return new Promise<ChatInboundOutcome>((resolve, reject) => {
        const entry: PendingInboundDebounce = {
          messages: [message],
          firstAtMs: Date.now(),
          resolve,
          reject,
          timer: setTimeout(() => {
            ctx.inboundDebounceGroups.delete(debounceKey)
            void executeDirectMessage(mergeMessages(entry.messages)).then(resolve, reject)
          }, debounceMs),
        }
        entry.timer.unref?.()
        ctx.inboundDebounceGroups.set(debounceKey, entry)
      })
    }

    if (message.scope !== 'group') {
      if (message.text.trim()) {
        const directAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(ctx.driver.id, message.chatId, {
          messageId: message.messageId,
          senderId: message.senderId,
          senderName: actorLabel,
          scope: message.scope,
          text: message.text,
          createdAt: directAt,
          ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
          ...(message.rootId ? { rootId: message.rootId } : {}),
          ...(message.parentId ? { parentId: message.parentId } : {}),
          ...(message.url ? { url: message.url } : {}),
        })
        await recordChatRoomMeta(ctx.driver.id, {
          chatId: message.chatId,
          scope: message.scope,
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          lastMessageAt: directAt,
          lastMessagePreview: message.text,
          lastSenderName: actorLabel,
        })
      }
      return { action: 'ignored', reason: 'direct_not_mentioned' }
    }

    const policy = resolveGroupPolicy(config, message.chatId)
    if (!passiveSupported || !policy.passiveGroupEnabled) {
      const landed = await landInboundAttachments(ctx, message, signal)
      if (message.text.trim() || landed.imagePaths.length > 0 || landed.files.length > 0) {
        const groupAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(ctx.driver.id, message.chatId, {
          messageId: message.messageId,
          senderId: message.senderId,
          senderName: actorLabel,
          scope: 'group',
          text: message.text,
          createdAt: groupAt,
          ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
          ...(message.rootId ? { rootId: message.rootId } : {}),
          ...(message.parentId ? { parentId: message.parentId } : {}),
          ...(message.url ? { url: message.url } : {}),
          ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
          ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
        })
        await recordChatRoomMeta(ctx.driver.id, {
          chatId: message.chatId,
          scope: 'group',
          ...(message.chatMode ? { chatMode: message.chatMode } : {}),
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          lastMessageAt: groupAt,
          lastMessagePreview: message.text.trim()
            ? message.text
            : formatAttachmentPreview(landed.files, landed.imagePaths.length) || formatInboundAttachmentLines(landed),
          lastSenderName: actorLabel,
        })
      }
      return { action: 'ignored', reason: 'passive_disabled' }
    }

    const landed = await landInboundAttachments(ctx, message, signal)
    const passiveText = [message.text.trim(), formatInboundAttachmentLines(landed)].filter(Boolean).join('\n')
    if (!passiveText && landed.imagePaths.length === 0 && landed.files.length === 0)
      return { action: 'ignored', reason: 'empty_message' }

    const createdAt = normalizeIsoTimestamp(message.createdAt)
    await recordChatArchiveMessage(ctx.driver.id, message.chatId, {
      messageId: message.messageId,
      senderId: message.senderId,
      senderName: actorLabel,
      scope: 'group',
      text: message.text,
      createdAt,
      ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
      ...(message.rootId ? { rootId: message.rootId } : {}),
      ...(message.parentId ? { parentId: message.parentId } : {}),
      ...(message.url ? { url: message.url } : {}),
      ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
      ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
    })
    await recordChatRoomMeta(ctx.driver.id, {
      chatId: message.chatId,
      scope: 'group',
      ...(message.chatMode ? { chatMode: message.chatMode } : {}),
      ...(message.chatTitle ? { title: message.chatTitle } : {}),
      lastMessageAt: createdAt,
      lastMessagePreview: message.text.trim()
        ? message.text
        : formatAttachmentPreview(landed.files, landed.imagePaths.length) || formatInboundAttachmentLines(landed),
      lastSenderName: actorLabel,
    })

    const { bufferKey, topicKey } = passiveBufferKeyForMessage(message)
    const defaultGroupThreadId = `${ctx.driver.id}:${formatGroupRef(ctx.driver, message.chatId, topicKey ?? message.rootId)}`
    const matchedKeywords = matchTriggerKeywords(passiveText, policy.observer.criteria.triggerKeywords)
    const bufferedStep = await ctx.serializeChatFlush(bufferKey, async () => {
      const current = await readPassiveBuffer(ctx.driver.id, bufferKey)
      const appended = appendBufferedMessage(
        current
          ? {
              ...current,
              chatId: message.chatId,
              ...(bufferKey !== message.chatId ? { bufferKey } : {}),
              ...(topicKey && !current.topicKey ? { topicKey } : {}),
              ...(message.platformThreadId && !current.platformThreadId ? { platformThreadId: message.platformThreadId } : {}),
            }
          : {
              chatId: message.chatId,
              ...(bufferKey !== message.chatId ? { bufferKey } : {}),
              ...(topicKey ? { topicKey } : {}),
              ...(message.platformThreadId ? { platformThreadId: message.platformThreadId } : {}),
              firstAtMs: 0,
              lastAtMs: 0,
              anchorMessageId: message.messageId,
              messages: [],
            },
        {
          messageId: message.messageId,
          senderId: message.senderId,
          senderName: actorLabel,
          text: message.text,
          createdAt,
          rootId: message.rootId ?? topicKey,
          replyToMessageId: message.replyToMessageId,
          ...(message.platformThreadId ? { platformThreadId: message.platformThreadId } : {}),
          ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
          ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
        },
        { chatTitle: message.chatTitle },
      )
      const mergedKeywords = matchedKeywords.length > 0
        ? [...new Set([...(appended.matchedKeywords ?? []), ...matchedKeywords])]
        : appended.matchedKeywords
      const next: PassiveGroupBufferState = {
        ...appended,
        ...(matchedKeywords.length > 0 && appended.keywordMatchedAtMs === undefined ? { keywordMatchedAtMs: appended.lastAtMs } : {}),
        ...(mergedKeywords?.length ? { matchedKeywords: mergedKeywords } : {}),
      }
      await writePassiveBuffer(ctx.driver.id, bufferKey, next)
      const effectiveNowMs = next.lastAtMs
      const readiness = evaluateBufferReadiness(next, policy, effectiveNowMs)
      return { next, effectiveNowMs, readiness }
    })

    if (!bufferedStep.readiness.ready) {
      if (bufferedStep.readiness.reason === 'keyword_coalesce' && policy.observer.enabled && ctx.deps.evaluateObserver) {
        const coalesceMs = (policy.observer.keywordCoalesceSeconds ?? DEFAULT_KEYWORD_COALESCE_SECONDS) * 1000
        const firstHitMs = bufferedStep.next.keywordMatchedAtMs ?? Date.now()
        const maxRemainingMs = Math.max(0, Math.max(coalesceMs, 8_000) - (Date.now() - firstHitMs))
        helpers.observerRunner.scheduleKeywordFlush(bufferKey, Math.min(coalesceMs, maxRemainingMs))
      }
      return { action: 'buffered', ...(bufferedStep.readiness.reason === 'keyword_coalesce' ? { reason: 'keyword_coalesce' } : {}), threadId: defaultGroupThreadId }
    }
    ctx.clearKeywordTimer(bufferKey)

    const useObserver = policy.observer.enabled && Boolean(ctx.deps.evaluateObserver)
    if (useObserver) {
      if (ctx.inFlightObserver.has(bufferKey))
        return { action: 'buffered', threadId: defaultGroupThreadId }

      const result = await helpers.observerRunner.runSingleFlightObserver(bufferKey, bufferedStep.effectiveNowMs, signal)
      const latestTrigger = result.triggered.at(-1)
      if (latestTrigger)
        return { action: 'triggered', triggerId: latestTrigger.triggerId, threadId: latestTrigger.threadId }
      if (result.lastSuppressionReason === 'hourly_budget_exceeded' || result.lastSuppressionReason === 'observer_error')
        return { action: 'buffered', reason: result.lastSuppressionReason, threadId: defaultGroupThreadId }
      return {
        action: 'ignored',
        reason: result.lastSuppressionReason ?? 'observer_ignored',
        threadId: defaultGroupThreadId,
      }
    }

    const flushed = await ctx.serializeChatFlush(bufferKey, async () => {
      const freshState = await readPassiveBuffer(ctx.driver.id, bufferKey)
      if (!freshState)
        return null
      const effectiveNowMs = freshState.lastAtMs
      if (!evaluateBufferReadiness(freshState, policy, effectiveNowMs).ready)
        return null
      const snapshot: PassiveGroupBufferState = { ...freshState, messages: [...freshState.messages] }
      const consumedIds = new Set(snapshot.messages.map(item => item.messageId))
      return helpers.observerRunner.flushRawBufferState(snapshot, policy, consumedIds)
    })
    if (flushed)
      return { action: 'triggered', triggerId: flushed.triggerId, threadId: flushed.threadId }

    return { action: 'buffered', threadId: defaultGroupThreadId }
  }

  return {
    handleInbound,
    handleInteraction,
  }
}
