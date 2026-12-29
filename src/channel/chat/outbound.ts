import type { DeliveryResult, InboxRow } from '@/channel/_shared/types'
import type {
  ChatDeliveryReceipt,
  ChatRuntimeContext,
  ChatTriggerMeta,
  StoredAskMessageRef,
} from '@/channel/chat/state'
import type { ChatInboundMessage, ChatOutboundRequest, ChatOutboundResult, ChatRepoAddPrompt, ChatResultCardData } from '@/channel/chat/types'
import type { ChatApprovalAdminNotice, ChatApprovalSummary, ChatScope } from '@/types/chat'
import { questionReplyHint } from '@/channel/_shared/answers'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import {
  attachApprovalAdminNotices,
  attachApprovalRemoteMessage,
  collectReachableAdminIds,
  lookupTicketApproval,
} from '@/channel/chat/approval'
import { recordChatArchiveMessage, recordChatRoomMeta } from '@/channel/chat/archive'
import { evaluateChatAccess, extractChatScopeAndId } from '@/channel/chat/config'
import { chatPlatformOf } from '@/channel/chat/registry'
import {
  buildResultCardData,
  formatPlainRepoAddPrompt,
  formatPlainResultCard,
  parseRepoActionPayload,
} from '@/channel/chat/result-card'
import {
  ASK_MSG_PREFIX,
  FIFO_LIMIT,
  formatDirectRef,
  parseRootId,
  REJECTION_REPLY_COOLDOWN_MS,
  serializeByKey,
} from '@/channel/chat/state'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { chatAdministratorsFor } from '@/service/admission'
import { courier } from '@/service/courier'
import { deliverable } from '@/service/deliverable'
import { processing } from '@/service/processing'
import { setting } from '@/service/setting'
import { extractImagePathsFromText } from '@/service/ticket-media'

export function createChatOutbound(
  ctx: ChatRuntimeContext,
  clearTypingReaction: (messageId: string | undefined) => Promise<void>,
) {
  const inboxPublishLocks = new Map<string, Promise<unknown>>()

  function resolveReplyHint(scope: ChatScope): string {
    const quoteFacet = ctx.driver.facets.quote
    if (!quoteFacet)
      return '请直接'
    const scopedHint = scope === 'direct' ? quoteFacet.replyHint?.direct : quoteFacet.replyHint?.group
    return scopedHint ?? '请引用这条消息'
  }

  async function sendSystemReply(
    message: ChatInboundMessage,
    refId: string,
    threadId: string,
    inboxId: string,
    text: string,
    signal?: AbortSignal,
  ): Promise<void> {
    const request: ChatOutboundRequest = {
      inboxId,
      kind: 'notice',
      scope: message.scope,
      chatId: message.chatId,
      threadId,
      refId,
      triggerId: '',
      text,
      rawMessage: text,
      replyToMessageId: message.messageId,
      ...(message.rootId ? { rootId: message.rootId } : {}),
    }

    try {
      let sent: ChatOutboundResult | undefined
      const handle = ctx.getActiveHandle()
      if (handle?.send) {
        sent = await handle.send(request, signal)
      }
      else {
        const credentials = await ctx.deps.loadCredentials()
        if (credentials)
          sent = await ctx.driver.send(request, credentials, signal)
      }
      if (sent?.remoteId)
        await ctx.ownMessageIds.add(sent.remoteId)
      if (message.scope === 'group') {
        for (const id of [sent?.platformThreadId, sent?.rootId, message.platformThreadId, message.rootId]) {
          if (id)
            await ctx.participatedThreadIds.add(id)
        }
      }
    }
    catch {}
  }

  async function sendRejectionReply(
    message: ChatInboundMessage,
    refId: string,
    threadId: string,
    reason: 'user_denied' | 'user_not_allowed',
    signal?: AbortSignal,
  ): Promise<void> {
    const key = `${message.chatId}:${message.senderId.toLowerCase()}`
    const nowMs = Date.now()
    const prevMs = ctx.lastRejectionReplyMs.get(key)
    if (prevMs !== undefined && nowMs - prevMs < REJECTION_REPLY_COOLDOWN_MS)
      return
    ctx.lastRejectionReplyMs.set(key, nowMs)
    if (ctx.lastRejectionReplyMs.size > FIFO_LIMIT) {
      const oldest = ctx.lastRejectionReplyMs.keys().next().value
      if (oldest !== undefined)
        ctx.lastRejectionReplyMs.delete(oldest)
    }

    const text = reason === 'user_denied'
      ? '当前账号无权触发此机器人（已被加入黑名单）。'
      : `当前账号不在允许名单中，无法触发此机器人（标识：${message.senderId}）。请联系管理员在面板生成一次性绑定密钥发给我，或在渠道设置中添加白名单。`

    await sendSystemReply(message, refId, threadId, `drop:${message.messageId}`, text, signal)
  }

  async function deliverTargetNotice(row: InboxRow, signal?: AbortSignal): Promise<DeliveryResult> {
    let posting = false
    try {
      if (!(await ctx.isEnabled()))
        return { ok: false, reason: 'channel_disabled' }
      const credentials = await ctx.deps.loadCredentials()
      if (!credentials)
        return { ok: false, reason: 'not_logged_in' }
      const receiptKey = `target-notice:${row.targetType}:${row.targetId}`
      const receipt = await courier.state<ChatDeliveryReceipt>(ctx.driver.id, receiptKey, `receipt:${row.id}`)
      if (receipt) {
        if (receipt.gone)
          return { ok: false, reason: 'gone' }
        await db.inbox.resetDelivery(row.id, now())
        await db.inbox.markDone(row.id, now())
        return { ok: true, remoteId: receipt.remoteId }
      }
      if (row.nextRetryAt && row.nextRetryAt > now())
        return { ok: false, reason: 'retry_pending' }
      if ((row.deliveryState === 'failed' && row.nextRetryAt === null) || row.deliveryState === 'sending' || row.deliveryError === 'publishing') {
        await courier.stall(row, 'transport_unknown')
        return { ok: false, reason: 'transport_unknown' }
      }
      const current = await db.inbox.findById(row.id)
      if (!current || current.status !== 'pending' || current.type !== row.type || current.kind !== row.kind)
        return { ok: false, reason: 'delivery_superseded' }
      const targetType = current.targetType === 'bot' ? 'bot' : 'group'
      const thread = current.threadId ? await db.thread.findById(current.threadId) : undefined
      const refId = thread?.refId ?? ''
      const scope: ChatScope = targetType === 'bot' ? 'direct' : 'group'
      let rootId = scope === 'group' && refId ? parseRootId(ctx.driver, refId) : undefined
      let replyToMessageId: string | undefined
      let platformThreadId: string | undefined
      if (thread && current.replyPurpose === 'result') {
        const latestTriggers = await db.trigger.listByThread(thread.id, 10)
        const latestHuman = latestTriggers.find(item => item.human === 1) ?? latestTriggers[0]
        if (latestHuman) {
          const meta = await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', latestHuman.id)
          replyToMessageId = meta?.messageId ?? (latestHuman.ref && latestHuman.ref !== 'passive_batch' ? latestHuman.ref : undefined)
          rootId = meta?.rootId ?? rootId
          platformThreadId = meta?.platformThreadId
        }
      }
      const resultCard = current.replyPurpose === 'result' && current.ticketId
        ? await buildResultCardData(current.ticketId)
        : null
      const visualPackage = !resultCard
        ? await deliverable.loadVisualPackage(current.id).catch(() => null)
        : null
      const request: ChatOutboundRequest = {
        inboxId: current.id,
        kind: resultCard ? 'result' : 'notice',
        scope,
        chatId: String(current.targetId),
        threadId: current.threadId ?? '',
        refId,
        triggerId: '',
        text: resultCard ? formatPlainResultCard(resultCard, { channelPlatform: chatPlatformOf(ctx.driver.id) ?? undefined }) : current.message,
        rawMessage: current.message,
        ...(replyToMessageId ? { replyToMessageId } : {}),
        ...(rootId ? { rootId } : {}),
        ...(platformThreadId ? { platformThreadId } : {}),
        ...(resultCard ? { resultCard } : {}),
        ...(visualPackage ? { visualPackage } : {}),
        target: { type: targetType, id: String(current.targetId) },
      }
      await db.inbox.markSending(current.id)
      posting = true
      const handle = ctx.getActiveHandle()
      const sent = handle?.send
        ? await handle.send(request, signal)
        : await ctx.driver.send(request, credentials, signal)
      if (sent.remoteId)
        await ctx.ownMessageIds.add(sent.remoteId)
      if (scope === 'group') {
        for (const id of [sent.platformThreadId, sent.rootId, platformThreadId, rootId, sent.remoteId]) {
          if (id)
            await ctx.participatedThreadIds.add(id)
        }
      }
      if (sent.remoteId && current.replyPurpose === 'result')
        await db.inbox.setExternalMessageId(current.id, sent.remoteId)
      await courier.record(ctx.driver.id, receiptKey, `receipt:${current.id}`, { remoteId: sent.remoteId, url: sent.url, at: now() } satisfies ChatDeliveryReceipt)
      await db.inbox.resetDelivery(current.id, now())
      await db.inbox.markDone(current.id, now())
      return { ok: true, remoteId: sent.remoteId }
    }
    catch (error) {
      const isGone = (error instanceof ChannelError && error.code === 'gone') || Boolean(ctx.driver.isGoneError?.(error))
      if (isGone) {
        await courier.stall(row, 'gone')
        if (signal?.aborted)
          throw error
        return { ok: false, reason: 'gone' }
      }
      const code = courier.failureCode(error)
      const reason = courier.failure(error, true)
      if (posting && !['rate_limited', 'forbidden', 'not_found', 'not_logged_in', 'remote_rejected'].includes(code)) {
        await courier.stall(row, reason)
      }
      else if (!['human_paused', 'channel_disabled', 'not_logged_in', 'retry_pending'].includes(code)) {
        const current = (await db.inbox.findById(row.id)) as InboxRow
        const settings = await setting.load()
        const attempts = current.deliveryAttempts + (posting ? 0 : 1)
        if (attempts >= settings.deliveryMaxAttempts) {
          await courier.stall(current, reason)
        }
        else {
          const seconds = courier.retryDelay(error, attempts, settings.deliveryRetryCeilingSeconds)
          const nextRetryAt = new Date(Date.now() + seconds * 1000).toISOString()
          if (posting)
            await db.inbox.recordAttemptFailure(current.id, reason, nextRetryAt)
          else
            await db.inbox.recordDeliveryFailure(current.id, reason, nextRetryAt)
        }
      }
      if (signal?.aborted)
        throw error
      return { ok: false, reason: posting && code === 'interrupted' ? 'transport_unknown' : reason }
    }
  }

  async function publish(inboxId: string, signal?: AbortSignal): Promise<DeliveryResult> {
    if (await processing.isPaused())
      return { ok: false, reason: 'processing_paused' }
    const deliver = async (): Promise<DeliveryResult> => {
      let row = await db.inbox.findById(inboxId)
      if (!row)
        return { ok: false, reason: 'unknown_delivery' }
      if (row.status === 'done')
        return { ok: true }
      if (row.status === 'cancelled')
        return { ok: false, reason: 'delivery_superseded' }
      if (row.type === 'user' && row.kind === 'notice' && (row.replyPurpose === 'notice' || row.replyPurpose === 'result') && !row.triggerId
        && row.channelId === ctx.driver.id && (row.targetType === 'bot' || row.targetType === 'group') && row.targetId) {
        return deliverTargetNotice(row, signal)
      }

      let posting = false
      try {
        if (row.type !== 'user' || !['notice', 'ask'].includes(row.kind) || !row.triggerId)
          throw new ChannelError('invalid_delivery')

        const trigger = await db.trigger.findById(row.triggerId)
        const thread = trigger ? await db.thread.findById(trigger.threadId) : undefined
        if (!trigger || !thread || thread.channelId !== ctx.driver.id || thread.kind !== 'chat' || (row.threadId && row.threadId !== thread.id))
          throw new ChannelError('no_reply_address')

        if (!(await ctx.isEnabled()))
          return { ok: false, reason: 'channel_disabled' }
        const credentials = await ctx.deps.loadCredentials()
        if (!credentials)
          return { ok: false, reason: 'not_logged_in' }

        if (row.ticketId) {
          const ticket = await db.ticket.findById(row.ticketId)
          if (row.kind === 'ask' && ticket && ['done', 'cancelled'].includes(ticket.status))
            throw new ChannelError('delivery_superseded')
          if (!ticket)
            throw new ChannelError('scope_denied')
          if (ticket.paused)
            throw new ChannelError('human_paused')
          if (!(await db.ticketThread.listTicketIds(thread.id)).includes(ticket.id))
            throw new ChannelError('unsubscribed_thread')
        }

        const receipt = await courier.state<ChatDeliveryReceipt>(ctx.driver.id, thread.refId, `receipt:${row.id}`)
        if (receipt) {
          if (receipt.gone)
            return { ok: false, reason: 'gone' }
          if (row.deliveryState !== 'sent')
            await db.inbox.resetDelivery(row.id, now())
          if (row.kind === 'notice')
            await db.inbox.markDone(row.id, now())
          return { ok: true, remoteId: receipt.remoteId }
        }

        if (row.nextRetryAt && row.nextRetryAt > now())
          return { ok: false, reason: 'retry_pending' }

        for (const previous of await db.inbox.listOutgoing()) {
          if (previous.id === row.id || previous.seq >= row.seq || previous.ticketId !== row.ticketId || previous.status !== 'pending' || (previous.deliveryState !== 'sending' && previous.deliveryError !== 'publishing'))
            continue
          const priorThread = previous.threadId ?? (previous.triggerId ? (await db.trigger.findById(previous.triggerId))?.threadId : undefined)
          if (priorThread === thread.id && !(await courier.state<ChatDeliveryReceipt>(ctx.driver.id, thread.refId, `receipt:${previous.id}`))) {
            await courier.blocked(row, 'earlier_delivery_pending')
            return { ok: false, reason: 'earlier_delivery_pending' }
          }
        }

        if ((row.deliveryState === 'failed' && row.nextRetryAt === null) || row.deliveryState === 'sending' || row.deliveryError === 'publishing') {
          await courier.stall(row, 'transport_unknown')
          return { ok: false, reason: 'transport_unknown' }
        }

        const current = await db.inbox.findById(row.id)
        if (!current || current.status !== 'pending' || current.type !== row.type || current.kind !== row.kind)
          return { ok: false, reason: 'delivery_superseded' }

        const approval = current.kind === 'ask' ? await lookupTicketApproval(current.id, ctx.driver.id) : undefined
        if (approval && approval.status !== 'pending')
          return { ok: true }

        const meta = await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', trigger.id)
        const { scope, chatId } = meta ? { scope: meta.scope, chatId: meta.chatId } : extractChatScopeAndId(ctx.driver.id, thread.refId)
        const replyToMessageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
        const rootId = meta?.rootId ?? (scope === 'group' ? parseRootId(ctx.driver, thread.refId) : undefined)

        const config = ctx.privateOnly ? undefined : await ctx.deps.loadConfig().catch(() => undefined)
        const isMemberDirectApproval = Boolean(
          approval
          && scope === 'direct'
          && approval.requesterId
          && config
          && evaluateChatAccess(config, {
            channelId: ctx.driver.id,
            userId: approval.requesterId,
            scope: 'direct',
            chatId,
            administrators: await chatAdministratorsFor(ctx.driver.id, approval.requesterId),
          }).role !== 'admin',
        )

        const isResultCard = current.replyPurpose === 'result' && Boolean(current.ticketId)
        const resultCard = isResultCard ? await buildResultCardData(current.ticketId!) : null
        const repoAddPayload = current.kind === 'ask' && current.actionKind === 'repo_add'
          ? parseRepoActionPayload(current.actionPayload)
          : null
        const repoAction: ChatRepoAddPrompt | undefined = repoAddPayload
          ? { askId: current.id, question: current.message, payload: repoAddPayload }
          : undefined

        let outboundKind: ChatOutboundRequest['kind'] = 'notice'
        let text = current.message
        const reply = resolveReplyHint(scope)
        if (resultCard) {
          outboundKind = 'result'
          text = formatPlainResultCard(resultCard, { channelPlatform: chatPlatformOf(ctx.driver.id) ?? undefined })
        }
        else if (repoAction) {
          outboundKind = 'repo_add'
          text = formatPlainRepoAddPrompt(repoAction, reply)
        }
        else if (approval) {
          const requesterLine = approval.requesterName ? `发起人：${approval.requesterName}${scope === 'direct' ? '（私聊）' : ''}\n` : ''
          const titleLine = approval.title ? `【建单确认】${approval.title}` : '【建单确认】检测到可跟进事项'
          const bodyLine = approval.summary || current.message
          const approvalCardText = `${titleLine}\n${requesterLine}${bodyLine}\n\n${reply}回复「同意」确认建单，或回复「忽略」取消。`
          if (isMemberDirectApproval) {
            outboundKind = 'notice'
            text = `已收到你的提案「${approval.title || '待确认事项'}」，已整理并发送给管理员审批，批复后会第一时间通知你。`
          }
          else {
            outboundKind = 'approval'
            text = approvalCardText
          }
        }
        else if (current.kind === 'ask') {
          outboundKind = 'ask'
          text = `${current.message}\n\n${reply}回答即可。`
        }
        if (current.kind === 'ask' && !isMemberDirectApproval && (await db.inbox.listPendingAsk()).some(ask => ask.threadId === thread.id && ask.id !== current.id))
          text += questionReplyHint

        const replyMeta = await courier.state<{
          mentionUserIds?: string[]
          cardMode?: 'auto' | 'text' | 'card'
        }>(ctx.driver.id, 'reply_meta', current.id)

        const visualPackage = (outboundKind === 'notice' || outboundKind === 'approval' || outboundKind === 'ask')
          ? await deliverable.loadVisualPackage(current.id).catch(() => null)
          : null

        const inputImages: Array<{ name: string, path: string, caption?: string | null }> = []
        if (outboundKind === 'approval' || outboundKind === 'ask') {
          const seenPaths = new Set<string>()
          for (const imgPath of extractImagePathsFromText(trigger.text)) {
            if (seenPaths.has(imgPath))
              continue
            seenPaths.add(imgPath)
            const name = imgPath.split(/[/\\]/).pop() || 'image.png'
            inputImages.push({ name, path: imgPath })
          }
          if (current.ticketId) {
            for (const row of await db.ticketMedia.listByTicket(current.ticketId, 'input').catch(() => [])) {
              if (row.kind !== 'image' || seenPaths.has(row.path))
                continue
              seenPaths.add(row.path)
              inputImages.push({ name: row.name, path: row.path, caption: row.caption })
            }
          }
        }

        const request: ChatOutboundRequest = {
          inboxId: current.id,
          kind: outboundKind,
          scope,
          chatId,
          threadId: thread.id,
          refId: thread.refId,
          triggerId: trigger.id,
          text,
          rawMessage: isMemberDirectApproval ? text : current.message,
          ...(replyToMessageId ? { replyToMessageId } : {}),
          ...(rootId ? { rootId } : {}),
          ...(meta?.platformThreadId ? { platformThreadId: meta.platformThreadId } : {}),
          ...(approval && !isMemberDirectApproval ? { approval } : {}),
          ...(resultCard ? { resultCard } : {}),
          ...(visualPackage && !isMemberDirectApproval ? { visualPackage } : {}),
          ...(inputImages.length > 0 && !isMemberDirectApproval ? { inputImages } : {}),
          ...(repoAction ? { repoAction } : {}),
          ...(ctx.driver.facets.mention?.supportsOutboundMention && replyMeta?.mentionUserIds?.length ? { mentionUserIds: replyMeta.mentionUserIds } : {}),
          ...(replyMeta?.cardMode ? { cardMode: replyMeta.cardMode } : {}),
        }

        await db.inbox.markSending(current.id)
        posting = true

        const handle = ctx.getActiveHandle()
        const sent = handle?.send
          ? await handle.send(request, signal)
          : await ctx.driver.send(request, credentials, signal)

        if (sent.remoteId && (isResultCard || repoAction || (current.kind === 'ask' && !isMemberDirectApproval)))
          await db.inbox.setExternalMessageId(current.id, sent.remoteId)

        if (scope === 'group') {
          for (const id of [sent.platformThreadId, sent.rootId, meta?.platformThreadId, rootId]) {
            if (id)
              await ctx.participatedThreadIds.add(id)
          }
        }

        void clearTypingReaction(replyToMessageId)

        if (isMemberDirectApproval && approval && config) {
          const globalAdmins = await chatAdministratorsFor(ctx.driver.id)
          const adminIds = collectReachableAdminIds(ctx.driver.id, config, globalAdmins)
          const requesterLine = approval.requesterName ? `发起人：${approval.requesterName}（私聊）\n` : ''
          const titleLine = approval.title ? `【建单确认】${approval.title}` : '【建单确认】检测到可跟进事项'
          const bodyLine = approval.summary || current.message
          const adminReply = resolveReplyHint('direct')
          const adminText = `${titleLine}\n${requesterLine}${bodyLine}\n\n${adminReply}回复「同意」确认建单，或回复「忽略」取消。`
          const adminNotices: ChatApprovalAdminNotice[] = []
          for (const adminId of adminIds) {
            if (adminId.toLowerCase() === chatId.toLowerCase())
              continue
            const adminRefId = formatDirectRef(ctx.driver, adminId)
            const adminThreadId = `${ctx.driver.id}:${adminRefId}`
            const adminRequest: ChatOutboundRequest = {
              inboxId: `${current.id}:admin:${adminId}`,
              kind: 'approval',
              scope: 'direct',
              chatId: adminId,
              threadId: adminThreadId,
              refId: adminRefId,
              triggerId: trigger.id,
              text: adminText,
              rawMessage: current.message,
              approval,
              ...(visualPackage ? { visualPackage } : {}),
              ...(inputImages.length > 0 ? { inputImages } : {}),
            }
            try {
              const adminSent = handle?.send
                ? await handle.send(adminRequest, signal)
                : await ctx.driver.send(adminRequest, credentials, signal)
              const adminRemoteIds = [adminSent.remoteId, ...adminSent.remoteIdAliases ?? []].filter(Boolean)
              for (const rid of adminRemoteIds)
                await ctx.ownMessageIds.add(rid)
              if (adminSent.remoteId) {
                adminNotices.push({ userId: adminId, remoteMessageId: adminSent.remoteId })
                const adminAskRef: StoredAskMessageRef = {
                  askId: current.id,
                  kind: 'approval',
                  threadId: adminThreadId,
                  triggerId: trigger.id,
                  createdAt: now(),
                }
                for (const rid of adminRemoteIds)
                  await db.sourceState.set(ctx.driver.id, `${ASK_MSG_PREFIX}${rid}`, JSON.stringify(adminAskRef), now())
              }
            }
            catch {}
          }
          if (adminNotices.length > 0)
            await attachApprovalAdminNotices(ctx.driver.id, current.id, adminNotices)
        }

        const remoteIds = [sent.remoteId, ...sent.remoteIdAliases ?? []].filter(Boolean)
        for (const id of remoteIds)
          await ctx.ownMessageIds.add(id)

        const sentAt = now()
        const statusState = ctx.getStatusState()
        const botName = statusState.botName || ctx.driver.name
        await recordChatArchiveMessage(ctx.driver.id, chatId, {
          messageId: sent.remoteId || `bot:${current.id}`,
          senderId: statusState.botId || ctx.driver.id,
          senderName: botName,
          isBot: true,
          scope,
          kind: outboundKind === 'result' ? 'notice' : outboundKind === 'repo_add' ? 'ask' : outboundKind,
          triggerId: trigger.id,
          text: current.message,
          createdAt: sentAt,
          ...(replyToMessageId ? { replyToMessageId } : {}),
          ...(rootId ? { rootId } : {}),
          ...(sent.sentImagePaths?.length ? { imagePaths: sent.sentImagePaths } : {}),
          ...(sent.url ?? thread.url ? { url: sent.url ?? thread.url ?? undefined } : {}),
        })
        await recordChatRoomMeta(ctx.driver.id, {
          chatId,
          scope,
          ...(thread.title ? { title: thread.title } : {}),
          lastMessageAt: sentAt,
          lastMessagePreview: current.message,
          lastSenderName: botName,
        })

        if (current.kind === 'ask' && sent.remoteId && !isMemberDirectApproval) {
          const askRef: StoredAskMessageRef = {
            askId: current.id,
            kind: outboundKind === 'approval' ? 'approval' : 'ask',
            threadId: thread.id,
            triggerId: trigger.id,
            createdAt: now(),
          }
          for (const id of remoteIds)
            await db.sourceState.set(ctx.driver.id, `${ASK_MSG_PREFIX}${id}`, JSON.stringify(askRef), now())
          if (approval)
            await attachApprovalRemoteMessage(ctx.driver.id, current.id, sent.remoteId)
        }

        const savedReceipt: ChatDeliveryReceipt = {
          remoteId: sent.remoteId,
          url: sent.url ?? thread.url,
          at: now(),
        }
        await courier.record(ctx.driver.id, thread.refId, `receipt:${current.id}`, savedReceipt)
        await db.inbox.resetDelivery(current.id, sentAt)
        if (current.kind === 'notice')
          await db.inbox.markDone(current.id, now())

        return { ok: true, remoteId: sent.remoteId }
      }
      catch (error) {
        const isGone = (error instanceof ChannelError && error.code === 'gone') || Boolean(ctx.driver.isGoneError?.(error))
        if (isGone) {
          const trigger = row.triggerId ? await db.trigger.findById(row.triggerId) : undefined
          const thread = trigger ? await db.thread.findById(trigger.threadId) : undefined
          const approval = row.kind === 'ask' ? await lookupTicketApproval(row.id, ctx.driver.id) : undefined
          if (approval && thread) {
            await courier.record(ctx.driver.id, thread.refId, `receipt:${row.id}`, { remoteId: '', gone: true, at: now() } satisfies ChatDeliveryReceipt)
            await db.inbox.markStalled(row.id, 'gone')
          }
          else {
            await courier.stall(row, 'gone')
          }
          if (signal?.aborted)
            throw error
          return { ok: false, reason: 'gone' }
        }

        const code = courier.failureCode(error)
        const reason = courier.failure(error, true)
        if (posting && !['rate_limited', 'forbidden', 'not_found', 'not_logged_in', 'remote_rejected'].includes(code)) {
          await courier.stall(row, reason)
        }
        else if (!['human_paused', 'channel_disabled', 'not_logged_in', 'retry_pending'].includes(code)) {
          row = (await db.inbox.findById(row.id)) as InboxRow
          const settings = await setting.load()
          const attempts = row.deliveryAttempts + (posting ? 0 : 1)
          if (attempts >= settings.deliveryMaxAttempts) {
            await courier.stall(row, reason)
          }
          else {
            const seconds = courier.retryDelay(error, attempts, settings.deliveryRetryCeilingSeconds)
            const nextRetryAt = new Date(Date.now() + seconds * 1000).toISOString()
            if (posting)
              await db.inbox.recordAttemptFailure(row.id, reason, nextRetryAt)
            else
              await db.inbox.recordDeliveryFailure(row.id, reason, nextRetryAt)
          }
        }
        if (signal?.aborted)
          throw error
        return { ok: false, reason: posting && code === 'interrupted' ? 'transport_unknown' : reason }
      }
    }

    return serializeByKey(inboxPublishLocks, inboxId, () => singlet.immediate(`${ctx.driver.id}:exclusive:publish:${inboxId}`, async () => {
      const row = await db.inbox.findById(inboxId)
      const trigger = row?.triggerId ? await db.trigger.findById(row.triggerId) : undefined
      const key = `${ctx.driver.id}:${trigger ? trigger.threadId : inboxId}`
      const previous = ctx.publishLocks.get(key) ?? Promise.resolve()
      const task = previous.then(deliver)
      const barrier = task.then(() => undefined, () => undefined)
      ctx.publishLocks.set(key, barrier)
      try {
        return await task
      }
      finally {
        if (ctx.publishLocks.get(key) === barrier)
          ctx.publishLocks.delete(key)
      }
    }))
  }

  async function syncApprovalDecision(summary: ChatApprovalSummary, options?: { excludeMessageId?: string }): Promise<void> {
    const credentials = await ctx.deps.loadCredentials().catch(() => null)
    if (!credentials)
      return
    const exclude = options?.excludeMessageId?.trim() || ''
    const statusText = summary.status === 'approved'
      ? (summary.decidedBy ? `已允许建单 · 操作人：${summary.decidedBy}` : '已允许建单')
      : (summary.decidedBy ? `已忽略建单请求 · 操作人：${summary.decidedBy}` : '已忽略建单请求')

    const handle = ctx.getActiveHandle()
    const interactive = ctx.driver.facets.interactive
    const updater = handle?.updateMessage
      ? (messageId: string, card: unknown) => handle.updateMessage!(messageId, card)
      : (interactive?.updatable && interactive.updateMessage
          ? (messageId: string, card: unknown) => interactive.updateMessage!(messageId, card, credentials)
          : null)

    if (updater && interactive?.updatable && interactive.buildApprovalDecisionCard) {
      const card = interactive.buildApprovalDecisionCard(summary, statusText)
      const messageIds = new Set<string>()
      if (summary.remoteMessageId?.trim())
        messageIds.add(summary.remoteMessageId.trim())
      for (const notice of summary.adminNotices ?? []) {
        if (notice.remoteMessageId?.trim())
          messageIds.add(notice.remoteMessageId.trim())
      }
      if (exclude)
        messageIds.delete(exclude)
      for (const messageId of messageIds) {
        try {
          await updater(messageId, card)
        }
        catch {}
      }
    }

    if (summary.scope === 'direct' && summary.chatId && summary.requesterId && (summary.adminNotices?.length || summary.decidedBy)) {
      const config = ctx.privateOnly ? undefined : await ctx.deps.loadConfig().catch(() => undefined)
      const requesterIsAdmin = config
        ? evaluateChatAccess(config, {
          channelId: ctx.driver.id,
          userId: summary.requesterId,
          scope: 'direct',
          chatId: summary.chatId,
          administrators: await chatAdministratorsFor(ctx.driver.id, summary.requesterId),
        }).role === 'admin'
        : false
      if (!requesterIsAdmin) {
        const title = summary.title?.trim() || '待确认事项'
        const actor = summary.decidedBy?.trim() || '管理员'
        const noticeText = summary.status === 'approved'
          ? `管理员（${actor}）已批准你的提案「${title}」，正在安排处理。`
          : `管理员（${actor}）已暂缓/忽略你的提案「${title}」。`
        const refId = formatDirectRef(ctx.driver, summary.chatId)
        const notifyReq: ChatOutboundRequest = {
          inboxId: `approval-decision:${summary.askId}`,
          kind: 'notice',
          scope: 'direct',
          chatId: summary.chatId,
          threadId: summary.threadId,
          refId,
          triggerId: summary.triggerId,
          text: noticeText,
          rawMessage: noticeText,
        }
        try {
          const sent = handle?.send
            ? await handle.send(notifyReq)
            : await ctx.driver.send(notifyReq, credentials)
          if (sent.remoteId)
            await ctx.ownMessageIds.add(sent.remoteId)
        }
        catch {}
      }
    }
  }

  async function flush(signal?: AbortSignal): Promise<({ id: string } & DeliveryResult)[]> {
    signal?.throwIfAborted()
    if (await processing.isPaused())
      return []
    if (!(await ctx.isEnabled()))
      return []
    const credentials = await ctx.deps.loadCredentials()
    if (!credentials)
      return []
    const results: ({ id: string } & DeliveryResult)[] = []
    for (const row of await db.inbox.listOutgoing()) {
      signal?.throwIfAborted()
      if (row.status !== 'pending' || (row.deliveryState === 'failed' && row.nextRetryAt === null))
        continue
      const trigger = row.triggerId ? await db.trigger.findById(row.triggerId) : undefined
      if ((trigger ? trigger.channelId : row.channelId) === ctx.driver.id)
        results.push({ id: row.id, ...await publish(row.id, signal) })
    }
    return results
  }

  async function updateCardMessage(messageId: string, card: unknown, signal?: AbortSignal): Promise<void> {
    if (!messageId.trim())
      return
    const handle = ctx.getActiveHandle()
    if (handle?.updateMessage) {
      await handle.updateMessage(messageId, card, signal)
      return
    }
    const interactive = ctx.driver.facets.interactive
    if (!interactive?.updatable || !interactive.updateMessage)
      return
    const credentials = await ctx.deps.loadCredentials().catch(() => null)
    if (!credentials)
      return
    await interactive.updateMessage(messageId, card, credentials, signal)
  }

  async function updateMessage(messageId: string, card: unknown): Promise<void> {
    await updateCardMessage(messageId, card)
  }

  async function updateResultCard(messageId: string, data: ChatResultCardData, options?: { note?: string }): Promise<void> {
    const interactive = ctx.driver.facets.interactive
    const buildResult = interactive?.buildResultCard
    if (!buildResult)
      return
    let prepared = data
    if (interactive?.prepareResultCard && data.deliverables) {
      const credentials = await ctx.deps.loadCredentials().catch(() => null)
      if (credentials)
        prepared = await interactive.prepareResultCard(data, credentials).catch(() => data)
    }
    const card = buildResult(prepared, options)
    await updateCardMessage(messageId, card)
  }

  return {
    sendSystemReply,
    sendRejectionReply,
    updateCardMessage,
    updateMessage,
    updateResultCard,
    publish,
    syncApprovalDecision,
    flush,
  }
}
