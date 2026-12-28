import type {
  ChannelIdentity,
  ChannelItem,
  DeliveryResult,
  InboxRow,
  ResourceReaded,
  ThreadRow,
} from '@/channel/_shared/types'
import type {
  BotChannelDeps,
  BotChannelInstance,
  BotChannelStatus,
  BotCredentials,
  BotDriver,
  BotDriverHandle,
  BotHistoryItem,
  BotInboundMessage,
  BotInboundOutcome,
  BotInteractionAction,
  BotInteractionResult,
  BotOutboundRequest,
  BotOutboundResult,
  BotReadMode,
  BotReadOptions,
  BotRoundContext,
} from '@/channel/bot/types'
import type { ArchivedChatMessage } from '@/channel/chat/archive'
import type { ChatActorRole, ChatApprovalAdminNotice, ChatApprovalSummary, ChatScope } from '@/types/chat'
import { createHash } from 'node:crypto'
import { questionReplyHint, resolveQuestionReply } from '@/channel/_shared/answers'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { recordThread } from '@/channel/_shared/thread'
import {
  attachApprovalAdminNotices,
  attachApprovalRemoteMessage,
  collectReachableAdminIds,
  decideTicketApproval,
  lookupTicketApproval,
  parseApprovalTextReply,
} from '@/channel/chat/approval'
import {
  compileSafeSearchRegex,
  formatChatMessageBody,
  readChatArchive,
  readDismissedRanges,
  recordChatArchiveMessage,
  recordChatKnownMember,
  recordChatRoomMeta,
  renderChatHistoryItems,
} from '@/channel/chat/archive'
import { isGroupListened, resolveGroupPolicy } from '@/channel/chat/config'
import {
  buildResultCardData,
  formatPlainRepoAddPrompt,
  formatPlainResultCard,
  parseNaturalResultReply,
  parseRepoActionPayload,
} from '@/channel/chat/result-card'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { singlet } from '@/runtime/singlet'
import { administrator } from '@/service/administrator'
import { courier } from '@/service/courier'
import { inbox } from '@/service/inbox'
import { processing } from '@/service/processing'
import { result as resultService } from '@/service/result'
import { setting } from '@/service/setting'
import { triggerRouting } from '@/service/trigger-routing'
import { formatActorDisplay, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'
import { checkBotUserAccess, evaluateBotAccess, extractBotScopeAndId, isMeshBotSender } from './config'
import { dsBotQuoteKey, parseDsBotChatId } from './inbound'
import { loadQuestion } from './question'
import { formatRoundContext } from './round'

const FIFO_LIMIT = 256
const OWN_MESSAGES_STATE_KEY = 'own_messages'
const SEEN_INBOUND_STATE_KEY = 'seen_inbound'
const ASK_MSG_PREFIX = 'ask_msg:'
const REJECTION_REPLY_COOLDOWN_MS = 10_000

interface BotTriggerMeta {
  messageId?: string
  rootId?: string
  parentId?: string
  replyToMessageId?: string
  chatId: string
  scope: ChatScope
  senderId?: string
  senderRole?: ChatActorRole
  round?: BotRoundContext
}

interface BotDeliveryReceipt {
  remoteId: string
  url?: string | null
  gone?: boolean
  at: string
}

interface StoredAskMessageRef {
  askId: string
  kind: 'ask' | 'approval'
  threadId: string
  triggerId: string
  createdAt: string
}

type ParsedBotResource
  = | { kind: 'thread', threadId: string }
    | { kind: 'trigger', triggerId: string }

function normalizeIsoTimestamp(value: string | undefined): string {
  if (!value)
    return now()
  const numeric = Number(value)
  if (Number.isFinite(numeric) && numeric > 0) {
    const ms = numeric < 10_000_000_000 ? numeric * 1000 : numeric
    return new Date(ms).toISOString()
  }
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : now()
}

function sameCredentials(left: BotCredentials | null, right: BotCredentials | null): boolean {
  if (!left || !right)
    return left === right
  return left.appId === right.appId && (left.appSecret ?? '') === (right.appSecret ?? '')
}

class BoundedFifoSet {
  private readonly list: string[] = []
  private readonly set = new Set<string>()
  private hydrated = false
  private hydrating: Promise<void> | null = null

  constructor(
    private readonly channelId: string,
    private readonly stateKey: string,
    private readonly capacity = FIFO_LIMIT,
  ) {}

  async hydrate(): Promise<void> {
    if (this.hydrated)
      return
    if (this.hydrating)
      return this.hydrating
    this.hydrating = (async () => {
      const row = await db.sourceState.find(this.channelId, this.stateKey)
      if (row) {
        try {
          const parsed: unknown = JSON.parse(row.value)
          if (Array.isArray(parsed)) {
            for (const entry of parsed) {
              if (typeof entry === 'string' && entry && !this.set.has(entry)) {
                this.list.push(entry)
                this.set.add(entry)
              }
            }
            while (this.list.length > this.capacity) {
              const oldest = this.list.shift()!
              this.set.delete(oldest)
            }
          }
        }
        catch {}
      }
      this.hydrated = true
    })().finally(() => {
      this.hydrating = null
    })
    return this.hydrating
  }

  has(id: string): boolean {
    return this.set.has(id)
  }

  async add(id: string): Promise<boolean> {
    await this.hydrate()
    if (!id || this.set.has(id))
      return false
    this.list.push(id)
    this.set.add(id)
    while (this.list.length > this.capacity) {
      const oldest = this.list.shift()!
      this.set.delete(oldest)
    }
    await db.sourceState.set(this.channelId, this.stateKey, JSON.stringify(this.list), now())
    return true
  }
}

export function createDsBotChannel(driver: BotDriver, deps: BotChannelDeps): BotChannelInstance {
  const ownMessageIds = new BoundedFifoSet(driver.id, OWN_MESSAGES_STATE_KEY, FIFO_LIMIT)
  const seenInboundIds = new BoundedFifoSet(driver.id, SEEN_INBOUND_STATE_KEY, FIFO_LIMIT)
  const publishLocks = new Map<string, Promise<void>>()
  const lastRejectionReplyMs = new Map<string, number>()

  let activeHandle: BotDriverHandle | null = null
  let activeCredentials: BotCredentials | null = null
  let lifecycleLock: Promise<void> = Promise.resolve()
  let connectController: AbortController | null = null
  let statusState: BotChannelStatus = { status: 'disconnected' }

  function updateStatus(next: BotChannelStatus): void {
    statusState = { ...statusState, ...next }
    deps.onStatusChange?.(statusState)
  }

  async function resolveMainAgentId(): Promise<string | null> {
    if (deps.resolveMainAgentId)
      return deps.resolveMainAgentId()
    const row = await db.channel.findById(driver.id)
    return row?.mainAgentId ?? null
  }

  async function isEnabled(): Promise<boolean> {
    if (deps.isEnabled)
      return deps.isEnabled()
    return Boolean((await db.channel.findById(driver.id))?.enabled)
  }

  async function wakeMailboxes(): Promise<void> {
    if (deps.wakeInbox) {
      await deps.wakeInbox()
      return
    }
    await inbox.deliver().catch(() => undefined)
  }

  async function wakeAnswerMailboxes(): Promise<void> {
    await inbox.deliverAnswers().catch(() => undefined)
    await wakeMailboxes()
  }

  async function botAdministratorsFor(senderId?: string): Promise<string[]> {
    const identities = await administrator.identities(driver.id)
    if (senderId) {
      if (isMeshBotSender(driver.id, senderId))
        return []
      const creds = await deps.loadCredentials().catch(() => null)
      if (creds?.appId && senderId === `ds-bot:${creds.appId}:user`)
        return [...identities, senderId]
    }
    return identities
  }

  function defaultTitle(scope: ChatScope, label: string, body: string): string {
    const snippet = sanitizeChatText(body).replace(/\s+/g, ' ').trim().slice(0, 40)
    const prefix = `${driver.name}${scope === 'direct' ? '私聊' : '群聊'}`
    const cleanLabel = formatActorDisplay(label)
    return snippet ? `${prefix}：${snippet}` : cleanLabel ? `${prefix} (${cleanLabel})` : prefix
  }

  function defaultThreadRef(message: BotInboundMessage): { refId: string, title: string, url?: string } {
    const cleanChatTitle = message.chatTitle ? sanitizeChatTitle(message.chatTitle) : ''
    if (message.refId) {
      return {
        refId: message.refId,
        title: cleanChatTitle || defaultTitle(message.scope, message.senderName || message.chatId, message.text),
        url: message.url,
      }
    }
    if (message.scope === 'direct') {
      return {
        refId: `c2c:${message.chatId}`,
        title: cleanChatTitle || defaultTitle('direct', message.senderName || message.chatId, message.text),
        url: message.url,
      }
    }
    return {
      refId: `group:${message.chatId}`,
      title: cleanChatTitle || defaultTitle('group', message.chatId, message.text),
      url: message.url,
    }
  }

  async function botTriggerId(threadId: string, kind: 'msg' | 'batch', messageId: string): Promise<string> {
    const legacy = `${threadId}:${kind}:${messageId}`
    if (await db.trigger.exists(legacy))
      return legacy
    const digest = createHash('sha256').update(JSON.stringify([threadId, kind, messageId])).digest('base64url')
    return `ds-bot:${digest.slice(0, 16)}`
  }

  async function recordRejectedTrigger(
    message: BotInboundMessage,
    resolvedRef: ReturnType<typeof defaultThreadRef>,
    threadId: string,
    actorLabel: string,
    reason: string,
    mentioned: boolean,
    createdAt: string,
  ): Promise<void> {
    const existingThread = await db.thread.findByRef(driver.id, resolvedRef.refId)
    const url = resolvedRef.url ?? `thread/${threadId}`
    const thread = existingThread ?? await recordThread({
      channel: driver.id,
      refId: resolvedRef.refId,
      kind: 'chat',
      title: resolvedRef.title,
      url,
      createdAt,
      updatedAt: createdAt,
      projectId: null,
    })
    const triggerId = await botTriggerId(thread.id, 'msg', message.messageId)
    await db.trigger.ingest({
      id: triggerId,
      channelId: driver.id,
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
    const meta: BotTriggerMeta = {
      messageId: message.messageId,
      rootId: message.rootId,
      parentId: message.parentId,
      replyToMessageId: message.replyToMessageId,
      chatId: message.chatId,
      scope: message.scope,
      senderId: message.senderId,
    }
    await courier.record(driver.id, 'trigger_meta', triggerId, meta)
    await triggerRouting.recordRejected(triggerId, reason, now())
  }

  async function sendSystemReply(
    message: BotInboundMessage,
    refId: string,
    threadId: string,
    inboxId: string,
    text: string,
    signal?: AbortSignal,
  ): Promise<void> {
    const request: BotOutboundRequest = {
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
      let sent: BotOutboundResult | undefined
      if (activeHandle?.send) {
        sent = await activeHandle.send(request, signal)
      }
      else {
        const credentials = await deps.loadCredentials()
        if (credentials)
          sent = await driver.send(request, credentials, signal)
      }
      if (sent?.remoteId)
        await ownMessageIds.add(sent.remoteId)
    }
    catch {}
  }

  async function sendRejectionReply(
    message: BotInboundMessage,
    refId: string,
    threadId: string,
    reason: 'user_denied' | 'user_not_allowed',
    signal?: AbortSignal,
  ): Promise<void> {
    const key = `${message.chatId}:${message.senderId.toLowerCase()}`
    const nowMs = Date.now()
    const prevMs = lastRejectionReplyMs.get(key)
    if (prevMs !== undefined && nowMs - prevMs < REJECTION_REPLY_COOLDOWN_MS)
      return
    lastRejectionReplyMs.set(key, nowMs)
    if (lastRejectionReplyMs.size > FIFO_LIMIT) {
      const oldest = lastRejectionReplyMs.keys().next().value
      if (oldest !== undefined)
        lastRejectionReplyMs.delete(oldest)
    }

    const text = reason === 'user_denied'
      ? '当前账号无权触发此机器人（已被加入黑名单）。'
      : '当前账号不在允许名单中，无法触发此机器人。请联系管理员检查渠道权限。'

    await sendSystemReply(message, refId, threadId, `drop:${message.messageId}`, text, signal)
  }

  async function lookupAskMessageRef(remoteIds: readonly string[]): Promise<StoredAskMessageRef | undefined> {
    for (const remoteId of remoteIds) {
      if (!remoteId)
        continue
      const row = await db.sourceState.find(driver.id, `${ASK_MSG_PREFIX}${remoteId}`)
      if (!row)
        continue
      try {
        const parsed: unknown = JSON.parse(row.value)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && typeof (parsed as Record<string, unknown>).askId === 'string')
          return parsed as StoredAskMessageRef
      }
      catch {}
    }
    return undefined
  }

  async function tryResolveAnswerOrApproval(
    message: BotInboundMessage,
    threadId: string,
    quotedRef: StoredAskMessageRef | undefined,
    effectiveMentioned: boolean,
    config: Awaited<ReturnType<BotChannelDeps['loadConfig']>>,
    canDispatch: boolean,
  ): Promise<BotInboundOutcome | null> {
    const text = (message.replyText ?? message.text).trim()
    if (!text || message.mentionedOthers)
      return null
    if (message.nativeAnswer && (message.scope !== 'direct' || !canDispatch
      || !message.replyToMessageId?.startsWith(`question:${message.chatId}:`) || quotedRef?.kind !== 'ask')) {
      return null
    }
    const parsed = message.nativeAnswer ? undefined : parseApprovalTextReply(text)
    if (!effectiveMentioned && !parsed?.isExplicitAnswerCommand)
      return null
    if (quotedRef && (quotedRef.threadId !== threadId || (parsed?.askId && parsed.askId !== quotedRef.askId)))
      return { action: 'ignored', reason: 'wrong_thread', threadId }
    let askId = quotedRef?.askId ?? parsed?.askId
    let answer = parsed?.isExplicitAnswerCommand ? parsed.answerText : text
    if (!askId) {
      if (message.replyToMessageId || message.parentId || /(?:^|\s)\/[a-z][\w-]*(?:\s|$)/i.test(text) || text.startsWith('>'))
        return null
      const pending = (await db.inbox.listPendingAsk()).filter(ask => ask.threadId === threadId)
      const reply = resolveQuestionReply(answer, pending)
      if (!reply)
        return null
      if (message.scope === 'direct' && message.chatId.startsWith('dm:') && reply.answer === answer && reply.ask.deliveryState === 'sending')
        return null
      askId = reply.ask.id
      answer = reply.answer
    }
    const ask = await db.inbox.findById(askId)
    if (!ask || ask.type !== 'user' || !isOpenAsk(ask))
      return null
    const target = ask.threadId ?? (ask.triggerId && (await db.trigger.findById(ask.triggerId))?.threadId)
    const approval = await lookupTicketApproval(askId, driver.id)
    const crossThreadAdminApproval = Boolean(
      approval
      && canDispatch
      && (quotedRef?.askId === approval.askId || parsed?.askId === approval.askId),
    )
    if (target !== threadId && !crossThreadAdminApproval)
      return { action: 'ignored', reason: 'wrong_thread', threadId }
    if (approval) {
      if (message.nativeAnswer)
        return null
      const decision = !/[\r\n]/.test(answer) && parseApprovalTextReply(answer)?.decision
      if (!decision || (approval.threadId !== threadId && !crossThreadAdminApproval))
        return null
      const decided = await decideTicketApproval({
        askId,
        decision,
        origin: 'channel',
        channelId: driver.id,
        actorId: message.senderId,
        actorName: message.senderName,
        config,
        wakeAnswers: wakeAnswerMailboxes,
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
      await wakeAnswerMailboxes()
      return { action: decision === 'approve' ? 'approved' : 'rejected', askId, threadId }
    }
    if (quotedRef?.kind === 'approval')
      return null
    if (!canDispatch) {
      const askMeta = ask.triggerId ? await courier.state<BotTriggerMeta>(driver.id, 'trigger_meta', ask.triggerId) : undefined
      const isRequester = Boolean(askMeta?.senderId && askMeta.senderId.trim().toLowerCase() === message.senderId.trim().toLowerCase())
      if (!isRequester)
        return null
    }
    if (!await db.inbox.answerByUser(askId, answer, now()))
      return { action: 'ignored', reason: 'already_answered', threadId }
    await wakeAnswerMailboxes()
    return { action: 'answered', askId, threadId, ...(ask.triggerId ? { triggerId: ask.triggerId } : {}) }
  }

  async function tryResolveResultReply(
    message: BotInboundMessage,
    resolvedRef: ReturnType<typeof defaultThreadRef>,
    threadId: string,
    quotedIds: readonly string[],
    effectiveMentioned: boolean,
    canDispatch: boolean,
    signal?: AbortSignal,
  ): Promise<BotInboundOutcome | null> {
    if (!canDispatch || message.mentionedOthers || message.nativeAnswer)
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
        await sendSystemReply(message, resolvedRef.refId, threadId, `result-accept:${message.messageId}`, `已确认完成工单 ${ticket.id}（${ticket.title}）。`, signal)
        return { action: 'answered', reason: 'result_accepted', threadId }
      }
      const outcome = await resultService.mergeAll(ticket.id)
      if (outcome.ok) {
        await sendSystemReply(message, resolvedRef.refId, threadId, `result-merge:${message.messageId}`, `已完成工单 ${ticket.id}（${ticket.title}）的全部仓库合入。`, signal)
      }
      else {
        const conflicts = outcome.results.flatMap(item => item.conflictFiles)
        const errors = outcome.results.filter(item => !item.ok).map(item => `${item.repositoryName}: ${item.error ?? '合入失败'}`)
        const url = resultService.buildResultUrl(ticket.id)
        const detail = conflicts.length
          ? `存在合并冲突（${conflicts.slice(0, 5).join(', ')}），请前往结果页解冲突或回复「修改：帮我解冲突」：${url}`
          : `${errors.join('；')}。请前往结果页查看：${url}`
        await sendSystemReply(message, resolvedRef.refId, threadId, `result-conflict:${message.messageId}`, `工单 ${ticket.id} 合入未完成：${detail}`, signal)
      }
      return { action: 'answered', reason: outcome.ok ? 'result_merged' : 'result_conflict', threadId }
    }

    if (parsed.action === 'dismiss') {
      await resultService.dismiss(ticket.id, 'dismissed_from_chat')
      await sendSystemReply(message, resolvedRef.refId, threadId, `result-dismiss:${message.messageId}`, `已放弃工单 ${ticket.id}（${ticket.title}）并清理工作区。`, signal)
      return { action: 'answered', reason: 'result_dismissed', threadId }
    }

    if (parsed.action === 'reject' && parsed.feedback) {
      await resultService.reject(ticket.id, { feedback: parsed.feedback })
      await sendSystemReply(message, resolvedRef.refId, threadId, `result-reject:${message.messageId}`, `已将修改意见打回给 ${ticket.id} 的 Worker 继续处理。`, signal)
      return { action: 'answered', reason: 'result_rejected', threadId }
    }

    return null
  }

  async function resolveEffectiveProjectId(
    existingProjectId: string | null | undefined,
    defaultProjectId: string | undefined,
  ): Promise<string | null> {
    if (existingProjectId)
      return existingProjectId
    const candidate = defaultProjectId?.trim()
    if (!candidate)
      return null
    const project = await db.project.findById(candidate)
    return project ? project.id : null
  }

  async function dispatchTriggerToInbox(
    thread: ThreadRow,
    triggerId: string,
    body: string,
    mentioned: boolean,
    chatId: string,
    passedReason: string,
  ): Promise<void> {
    if (await processing.isPaused()) {
      await triggerRouting.recordDeferred(triggerId)
      return
    }
    if (thread.triage === 'ignored' && !mentioned) {
      await triggerRouting.recordRejected(triggerId, 'ignored_thread', now())
      return
    }
    await triggerRouting.recordAdmitted(triggerId, passedReason, now())

    if (await triggerRouting.dispatchToSubscribedTickets(triggerId, thread, thread.title, body)) {
      await wakeMailboxes()
      return
    }

    const mainAgentId = thread.mainAgentId ?? await resolveMainAgentId()
    const inboxId = `${triggerId}:inbox:reception`
    const projectId = chatId.startsWith('room:') ? null : thread.projectId
    await triggerRouting.deliver(triggerId, [{
      target: { key: 'reception', type: 'reception', ...(mainAgentId ? { mainAgentId } : {}), projectId, ticketId: null },
      inboxId,
      origin: 'channel',
      kind: 'trigger',
      message: body,
      title: thread.title,
      threadId: thread.id,
      reason: '发给主编排评估归属',
    }], '进入评估：主编排', now())

    await wakeMailboxes()
  }

  function parseResource(value: string): ParsedBotResource {
    const trimmed = value.trim()
    if (trimmed.startsWith('thread/')) {
      const threadId = trimmed.slice('thread/'.length).trim()
      if (!threadId || !threadId.startsWith(`${driver.id}:`))
        throw new ChannelError('invalid_resource')
      return { kind: 'thread', threadId }
    }
    if (trimmed.startsWith('trigger/')) {
      const triggerId = trimmed.slice('trigger/'.length).trim()
      if (!triggerId || !triggerId.startsWith(`${driver.id}:`))
        throw new ChannelError('invalid_resource')
      return { kind: 'trigger', triggerId }
    }
    throw new ChannelError('invalid_resource')
  }

  function historyItemToChannelItem(item: BotHistoryItem | ArchivedChatMessage, fallbackUrl: string): ChannelItem {
    const ts = normalizeIsoTimestamp(item.createdAt)
    const replyTo = item.replyToMessageId ?? item.parentId
    return {
      id: item.messageId,
      kind: 'message',
      actor: item.senderName || item.senderId,
      body: formatChatMessageBody(item),
      url: item.url ?? fallbackUrl,
      createdAt: ts,
      updatedAt: ts,
      ...(replyTo ? { replyTo } : {}),
    }
  }

  function triggerToChannelItem(
    trigger: NonNullable<Awaited<ReturnType<typeof db.trigger.findById>>>,
    fallbackUrl: string,
  ): ChannelItem {
    return {
      id: trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : trigger.id,
      kind: 'message',
      actor: trigger.actorName ?? driver.id,
      body: trigger.text,
      url: trigger.url ?? fallbackUrl,
      createdAt: trigger.at,
      updatedAt: trigger.at,
    }
  }

  async function collectAndRenderHistory(params: {
    mode: BotReadMode
    limit?: number
    scope: ChatScope
    chatId: string
    thread: ThreadRow
    fallbackUrl: string
    messageId?: string
    signal?: AbortSignal
    options?: BotReadOptions
  }): Promise<ChannelItem[]> {
    if (params.options?.pattern !== undefined)
      compileSafeSearchRegex(params.options.pattern)

    // 原生群记录是公开消息的唯一依据，不能再把已撤回的旧归档合并回来。
    if (params.scope === 'group') {
      if (!driver.fetchHistory || !(await isEnabled()) || !isGroupListened(await deps.loadConfig(), params.chatId))
        throw new ChannelError('scope_denied')
      const credentials = await deps.loadCredentials()
      if (!credentials)
        throw new ChannelError('not_logged_in')
      const ranges = params.mode === 'thread' || params.mode === 'around' ? await readDismissedRanges(driver.id, params.chatId) : []
      const messages = await driver.fetchHistory({
        mode: params.mode,
        scope: params.scope,
        chatId: params.chatId,
        threadId: params.thread.id,
        refId: params.thread.refId,
        messageId: params.messageId,
        limit: params.limit,
      }, credentials, params.signal)
      return renderChatHistoryItems(messages, ranges.map(range => ({ ...range, reason: '' })), { ...params.options, fallbackUrl: params.fallbackUrl })
    }

    const [archived, localTriggers] = await Promise.all([
      readChatArchive(driver.id, params.chatId),
      db.trigger.listByThread(params.thread.id, 100),
    ])

    const byMessageId = new Map<string, ArchivedChatMessage>()
    for (const item of archived)
      byMessageId.set(item.messageId, item)

    for (const trig of [...localTriggers].reverse()) {
      const msgId = trig.ref || trig.id
      if (!byMessageId.has(msgId)) {
        byMessageId.set(msgId, {
          messageId: msgId,
          senderId: trig.actorName ?? driver.id,
          senderName: trig.actorName ?? driver.id,
          text: trig.text,
          createdAt: normalizeIsoTimestamp(trig.at),
          url: trig.url ?? params.fallbackUrl,
        })
      }
    }

    const sortedMessages = [...byMessageId.values()].sort(
      (a, b) => normalizeIsoTimestamp(a.createdAt).localeCompare(normalizeIsoTimestamp(b.createdAt)) || a.messageId.localeCompare(b.messageId),
    )

    return renderChatHistoryItems(sortedMessages, [], {
      ...params.options,
      fallbackUrl: params.fallbackUrl,
    })
  }

  function pageHistoryItems(items: ChannelItem[], offset: number, limit: number, latest?: boolean) {
    if (!latest)
      return courier.page(items, offset, limit)
    const end = Math.max(0, items.length - offset)
    const start = Math.max(0, end - limit)
    const slice = items.slice(start, end)
    return {
      items: slice,
      next_offset: start > 0 ? offset + slice.length : null,
    }
  }

  async function readThread(
    threadId: string,
    offset = 0,
    limit = 50,
    signal?: AbortSignal,
    options?: BotReadOptions,
  ): Promise<ResourceReaded> {
    const thread = await db.thread.findById(threadId)
    if (!thread || thread.channelId !== driver.id)
      throw new ChannelError('not_found')
    const fallbackUrl = thread.url ?? `thread/${thread.id}`
    const { scope, chatId } = extractBotScopeAndId(driver.id, thread.refId)
    const items = await collectAndRenderHistory({
      mode: 'thread',
      scope,
      chatId,
      thread,
      fallbackUrl,
      signal,
      options,
    })
    return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
  }

  async function readTrigger(
    triggerId: string,
    mode: BotReadMode = 'thread',
    offset = 0,
    limit = 50,
    signal?: AbortSignal,
    options?: BotReadOptions,
  ): Promise<ResourceReaded> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger || trigger.channelId !== driver.id)
      throw new ChannelError('not_found')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread)
      throw new ChannelError('not_found')

    const fallbackUrl = thread.url ?? `thread/${thread.id}`
    const meta = await courier.state<BotTriggerMeta>(driver.id, 'trigger_meta', trigger.id)
    const { scope, chatId } = meta ? { scope: meta.scope, chatId: meta.chatId } : extractBotScopeAndId(driver.id, thread.refId)
    const messageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
    const rootId = meta?.rootId
    const parentId = meta?.parentId ?? meta?.replyToMessageId

    if (thread.refId.startsWith('group:')) {
      if (scope !== 'group' || thread.refId !== `group:${chatId}`)
        throw new ChannelError('scope_denied')
      const target = mode === 'parent' ? parentId : mode === 'root' ? rootId ?? messageId : messageId
      if (!target && mode !== 'thread' && mode !== 'around')
        return { items: [], next_offset: null, next_resource: null }
      const items = await collectAndRenderHistory({ mode, scope, chatId, thread, fallbackUrl, messageId: target, limit, signal, options })
      return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
    }

    if (mode === 'message') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      return { ...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit), next_resource: null }
    }

    if (mode === 'parent') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      if (!parentId)
        return { items: [], next_offset: null, next_resource: null }
      const localTriggers = await db.trigger.listByRef(driver.id, parentId)
      if (localTriggers.length > 0)
        return { ...courier.page(localTriggers.map(item => triggerToChannelItem(item, fallbackUrl)), offset, limit), next_resource: null }
      const archived = await readChatArchive(driver.id, chatId)
      const foundParent = archived.find(item => item.messageId === parentId)
      return { ...courier.page(foundParent ? [historyItemToChannelItem(foundParent, fallbackUrl)] : [], offset, limit), next_resource: null }
    }

    if (mode === 'root') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      const targetId = rootId ?? messageId
      if (targetId) {
        const archived = await readChatArchive(driver.id, chatId)
        const foundRoot = archived.find(item => item.messageId === targetId)
        if (foundRoot)
          return { ...courier.page([historyItemToChannelItem(foundRoot, fallbackUrl)], offset, limit), next_resource: null }
      }
      return { ...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit), next_resource: null }
    }

    const items = await collectAndRenderHistory({ mode, scope, chatId, thread, fallbackUrl, messageId, limit, signal, options })
    if (mode === 'around' && messageId) {
      const anchor = items.findIndex(item => item.id === messageId)
      if (anchor >= 0) {
        const start = Math.max(0, Math.min(anchor - Math.floor(limit / 2), items.length - limit))
        return { ...courier.page(items.slice(start, start + limit), offset, limit), next_resource: null }
      }
    }
    return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
  }

  async function handleInteraction(action: BotInteractionAction): Promise<BotInteractionResult> {
    if (!(await isEnabled()))
      return { ok: false, status: 'denied', reason: 'channel_disabled' }
    if (isMeshBotSender(driver.id, action.senderId))
      return { ok: false, status: 'denied', reason: 'user_not_allowed' }
    if (action.actionId) {
      const added = await seenInboundIds.add(`act:${action.actionId}`)
      if (!added) {
        const existing = await lookupTicketApproval(action.askId, driver.id)
        return { ok: true, status: 'already_decided', summary: existing }
      }
    }
    const config = await deps.loadConfig()
    let userAccess = { allowed: true, denied: false, isAdmin: true } as ReturnType<typeof checkBotUserAccess>
    if (action.senderId)
      userAccess = checkBotUserAccess(config, action.senderId, await botAdministratorsFor(action.senderId), driver.id)
    if (action.senderId && action.chatId) {
      const extracted = action.threadId ? extractBotScopeAndId(driver.id, action.threadId) : undefined
      await recordChatKnownMember(driver.id, {
        senderId: action.senderId,
        senderName: action.senderName || action.senderId,
        scope: extracted?.scope ?? 'group',
        chatId: action.chatId,
        lastSeenAt: normalizeIsoTimestamp(action.createdAt),
        ...(!userAccess.allowed ? { lastDroppedReason: userAccess.reason ?? 'user_not_allowed' } : {}),
      })
    }
    if (action.decision === 'answer') {
      const ask = await db.inbox.findById(action.askId)
      if (!ask || ask.type !== 'user' || ask.kind !== 'ask')
        return { ok: false, status: 'not_found' }
      if (!userAccess.isAdmin) {
        if (userAccess.denied)
          return { ok: false, status: 'denied', reason: 'user_denied' }
        const askMeta = ask.triggerId ? await courier.state<BotTriggerMeta>(driver.id, 'trigger_meta', ask.triggerId) : undefined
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
      await wakeAnswerMailboxes()
      return { ok: true, status: 'answered', answerText, question: ask.message }
    }
    return decideTicketApproval({
      askId: action.askId,
      decision: action.decision,
      origin: 'channel',
      channelId: driver.id,
      actorId: action.senderId,
      actorName: action.senderName,
      config,
      ...(action.messageId ? { excludeMessageId: action.messageId } : {}),
      wakeAnswers: wakeAnswerMailboxes,
    })
  }

  async function handleInbound(message: BotInboundMessage, signal?: AbortSignal): Promise<BotInboundOutcome> {
    if (!(await isEnabled()))
      return { action: 'ignored', reason: 'channel_disabled' }

    await Promise.all([ownMessageIds.hydrate(), seenInboundIds.hydrate()])

    if (message.isSelf || (statusState.botId && message.senderId === statusState.botId)) {
      if (message.messageId)
        await ownMessageIds.add(message.messageId)
      return { action: 'ignored', reason: 'self_message' }
    }

    const address = parseDsBotChatId(message.chatId)
    if (!address || address.scope !== message.scope || address.botId !== (await deps.loadCredentials())?.appId)
      return { action: 'ignored', reason: 'wrong_thread' }
    const sender = `ds-bot:${address.botId}`
    const workPrefix = `${message.chatId}:work:`
    if (message.isBot || address.workId || message.messageId.startsWith(workPrefix) || isMeshBotSender(driver.id, message.senderId)) {
      const prefix = `${sender}:bot:`
      const caller = message.senderId.startsWith(prefix) ? message.senderId.slice(prefix.length) : ''
      const delegated = address.scope === 'direct'
        ? Boolean(address.workId && message.messageId === message.chatId)
        : Boolean(message.isBot && message.mentionedBot && message.messageId.startsWith(workPrefix) && /^[^:\s]+$/.test(message.messageId.slice(workPrefix.length)))
      if (!delegated || caller === address.botId || !/^[^:\s]+$/.test(caller) || message.nativeAnswer || message.refId)
        return { action: 'ignored', reason: 'bot_message' }
      if (!message.isBot)
        message = { ...message, isBot: true }
    }
    else if (message.senderId !== `${sender}:user`) {
      return { action: 'ignored', reason: 'user_not_allowed' }
    }

    if (message.eventId) {
      const freshEvent = await seenInboundIds.add(`evt:${message.eventId}`)
      if (!freshEvent)
        return { action: 'deduped', reason: 'duplicate_event' }
    }
    if (message.messageId) {
      const freshMsg = await seenInboundIds.add(`msg:${message.messageId}`)
      if (!freshMsg)
        return { action: 'deduped', reason: 'duplicate_message' }
    }

    const config = await deps.loadConfig()
    const quotedIds = [message.replyToMessageId, message.parentId].filter((id): id is string => Boolean(id))
    const quotedBot = quotedIds.some(id => ownMessageIds.has(id))
    const quotedAskRef = quotedIds.length > 0 ? await lookupAskMessageRef(quotedIds) : undefined
    const quotedBotAddressed = !message.mentionedOthers
    const effectiveMentioned = message.scope === 'direct' || message.mentionedBot || (quotedBotAddressed && (quotedBot || Boolean(quotedAskRef)))

    if (message.scope === 'group' && !isGroupListened(config, message.chatId))
      return { action: 'ignored', reason: 'group_not_listened' }

    if (!effectiveMentioned)
      return { action: 'ignored', reason: 'passive_disabled' }

    const resolvedRef = defaultThreadRef(message)
    const threadId = `${driver.id}:${resolvedRef.refId}`
    const access = evaluateBotAccess(config, {
      channelId: driver.id,
      userId: message.senderId,
      scope: message.scope,
      chatId: message.chatId,
      administrators: await botAdministratorsFor(message.senderId),
    })
    const actorLabel = access.account || message.senderName || message.senderId
    const seenAt = normalizeIsoTimestamp(message.createdAt)

    await recordChatKnownMember(driver.id, {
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
        await recordRejectedTrigger(message, resolvedRef, threadId, actorLabel, reason, effectiveMentioned, seenAt)
      if (effectiveMentioned)
        await sendRejectionReply(message, resolvedRef.refId, threadId, reason, signal)
      return { action: 'dropped', reason, threadId }
    }

    const answered = !message.isBot && await tryResolveAnswerOrApproval(message, threadId, quotedAskRef, effectiveMentioned, config, access.canDispatch)
    if (answered) {
      if (message.text.trim()) {
        const answeredAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(driver.id, message.chatId, {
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
        await recordChatRoomMeta(driver.id, {
          chatId: message.chatId,
          scope: message.scope,
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          lastMessageAt: answeredAt,
          lastMessagePreview: message.text,
          lastSenderName: actorLabel,
        })
      }
      return answered
    }
    if (message.nativeAnswer)
      return { action: 'ignored', reason: 'unmatched_answer', threadId }

    const resultAction = !message.isBot && await tryResolveResultReply(message, resolvedRef, threadId, quotedIds, effectiveMentioned, access.canDispatch, signal)
    if (resultAction) {
      if (message.text.trim()) {
        const actedAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(driver.id, message.chatId, {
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
        await recordChatRoomMeta(driver.id, {
          chatId: message.chatId,
          scope: message.scope,
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          lastMessageAt: actedAt,
          lastMessagePreview: message.text,
          lastSenderName: actorLabel,
        })
      }
      return resultAction
    }

    const groupPolicy = message.scope === 'group' ? resolveGroupPolicy(config, message.chatId) : undefined
    const directAllowed = message.scope === 'direct' ? config.directEnabled : groupPolicy!.directEnabled
    if (!directAllowed) {
      await recordRejectedTrigger(message, resolvedRef, threadId, actorLabel, 'direct_disabled', effectiveMentioned, seenAt)
      return { action: 'ignored', reason: 'direct_disabled', threadId }
    }

    const fullText = message.text.trim()
    if (!fullText)
      return { action: 'ignored', reason: 'empty_message', threadId }

    const createdAt = normalizeIsoTimestamp(message.createdAt)
    const directTriggerId = await botTriggerId(threadId, 'msg', message.messageId)
    await recordChatArchiveMessage(driver.id, message.chatId, {
      messageId: message.messageId,
      senderId: message.senderId,
      senderName: actorLabel,
      scope: message.scope,
      mentionedBot: effectiveMentioned,
      triggerId: directTriggerId,
      ...(message.isBot ? { isBot: true } : {}),
      threadId,
      text: message.text,
      createdAt,
      ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
      ...(message.rootId ? { rootId: message.rootId } : {}),
      ...(message.parentId ? { parentId: message.parentId } : {}),
      ...(message.url ? { url: message.url } : {}),
    })
    await recordChatRoomMeta(driver.id, {
      chatId: message.chatId,
      scope: message.scope,
      ...(message.chatTitle ? { title: message.chatTitle } : {}),
      lastMessageAt: createdAt,
      lastMessagePreview: fullText,
      lastSenderName: actorLabel,
    })

    const existingThread = await db.thread.findByRef(driver.id, resolvedRef.refId)
    const url = resolvedRef.url ?? `thread/${threadId}`
    const projectId = await resolveEffectiveProjectId(
      existingThread?.projectId,
      groupPolicy?.defaultProjectId,
    )
    const cleanExistingTitle = existingThread?.title ? sanitizeChatTitle(existingThread.title) : ''
    const mainAgentId = existingThread?.mainAgentId ?? await resolveMainAgentId()
    const thread = await recordThread({
      channel: driver.id,
      refId: resolvedRef.refId,
      kind: 'chat',
      title: cleanExistingTitle || resolvedRef.title,
      url,
      createdAt: existingThread?.createdAt ?? createdAt,
      updatedAt: createdAt,
      projectId,
      mainAgentId,
    })

    const triggerId = thread.id === threadId ? directTriggerId : await botTriggerId(thread.id, 'msg', message.messageId)
    await db.trigger.ingest({
      id: triggerId,
      channelId: driver.id,
      threadId: thread.id,
      kind: existingThread ? 'comment' : 'open',
      actorName: actorLabel,
      human: message.isBot ? 0 : 1,
      mentioned: Number(effectiveMentioned),
      text: fullText,
      url: thread.url ?? url,
      at: createdAt,
      ref: message.messageId,
    })

    const meta: BotTriggerMeta = {
      messageId: message.messageId,
      rootId: message.rootId,
      parentId: message.parentId,
      replyToMessageId: message.replyToMessageId,
      chatId: message.chatId,
      scope: message.scope,
      senderId: message.senderId,
      senderRole: access.role,
      ...(message.round ? { round: message.round } : {}),
    }
    await courier.record(driver.id, 'trigger_meta', triggerId, meta)
    const inboxText = message.round ? `${fullText}\n\n${formatRoundContext(message.round)}` : fullText
    await dispatchTriggerToInbox(
      thread,
      triggerId,
      inboxText,
      effectiveMentioned,
      message.chatId,
      message.scope === 'direct' ? '私聊消息，通过渠道准入' : '群聊 @ 提及，通过渠道准入',
    )

    return { action: 'triggered', triggerId, threadId: thread.id }
  }

  async function deliverTargetNotice(row: InboxRow, signal?: AbortSignal): Promise<DeliveryResult> {
    let posting = false
    try {
      if (!(await isEnabled()))
        return { ok: false, reason: 'channel_disabled' }
      const credentials = await deps.loadCredentials()
      if (!credentials)
        return { ok: false, reason: 'not_logged_in' }
      const receiptKey = `target-notice:${row.targetType}:${row.targetId}`
      const receipt = await courier.state<BotDeliveryReceipt>(driver.id, receiptKey, `receipt:${row.id}`)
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
      const resultCard = current.replyPurpose === 'result' && current.ticketId
        ? await buildResultCardData(current.ticketId)
        : null
      const request: BotOutboundRequest = {
        inboxId: current.id,
        kind: 'notice',
        scope: targetType === 'bot' ? 'direct' : 'group',
        chatId: targetType === 'bot' ? `dm:${current.targetId}` : String(current.targetId),
        threadId: current.threadId ?? '',
        refId: '',
        triggerId: '',
        text: resultCard ? formatPlainResultCard(resultCard, { channelPlatform: 'ds-bot' }) : current.message,
        rawMessage: current.message,
        target: { type: targetType, id: String(current.targetId) },
      }
      await db.inbox.markSending(current.id)
      posting = true
      const sent = activeHandle?.send
        ? await activeHandle.send(request, signal)
        : await driver.send(request, credentials, signal)
      if (sent.remoteId && current.replyPurpose === 'result')
        await db.inbox.setExternalMessageId(current.id, sent.remoteId)
      await courier.record(driver.id, receiptKey, `receipt:${current.id}`, { remoteId: sent.remoteId, url: sent.url, at: now() } satisfies BotDeliveryReceipt)
      await db.inbox.resetDelivery(current.id, now())
      await db.inbox.markDone(current.id, now())
      return { ok: true, remoteId: sent.remoteId }
    }
    catch (error) {
      const isGone = (error instanceof ChannelError && error.code === 'gone') || Boolean(driver.isGoneError?.(error))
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
        && row.channelId === driver.id && (row.targetType === 'bot' || row.targetType === 'group') && row.targetId) {
        return deliverTargetNotice(row, signal)
      }

      let posting = false
      try {
        if (row.type !== 'user' || !['notice', 'ask'].includes(row.kind) || !row.triggerId)
          throw new ChannelError('invalid_delivery')

        const trigger = await db.trigger.findById(row.triggerId)
        const thread = trigger ? await db.thread.findById(trigger.threadId) : undefined
        if (!trigger || !thread || thread.channelId !== driver.id || thread.kind !== 'chat' || (row.threadId && row.threadId !== thread.id))
          throw new ChannelError('no_reply_address')

        if (!(await isEnabled()))
          return { ok: false, reason: 'channel_disabled' }
        const credentials = await deps.loadCredentials()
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

        const receipt = await courier.state<BotDeliveryReceipt>(driver.id, thread.refId, `receipt:${row.id}`)
        if (receipt) {
          if (receipt.gone)
            return { ok: false, reason: 'gone' }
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
          if (priorThread === thread.id && !(await courier.state<BotDeliveryReceipt>(driver.id, thread.refId, `receipt:${previous.id}`))) {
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

        const approval = current.kind === 'ask' ? await lookupTicketApproval(current.id, driver.id) : undefined
        if (approval && approval.status !== 'pending')
          return { ok: true }

        const meta = await courier.state<BotTriggerMeta>(driver.id, 'trigger_meta', trigger.id)
        const { scope, chatId } = meta ? { scope: meta.scope, chatId: meta.chatId } : extractBotScopeAndId(driver.id, thread.refId)
        const replyToMessageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
        const rootId = meta?.rootId

        const config = await deps.loadConfig().catch(() => undefined)
        const isMemberDirectApproval = Boolean(
          approval
          && scope === 'direct'
          && approval.requesterId
          && config
          && !checkBotUserAccess(
            config,
            approval.requesterId,
            await botAdministratorsFor(approval.requesterId),
            driver.id,
          ).isAdmin,
        )

        const isResultCard = current.replyPurpose === 'result' && Boolean(current.ticketId)
        const resultCard = isResultCard ? await buildResultCardData(current.ticketId!) : null
        const repoAddPayload = current.kind === 'ask' && current.actionKind === 'repo_add'
          ? parseRepoActionPayload(current.actionPayload)
          : null

        let outboundKind: BotOutboundRequest['kind'] = 'notice'
        let text = current.message
        const reply = scope === 'group'
          ? `请点击「回复」引用这条消息，或直接 @${activeHandle?.status?.().botName || statusState.botName || 'Mesh'} `
          : '请点击「回复」引用这条消息'
        if (resultCard) {
          outboundKind = 'notice'
          text = formatPlainResultCard(resultCard, { channelPlatform: 'ds-bot' })
        }
        else if (repoAddPayload) {
          outboundKind = 'ask'
          text = formatPlainRepoAddPrompt({ askId: current.id, question: current.message, payload: repoAddPayload }, reply)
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

        const replyMeta = await courier.state<{ mentionUserIds?: string[] }>(driver.id, 'reply_meta', current.id)

        const request: BotOutboundRequest = {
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
          ...(approval && !isMemberDirectApproval ? { approval } : {}),
          ...(scope === 'direct' && outboundKind === 'ask' ? { question: await loadQuestion(current.id) } : {}),
          ...(replyMeta?.mentionUserIds?.length ? { mentionUserIds: replyMeta.mentionUserIds } : {}),
        }

        await db.inbox.markSending(current.id)
        posting = true

        const sent = activeHandle?.send
          ? await activeHandle.send(request, signal)
          : await driver.send(request, credentials, signal)

        if (sent.remoteId && (isResultCard || repoAddPayload))
          await db.inbox.setExternalMessageId(current.id, sent.remoteId)

        if (isMemberDirectApproval && approval && config) {
          const globalAdmins = await botAdministratorsFor()
          const adminIds = collectReachableAdminIds(driver.id, config, globalAdmins)
          const requesterLine = approval.requesterName ? `发起人：${approval.requesterName}（私聊）\n` : ''
          const titleLine = approval.title ? `【建单确认】${approval.title}` : '【建单确认】检测到可跟进事项'
          const bodyLine = approval.summary || current.message
          const adminText = `${titleLine}\n${requesterLine}${bodyLine}\n\n${reply}回复「同意」确认建单，或回复「忽略」取消。`
          const adminNotices: ChatApprovalAdminNotice[] = []
          for (const adminId of adminIds) {
            if (adminId.toLowerCase() === chatId.toLowerCase())
              continue
            const adminRefId = `c2c:${adminId}`
            const adminThreadId = `${driver.id}:${adminRefId}`
            const adminRequest: BotOutboundRequest = {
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
            }
            try {
              const adminSent = activeHandle?.send
                ? await activeHandle.send(adminRequest, signal)
                : await driver.send(adminRequest, credentials, signal)
              const adminRemoteIds = [adminSent.remoteId, ...adminSent.remoteIdAliases ?? []].filter(Boolean)
              for (const rid of adminRemoteIds)
                await ownMessageIds.add(rid)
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
                  await db.sourceState.set(driver.id, `${ASK_MSG_PREFIX}${rid}`, JSON.stringify(adminAskRef), now())
              }
            }
            catch {}
          }
          if (adminNotices.length > 0)
            await attachApprovalAdminNotices(driver.id, current.id, adminNotices)
        }

        const remoteIds = [sent.remoteId, ...sent.remoteIdAliases ?? []].filter(Boolean)
        const nativeQuestion = sent.remoteId?.startsWith('question:')
        const rememberAsk = async () => {
          if (current.kind !== 'ask' || !sent.remoteId || isMemberDirectApproval)
            return
          const askRef: StoredAskMessageRef = {
            askId: current.id,
            kind: outboundKind === 'approval' ? 'approval' : 'ask',
            threadId: thread.id,
            triggerId: trigger.id,
            createdAt: now(),
          }
          for (const id of remoteIds)
            await db.sourceState.set(driver.id, `${ASK_MSG_PREFIX}${id}`, JSON.stringify(askRef), now())
          if (!nativeQuestion) {
            const key = `${ASK_MSG_PREFIX}${dsBotQuoteKey(chatId, text)}`
            const previous = await db.sourceState.find(driver.id, key)
            await db.sourceState.set(driver.id, key, previous ? '{}' : JSON.stringify(askRef), now())
          }
          if (approval)
            await attachApprovalRemoteMessage(driver.id, current.id, sent.remoteId)
        }
        if (nativeQuestion)
          await rememberAsk()
        for (const id of remoteIds)
          await ownMessageIds.add(id)

        const sentAt = now()
        const botName = statusState.botName || driver.name
        await recordChatArchiveMessage(driver.id, chatId, {
          messageId: sent.remoteId || `bot:${current.id}`,
          senderId: statusState.botId || driver.id,
          senderName: botName,
          isBot: true,
          scope,
          kind: outboundKind,
          triggerId: trigger.id,
          threadId: thread.id,
          text: current.message,
          createdAt: sentAt,
          ...(replyToMessageId ? { replyToMessageId } : {}),
          ...(rootId ? { rootId } : {}),
          ...(sent.url ?? thread.url ? { url: sent.url ?? thread.url ?? undefined } : {}),
        })
        await recordChatRoomMeta(driver.id, {
          chatId,
          scope,
          ...(thread.title ? { title: thread.title } : {}),
          lastMessageAt: sentAt,
          lastMessagePreview: current.message,
          lastSenderName: botName,
        })

        if (!nativeQuestion)
          await rememberAsk()

        const savedReceipt: BotDeliveryReceipt = {
          remoteId: sent.remoteId,
          url: sent.url ?? thread.url,
          at: now(),
        }
        await courier.record(driver.id, thread.refId, `receipt:${current.id}`, savedReceipt)
        await db.inbox.resetDelivery(current.id, sentAt)
        if (current.kind === 'notice')
          await db.inbox.markDone(current.id, now())

        return { ok: true, remoteId: sent.remoteId }
      }
      catch (error) {
        const isGone = (error instanceof ChannelError && error.code === 'gone') || Boolean(driver.isGoneError?.(error))
        if (isGone) {
          const trigger = row.triggerId ? await db.trigger.findById(row.triggerId) : undefined
          const thread = trigger ? await db.thread.findById(trigger.threadId) : undefined
          const approval = row.kind === 'ask' ? await lookupTicketApproval(row.id, driver.id) : undefined
          if (approval && thread) {
            await courier.record(driver.id, thread.refId, `receipt:${row.id}`, { remoteId: '', gone: true, at: now() } satisfies BotDeliveryReceipt)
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

    return singlet.immediate(`${driver.id}:exclusive:publish:${inboxId}`, async () => {
      const row = await db.inbox.findById(inboxId)
      const trigger = row?.triggerId ? await db.trigger.findById(row.triggerId) : undefined
      const key = `${driver.id}:${trigger ? trigger.threadId : inboxId}`
      const previous = publishLocks.get(key) ?? Promise.resolve()
      const task = previous.then(deliver)
      const barrier = task.then(() => undefined, () => undefined)
      publishLocks.set(key, barrier)
      try {
        return await task
      }
      finally {
        if (publishLocks.get(key) === barrier)
          publishLocks.delete(key)
      }
    })
  }

  async function connectInternal(credentials: BotCredentials, signal?: AbortSignal): Promise<void> {
    if (activeHandle && sameCredentials(activeCredentials, credentials) && statusState.status === 'connected')
      return

    await stopInternal()

    const controller = new AbortController()
    connectController = controller
    const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
    updateStatus({ status: 'connecting', lastError: null })

    try {
      const handle = await driver.connect(
        credentials,
        {
          onMessage: message => handleInbound(message, controller.signal),
          onInteraction: action => handleInteraction(action),
          onStatusChange: (driverStatus) => {
            updateStatus(driverStatus)
          },
        },
        combinedSignal,
      )
      if (controller.signal.aborted) {
        await handle.stop().catch(() => undefined)
        return
      }
      activeHandle = handle
      activeCredentials = credentials
      const currentFromHandle = handle.status?.()
      updateStatus({
        status: currentFromHandle?.status ?? 'connected',
        ...(currentFromHandle?.botId ? { botId: currentFromHandle.botId } : {}),
        ...(currentFromHandle?.botName ? { botName: currentFromHandle.botName } : {}),
        ...(currentFromHandle?.botAvatar !== undefined ? { botAvatar: currentFromHandle.botAvatar } : {}),
        lastConnectedAt: currentFromHandle?.lastConnectedAt ?? now(),
        lastError: null,
      })
    }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      updateStatus({ status: 'error', lastError: message })
      throw error
    }
  }

  async function stopInternal(): Promise<void> {
    const controller = connectController
    connectController = null
    controller?.abort(new Error('bot_channel_stopped'))

    const handle = activeHandle
    activeHandle = null
    activeCredentials = null
    if (handle)
      await handle.stop().catch(() => undefined)
    statusState = { status: 'disconnected' }
    deps.onStatusChange?.(statusState)
  }

  function runLifecycle(action: () => Promise<void>): Promise<void> {
    const next = lifecycleLock.then(action)
    lifecycleLock = next.then(() => undefined, () => undefined)
    return next
  }

  return {
    id: driver.id,
    category: 'bot',
    driver,

    connectionStatus(): BotChannelStatus {
      if (activeHandle?.status)
        return { ...statusState, ...activeHandle.status() }
      return { ...statusState }
    },

    async start(signal?: AbortSignal): Promise<void> {
      return runLifecycle(async () => {
        if (!(await isEnabled()))
          return
        const credentials = await deps.loadCredentials()
        if (!credentials)
          return
        await connectInternal(credentials, signal)
      })
    },

    async stop(): Promise<void> {
      return runLifecycle(() => stopInternal())
    },

    async reconcile(signal?: AbortSignal): Promise<void> {
      await runLifecycle(async () => {
        const enabled = await isEnabled()
        const credentials = enabled ? await deps.loadCredentials() : null
        if (!enabled || !credentials) {
          if (activeHandle || statusState.status !== 'disconnected')
            await stopInternal()
          return
        }
        if (!activeHandle || !sameCredentials(activeCredentials, credentials) || statusState.status === 'disconnected' || statusState.status === 'error')
          await connectInternal(credentials, signal)
      })
    },

    handleInteraction,
    handleInbound,

    async syncApprovalDecision(summary: ChatApprovalSummary): Promise<void> {
      const credentials = await deps.loadCredentials().catch(() => null)
      if (!credentials)
        return
      if (summary.scope === 'direct' && summary.chatId && summary.requesterId && (summary.adminNotices?.length || summary.decidedBy)) {
        const config = await deps.loadConfig().catch(() => undefined)
        const requesterIsAdmin = config
          ? checkBotUserAccess(config, summary.requesterId, await botAdministratorsFor(summary.requesterId), driver.id).isAdmin
          : false
        if (!requesterIsAdmin) {
          const title = summary.title?.trim() || '待确认事项'
          const actor = summary.decidedBy?.trim() || '管理员'
          const noticeText = summary.status === 'approved'
            ? `管理员（${actor}）已批准你的提案「${title}」，正在安排处理。`
            : `管理员（${actor}）已暂缓/忽略你的提案「${title}」。`
          const notifyReq: BotOutboundRequest = {
            inboxId: `approval-decision:${summary.askId}`,
            kind: 'notice',
            scope: 'direct',
            chatId: summary.chatId,
            threadId: summary.threadId,
            refId: `c2c:${summary.chatId}`,
            triggerId: summary.triggerId,
            text: noticeText,
            rawMessage: noticeText,
          }
          try {
            const sent = activeHandle?.send
              ? await activeHandle.send(notifyReq)
              : await driver.send(notifyReq, credentials)
            if (sent.remoteId)
              await ownMessageIds.add(sent.remoteId)
          }
          catch {}
        }
      }
    },

    async probe(_projectId?: string, signal?: AbortSignal): Promise<ChannelIdentity> {
      if (!(await isEnabled()))
        throw new ChannelError('channel_disabled')
      const credentials = await deps.loadCredentials()
      if (!credentials)
        throw new ChannelError('not_logged_in')
      const profile = await driver.probe(credentials, signal)
      return {
        providerId: profile.botId,
        login: profile.botName,
        repositoryId: driver.id,
        defaultBranch: null,
      }
    },

    async normalize(resource: string): Promise<string> {
      const parsed = parseResource(resource)
      return parsed.kind === 'thread'
        ? `thread/${parsed.threadId}`
        : `trigger/${parsed.triggerId}`
    },

    async readable(resource: string): Promise<boolean> {
      try {
        parseResource(resource)
        return true
      }
      catch {
        return false
      }
    },

    readThread,
    readTrigger,

    async read(
      resource: string,
      offset = 0,
      limit = 50,
      signal?: AbortSignal,
      options?: BotReadOptions,
    ): Promise<ResourceReaded> {
      const parsed = parseResource(resource)
      if (parsed.kind === 'thread')
        return readThread(parsed.threadId, offset, limit, signal, options)
      return readTrigger(parsed.triggerId, options?.mode ?? 'thread', offset, limit, signal, options)
    },

    publish,

    async flush(signal?: AbortSignal): Promise<({ id: string } & DeliveryResult)[]> {
      signal?.throwIfAborted()
      if (await processing.isPaused())
        return []
      if (!(await isEnabled()))
        return []
      const credentials = await deps.loadCredentials()
      if (!credentials)
        return []
      const results: ({ id: string } & DeliveryResult)[] = []
      for (const row of await db.inbox.listOutgoing()) {
        signal?.throwIfAborted()
        if (row.status !== 'pending' || (row.deliveryState === 'failed' && row.nextRetryAt === null))
          continue
        const trigger = row.triggerId ? await db.trigger.findById(row.triggerId) : undefined
        if ((trigger ? trigger.channelId : row.channelId) === driver.id)
          results.push({ id: row.id, ...await publish(row.id, signal) })
      }
      return results
    },
  }
}
