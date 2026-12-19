import type {
  ChannelIdentity,
  ChannelItem,
  DeliveryResult,
  InboxRow,
  ResourceReaded,
  ThreadRow,
} from '@/channel/_shared/types'
import type { ArchivedChatMessage } from '@/channel/chat/archive'
import type { BufferedChatMessage, PassiveGroupBufferState } from '@/channel/chat/buffer'
import type { ChatAccessDecision, ChatInboundAccessDecision, ResolvedChatGroupPolicy } from '@/channel/chat/config'
import type {
  ChatAttachmentRecord,
  ChatChannelDeps,
  ChatChannelInstance,
  ChatChannelObserverRuntimeState,
  ChatCredentials,
  ChatDriver,
  ChatDriverHandle,
  ChatDriverStatus,
  ChatHistoryItem,
  ChatInboundMessage,
  ChatInboundOutcome,
  ChatInteractionAction,
  ChatInteractionResult,
  ChatManualObserverResult,
  ChatObserverDecision,
  ChatObserverEvaluatingState,
  ChatOutboundRequest,
  ChatOutboundResult,
  ChatReadMode,
  ChatReadOptions,
  ChatRoundContext,
} from '@/channel/chat/types'
import type {
  ChatActorRole,
  ChatApprovalAdminNotice,
  ChatApprovalSummary,
  ChatObserverRunRecord,
  ChatObserverTriggerReason,
  ChatObserverUrgency,
  ChatScope,
} from '@/types/chat'
import { createHash, randomUUID } from 'node:crypto'
import { questionReplyHint, resolveQuestionReply } from '@/channel/_shared/answers'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { recordThread } from '@/channel/_shared/thread'
import { extractAdminBindCode } from '@/channel/chat/admin-bind'
import {
  attachApprovalAdminNotices,
  attachApprovalRemoteMessage,
  collectReachableAdminIds,
  decideTicketApproval,
  listPendingApprovals,
  lookupTicketApproval,
  parseApprovalTextReply,
} from '@/channel/chat/approval'
import {
  advanceObserverWatermark,
  compileSafeSearchRegex,
  formatChatMessageBody,
  readChatArchive,
  readDismissedRanges,
  readObserverWatermark,
  recordChatArchiveBatch,
  recordChatArchiveMessage,
  recordChatKnownMember,
  recordChatRoomMeta,
  recordDismissedChitchat,
  recordObserverRun,
  renderChatHistoryItems,
} from '@/channel/chat/archive'
import {
  appendBufferedMessage,
  clearPassiveBuffer,
  evaluateBufferReadiness,
  formatPassiveBatchText,
  listBufferedChats,
  readPassiveBuffer,
  removeSnapshotMessages,
  writePassiveBuffer,
} from '@/channel/chat/buffer'
import {
  checkUserAccess,
  DEFAULT_KEYWORD_COALESCE_SECONDS,
  evaluateChatAccess,
  extractChatScopeAndId,
  isGroupListened,
  isMeshBotSender,
  isWithinQuietHours,
  matchTriggerKeywords,
  resolveGroupPolicy,
} from '@/channel/chat/config'
import { formatAttachmentLines, formatAttachmentPreview, formatLandedImageLines, landChatAttachments } from '@/channel/chat/media'
import { formatObserverProposalCard, HourlyBudgetTracker } from '@/channel/chat/observer'
import { loadQuestion } from '@/channel/chat/question'
import { chatPlatformOf, hasDriverCapability } from '@/channel/chat/registry'
import { formatRoundContext } from '@/channel/chat/round'
import { dsBotQuoteKey, parseDsBotChatId } from '@/channel/ds-bot/inbound'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { singlet } from '@/runtime/singlet'
import { chatAdministratorsFor } from '@/service/admission'
import { courier } from '@/service/courier'
import { inbox } from '@/service/inbox'
import { setting } from '@/service/setting'
import { triggerRouting } from '@/service/trigger-routing'
import { formatActorDisplay, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

const FIFO_LIMIT = 256
const OWN_MESSAGES_STATE_KEY = 'own_messages'
const SEEN_INBOUND_STATE_KEY = 'seen_inbound'
const ASK_MSG_PREFIX = 'ask_msg:'
const OBSERVER_LAST_SPEAK_PREFIX = 'observer_last_speak:'
const OBSERVER_LAST_SKIP_PREFIX = 'observer_last_skip:'
const OBSERVER_LAST_ERROR_PREFIX = 'observer_last_error:'
const MAX_CHAINED_OBSERVER_STEPS = 5
const BUDGET_SKIP_RUN_DEDUP_MS = 5 * 60_000
const REJECTION_REPLY_COOLDOWN_MS = 10_000
const INBOUND_DEBOUNCE_MAX_WINDOW_MS = 6_000

interface PendingInboundDebounce {
  messages: ChatInboundMessage[]
  firstAtMs: number
  timer: ReturnType<typeof setTimeout>
  resolve: (outcome: ChatInboundOutcome) => void
  reject: (error: unknown) => void
}

interface ChatTriggerMeta {
  messageId?: string
  rootId?: string
  parentId?: string
  replyToMessageId?: string
  chatId: string
  scope: ChatScope
  senderId?: string
  senderRole?: ChatActorRole
  batchMessageIds?: string[]
  batchMessages?: BufferedChatMessage[]
  observerDecision?: ChatObserverDecision
  round?: ChatRoundContext
}

interface StoredObserverSpeakState {
  atMs: number
  at: string
  triggerId: string
  urgency: ChatObserverUrgency
}

interface SingleFlightStepResult {
  triggered: { triggerId: string, threadId: string }[]
  lastSuppressionReason?: string
  lastRun?: ChatObserverRunRecord
}

interface ChatDeliveryReceipt {
  remoteId: string
  url?: string | null
  gone?: boolean
  at: string
}

interface LandedInboundAttachments {
  imagePaths: string[]
  files: ChatAttachmentRecord[]
}

interface StoredAskMessageRef {
  askId: string
  kind: 'ask' | 'approval'
  threadId: string
  triggerId: string
  createdAt: string
}

type ParsedChatResource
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

function sameCredentials(left: ChatCredentials | null, right: ChatCredentials | null): boolean {
  if (!left || !right)
    return left === right
  return left.appId === right.appId && left.appSecret === right.appSecret && (left.domain ?? '') === (right.domain ?? '')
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
    if (!id)
      return false
    if (this.set.has(id))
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

export function createChatChannel(driver: ChatDriver, deps: ChatChannelDeps): ChatChannelInstance {
  const platform = chatPlatformOf(driver.id) ?? driver.id
  const targetRole: 'reception' | 'orchestrator' = deps.targetRole ?? 'orchestrator'
  const isPrivateOnly = hasDriverCapability(driver.capabilities, 'private_only')
  const ownMessageIds = new BoundedFifoSet(driver.id, OWN_MESSAGES_STATE_KEY, FIFO_LIMIT)
  const seenInboundIds = new BoundedFifoSet(driver.id, SEEN_INBOUND_STATE_KEY, FIFO_LIMIT)
  const budgetTracker = new HourlyBudgetTracker({ channelId: driver.id, stateKey: 'observer_budget' })
  const chatFlushLocks = new Map<string, Promise<unknown>>()
  const inFlightObserver = new Map<string, Promise<SingleFlightStepResult>>()
  const inFlightObserverMeta = new Map<string, ChatObserverEvaluatingState>()
  const lastBudgetRunLogMs = new Map<string, number>()
  const directTriggerEpoch = new Map<string, number>()
  const publishLocks = new Map<string, Promise<void>>()
  const lastRejectionReplyMs = new Map<string, number>()
  const keywordCoalesceTimers = new Map<string, ReturnType<typeof setTimeout>>()
  const inboundDebounceGroups = new Map<string, PendingInboundDebounce>()
  const pendingTypingReactions = new Map<string, string>()

  let activeHandle: ChatDriverHandle | null = null
  let activeCredentials: ChatCredentials | null = null
  let lifecycleLock: Promise<void> = Promise.resolve()
  let connectController: AbortController | null = null
  let statusState: ChatDriverStatus = { status: 'disconnected' }

  async function reactMessage(
    messageId: string,
    emojiType: string,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const trimmedId = messageId.trim()
    const trimmedEmoji = emojiType.trim()
    if (!trimmedId || !trimmedEmoji)
      return null
    if (!hasDriverCapability(driver.capabilities, 'reaction'))
      return null
    if (activeHandle?.addReaction)
      return activeHandle.addReaction(trimmedId, trimmedEmoji, signal)
    if (!driver.addReaction)
      return null
    const credentials = await deps.loadCredentials()
    if (!credentials)
      return null
    return driver.addReaction(trimmedId, trimmedEmoji, credentials, signal)
  }

  async function addTypingReaction(messageId: string): Promise<void> {
    if (!messageId || !hasDriverCapability(driver.capabilities, 'reaction'))
      return
    try {
      const reactionId = await reactMessage(messageId, 'Typing')
      if (!reactionId)
        return
      if (pendingTypingReactions.size >= FIFO_LIMIT) {
        const oldest = pendingTypingReactions.keys().next().value
        if (oldest !== undefined)
          pendingTypingReactions.delete(oldest)
      }
      pendingTypingReactions.set(messageId, reactionId)
    }
    catch {}
  }

  async function clearTypingReaction(messageId: string | undefined): Promise<void> {
    if (!messageId)
      return
    const reactionId = pendingTypingReactions.get(messageId)
    if (!reactionId)
      return
    pendingTypingReactions.delete(messageId)
    try {
      if (activeHandle?.removeReaction) {
        await activeHandle.removeReaction(messageId, reactionId)
        return
      }
      if (!driver.removeReaction)
        return
      const credentials = await deps.loadCredentials()
      if (!credentials)
        return
      await driver.removeReaction(messageId, reactionId, credentials)
    }
    catch {}
  }

  function clearKeywordTimer(chatId: string): void {
    const existing = keywordCoalesceTimers.get(chatId)
    if (existing !== undefined) {
      clearTimeout(existing)
      keywordCoalesceTimers.delete(chatId)
    }
  }

  function scheduleKeywordFlush(chatId: string, delayMs: number): void {
    clearKeywordTimer(chatId)
    const timer = setTimeout(() => {
      keywordCoalesceTimers.delete(chatId)
      if (!inFlightObserver.has(chatId))
        void runSingleFlightObserver(chatId, Date.now()).catch(() => undefined)
    }, Math.max(0, delayMs))
    timer.unref?.()
    keywordCoalesceTimers.set(chatId, timer)
  }

  function updateStatus(next: ChatDriverStatus): void {
    statusState = { ...statusState, ...next }
    deps.onStatusChange?.(statusState)
  }

  async function resolveMainAgentId(): Promise<string | null> {
    if (deps.resolveMainAgentId)
      return deps.resolveMainAgentId()
    if (deps.mainAgentId !== undefined)
      return deps.mainAgentId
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

  function serializeChatFlush<T>(chatId: string, fn: () => Promise<T>): Promise<T> {
    const prev = chatFlushLocks.get(chatId) ?? Promise.resolve()
    const next = prev.then(fn)
    const barrier = next.then(() => undefined, () => undefined)
    chatFlushLocks.set(chatId, barrier)
    return next.finally(() => {
      if (chatFlushLocks.get(chatId) === barrier)
        chatFlushLocks.delete(chatId)
    })
  }

  function defaultThreadRef(message: ChatInboundMessage): { refId: string, title: string, url?: string } {
    const cleanChatTitle = message.chatTitle ? sanitizeChatTitle(message.chatTitle) : ''
    if (driver.resolveThreadRef) {
      const resolved = driver.resolveThreadRef(message)
      const resolvedTitle = resolved.title ? sanitizeChatTitle(resolved.title) : ''
      return {
        refId: resolved.refId,
        title: resolvedTitle || cleanChatTitle || defaultTitle(message.scope, message.senderName || message.chatId, message.text),
        url: resolved.url ?? message.url,
      }
    }
    if (message.refId) {
      return {
        refId: message.refId,
        title: cleanChatTitle || defaultTitle(message.scope, message.senderName || message.chatId, message.text),
        url: message.url,
      }
    }
    if (platform === 'feishu') {
      if (message.scope === 'direct') {
        return {
          refId: `dm:${message.chatId}`,
          title: cleanChatTitle || defaultTitle('direct', message.senderName || message.chatId, message.text),
          url: message.url,
        }
      }
      const anchor = message.rootId || message.messageId
      return {
        refId: `${message.chatId}:${anchor}`,
        title: cleanChatTitle || defaultTitle('group', message.chatId, message.text),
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

  function defaultTitle(scope: ChatScope, label: string, body: string): string {
    const snippet = sanitizeChatText(body).replace(/\s+/g, ' ').trim().slice(0, 40)
    const prefix = `${driver.name}${scope === 'direct' ? '私聊' : '群聊'}`
    const cleanLabel = formatActorDisplay(label)
    return snippet ? `${prefix}：${snippet}` : cleanLabel ? `${prefix} (${cleanLabel})` : prefix
  }

  async function recordRejectedChatTrigger(
    message: ChatInboundMessage,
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
    const triggerId = await chatTriggerId(thread.id, 'msg', message.messageId)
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
    const meta: ChatTriggerMeta = {
      messageId: message.messageId,
      rootId: message.rootId ?? (driver.id === 'feishu' && message.scope === 'group' ? message.messageId : undefined),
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
    message: ChatInboundMessage,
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
      : platform === 'ds-bot'
        ? '当前账号不在允许名单中，无法触发此机器人。请联系管理员检查渠道权限。'
        : `当前账号不在允许名单中，无法触发此机器人（标识：${message.senderId}）。请联系管理员在面板生成一次性绑定密钥发给我，或在渠道设置中添加白名单。`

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
    if (message.nativeAnswer && (driver.id !== 'ds-bot' || message.scope !== 'direct' || !canDispatch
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
      if (driver.id === 'ds-bot' && message.scope === 'direct' && message.chatId.startsWith('dm:') && reply.answer === answer && reply.ask.deliveryState === 'sending')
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
    if (quotedRef?.kind === 'approval')
      return null
    if (!canDispatch) {
      const askMeta = ask.triggerId ? await courier.state<ChatTriggerMeta>(driver.id, 'trigger_meta', ask.triggerId) : undefined
      const isRequester = Boolean(askMeta?.senderId && askMeta.senderId.trim().toLowerCase() === message.senderId.trim().toLowerCase())
      if (!isRequester)
        return null
    }
    if (!await db.inbox.answerByUser(askId, answer, now()))
      return { action: 'ignored', reason: 'already_answered', threadId }
    await wakeAnswerMailboxes()
    return { action: 'answered', askId, threadId, ...(platform === 'ds-bot' && ask.triggerId ? { triggerId: ask.triggerId } : {}) }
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

  async function readObserverLastSpeak(chatId: string): Promise<StoredObserverSpeakState | undefined> {
    const row = await db.sourceState.find(driver.id, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`)
    if (!row)
      return undefined
    try {
      const parsed: unknown = JSON.parse(row.value)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        return undefined
      const obj = parsed as Record<string, unknown>
      if (typeof obj.atMs !== 'number' || typeof obj.triggerId !== 'string')
        return undefined
      return {
        atMs: obj.atMs,
        at: typeof obj.at === 'string' ? obj.at : new Date(obj.atMs).toISOString(),
        triggerId: obj.triggerId,
        urgency: obj.urgency === 'urgent' ? 'urgent' : 'normal',
      }
    }
    catch {
      return undefined
    }
  }

  async function writeObserverLastSpeak(chatId: string, state: StoredObserverSpeakState): Promise<void> {
    await db.sourceState.set(driver.id, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`, JSON.stringify(state), now())
  }

  async function recordObserverSkip(chatId: string, reason: string, extra?: Record<string, unknown>): Promise<void> {
    await db.sourceState.set(
      driver.id,
      `${OBSERVER_LAST_SKIP_PREFIX}${chatId}`,
      JSON.stringify({ reason, at: now(), ...extra }),
      now(),
    )
  }

  async function coalesceUnreadPassiveOrchestratorInbox(
    threadId: string,
    chatId: string,
    newInboxId: string,
    doneAt: string,
  ): Promise<void> {
    const pending = await db.inbox.listPending(targetRole)
    for (const prior of pending) {
      if (prior.id === newInboxId || prior.kind !== 'trigger' || prior.readAt !== null)
        continue
      const sameThread = prior.threadId === threadId
      const sameGroupChat = !sameThread
        && Boolean(chatId && prior.threadId?.startsWith(`${driver.id}:`))
        && (() => {
          const extracted = extractChatScopeAndId(driver.id, prior.threadId!)
          return extracted.scope === 'group' && extracted.chatId === chatId
        })()
      if (!sameThread && !sameGroupChat)
        continue
      const priorTrigger = prior.triggerId ? await db.trigger.findById(prior.triggerId) : undefined
      if (priorTrigger && priorTrigger.channelId === driver.id && priorTrigger.mentioned === 0 && priorTrigger.ref === 'passive_batch')
        await db.inbox.markDone(prior.id, doneAt)
    }
  }

  async function chatTriggerId(threadId: string, kind: 'msg' | 'batch', messageId: string): Promise<string> {
    const legacy = `${threadId}:${kind}:${messageId}`
    if (driver.id !== 'ds-bot' || await db.trigger.exists(legacy))
      return legacy
    const digest = createHash('sha256').update(JSON.stringify([threadId, kind, messageId])).digest('base64url')
    return `ds-bot:${digest.slice(0, 16)}`
  }

  async function dispatchTriggerToInbox(
    thread: ThreadRow,
    triggerId: string,
    body: string,
    createdAt: string,
    mentioned: boolean,
    isPassiveBatch: boolean,
    chatId?: string,
    passedReason?: string,
  ): Promise<void> {
    if (!isPassiveBatch && thread.triage === 'ignored' && !mentioned) {
      await triggerRouting.recordRejected(triggerId, 'ignored_thread', now())
      return
    }
    await triggerRouting.recordAdmitted(triggerId, passedReason ?? (isPassiveBatch ? '群聊旁听聚合，进入评估' : mentioned ? '群聊 @ 提及，通过渠道准入' : '私聊消息，通过渠道准入'), now())

    if (!isPassiveBatch && await triggerRouting.dispatchToSubscribedTickets(triggerId, thread, thread.title, body)) {
      await wakeMailboxes()
      return
    }

    const mainAgentId = thread.mainAgentId ?? await resolveMainAgentId()
    const inboxId = `${triggerId}:inbox:${targetRole === 'orchestrator' ? 'main' : targetRole}`
    if (isPassiveBatch)
      await coalesceUnreadPassiveOrchestratorInbox(thread.id, chatId ?? '', inboxId, createdAt)

    const projectId = driver.id === 'ds-bot' && chatId?.startsWith('room:') ? null : thread.projectId
    await triggerRouting.deliver(triggerId, [{
      target: { key: targetRole === 'orchestrator' ? 'main' : targetRole, type: targetRole, ...(mainAgentId ? { mainAgentId } : {}), projectId, ticketId: null },
      inboxId,
      origin: 'channel',
      kind: 'trigger',
      message: body,
      title: thread.title,
      threadId: thread.id,
      reason: isPassiveBatch ? '群聊旁听聚合，发给主编排评估' : '发给主编排评估归属',
    }], '进入评估：主编排', now())

    await wakeMailboxes()
  }

  async function emitPassiveTrigger(
    state: PassiveGroupBufferState,
    policy: ResolvedChatGroupPolicy,
    decision?: ChatObserverDecision,
  ): Promise<{ triggerId: string, threadId: string } | null> {
    if (state.messages.length === 0)
      return null

    const lastMsg = state.messages.at(-1)!
    const refId = platform === 'feishu'
      ? (state.anchorRootId ? `${state.chatId}:${state.anchorRootId}` : state.chatId)
      : `group:${state.chatId}`
    const canonicalThreadId = `${driver.id}:${refId}`
    const existingThread = await db.thread.findByRef(driver.id, refId)
    const createdAt = normalizeIsoTimestamp(lastMsg.createdAt)
    const cleanStateTitle = state.chatTitle ? sanitizeChatTitle(state.chatTitle) : ''
    const cleanExistingTitle = existingThread?.title ? sanitizeChatTitle(existingThread.title) : ''
    const title = cleanStateTitle || cleanExistingTitle || defaultTitle('group', state.chatId, decision?.title ?? lastMsg.text)
    const url = `thread/${canonicalThreadId}`
    const projectId = await resolveEffectiveProjectId(existingThread?.projectId, policy.defaultProjectId)

    const mainAgentId = existingThread?.mainAgentId ?? await resolveMainAgentId()
    const thread = await recordThread({
      channel: driver.id,
      refId,
      kind: 'chat',
      title,
      url,
      createdAt: existingThread?.createdAt ?? normalizeIsoTimestamp(state.messages[0]!.createdAt),
      updatedAt: createdAt,
      projectId,
      mainAgentId,
    })

    const triggerId = await chatTriggerId(thread.id, 'batch', lastMsg.messageId)
    const bodyText = decision
      ? formatObserverProposalCard(state, decision)
      : formatPassiveBatchText(state)

    await db.trigger.ingest({
      id: triggerId,
      channelId: driver.id,
      threadId: thread.id,
      kind: existingThread ? 'comment' : 'open',
      actorName: lastMsg.senderName || lastMsg.senderId,
      human: 1,
      mentioned: 0,
      text: bodyText,
      url: thread.url ?? url,
      at: createdAt,
      ref: 'passive_batch',
    })

    const meta: ChatTriggerMeta = {
      messageId: lastMsg.messageId,
      ...(state.anchorRootId ? { rootId: state.anchorRootId } : {}),
      chatId: state.chatId,
      scope: 'group',
      senderId: lastMsg.senderId,
      batchMessageIds: state.messages.map(item => item.messageId),
      batchMessages: state.messages,
      ...(decision ? { observerDecision: decision } : {}),
    }
    await courier.record(driver.id, 'trigger_meta', triggerId, meta)
    await dispatchTriggerToInbox(thread, triggerId, bodyText, createdAt, false, true, state.chatId)

    return { triggerId, threadId: thread.id }
  }

  async function flushRawBufferState(
    state: PassiveGroupBufferState,
    policy: ResolvedChatGroupPolicy,
    consumedIds: ReadonlySet<string>,
  ): Promise<{ triggerId: string, threadId: string } | null> {
    if (state.messages.length === 0)
      return null
    await recordChatArchiveBatch(
      driver.id,
      state.chatId,
      state.messages.map(item => ({
        messageId: item.messageId,
        senderId: item.senderId,
        senderName: item.senderName,
        text: item.text,
        createdAt: item.createdAt,
        ...(item.rootId ? { rootId: item.rootId } : {}),
        ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {}),
        ...(item.imagePaths?.length ? { imagePaths: item.imagePaths } : {}),
        ...(item.attachments?.length ? { attachments: item.attachments } : {}),
      })),
    )
    const latest = await readPassiveBuffer(driver.id, state.chatId)
    if (latest) {
      const remaining = removeSnapshotMessages(latest, consumedIds)
      if (remaining.messages.length === 0)
        await clearPassiveBuffer(driver.id, state.chatId)
      else
        await writePassiveBuffer(driver.id, state.chatId, remaining)
    }
    await advanceObserverWatermark(driver.id, state.chatId, state.messages)
    return emitPassiveTrigger(state, policy)
  }

  function trimBufferAfterWatermark(
    state: PassiveGroupBufferState,
    watermark: Awaited<ReturnType<typeof readObserverWatermark>>,
  ): PassiveGroupBufferState {
    if (!watermark)
      return state
    const wmIndex = state.messages.findIndex(item => item.messageId === watermark.lastMessageId)
    if (wmIndex >= 0) {
      const consumed = new Set(state.messages.slice(0, wmIndex + 1).map(item => item.messageId))
      return removeSnapshotMessages(state, consumed)
    }
    const tailIds = new Set(watermark.tail.map(item => item.messageId))
    const staleIds = state.messages
      .filter(item => tailIds.has(item.messageId) || normalizeIsoTimestamp(item.createdAt) < watermark.lastAt)
      .map(item => item.messageId)
    if (staleIds.length === 0)
      return state
    return removeSnapshotMessages(state, staleIds)
  }

  function runSingleFlightObserver(
    chatId: string,
    initialNowMs: number,
    signal?: AbortSignal,
    options?: { manual?: boolean },
  ): Promise<SingleFlightStepResult> {
    const existing = inFlightObserver.get(chatId)
    if (existing)
      return existing

    const manual = Boolean(options?.manual)
    const maxSteps = manual ? 1 : MAX_CHAINED_OBSERVER_STEPS

    const task = (async (): Promise<SingleFlightStepResult> => {
      const triggered: { triggerId: string, threadId: string }[] = []
      let lastSuppressionReason: string | undefined
      let lastRun: ChatObserverRunRecord | undefined

      for (let step = 0; step < maxSteps; step++) {
        if (signal?.aborted)
          break

        const prepared = await serializeChatFlush(chatId, async () => {
          const config = await deps.loadConfig()
          if (!manual && !isGroupListened(config, chatId))
            return null
          const policy = resolveGroupPolicy(config, chatId)
          if (!deps.evaluateObserver)
            return null
          if (!manual && (!policy.passiveGroupEnabled || !policy.observer.enabled))
            return null

          const rawBuffer = await readPassiveBuffer(driver.id, chatId)
          if (!rawBuffer || rawBuffer.messages.length === 0)
            return null

          const watermark = await readObserverWatermark(driver.id, chatId)
          const filteredBuffer = trimBufferAfterWatermark(rawBuffer, watermark)
          if (filteredBuffer.messages.length !== rawBuffer.messages.length) {
            if (filteredBuffer.messages.length === 0) {
              await clearPassiveBuffer(driver.id, chatId)
              return null
            }
            await writePassiveBuffer(driver.id, chatId, filteredBuffer)
          }

          const effectiveNowMs = Math.max(initialNowMs, filteredBuffer.lastAtMs)
          let triggerReason: ChatObserverTriggerReason = 'manual'
          if (!manual) {
            const readiness = evaluateBufferReadiness(filteredBuffer, policy, effectiveNowMs)
            if (!readiness.ready)
              return null
            triggerReason = (['keyword', 'count', 'interval', 'force_count', 'force_wait'].includes(readiness.reason)
              ? readiness.reason
              : 'count') as ChatObserverTriggerReason
            if (triggerReason !== 'keyword' && isWithinQuietHours(policy.quietHours, new Date(effectiveNowMs)))
              return null
          }

          await budgetTracker.hydrate(effectiveNowMs)
          if (!budgetTracker.available(policy.observer.hourlyBudget, effectiveNowMs)) {
            await recordObserverSkip(chatId, 'hourly_budget_exceeded', {
              hourlyBudget: policy.observer.hourlyBudget,
              bufferedCount: filteredBuffer.messages.length,
            })
            const lastLogged = lastBudgetRunLogMs.get(chatId) ?? 0
            const firstMsg = filteredBuffer.messages[0]
            const lastMsg = filteredBuffer.messages.at(-1)
            const skipAt = new Date(effectiveNowMs).toISOString()
            let budgetRun: ChatObserverRunRecord | undefined
            if (manual || effectiveNowMs - lastLogged >= BUDGET_SKIP_RUN_DEDUP_MS) {
              lastBudgetRunLogMs.set(chatId, effectiveNowMs)
              budgetRun = {
                id: randomUUID(),
                channelId: driver.id,
                chatId,
                ...(filteredBuffer.chatTitle ? { chatTitle: filteredBuffer.chatTitle } : {}),
                startedAt: skipAt,
                finishedAt: skipAt,
                durationMs: 0,
                triggerReason,
                messageCount: filteredBuffer.messages.length,
                ...(firstMsg ? { fromMessageId: firstMsg.messageId, fromAt: normalizeIsoTimestamp(firstMsg.createdAt) } : {}),
                ...(lastMsg ? { toMessageId: lastMsg.messageId, toAt: normalizeIsoTimestamp(lastMsg.createdAt) } : {}),
                outcome: 'suppressed',
                suppressionReason: 'hourly_budget_exceeded',
                reason: `已达跨群每小时旁听预算上限（${policy.observer.hourlyBudget} 次/小时）`,
              }
              await recordObserverRun(driver.id, chatId, budgetRun)
            }
            return { budgetExceeded: true as const, budgetRun }
          }

          budgetTracker.spend(effectiveNowMs)
          const snapshot: PassiveGroupBufferState = {
            ...filteredBuffer,
            messages: [...filteredBuffer.messages],
          }
          await recordChatArchiveBatch(
            driver.id,
            chatId,
            snapshot.messages.map(item => ({
              messageId: item.messageId,
              senderId: item.senderId,
              senderName: item.senderName,
              scope: 'group',
              text: item.text,
              createdAt: item.createdAt,
              ...(item.rootId ? { rootId: item.rootId } : {}),
              ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {}),
              ...(item.imagePaths?.length ? { imagePaths: item.imagePaths } : {}),
              ...(item.attachments?.length ? { attachments: item.attachments } : {}),
            })),
          )
          return {
            budgetExceeded: false as const,
            snapshot,
            policy,
            watermark,
            effectiveNowMs,
            triggerReason,
            epochAtStart: directTriggerEpoch.get(chatId) ?? 0,
          }
        })

        if (!prepared)
          break
        if (prepared.budgetExceeded) {
          lastSuppressionReason = 'hourly_budget_exceeded'
          if (prepared.budgetRun)
            lastRun = prepared.budgetRun
          break
        }

        const { snapshot, policy, watermark, effectiveNowMs, triggerReason, epochAtStart } = prepared
        const consumedIds = new Set(snapshot.messages.map(item => item.messageId))
        const firstMsg = snapshot.messages[0]
        const lastMsg = snapshot.messages.at(-1)
        const startedWallMs = Date.now()
        const startedAt = new Date(startedWallMs).toISOString()

        inFlightObserverMeta.set(chatId, {
          startedAt,
          messageCount: snapshot.messages.length,
          triggerReason,
        })

        let decision: ChatObserverDecision
        try {
          decision = await deps.evaluateObserver!(
            {
              channelId: driver.id,
              chatId,
              ...(snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {}),
              criteria: policy.observer.criteria,
              ...(snapshot.matchedKeywords?.length ? { matchedKeywords: snapshot.matchedKeywords } : {}),
              ...(watermark?.tail?.length ? { tailContext: watermark.tail.slice(-2) } : {}),
              messages: snapshot.messages,
              ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
            },
            signal,
          )
        }
        catch (error) {
          inFlightObserverMeta.delete(chatId)
          const finishedWallMs = Date.now()
          const errorMessage = error instanceof Error ? error.message : String(error)
          await db.sourceState.set(
            driver.id,
            `${OBSERVER_LAST_ERROR_PREFIX}${chatId}`,
            JSON.stringify({
              error: errorMessage,
              at: now(),
            }),
            now(),
          )
          const errorRun: ChatObserverRunRecord = {
            id: randomUUID(),
            channelId: driver.id,
            chatId,
            ...(snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {}),
            startedAt,
            finishedAt: new Date(finishedWallMs).toISOString(),
            durationMs: Math.max(0, finishedWallMs - startedWallMs),
            triggerReason,
            messageCount: snapshot.messages.length,
            ...(firstMsg ? { fromMessageId: firstMsg.messageId, fromAt: normalizeIsoTimestamp(firstMsg.createdAt) } : {}),
            ...(lastMsg ? { toMessageId: lastMsg.messageId, toAt: normalizeIsoTimestamp(lastMsg.createdAt) } : {}),
            outcome: 'error',
            reason: errorMessage,
            error: errorMessage,
          }
          await recordObserverRun(driver.id, chatId, errorRun)
          lastRun = errorRun
          lastSuppressionReason = 'observer_error'
          break
        }
        finally {
          inFlightObserverMeta.delete(chatId)
        }

        const finishedWallMs = Date.now()
        const finishedAt = new Date(finishedWallMs).toISOString()
        const durationMs = Math.max(0, finishedWallMs - startedWallMs)
        const baseRun = {
          id: randomUUID(),
          channelId: driver.id,
          chatId,
          ...(snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {}),
          startedAt,
          finishedAt,
          durationMs,
          triggerReason,
          messageCount: snapshot.messages.length,
          ...(firstMsg ? { fromMessageId: firstMsg.messageId, fromAt: normalizeIsoTimestamp(firstMsg.createdAt) } : {}),
          ...(lastMsg ? { toMessageId: lastMsg.messageId, toAt: normalizeIsoTimestamp(lastMsg.createdAt) } : {}),
          ...(decision.model ? { model: decision.model } : {}),
          verdict: decision.verdict,
          ...(decision.urgency ? { urgency: decision.urgency } : {}),
          ...(decision.title ? { title: decision.title } : {}),
          ...(decision.summary ? { summary: decision.summary } : {}),
          ...(decision.keyQuotes?.length ? { keyQuotes: decision.keyQuotes } : {}),
          reason: decision.reason,
        }

        const settled = await serializeChatFlush(chatId, async () => {
          const latestBuffer = await readPassiveBuffer(driver.id, chatId)
          let remainingReady = false
          if (latestBuffer) {
            const remaining = removeSnapshotMessages(latestBuffer, consumedIds)
            if (remaining.messages.length === 0) {
              await clearPassiveBuffer(driver.id, chatId)
            }
            else {
              await writePassiveBuffer(driver.id, chatId, remaining)
              const nextNowMs = Math.max(effectiveNowMs, remaining.lastAtMs)
              remainingReady = evaluateBufferReadiness(remaining, policy, nextNowMs).ready
            }
          }

          await advanceObserverWatermark(driver.id, chatId, snapshot.messages)

          if ((directTriggerEpoch.get(chatId) ?? 0) !== epochAtStart) {
            await recordObserverSkip(chatId, 'superseded_by_direct_mention')
            const run: ChatObserverRunRecord = {
              ...baseRun,
              outcome: 'suppressed',
              suppressionReason: 'superseded_by_direct_mention',
            }
            await recordObserverRun(driver.id, chatId, run)
            return { outcome: null, reason: 'superseded_by_direct_mention', run, remainingReady }
          }

          if (decision.verdict === 'ignore') {
            await recordDismissedChitchat(driver.id, chatId, snapshot.messages, decision.reason || 'chitchat_ignored')
            const run: ChatObserverRunRecord = {
              ...baseRun,
              outcome: 'ignore',
            }
            await recordObserverRun(driver.id, chatId, run)
            return { outcome: null, reason: 'observer_ignored', run, remainingReady }
          }

          const isUrgent = decision.urgency === 'urgent'
          const keywordBypass = triggerReason === 'keyword' && policy.observer.keywordBypassCooldown !== false
          const lastSpeak = await readObserverLastSpeak(chatId)
          if (
            !manual
            && !isUrgent
            && !keywordBypass
            && policy.observer.cooldownSeconds > 0
            && lastSpeak
            && effectiveNowMs - lastSpeak.atMs < policy.observer.cooldownSeconds * 1000
          ) {
            await recordObserverSkip(chatId, 'speak_cooldown', {
              lastTriggerId: lastSpeak.triggerId,
              title: decision.title,
            })
            const run: ChatObserverRunRecord = {
              ...baseRun,
              outcome: 'suppressed',
              suppressionReason: 'speak_cooldown',
            }
            await recordObserverRun(driver.id, chatId, run)
            return { outcome: null, reason: 'speak_cooldown', run, remainingReady }
          }

          const pendingApprovals = await listPendingApprovals(driver.id)
          const sameChatPending = pendingApprovals.filter(item => item.chatId === chatId)
          if (sameChatPending.length > 0) {
            const duplicateUrgent = isUrgent
              && Boolean(decision.title?.trim())
              && sameChatPending.some(item => item.title?.trim() === decision.title?.trim())
            if (!isUrgent || duplicateUrgent) {
              const reason = duplicateUrgent ? 'duplicate_pending_approval' : 'pending_approval_exists'
              await recordObserverSkip(chatId, reason, {
                askId: sameChatPending[0]!.askId,
                title: decision.title,
              })
              const run: ChatObserverRunRecord = {
                ...baseRun,
                outcome: 'suppressed',
                suppressionReason: reason,
              }
              await recordObserverRun(driver.id, chatId, run)
              return { outcome: null, reason, run, remainingReady }
            }
          }

          const freshConfig = await deps.loadConfig()
          const freshPolicy = resolveGroupPolicy(freshConfig, chatId)
          const outcome = await emitPassiveTrigger(snapshot, freshPolicy, decision)
          if (outcome) {
            await writeObserverLastSpeak(chatId, {
              atMs: effectiveNowMs,
              at: new Date(effectiveNowMs).toISOString(),
              triggerId: outcome.triggerId,
              urgency: isUrgent ? 'urgent' : 'normal',
            })
          }
          const run: ChatObserverRunRecord = {
            ...baseRun,
            outcome: 'notify',
            ...(outcome ? { triggerId: outcome.triggerId, threadId: outcome.threadId } : {}),
          }
          await recordObserverRun(driver.id, chatId, run)
          return { outcome, reason: undefined, run, remainingReady }
        })

        if (settled.outcome)
          triggered.push(settled.outcome)
        if (settled.reason)
          lastSuppressionReason = settled.reason
        lastRun = settled.run
        if (!settled.remainingReady)
          break
      }

      return { triggered, lastSuppressionReason, ...(lastRun ? { lastRun } : {}) }
    })().finally(() => {
      inFlightObserverMeta.delete(chatId)
      if (inFlightObserver.get(chatId) === task)
        inFlightObserver.delete(chatId)
    })

    inFlightObserver.set(chatId, task)
    return task
  }

  async function landAttachments(message: ChatInboundMessage, signal?: AbortSignal): Promise<LandedInboundAttachments> {
    if (!message.attachments?.length)
      return { imagePaths: [], files: [] }
    const credentials = await deps.loadCredentials()
    const landed = await landChatAttachments({
      channelId: driver.id,
      attachments: message.attachments,
      uploadDir: deps.uploadDir,
      downloadAttachment: driver.downloadAttachment && credentials
        ? (attachment, sig) => driver.downloadAttachment!(attachment, credentials, sig)
        : undefined,
      signal,
    })
    return {
      imagePaths: landed.images.map(item => item.localPath),
      files: landed.files,
    }
  }

  function formatInboundAttachmentLines(landed: LandedInboundAttachments): string {
    return [
      formatLandedImageLines(landed.imagePaths),
      formatAttachmentLines(landed.files),
    ].filter(Boolean).join('\n')
  }

  function parseResource(value: string): ParsedChatResource {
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

  function historyItemToChannelItem(item: ChatHistoryItem | ArchivedChatMessage, fallbackUrl: string): ChannelItem {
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

  async function mapFetchedHistoryItems(
    fetched: ChatHistoryItem[],
    chatId: string,
    fallbackUrl: string,
  ): Promise<ChannelItem[]> {
    if (fetched.length === 0)
      return []
    const archived = await readChatArchive(driver.id, chatId)
    const byId = new Map(archived.map(item => [item.messageId, item]))
    return fetched.map((item) => {
      const prior = byId.get(item.messageId)
      return historyItemToChannelItem(prior ? { ...prior, ...item } : item, fallbackUrl)
    })
  }

  function triggerToChannelItem(
    trigger: Awaited<ReturnType<typeof db.trigger.findById>> & object,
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

  async function collectAndRenderChatHistory(
    params: {
      mode: ChatReadMode
      limit?: number
      scope: ChatScope
      chatId: string
      thread: ThreadRow
      fallbackUrl: string
      messageId?: string
      rootId?: string
      parentId?: string
      signal?: AbortSignal
      options?: ChatReadOptions
    },
  ): Promise<ChannelItem[]> {
    if (params.options?.pattern !== undefined)
      compileSafeSearchRegex(params.options.pattern)

    // 原生群记录是公开消息的唯一依据，不能再把已撤回的旧归档或旁听摘要合并回来。
    if (driver.id === 'ds-bot' && params.scope === 'group') {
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

    const [archived, localTriggers, dismissedRanges] = await Promise.all([
      readChatArchive(driver.id, params.chatId),
      db.trigger.listByThread(params.thread.id, 100),
      params.scope === 'group' ? readDismissedRanges(driver.id, params.chatId) : Promise.resolve([]),
    ])

    const byMessageId = new Map<string, ArchivedChatMessage>()
    for (const item of archived)
      byMessageId.set(item.messageId, item)

    const legacyBatchFallbackItems: ChannelItem[] = []
    for (const trig of [...localTriggers].reverse()) {
      if (trig.ref === 'passive_batch') {
        const trigMeta = await courier.state<ChatTriggerMeta>(driver.id, 'trigger_meta', trig.id)
        if (trigMeta?.batchMessages?.length) {
          for (const msg of trigMeta.batchMessages) {
            if (!byMessageId.has(msg.messageId)) {
              byMessageId.set(msg.messageId, {
                messageId: msg.messageId,
                senderId: msg.senderId,
                senderName: msg.senderName,
                text: msg.text,
                createdAt: normalizeIsoTimestamp(msg.createdAt),
                ...(msg.rootId ? { rootId: msg.rootId } : {}),
                ...(msg.replyToMessageId ? { replyToMessageId: msg.replyToMessageId } : {}),
                ...(msg.imagePaths?.length ? { imagePaths: msg.imagePaths } : {}),
                ...(msg.attachments?.length ? { attachments: msg.attachments } : {}),
                url: trig.url ?? params.fallbackUrl,
              })
            }
          }
        }
        else {
          const hasAnyArchived = trigMeta?.batchMessageIds?.some(id => byMessageId.has(id)) ?? false
          if (!hasAnyArchived)
            legacyBatchFallbackItems.push(triggerToChannelItem(trig, params.fallbackUrl))
        }
        continue
      }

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

    if (hasDriverCapability(driver.capabilities, 'history') && driver.fetchHistory) {
      const credentials = await deps.loadCredentials()
      if (credentials) {
        const fetched = await driver.fetchHistory(
          {
            mode: params.mode,
            scope: params.scope,
            chatId: params.chatId,
            threadId: params.thread.id,
            refId: params.thread.refId,
            messageId: params.messageId,
            rootId: params.rootId,
            parentId: params.parentId,
            limit: 100,
          },
          credentials,
          params.signal,
        )
        for (const remote of fetched) {
          const prior = byMessageId.get(remote.messageId)
          byMessageId.set(remote.messageId, {
            ...prior,
            ...remote,
            createdAt: normalizeIsoTimestamp(remote.createdAt),
          })
        }
      }
    }

    const sortedMessages = [...byMessageId.values()].sort(
      (a, b) => normalizeIsoTimestamp(a.createdAt).localeCompare(normalizeIsoTimestamp(b.createdAt)) || a.messageId.localeCompare(b.messageId),
    )

    const rendered = renderChatHistoryItems(sortedMessages, dismissedRanges, {
      ...params.options,
      fallbackUrl: params.fallbackUrl,
    })

    if (legacyBatchFallbackItems.length === 0)
      return rendered

    const filteredFallback = params.options?.pattern !== undefined
      ? (() => {
          const regex = compileSafeSearchRegex(params.options.pattern)
          return legacyBatchFallbackItems.filter(item => regex.test(item.body) || regex.test(item.actor))
        })()
      : legacyBatchFallbackItems

    const mergedById = new Map<string, ChannelItem>()
    for (const item of filteredFallback)
      mergedById.set(item.id, item)
    for (const item of rendered)
      mergedById.set(item.id, item)
    return [...mergedById.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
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
    options?: ChatReadOptions,
  ): Promise<ResourceReaded> {
    const thread = await db.thread.findById(threadId)
    if (!thread || thread.channelId !== driver.id)
      throw new ChannelError('not_found')
    const fallbackUrl = thread.url ?? `thread/${thread.id}`
    const { scope, chatId } = extractChatScopeAndId(driver.id, thread.refId)
    const rootId = platform === 'feishu' && scope === 'group' && thread.refId.includes(':')
      ? thread.refId.slice(thread.refId.indexOf(':') + 1)
      : undefined
    const items = await collectAndRenderChatHistory({
      mode: 'thread',
      scope,
      chatId,
      thread,
      fallbackUrl,
      rootId,
      signal,
      options,
    })
    return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
  }

  async function readTrigger(
    triggerId: string,
    mode: ChatReadMode = 'thread',
    offset = 0,
    limit = 50,
    signal?: AbortSignal,
    options?: ChatReadOptions,
  ): Promise<ResourceReaded> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger || trigger.channelId !== driver.id)
      throw new ChannelError('not_found')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread)
      throw new ChannelError('not_found')

    const fallbackUrl = thread.url ?? `thread/${thread.id}`
    const meta = await courier.state<ChatTriggerMeta>(driver.id, 'trigger_meta', trigger.id)
    const { scope, chatId } = meta ? { scope: meta.scope, chatId: meta.chatId } : extractChatScopeAndId(driver.id, thread.refId)
    const messageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
    const rootId = meta?.rootId ?? (platform === 'feishu' && scope === 'group' && thread.refId.includes(':') ? thread.refId.slice(thread.refId.indexOf(':') + 1) : undefined)
    const parentId = meta?.parentId ?? meta?.replyToMessageId

    if (driver.id === 'ds-bot' && thread.refId.startsWith('group:')) {
      if (scope !== 'group' || thread.refId !== `group:${chatId}`)
        throw new ChannelError('scope_denied')
      const target = mode === 'parent' ? parentId : mode === 'root' ? rootId ?? messageId : messageId
      if (!target && mode !== 'thread' && mode !== 'around')
        return { items: [], next_offset: null, next_resource: null }
      const items = await collectAndRenderChatHistory({ mode, scope, chatId, thread, fallbackUrl, messageId: target, limit, signal, options })
      return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
    }

    if (mode === 'message') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      if (trigger.ref === 'passive_batch' || !hasDriverCapability(driver.capabilities, 'history') || !driver.fetchHistory)
        return { ...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit), next_resource: null }

      const credentials = await deps.loadCredentials()
      if (!credentials || !messageId)
        return { ...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit), next_resource: null }

      const fetched = await driver.fetchHistory(
        { mode: 'message', scope, chatId, threadId: thread.id, refId: thread.refId, messageId, rootId, parentId, limit: 1 },
        credentials,
        signal,
      )
      const items = fetched.length > 0
        ? await mapFetchedHistoryItems(fetched, chatId, fallbackUrl)
        : [triggerToChannelItem(trigger, fallbackUrl)]
      return { ...courier.page(items, offset, limit), next_resource: null }
    }

    if (mode === 'parent') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      if (!parentId)
        return { items: [], next_offset: null, next_resource: null }
      if (hasDriverCapability(driver.capabilities, 'history') && driver.fetchHistory) {
        const credentials = await deps.loadCredentials()
        if (credentials) {
          const fetched = await driver.fetchHistory(
            { mode: 'parent', scope, chatId, threadId: thread.id, refId: thread.refId, messageId: parentId, rootId, parentId, limit: 1 },
            credentials,
            signal,
          )
          if (fetched.length > 0)
            return { ...courier.page(await mapFetchedHistoryItems(fetched, chatId, fallbackUrl), offset, limit), next_resource: null }
        }
      }
      const localTriggers = await db.trigger.listByRef(driver.id, parentId)
      if (localTriggers.length > 0) {
        const items = localTriggers.map(item => triggerToChannelItem(item, fallbackUrl))
        return { ...courier.page(items, offset, limit), next_resource: null }
      }
      const archived = await readChatArchive(driver.id, chatId)
      const foundParent = archived.find(item => item.messageId === parentId)
      const items = foundParent ? [historyItemToChannelItem(foundParent, fallbackUrl)] : []
      return { ...courier.page(items, offset, limit), next_resource: null }
    }

    if (mode === 'root') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      const targetId = rootId ?? messageId
      if (hasDriverCapability(driver.capabilities, 'history') && driver.fetchHistory && targetId) {
        const credentials = await deps.loadCredentials()
        if (credentials) {
          const fetched = await driver.fetchHistory(
            { mode: 'root', scope, chatId, threadId: thread.id, refId: thread.refId, messageId: targetId, rootId, parentId, limit: 1 },
            credentials,
            signal,
          )
          if (fetched.length > 0)
            return { ...courier.page(await mapFetchedHistoryItems(fetched, chatId, fallbackUrl), offset, limit), next_resource: null }
        }
      }
      if (targetId) {
        const archived = await readChatArchive(driver.id, chatId)
        const foundRoot = archived.find(item => item.messageId === targetId)
        if (foundRoot)
          return { ...courier.page([historyItemToChannelItem(foundRoot, fallbackUrl)], offset, limit), next_resource: null }
      }
      const localTriggers = await db.trigger.listByThread(thread.id, 100)
      const earliest = localTriggers.at(-1) ?? trigger
      return { ...courier.page([triggerToChannelItem(earliest, fallbackUrl)], offset, limit), next_resource: null }
    }

    const items = await collectAndRenderChatHistory({
      mode,
      scope,
      chatId,
      thread,
      fallbackUrl,
      messageId,
      rootId,
      parentId,
      signal,
      options,
    })
    return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
  }

  async function tickPassiveFlush(nowMs = Date.now()): Promise<string[]> {
    if (isPrivateOnly)
      return []
    if (!(await isEnabled()))
      return []
    const config = await deps.loadConfig()
    const buffered = await listBufferedChats(driver.id)
    const triggered: string[] = []

    for (const state of buffered) {
      if (!isGroupListened(config, state.chatId))
        continue
      const policy = resolveGroupPolicy(config, state.chatId)
      if (!policy.passiveGroupEnabled)
        continue
      if (!evaluateBufferReadiness(state, policy, nowMs).ready)
        continue

      const useObserver = policy.observer.enabled && Boolean(deps.evaluateObserver)
      if (useObserver) {
        if (inFlightObserver.has(state.chatId))
          continue
        const result = await runSingleFlightObserver(state.chatId, nowMs)
        for (const item of result.triggered)
          triggered.push(item.triggerId)
        continue
      }

      const outcome = await serializeChatFlush(state.chatId, async () => {
        const freshState = await readPassiveBuffer(driver.id, state.chatId)
        if (!freshState || !evaluateBufferReadiness(freshState, policy, nowMs).ready)
          return null
        const snapshot: PassiveGroupBufferState = { ...freshState, messages: [...freshState.messages] }
        const consumedIds = new Set(snapshot.messages.map(item => item.messageId))
        return flushRawBufferState(snapshot, policy, consumedIds)
      })
      if (outcome)
        triggered.push(outcome.triggerId)
    }
    return triggered
  }

  async function handleInteraction(action: ChatInteractionAction): Promise<ChatInteractionResult> {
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
    const config = isPrivateOnly ? undefined : await deps.loadConfig()
    let userAccess: ChatAccessDecision = { allowed: true, denied: false, isAdmin: true }
    if (action.senderId && config) {
      userAccess = checkUserAccess(config, action.senderId, await chatAdministratorsFor(driver.id, action.senderId))
    }
    if (action.senderId && action.chatId) {
      const extracted = action.threadId ? extractChatScopeAndId(driver.id, action.threadId) : undefined
      await recordChatKnownMember(driver.id, {
        senderId: action.senderId,
        senderName: action.senderName || action.senderId,
        scope: extracted?.scope ?? (isPrivateOnly ? 'direct' : 'group'),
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
        const askMeta = ask.triggerId ? await courier.state<ChatTriggerMeta>(driver.id, 'trigger_meta', ask.triggerId) : undefined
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

  async function handleInbound(message: ChatInboundMessage, signal?: AbortSignal): Promise<ChatInboundOutcome> {
    if (!(await isEnabled()))
      return { action: 'ignored', reason: 'channel_disabled' }

    await Promise.all([ownMessageIds.hydrate(), seenInboundIds.hydrate()])

    if (message.isSelf || (statusState.botId && message.senderId === statusState.botId)) {
      if (message.messageId)
        await ownMessageIds.add(message.messageId)
      return { action: 'ignored', reason: 'self_message' }
    }

    if (driver.id === 'ds-bot') {
      const address = parseDsBotChatId(message.chatId)
      if (!address || address.scope !== message.scope || address.botId !== (await deps.loadCredentials())?.appId)
        return { action: 'ignored', reason: 'wrong_thread' }
      const sender = `ds-bot:${address.botId}`
      const workPrefix = `${message.chatId}:work:`
      if (message.isBot || address.workId || message.messageId.startsWith(workPrefix) || isMeshBotSender(driver.id, message.senderId)) {
        const prefix = `${sender}:bot:`
        const caller = message.senderId.startsWith(prefix) ? message.senderId.slice(prefix.length) : ''
        const delegated = address.scope === 'direct'
          ? address.workId && message.messageId === message.chatId
          : message.isBot && message.mentionedBot && message.messageId.startsWith(workPrefix) && /^[^:\s]+$/.test(message.messageId.slice(workPrefix.length))
        if (!delegated || caller === address.botId || !/^[^:\s]+$/.test(caller) || message.nativeAnswer || message.refId)
          return { action: 'ignored', reason: 'bot_message' }
        if (!message.isBot)
          message = { ...message, isBot: true }
      }
      else if (message.senderId !== `${sender}:user`) {
        return { action: 'ignored', reason: 'user_not_allowed' }
      }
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

    if (message.isBot && driver.id !== 'ds-bot')
      return { action: 'ignored', reason: 'bot_message' }

    if (isPrivateOnly && message.scope !== 'direct')
      return { action: 'ignored', reason: 'group_unsupported' }

    const config = await deps.loadConfig()
    const quotedIds = [message.replyToMessageId, message.parentId].filter((id): id is string => Boolean(id))
    const quotedBot = quotedIds.some(id => ownMessageIds.has(id))
    const quotedAskRef = quotedIds.length > 0 ? await lookupAskMessageRef(quotedIds) : undefined
    // 引用 bot 不单独算点名：同时在 @ 别人时，这条消息是在找别人。
    const quotedBotAddressed = !message.mentionedOthers
    const effectiveMentioned = message.scope === 'direct' || message.mentionedBot || (quotedBotAddressed && (quotedBot || Boolean(quotedAskRef)))

    if (!isPrivateOnly && !message.isBot && effectiveMentioned && deps.redeemAdminBind) {
      const bindCode = extractAdminBindCode(message.text)
      if (bindCode) {
        const resolvedBindRef = defaultThreadRef(message)
        const bindThreadId = `${driver.id}:${resolvedBindRef.refId}`
        const seenAt = normalizeIsoTimestamp(message.createdAt)
        const baseCheck = evaluateChatAccess(config, {
          channelId: driver.id,
          userId: message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          administrators: await chatAdministratorsFor(driver.id, message.senderId),
        })
        await recordChatKnownMember(driver.id, {
          senderId: message.senderId,
          senderName: message.senderName || message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          ...(message.chatTitle ? { chatTitle: message.chatTitle } : {}),
          lastSeenAt: seenAt,
          ...(baseCheck.denied ? { lastDroppedReason: 'user_denied' } : {}),
        })
        if (baseCheck.denied) {
          await sendRejectionReply(message, resolvedBindRef.refId, bindThreadId, 'user_denied', signal)
          return { action: 'dropped', reason: 'user_denied', threadId: bindThreadId }
        }
        const outcome = await deps.redeemAdminBind({
          code: bindCode,
          channelId: driver.id,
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
          await sendSystemReply(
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
        await sendSystemReply(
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

    if (!isPrivateOnly && message.scope === 'group' && !isGroupListened(config, message.chatId))
      return { action: 'ignored', reason: 'group_not_listened' }

    if (platform === 'ds-bot' && !effectiveMentioned && !resolveGroupPolicy(config, message.chatId).passiveGroupEnabled)
      return { action: 'ignored', reason: 'passive_disabled' }

    const resolvedRef = defaultThreadRef(message)
    const threadId = `${driver.id}:${resolvedRef.refId}`
    const access: ChatInboundAccessDecision = isPrivateOnly
      ? { allowed: true, denied: false, role: 'admin', permission: 'admin', canReadRepo: true, canPropose: true, canDispatch: true }
      : evaluateChatAccess(config, {
          channelId: driver.id,
          userId: message.senderId,
          scope: message.scope,
          chatId: message.chatId,
          administrators: await chatAdministratorsFor(driver.id, message.senderId),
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
        await recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, reason, effectiveMentioned, seenAt)
      if (effectiveMentioned)
        await sendRejectionReply(message, resolvedRef.refId, threadId, reason, signal)
      return { action: 'dropped', reason, threadId }
    }

    const answered = !message.isBot && await tryResolveAnswerOrApproval(message, threadId, quotedAskRef, effectiveMentioned, isPrivateOnly ? undefined : config, access.canDispatch)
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

    if (effectiveMentioned) {
      const groupPolicy = message.scope === 'group' ? resolveGroupPolicy(config, message.chatId) : undefined
      const directAllowed = isPrivateOnly
        ? true
        : message.scope === 'direct'
          ? config.directEnabled
          : groupPolicy!.directEnabled
      if (!directAllowed) {
        await recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, 'direct_disabled', effectiveMentioned, seenAt)
        return { action: 'ignored', reason: 'direct_disabled', threadId }
      }

      const debounceSec = config.inboundDebounceSeconds ?? deps.defaultInboundDebounceSeconds ?? 0
      const debounceMs = Math.round(Math.max(0, debounceSec) * 1000)

      const executeDirectMessage = async (effectiveMessage: ChatInboundMessage): Promise<ChatInboundOutcome> => {
        const landed = await landAttachments(effectiveMessage, signal)
        const parts = [
          effectiveMessage.text.trim(),
          formatInboundAttachmentLines(landed),
        ].filter(Boolean)
        const fullText = parts.join('\n')
        if (!fullText)
          return { action: 'ignored', reason: 'empty_message', threadId }

        void addTypingReaction(effectiveMessage.messageId)

        const createdAt = normalizeIsoTimestamp(effectiveMessage.createdAt)
        const directTriggerId = await chatTriggerId(threadId, 'msg', effectiveMessage.messageId)
        await recordChatArchiveMessage(driver.id, effectiveMessage.chatId, {
          messageId: effectiveMessage.messageId,
          senderId: effectiveMessage.senderId,
          senderName: actorLabel,
          scope: effectiveMessage.scope,
          mentionedBot: effectiveMentioned,
          triggerId: directTriggerId,
          ...(effectiveMessage.isBot ? { isBot: true } : {}),
          ...(driver.id === 'ds-bot' ? { threadId } : {}),
          text: effectiveMessage.text,
          createdAt,
          ...(effectiveMessage.replyToMessageId ? { replyToMessageId: effectiveMessage.replyToMessageId } : {}),
          ...(effectiveMessage.rootId ? { rootId: effectiveMessage.rootId } : {}),
          ...(effectiveMessage.parentId ? { parentId: effectiveMessage.parentId } : {}),
          ...(effectiveMessage.url ? { url: effectiveMessage.url } : {}),
          ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
          ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
        })
        await recordChatRoomMeta(driver.id, {
          chatId: effectiveMessage.chatId,
          scope: effectiveMessage.scope,
          ...(effectiveMessage.chatTitle ? { title: effectiveMessage.chatTitle } : {}),
          lastMessageAt: createdAt,
          lastMessagePreview: fullText,
          lastSenderName: actorLabel,
        })

        if (effectiveMessage.scope === 'group' && !effectiveMessage.isBot) {
          clearKeywordTimer(effectiveMessage.chatId)
          directTriggerEpoch.set(effectiveMessage.chatId, (directTriggerEpoch.get(effectiveMessage.chatId) ?? 0) + 1)
          await serializeChatFlush(effectiveMessage.chatId, async () => {
            const pendingBuf = await readPassiveBuffer(driver.id, effectiveMessage.chatId)
            const directBufferedItem: BufferedChatMessage = {
              messageId: effectiveMessage.messageId,
              senderId: effectiveMessage.senderId,
              senderName: actorLabel,
              text: effectiveMessage.text,
              createdAt,
              ...(effectiveMessage.rootId ? { rootId: effectiveMessage.rootId } : {}),
              ...(effectiveMessage.replyToMessageId ? { replyToMessageId: effectiveMessage.replyToMessageId } : {}),
              ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
              ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
            }
            await advanceObserverWatermark(driver.id, effectiveMessage.chatId, [
              ...(pendingBuf?.messages ?? []),
              directBufferedItem,
            ])
            await clearPassiveBuffer(driver.id, effectiveMessage.chatId)
          })
        }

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

        const triggerId = thread.id === threadId ? directTriggerId : await chatTriggerId(thread.id, 'msg', effectiveMessage.messageId)

        await db.trigger.ingest({
          id: triggerId,
          channelId: driver.id,
          threadId: thread.id,
          kind: existingThread ? 'comment' : 'open',
          actorName: actorLabel,
          human: effectiveMessage.isBot ? 0 : 1,
          mentioned: Number(effectiveMentioned),
          text: fullText,
          url: thread.url ?? url,
          at: createdAt,
          ref: effectiveMessage.messageId,
        })

        const meta: ChatTriggerMeta = {
          messageId: effectiveMessage.messageId,
          rootId: effectiveMessage.rootId ?? (platform === 'feishu' && effectiveMessage.scope === 'group' ? effectiveMessage.messageId : undefined),
          parentId: effectiveMessage.parentId,
          replyToMessageId: effectiveMessage.replyToMessageId,
          chatId: effectiveMessage.chatId,
          scope: effectiveMessage.scope,
          senderId: effectiveMessage.senderId,
          senderRole: access.role,
          ...(effectiveMessage.round ? { round: effectiveMessage.round } : {}),
        }
        await courier.record(driver.id, 'trigger_meta', triggerId, meta)
        const inboxText = effectiveMessage.round ? `${fullText}\n\n${formatRoundContext(effectiveMessage.round)}` : fullText
        await dispatchTriggerToInbox(
          thread,
          triggerId,
          inboxText,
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

      const debounceKey = `${message.chatId}:${message.senderId.toLowerCase()}`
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
        }
      }

      const existingBatch = inboundDebounceGroups.get(debounceKey)
      if (existingBatch) {
        existingBatch.messages.push(message)
        clearTimeout(existingBatch.timer)
        const elapsed = Date.now() - existingBatch.firstAtMs
        const remainingDelay = Math.max(0, Math.min(debounceMs, INBOUND_DEBOUNCE_MAX_WINDOW_MS - elapsed))
        existingBatch.timer = setTimeout(() => {
          inboundDebounceGroups.delete(debounceKey)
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
            inboundDebounceGroups.delete(debounceKey)
            void executeDirectMessage(mergeMessages(entry.messages)).then(resolve, reject)
          }, debounceMs),
        }
        entry.timer.unref?.()
        inboundDebounceGroups.set(debounceKey, entry)
      })
    }

    if (message.scope !== 'group') {
      if (message.text.trim()) {
        const directAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(driver.id, message.chatId, {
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
        await recordChatRoomMeta(driver.id, {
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
    if (!policy.passiveGroupEnabled) {
      const landed = await landAttachments(message, signal)
      if (message.text.trim() || landed.imagePaths.length > 0 || landed.files.length > 0) {
        const groupAt = normalizeIsoTimestamp(message.createdAt)
        await recordChatArchiveMessage(driver.id, message.chatId, {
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
        await recordChatRoomMeta(driver.id, {
          chatId: message.chatId,
          scope: 'group',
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

    const landed = await landAttachments(message, signal)
    const passiveText = [message.text.trim(), formatInboundAttachmentLines(landed)].filter(Boolean).join('\n')
    if (!passiveText && landed.imagePaths.length === 0 && landed.files.length === 0)
      return { action: 'ignored', reason: 'empty_message' }

    const createdAt = normalizeIsoTimestamp(message.createdAt)
    await recordChatArchiveMessage(driver.id, message.chatId, {
      messageId: message.messageId,
      senderId: message.senderId,
      senderName: actorLabel,
      scope: 'group',
      text: passiveText,
      createdAt,
      ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
      ...(message.rootId ? { rootId: message.rootId } : {}),
      ...(message.parentId ? { parentId: message.parentId } : {}),
      ...(message.url ? { url: message.url } : {}),
      ...(landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {}),
      ...(landed.files.length > 0 ? { attachments: landed.files } : {}),
    })
    await recordChatRoomMeta(driver.id, {
      chatId: message.chatId,
      scope: 'group',
      ...(message.chatTitle ? { title: message.chatTitle } : {}),
      lastMessageAt: createdAt,
      lastMessagePreview: message.text.trim()
        ? message.text
        : formatAttachmentPreview(landed.files, landed.imagePaths.length) || formatInboundAttachmentLines(landed),
      lastSenderName: actorLabel,
    })

    const defaultGroupThreadId = `${driver.id}:${platform === 'feishu' ? message.chatId : `group:${message.chatId}`}`
    const matchedKeywords = matchTriggerKeywords(passiveText, policy.observer.criteria.triggerKeywords)
    const bufferedStep = await serializeChatFlush(message.chatId, async () => {
      const current = await readPassiveBuffer(driver.id, message.chatId)
      const appended = appendBufferedMessage(
        current ? { ...current, chatId: message.chatId } : { chatId: message.chatId, firstAtMs: 0, lastAtMs: 0, anchorMessageId: message.messageId, messages: [] },
        {
          messageId: message.messageId,
          senderId: message.senderId,
          senderName: actorLabel,
          text: passiveText,
          createdAt,
          rootId: message.rootId,
          replyToMessageId: message.replyToMessageId,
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
      await writePassiveBuffer(driver.id, message.chatId, next)
      const effectiveNowMs = next.lastAtMs
      const readiness = evaluateBufferReadiness(next, policy, effectiveNowMs)
      return { next, effectiveNowMs, readiness }
    })

    if (!bufferedStep.readiness.ready) {
      if (bufferedStep.readiness.reason === 'keyword_coalesce' && policy.observer.enabled && deps.evaluateObserver) {
        const coalesceMs = (policy.observer.keywordCoalesceSeconds ?? DEFAULT_KEYWORD_COALESCE_SECONDS) * 1000
        const firstHitMs = bufferedStep.next.keywordMatchedAtMs ?? Date.now()
        const maxRemainingMs = Math.max(0, Math.max(coalesceMs, 8_000) - (Date.now() - firstHitMs))
        scheduleKeywordFlush(message.chatId, Math.min(coalesceMs, maxRemainingMs))
      }
      return { action: 'buffered', ...(bufferedStep.readiness.reason === 'keyword_coalesce' ? { reason: 'keyword_coalesce' } : {}), threadId: defaultGroupThreadId }
    }
    clearKeywordTimer(message.chatId)

    const useObserver = policy.observer.enabled && Boolean(deps.evaluateObserver)
    if (useObserver) {
      if (inFlightObserver.has(message.chatId))
        return { action: 'buffered', threadId: defaultGroupThreadId }

      const result = await runSingleFlightObserver(message.chatId, bufferedStep.effectiveNowMs, signal)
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

    const flushed = await serializeChatFlush(message.chatId, async () => {
      const freshState = await readPassiveBuffer(driver.id, message.chatId)
      if (!freshState)
        return null
      const effectiveNowMs = freshState.lastAtMs
      if (!evaluateBufferReadiness(freshState, policy, effectiveNowMs).ready)
        return null
      const snapshot: PassiveGroupBufferState = { ...freshState, messages: [...freshState.messages] }
      const consumedIds = new Set(snapshot.messages.map(item => item.messageId))
      return flushRawBufferState(snapshot, policy, consumedIds)
    })
    if (flushed)
      return { action: 'triggered', triggerId: flushed.triggerId, threadId: flushed.threadId }

    return { action: 'buffered', threadId: defaultGroupThreadId }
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
      const receipt = await courier.state<ChatDeliveryReceipt>(driver.id, receiptKey, `receipt:${row.id}`)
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
      const request: ChatOutboundRequest = {
        inboxId: current.id,
        kind: 'notice',
        scope: targetType === 'bot' ? 'direct' : 'group',
        chatId: targetType === 'bot' ? `dm:${current.targetId}` : String(current.targetId),
        threadId: '',
        refId: '',
        triggerId: '',
        text: current.message,
        rawMessage: current.message,
        target: { type: targetType, id: String(current.targetId) },
      }
      await db.inbox.markSending(current.id)
      posting = true
      const sent = activeHandle?.send
        ? await activeHandle.send(request, signal)
        : await driver.send(request, credentials, signal)
      await courier.record(driver.id, receiptKey, `receipt:${current.id}`, { remoteId: sent.remoteId, url: sent.url, at: now() } satisfies ChatDeliveryReceipt)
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
    const deliver = async (): Promise<DeliveryResult> => {
      let row = await db.inbox.findById(inboxId)
      if (!row)
        return { ok: false, reason: 'unknown_delivery' }
      if (row.status === 'done')
        return { ok: true }
      if (row.status === 'cancelled')
        return { ok: false, reason: 'delivery_superseded' }
      if (row.type === 'user' && row.kind === 'notice' && row.replyPurpose === 'notice' && !row.triggerId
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
          if (row.kind === 'ask' && ticket && ['done', 'completed', 'cancelled'].includes(ticket.status))
            throw new ChannelError('delivery_superseded')
          if (!ticket)
            throw new ChannelError('scope_denied')
          if (ticket.paused)
            throw new ChannelError('human_paused')
          if (!(await db.ticketThread.listTicketIds(thread.id)).includes(ticket.id))
            throw new ChannelError('unsubscribed_thread')
        }

        const receipt = await courier.state<ChatDeliveryReceipt>(driver.id, thread.refId, `receipt:${row.id}`)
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
          // 永久失败的行若继续挡路，会把同会话后续回复永久堵死。
          if (previous.id === row.id || previous.seq >= row.seq || previous.ticketId !== row.ticketId || previous.status !== 'pending' || (previous.deliveryState !== 'sending' && previous.deliveryError !== 'publishing'))
            continue
          const priorThread = previous.threadId ?? (previous.triggerId ? (await db.trigger.findById(previous.triggerId))?.threadId : undefined)
          if (priorThread === thread.id && !(await courier.state<ChatDeliveryReceipt>(driver.id, thread.refId, `receipt:${previous.id}`))) {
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

        const meta = await courier.state<ChatTriggerMeta>(driver.id, 'trigger_meta', trigger.id)
        const { scope, chatId } = meta ? { scope: meta.scope, chatId: meta.chatId } : extractChatScopeAndId(driver.id, thread.refId)
        const replyToMessageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
        const rootId = meta?.rootId ?? (platform === 'feishu' && scope === 'group' && thread.refId.includes(':') ? thread.refId.slice(thread.refId.indexOf(':') + 1) : undefined)

        const config = isPrivateOnly ? undefined : await deps.loadConfig().catch(() => undefined)
        const isMemberDirectApproval = Boolean(
          approval
          && scope === 'direct'
          && approval.requesterId
          && config
          && !checkUserAccess(
            config,
            approval.requesterId,
            await chatAdministratorsFor(driver.id, approval.requesterId),
            driver.id,
          ).isAdmin,
        )

        let outboundKind: ChatOutboundRequest['kind'] = 'notice'
        let text = current.message
        const reply = platform === 'ds-bot' && scope === 'group'
          ? `请点击「回复」引用这条消息，或直接 @${activeHandle?.status?.().botName || statusState.botName || 'Mesh'} `
          : platform === 'ds-bot' || platform === 'qq' ? '请点击「回复」引用这条消息' : hasDriverCapability(driver.capabilities, 'quote') ? '请引用这条消息' : '请直接'
        if (approval) {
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
        }>(driver.id, 'reply_meta', current.id)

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
          ...(approval && !isMemberDirectApproval ? { approval } : {}),
          ...(driver.id === 'ds-bot' && scope === 'direct' && outboundKind === 'ask' ? { question: await loadQuestion(current.id) } : {}),
          ...(replyMeta?.mentionUserIds?.length ? { mentionUserIds: replyMeta.mentionUserIds } : {}),
          ...(replyMeta?.cardMode ? { cardMode: replyMeta.cardMode } : {}),
        }

        await db.inbox.markSending(current.id)
        posting = true

        const sent = activeHandle?.send
          ? await activeHandle.send(request, signal)
          : await driver.send(request, credentials, signal)

        void clearTypingReaction(replyToMessageId)

        if (isMemberDirectApproval && approval && config) {
          const globalAdmins = await chatAdministratorsFor(driver.id)
          const adminIds = collectReachableAdminIds(driver.id, config, globalAdmins)
          const requesterLine = approval.requesterName ? `发起人：${approval.requesterName}（私聊）\n` : ''
          const titleLine = approval.title ? `【建单确认】${approval.title}` : '【建单确认】检测到可跟进事项'
          const bodyLine = approval.summary || current.message
          const adminText = `${titleLine}\n${requesterLine}${bodyLine}\n\n${reply}回复「同意」确认建单，或回复「忽略」取消。`
          const adminNotices: ChatApprovalAdminNotice[] = []
          for (const adminId of adminIds) {
            if (adminId.toLowerCase() === chatId.toLowerCase())
              continue
            const adminRefId = platform === 'feishu' ? `dm:${adminId}` : `c2c:${adminId}`
            const adminThreadId = `${driver.id}:${adminRefId}`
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
            catch {
              // 单个管理员主动私信失败不阻断其他管理员与面板待办
            }
          }
          if (adminNotices.length > 0)
            await attachApprovalAdminNotices(driver.id, current.id, adminNotices)
        }

        const remoteIds = [sent.remoteId, ...sent.remoteIdAliases ?? []].filter(Boolean)
        const nativeQuestion = driver.id === 'ds-bot' && sent.remoteId?.startsWith('question:')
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
          if (driver.id === 'ds-bot' && !nativeQuestion) {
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
          ...(driver.id === 'ds-bot' ? { threadId: thread.id } : {}),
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

        const savedReceipt: ChatDeliveryReceipt = {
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
            await courier.record(driver.id, thread.refId, `receipt:${row.id}`, { remoteId: '', gone: true, at: now() } satisfies ChatDeliveryReceipt)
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

  async function connectInternal(credentials: ChatCredentials, signal?: AbortSignal): Promise<void> {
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
    for (const timer of keywordCoalesceTimers.values())
      clearTimeout(timer)
    keywordCoalesceTimers.clear()
    for (const batch of inboundDebounceGroups.values()) {
      clearTimeout(batch.timer)
      batch.resolve({ action: 'ignored', reason: 'channel_stopped' })
    }
    inboundDebounceGroups.clear()
    pendingTypingReactions.clear()

    const controller = connectController
    connectController = null
    controller?.abort(new Error('chat_channel_stopped'))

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
    driver,

    connectionStatus(): ChatDriverStatus {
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
      if (await isEnabled())
        await tickPassiveFlush()
    },

    tickPassiveFlush,

    async getObserverRuntimeState(nowMs = Date.now()): Promise<ChatChannelObserverRuntimeState> {
      const config = await deps.loadConfig()
      await budgetTracker.hydrate(nowMs)
      const evaluating: Record<string, ChatObserverEvaluatingState> = {}
      for (const [id, meta] of inFlightObserverMeta)
        evaluating[id] = { ...meta }
      return {
        budget: budgetTracker.snapshot(config.observer.hourlyBudget, nowMs),
        evaluating,
      }
    },

    async triggerManualObserver(chatId: string, signal?: AbortSignal): Promise<ChatManualObserverResult> {
      const trimmed = chatId.trim()
      if (!trimmed)
        throw new TypeError('invalid_chat_id')
      if (!deps.evaluateObserver)
        return { status: 'error', reason: 'observer_unavailable' }
      const currentBuffer = await readPassiveBuffer(driver.id, trimmed)
      if (!currentBuffer || currentBuffer.messages.length === 0)
        return { status: 'empty_buffer', reason: 'no_buffered_messages' }
      const result = await runSingleFlightObserver(trimmed, Date.now(), signal, { manual: true })
      const latestTrigger = result.triggered.at(-1)
      if (latestTrigger) {
        return {
          status: 'triggered',
          triggerId: latestTrigger.triggerId,
          threadId: latestTrigger.threadId,
          ...(result.lastRun ? { run: result.lastRun } : {}),
        }
      }
      if (result.lastSuppressionReason === 'observer_error') {
        return {
          status: 'error',
          reason: result.lastRun?.error ?? 'observer_error',
          ...(result.lastRun ? { run: result.lastRun } : {}),
        }
      }
      if (result.lastSuppressionReason === 'observer_ignored') {
        return {
          status: 'ignored',
          reason: result.lastRun?.reason ?? 'observer_ignored',
          ...(result.lastRun ? { run: result.lastRun } : {}),
        }
      }
      return {
        status: 'suppressed',
        reason: result.lastSuppressionReason ?? 'suppressed',
        ...(result.lastRun ? { run: result.lastRun } : {}),
      }
    },

    handleInteraction,
    handleInbound,
    reactMessage,

    async syncApprovalDecision(summary: ChatApprovalSummary, options?: { excludeMessageId?: string }): Promise<void> {
      const credentials = await deps.loadCredentials().catch(() => null)
      if (!credentials)
        return
      const exclude = options?.excludeMessageId?.trim() || ''
      const statusText = summary.status === 'approved'
        ? (summary.decidedBy ? `已允许建单 · 操作人：${summary.decidedBy}` : '已允许建单')
        : (summary.decidedBy ? `已忽略建单请求 · 操作人：${summary.decidedBy}` : '已忽略建单请求')

      const updater = activeHandle?.updateMessage
        ? (messageId: string, card: unknown) => activeHandle!.updateMessage!(messageId, card)
        : (driver.updateMessage ? (messageId: string, card: unknown) => driver.updateMessage!(messageId, card, credentials) : null)

      if (updater && driver.buildApprovalDecisionCard) {
        const card = driver.buildApprovalDecisionCard(summary, statusText)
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
          catch {
            // 卡片同步失败不影响审批落盘
          }
        }
      }

      if (summary.scope === 'direct' && summary.chatId && summary.requesterId && (summary.adminNotices?.length || summary.decidedBy)) {
        const config = isPrivateOnly ? undefined : await deps.loadConfig().catch(() => undefined)
        const requesterIsAdmin = config
          ? checkUserAccess(config, summary.requesterId, await chatAdministratorsFor(driver.id, summary.requesterId), driver.id).isAdmin
          : false
        if (!requesterIsAdmin) {
          const title = summary.title?.trim() || '待确认事项'
          const actor = summary.decidedBy?.trim() || '管理员'
          const noticeText = summary.status === 'approved'
            ? `管理员（${actor}）已批准你的提案「${title}」，正在安排处理。`
            : `管理员（${actor}）已暂缓/忽略你的提案「${title}」。`
          const refId = platform === 'feishu' ? `dm:${summary.chatId}` : `c2c:${summary.chatId}`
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
            const sent = activeHandle?.send
              ? await activeHandle.send(notifyReq)
              : await driver.send(notifyReq, credentials)
            if (sent.remoteId)
              await ownMessageIds.add(sent.remoteId)
          }
          catch {
            // 通知原发起人失败不影响审批状态
          }
        }
      }
    },

    async probe(_projectId: string, signal?: AbortSignal): Promise<ChannelIdentity> {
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
      options?: ChatReadOptions,
    ): Promise<ResourceReaded> {
      const parsed = parseResource(resource)
      if (parsed.kind === 'thread')
        return readThread(parsed.threadId, offset, limit, signal, options)
      return readTrigger(parsed.triggerId, options?.mode ?? 'thread', offset, limit, signal, options)
    },

    publish,

    async flush(signal?: AbortSignal): Promise<({ id: string } & DeliveryResult)[]> {
      signal?.throwIfAborted()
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
