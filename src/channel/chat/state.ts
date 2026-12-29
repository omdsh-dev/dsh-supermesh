import type { ThreadRow } from '@/channel/_shared/types'
import type { BufferedChatMessage } from '@/channel/chat/buffer'
import type { HourlyBudgetTracker } from '@/channel/chat/observer'
import type {
  ChatAttachmentRecord,
  ChatChannelDeps,
  ChatCredentials,
  ChatDriver,
  ChatDriverHandle,
  ChatDriverStatus,
  ChatInboundMessage,
  ChatInboundOutcome,
  ChatObserverDecision,
  ChatObserverEvaluatingState,
} from '@/channel/chat/types'
import type {
  ChatActorRole,
  ChatGroupMode,
  ChatObserverRunRecord,
  ChatObserverUrgency,
  ChatScope,
} from '@/types/chat'
import { now } from '@/channel/_shared/primitives'
import { extractChatScopeAndId } from '@/channel/chat/config'
import { formatAttachmentLines, formatFailedImageLines, formatLandedImageLines, landChatAttachments } from '@/channel/chat/media'
import { db } from '@/database'
import { processing } from '@/service/processing'
import { triggerRouting } from '@/service/trigger-routing'
import { formatActorDisplay, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export const FIFO_LIMIT = 256
export const OWN_MESSAGES_STATE_KEY = 'own_messages'
export const SEEN_INBOUND_STATE_KEY = 'seen_inbound'
export const PARTICIPATED_THREADS_STATE_KEY = 'participated_threads'
export const ASK_MSG_PREFIX = 'ask_msg:'
export const OBSERVER_LAST_SPEAK_PREFIX = 'observer_last_speak:'
export const OBSERVER_LAST_SKIP_PREFIX = 'observer_last_skip:'
export const OBSERVER_LAST_ERROR_PREFIX = 'observer_last_error:'
export const MAX_CHAINED_OBSERVER_STEPS = 5
export const BUDGET_SKIP_RUN_DEDUP_MS = 5 * 60_000
export const REJECTION_REPLY_COOLDOWN_MS = 10_000
export const INBOUND_DEBOUNCE_MAX_WINDOW_MS = 6_000

export interface PendingInboundDebounce {
  messages: ChatInboundMessage[]
  firstAtMs: number
  timer: ReturnType<typeof setTimeout>
  resolve: (outcome: ChatInboundOutcome) => void
  reject: (error: unknown) => void
}

export interface ChatTriggerMeta {
  messageId?: string
  rootId?: string
  parentId?: string
  replyToMessageId?: string
  platformThreadId?: string
  chatId: string
  scope: ChatScope
  chatMode?: ChatGroupMode
  senderId?: string
  senderRole?: ChatActorRole
  batchMessageIds?: string[]
  batchMessages?: BufferedChatMessage[]
  observerDecision?: ChatObserverDecision
}

export interface StoredObserverSpeakState {
  atMs: number
  at: string
  triggerId: string
  urgency: ChatObserverUrgency
}

export interface SingleFlightStepResult {
  triggered: { triggerId: string, threadId: string }[]
  lastSuppressionReason?: string
  lastRun?: ChatObserverRunRecord
}

export interface ChatDeliveryReceipt {
  remoteId: string
  url?: string | null
  gone?: boolean
  at: string
}

export interface LandedInboundAttachments {
  imagePaths: string[]
  files: ChatAttachmentRecord[]
  imageErrors?: Array<{ fileName?: string, error: string }>
}

export interface StoredAskMessageRef {
  askId: string
  kind: 'ask' | 'approval'
  threadId: string
  triggerId: string
  createdAt: string
}

export type ParsedChatResource
  = | { kind: 'thread', threadId: string }
    | { kind: 'trigger', triggerId: string }

export interface ChatRuntimeContext {
  readonly driver: ChatDriver
  readonly deps: ChatChannelDeps
  readonly targetRole: 'reception' | 'orchestrator'
  readonly privateOnly: boolean
  readonly ownMessageIds: BoundedFifoSet
  readonly seenInboundIds: BoundedFifoSet
  readonly participatedThreadIds: BoundedFifoSet
  readonly budgetTracker: HourlyBudgetTracker
  readonly chatFlushLocks: Map<string, Promise<unknown>>
  readonly inFlightObserver: Map<string, Promise<SingleFlightStepResult>>
  readonly inFlightObserverMeta: Map<string, ChatObserverEvaluatingState>
  readonly lastBudgetRunLogMs: Map<string, number>
  readonly directTriggerEpoch: Map<string, number>
  readonly publishLocks: Map<string, Promise<void>>
  readonly lastRejectionReplyMs: Map<string, number>
  readonly keywordCoalesceTimers: Map<string, ReturnType<typeof setTimeout>>
  readonly inboundDebounceGroups: Map<string, PendingInboundDebounce>
  readonly pendingTypingReactions: Map<string, string>
  getActiveHandle: () => ChatDriverHandle | null
  setActiveHandle: (handle: ChatDriverHandle | null) => void
  getActiveCredentials: () => ChatCredentials | null
  setActiveCredentials: (creds: ChatCredentials | null) => void
  getStatusState: () => ChatDriverStatus
  setStatusState: (next: ChatDriverStatus) => void
  updateStatus: (patch: ChatDriverStatus) => void
  isEnabled: () => Promise<boolean>
  resolveMainAgentId: () => Promise<string | null>
  wakeMailboxes: () => Promise<void>
  wakeAnswerMailboxes: () => Promise<void>
  serializeChatFlush: <T>(chatId: string, fn: () => Promise<T>) => Promise<T>
  clearKeywordTimer: (chatId: string) => void
}

export function normalizeIsoTimestamp(value: string | undefined): string {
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

export function sameCredentials(left: ChatCredentials | null, right: ChatCredentials | null): boolean {
  if (!left || !right)
    return left === right
  return left.appId === right.appId && left.appSecret === right.appSecret && (left.domain ?? '') === (right.domain ?? '')
}

export function serializeByKey<T>(
  locks: Map<string, Promise<unknown>>,
  key: string,
  fn: () => Promise<T>,
): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve()
  const next = prev.then(fn)
  const barrier = next.then(() => undefined, () => undefined)
  locks.set(key, barrier)
  return next.finally(() => {
    if (locks.get(key) === barrier)
      locks.delete(key)
  })
}

export class BoundedFifoSet {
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

export function defaultTitle(driverName: string, scope: ChatScope, label: string, body: string): string {
  const snippet = sanitizeChatText(body).replace(/\s+/g, ' ').trim().slice(0, 40)
  const prefix = `${driverName}${scope === 'direct' ? '私聊' : '群聊'}`
  const cleanLabel = formatActorDisplay(label)
  return snippet ? `${prefix}：${snippet}` : cleanLabel ? `${prefix} (${cleanLabel})` : prefix
}

export function formatDirectRef(driver: ChatDriver, chatId: string): string {
  return driver.facets.threading?.formatDirectRef(chatId) ?? `c2c:${chatId}`
}

export function formatGroupRef(driver: ChatDriver, chatId: string, rootId?: string): string {
  const threading = driver.facets.threading
  if (threading)
    return threading.formatGroupRef(chatId, threading.perMessageRoot ? rootId : undefined)
  return `group:${chatId}`
}

export function parseRootId(driver: ChatDriver, refId: string): string | undefined {
  const threading = driver.facets.threading
  if (threading)
    return threading.parseRef(refId).rootId
  return undefined
}

export function resolveThreadRef(driver: ChatDriver, message: ChatInboundMessage): { refId: string, title: string, url?: string } {
  const cleanChatTitle = message.chatTitle ? sanitizeChatTitle(message.chatTitle) : ''
  const threading = driver.facets.threading
  if (threading?.resolveThreadRef) {
    const resolved = threading.resolveThreadRef(message)
    const resolvedTitle = resolved.title ? sanitizeChatTitle(resolved.title) : ''
    return {
      refId: resolved.refId,
      title: resolvedTitle || cleanChatTitle || defaultTitle(driver.name, message.scope, message.senderName || message.chatId, message.text),
      url: resolved.url ?? message.url,
    }
  }
  if (message.refId) {
    return {
      refId: message.refId,
      title: cleanChatTitle || defaultTitle(driver.name, message.scope, message.senderName || message.chatId, message.text),
      url: message.url,
    }
  }
  if (message.scope === 'direct') {
    return {
      refId: formatDirectRef(driver, message.chatId),
      title: cleanChatTitle || defaultTitle(driver.name, 'direct', message.senderName || message.chatId, message.text),
      url: message.url,
    }
  }
  const anchor = threading?.perMessageRoot ? (message.rootId || message.messageId) : undefined
  return {
    refId: formatGroupRef(driver, message.chatId, anchor),
    title: cleanChatTitle || defaultTitle(driver.name, 'group', message.chatId, message.text),
    url: message.url,
  }
}

export function chatTriggerId(threadId: string, kind: 'msg' | 'batch', messageId: string): string {
  return `${threadId}:${kind}:${messageId}`
}

export async function lookupAskMessageRef(channelId: string, remoteIds: readonly string[]): Promise<StoredAskMessageRef | undefined> {
  for (const remoteId of remoteIds) {
    if (!remoteId)
      continue
    const row = await db.sourceState.find(channelId, `${ASK_MSG_PREFIX}${remoteId}`)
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

export async function resolveEffectiveProjectId(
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

export async function landInboundAttachments(
  ctx: ChatRuntimeContext,
  message: ChatInboundMessage,
  signal?: AbortSignal,
): Promise<LandedInboundAttachments> {
  if (!message.attachments?.length)
    return { imagePaths: [], files: [] }
  const credentials = await ctx.deps.loadCredentials()
  const download = ctx.driver.facets.media?.download
  const landed = await landChatAttachments({
    channelId: ctx.driver.id,
    attachments: message.attachments,
    uploadDir: ctx.deps.uploadDir,
    downloadAttachment: download && credentials
      ? (attachment, sig) => download(attachment, credentials, sig)
      : undefined,
    signal,
  })
  return {
    imagePaths: landed.images.map(item => item.localPath),
    files: landed.files,
    ...(landed.imageErrors?.length ? { imageErrors: landed.imageErrors } : {}),
  }
}

export function formatInboundAttachmentLines(landed: LandedInboundAttachments): string {
  return [
    formatLandedImageLines(landed.imagePaths),
    formatFailedImageLines(landed.imageErrors),
    formatAttachmentLines(landed.files),
  ].filter(Boolean).join('\n')
}

export async function coalesceUnreadPassiveOrchestratorInbox(
  ctx: ChatRuntimeContext,
  threadId: string,
  chatId: string,
  newInboxId: string,
  doneAt: string,
): Promise<void> {
  const pending = await db.inbox.listPending(ctx.targetRole)
  for (const prior of pending) {
    if (prior.id === newInboxId || prior.kind !== 'trigger' || prior.readAt !== null)
      continue
    const sameThread = prior.threadId === threadId
    const sameGroupChat = !sameThread
      && Boolean(chatId && prior.threadId?.startsWith(`${ctx.driver.id}:`))
      && (() => {
        const extracted = extractChatScopeAndId(ctx.driver.id, prior.threadId!)
        return extracted.scope === 'group' && extracted.chatId === chatId
      })()
    if (!sameThread && !sameGroupChat)
      continue
    const priorTrigger = prior.triggerId ? await db.trigger.findById(prior.triggerId) : undefined
    if (priorTrigger && priorTrigger.channelId === ctx.driver.id && priorTrigger.mentioned === 0 && priorTrigger.ref === 'passive_batch')
      await db.inbox.markDone(prior.id, doneAt)
  }
}

export async function dispatchTriggerToInbox(
  ctx: ChatRuntimeContext,
  thread: ThreadRow,
  triggerId: string,
  body: string,
  createdAt: string,
  mentioned: boolean,
  isPassiveBatch: boolean,
  chatId?: string,
  passedReason?: string,
): Promise<void> {
  if (await processing.isPaused()) {
    await triggerRouting.recordDeferred(triggerId)
    return
  }
  if (!isPassiveBatch && thread.triage === 'ignored' && !mentioned) {
    await triggerRouting.recordRejected(triggerId, 'ignored_thread', now())
    return
  }
  await triggerRouting.recordAdmitted(triggerId, passedReason ?? (isPassiveBatch ? '群聊旁听聚合，进入评估' : mentioned ? '群聊 @ 提及，通过渠道准入' : '私聊消息，通过渠道准入'), now())

  if (!isPassiveBatch && await triggerRouting.dispatchToSubscribedTickets(triggerId, thread, thread.title, body)) {
    await ctx.wakeMailboxes()
    return
  }

  const mainAgentId = thread.mainAgentId ?? await ctx.resolveMainAgentId()
  const inboxId = `${triggerId}:inbox:${ctx.targetRole === 'orchestrator' ? 'main' : ctx.targetRole}`
  if (isPassiveBatch)
    await coalesceUnreadPassiveOrchestratorInbox(ctx, thread.id, chatId ?? '', inboxId, createdAt)

  await triggerRouting.deliver(triggerId, [{
    target: { key: ctx.targetRole === 'orchestrator' ? 'main' : ctx.targetRole, type: ctx.targetRole, ...(mainAgentId ? { mainAgentId } : {}), projectId: thread.projectId, ticketId: null },
    inboxId,
    origin: 'channel',
    kind: 'trigger',
    message: body,
    title: thread.title,
    threadId: thread.id,
    reason: isPassiveBatch ? '群聊旁听聚合，发给主编排评估' : '发给主编排评估归属',
  }], '进入评估：主编排', now())

  await ctx.wakeMailboxes()
}
