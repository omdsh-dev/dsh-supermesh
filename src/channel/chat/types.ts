import type { UserQuestion } from '@/channel/_shared/question'
import type { ChannelAdapter, ResourceReaded } from '@/channel/_shared/types'
import type { RedeemAdminBindOutcome, RedeemAdminBindTokenInput } from '@/channel/chat/admin-bind'
import type { BufferedChatMessage } from '@/channel/chat/buffer'
import type {
  ChatApprovalSummary,
  ChatCapability,
  ChatChannelConfig,
  ChatChannelId,
  ChatConnectionStatus,
  ChatObserverBudgetSnapshot,
  ChatObserverCriteria,
  ChatObserverRunRecord,
  ChatObserverTriggerReason,
  ChatObserverUrgency,
  ChatObserverVerdictKind,
  ChatScope,
} from '@/types/chat'

export interface ChatCredentials {
  appId: string
  appSecret: string
  domain?: string
}

export interface ChatAttachment {
  kind: 'image' | 'file' | 'audio' | 'video'
  url?: string
  fileKey?: string
  messageId?: string
  fileName?: string
  mimeType?: string
  size?: number
}

export interface ChatAttachmentRecord {
  kind: 'file' | 'audio' | 'video'
  fileName?: string
  mimeType?: string
  size?: number
  localPath?: string
  error?: string
}

export interface ChatInboundMessage {
  eventId?: string
  messageId: string
  scope: ChatScope
  chatId: string
  chatTitle?: string
  senderId: string
  senderName: string
  isBot?: boolean
  isSelf?: boolean
  mentionedBot: boolean
  /** 这条消息 @ 了 bot 以外的人（@all 不算）：引用 bot 时用来区分是在对 bot 说话还是在找别人。 */
  mentionedOthers?: boolean
  text: string
  replyText?: string
  nativeAnswer?: boolean
  attachments?: ChatAttachment[]
  replyToMessageId?: string
  rootId?: string
  parentId?: string
  refId?: string
  url?: string
  createdAt: string
  raw?: Record<string, unknown>
  round?: ChatRoundContext
}

export interface ChatRoundOrderSeat {
  id: string
  name: string
  self?: boolean
  status?: string
}

export interface ChatRoundMessage {
  seq: number
  speaker: string
  text: string
  isBot?: boolean
  self?: boolean
  createdAt?: string
}

export interface ChatRoundContext {
  mode: 'ordered' | 'direct'
  startSeq: number
  seat?: { index: number, total: number }
  order: ChatRoundOrderSeat[]
  messages: ChatRoundMessage[]
  previousRound?: { from: number, to: number }
}

export interface ChatInteractionAction {
  actionId?: string
  askId: string
  decision: 'approve' | 'reject' | 'answer'
  answerText?: string
  senderId: string
  senderName?: string
  chatId?: string
  messageId?: string
  triggerId?: string
  threadId?: string
  createdAt?: string
}

export interface ChatInteractionResult {
  ok: boolean
  status: 'approved' | 'rejected' | 'answered' | 'already_decided' | 'denied' | 'not_found'
  summary?: ChatApprovalSummary
  answerText?: string
  question?: string
  reason?: string
}

export interface ChatOutboundRequest {
  inboxId: string
  kind: 'notice' | 'ask' | 'approval'
  scope: ChatScope
  chatId: string
  threadId: string
  refId: string
  triggerId: string
  text: string
  rawMessage: string
  question?: UserQuestion
  replyToMessageId?: string
  rootId?: string
  approval?: ChatApprovalSummary
  target?: { type: 'bot' | 'group', id: string }
  mentionUserIds?: string[]
  cardMode?: 'auto' | 'text' | 'card'
}

export interface ChatOutboundResult {
  remoteId: string
  remoteIdAliases?: string[]
  url?: string
  usedFallback?: boolean
}

export type ChatReadMode = 'message' | 'thread' | 'around' | 'root' | 'parent'

export interface ChatReadOptions {
  includeDismissed?: boolean
  pattern?: string
  latest?: boolean
  mode?: ChatReadMode
}

export interface ChatObserverEvaluatingState {
  startedAt: string
  messageCount: number
  triggerReason: ChatObserverTriggerReason
}

export interface ChatChannelObserverRuntimeState {
  budget: ChatObserverBudgetSnapshot
  evaluating: Record<string, ChatObserverEvaluatingState>
}

export interface ChatManualObserverResult {
  status: 'triggered' | 'ignored' | 'suppressed' | 'empty_buffer' | 'error'
  run?: ChatObserverRunRecord
  triggerId?: string
  threadId?: string
  reason?: string
}

export interface ChatObserverInput {
  channelId: ChatChannelId
  chatId: string
  chatTitle?: string
  criteria: ChatObserverCriteria
  matchedKeywords?: string[]
  tailContext?: BufferedChatMessage[]
  messages: BufferedChatMessage[]
  defaultProjectId?: string
}

export interface ChatObserverDecision {
  verdict: ChatObserverVerdictKind
  urgency?: ChatObserverUrgency
  title?: string
  summary?: string
  keyQuotes?: string[]
  reason: string
  model?: string
}

export type ChatObserverEvaluator = (
  input: ChatObserverInput,
  signal?: AbortSignal,
) => Promise<ChatObserverDecision>

export interface ChatHistoryQuery {
  mode: ChatReadMode
  scope: ChatScope
  chatId: string
  threadId: string
  refId: string
  messageId?: string
  rootId?: string
  parentId?: string
  limit?: number
}

export interface ChatHistoryItem {
  messageId: string
  senderId: string
  senderName: string
  isBot?: boolean
  text: string
  createdAt: string
  replyToMessageId?: string
  rootId?: string
  parentId?: string
  url?: string
}

export interface ChatDriverStatus {
  status: ChatConnectionStatus
  botId?: string
  botName?: string
  botAvatar?: string | null
  lastConnectedAt?: string
  lastError?: string | null
}

export interface ChatBotProfile {
  botId: string
  botName: string
  botAvatar?: string | null
}

export interface ChatGroupInfo {
  chatId: string
  name: string
}

export interface ChatDriverHooks {
  onMessage: (message: ChatInboundMessage) => Promise<ChatInboundOutcome | void>
  onInteraction: (action: ChatInteractionAction) => Promise<ChatInteractionResult>
  onStatusChange: (status: ChatDriverStatus) => void
}

export interface ChatDriverHandle {
  stop: () => Promise<void>
  status?: () => ChatDriverStatus
  send?: (request: ChatOutboundRequest, signal?: AbortSignal) => Promise<ChatOutboundResult>
  addReaction?: (messageId: string, emojiType: string, signal?: AbortSignal) => Promise<string | null>
  removeReaction?: (messageId: string, reactionId: string, signal?: AbortSignal) => Promise<void>
  updateMessage?: (messageId: string, card: unknown, signal?: AbortSignal) => Promise<void>
}

export interface ChatDriver {
  readonly id: ChatChannelId
  readonly name: string
  readonly capabilities: ReadonlySet<ChatCapability> | readonly ChatCapability[]
  probe: (credentials: ChatCredentials, signal?: AbortSignal) => Promise<ChatBotProfile>
  connect: (credentials: ChatCredentials, hooks: ChatDriverHooks, signal?: AbortSignal) => Promise<ChatDriverHandle>
  send: (request: ChatOutboundRequest, credentials: ChatCredentials, signal?: AbortSignal) => Promise<ChatOutboundResult>
  addReaction?: (
    messageId: string,
    emojiType: string,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<string | null>
  removeReaction?: (
    messageId: string,
    reactionId: string,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<void>
  updateMessage?: (
    messageId: string,
    card: unknown,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<void>
  buildApprovalDecisionCard?: (summary: ChatApprovalSummary, statusText: string) => unknown
  downloadAttachment?: (
    attachment: ChatAttachment,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<Uint8Array | ArrayBuffer | { data: Uint8Array, mimeType?: string }>
  fetchHistory?: (
    query: ChatHistoryQuery,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<ChatHistoryItem[]>
  fetchGroupInfo?: (
    chatId: string,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<ChatGroupInfo | null>
  listGroups?: (
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<ChatGroupInfo[]>
  fetchUserName?: (
    userId: string,
    credentials: ChatCredentials,
    options?: { chatId?: string },
    signal?: AbortSignal,
  ) => Promise<string | null>
  isGoneError?: (error: unknown) => boolean
  resolveThreadRef?: (message: ChatInboundMessage) => { refId: string, title?: string, url?: string }
}

export interface ChatChannelDeps {
  loadCredentials: () => Promise<ChatCredentials | null>
  loadConfig: () => Promise<ChatChannelConfig>
  isEnabled?: () => Promise<boolean>
  uploadDir?: string
  mainAgentId?: string | null
  resolveMainAgentId?: () => Promise<string | null>
  targetRole?: 'reception' | 'orchestrator'
  defaultInboundDebounceSeconds?: number
  onStatusChange?: (status: ChatDriverStatus) => void
  wakeInbox?: () => Promise<void>
  evaluateObserver?: ChatObserverEvaluator
  redeemAdminBind?: (input: RedeemAdminBindTokenInput) => Promise<RedeemAdminBindOutcome>
}

export interface ChatInboundOutcome {
  action: 'triggered' | 'buffered' | 'answered' | 'approved' | 'rejected' | 'deduped' | 'dropped' | 'ignored'
  reason?: string
  triggerId?: string
  threadId?: string
  askId?: string
}

export interface ChatChannelInstance extends ChannelAdapter {
  readonly id: ChatChannelId
  readonly driver: ChatDriver
  start: (signal?: AbortSignal) => Promise<void>
  stop: () => Promise<void>
  reconcile: (signal?: AbortSignal) => Promise<void>
  tickPassiveFlush: (nowMs?: number) => Promise<string[]>
  getObserverRuntimeState: (nowMs?: number) => Promise<ChatChannelObserverRuntimeState>
  triggerManualObserver: (chatId: string, signal?: AbortSignal) => Promise<ChatManualObserverResult>
  connectionStatus: () => ChatDriverStatus
  handleInbound: (message: ChatInboundMessage, signal?: AbortSignal) => Promise<ChatInboundOutcome>
  handleInteraction: (action: ChatInteractionAction) => Promise<ChatInteractionResult>
  syncApprovalDecision?: (summary: ChatApprovalSummary, options?: { excludeMessageId?: string }) => Promise<void>
  reactMessage?: (messageId: string, emojiType: string, signal?: AbortSignal) => Promise<string | null>
  read: (
    resource: string,
    offset?: number,
    limit?: number,
    signal?: AbortSignal,
    options?: ChatReadOptions,
  ) => Promise<ResourceReaded>
  readThread: (
    threadId: string,
    offset?: number,
    limit?: number,
    signal?: AbortSignal,
    options?: ChatReadOptions,
  ) => Promise<ResourceReaded>
  readTrigger: (
    triggerId: string,
    mode: ChatReadMode,
    offset?: number,
    limit?: number,
    signal?: AbortSignal,
    options?: ChatReadOptions,
  ) => Promise<ResourceReaded>
}
