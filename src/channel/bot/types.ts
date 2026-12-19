import type { UserQuestion } from '@/channel/_shared/question'
import type { ChannelIdentity, MessagingChannelRuntime, ResourceReaded } from '@/channel/_shared/types'
import type { BotCapability, BotChannelId, BotPlatformId } from '@/types/bot'
import type { ChatApprovalSummary, ChatChannelConfig, ChatConnectionStatus, ChatScope } from '@/types/chat'

export type { BotCapability, BotChannelId, BotPlatformId }

export interface BotCredentials {
  appId: string
  appSecret?: string
}

export interface BotProfile {
  botId: string
  botName: string
  botAvatar?: string | null
}

export interface BotChannelStatus {
  status: ChatConnectionStatus
  botId?: string
  botName?: string
  botAvatar?: string | null
  lastConnectedAt?: string
  lastError?: string | null
}

export interface BotRoomInfo {
  chatId: string
  roomId: string
  name: string
  mode?: 'admin' | 'everyone'
  admin?: string | null
  members?: readonly string[]
  notice?: string
  directories: string[]
  goal?: { title?: string, status: string }
  todos?: readonly { text: string, done: boolean }[]
}

export interface BotRoundOrderSeat {
  id: string
  name: string
  self?: boolean
  status?: string
}

export interface BotRoundMessage {
  seq: number
  speaker: string
  text: string
  isBot?: boolean
  self?: boolean
  createdAt?: string
}

export interface BotRoundContext {
  mode: 'ordered' | 'direct'
  startSeq: number
  seat?: { index: number, total: number }
  order: BotRoundOrderSeat[]
  messages: BotRoundMessage[]
  previousRound?: { from: number, to: number }
}

export type ChatRoundOrderSeat = BotRoundOrderSeat
export type ChatRoundMessage = BotRoundMessage
export type ChatRoundContext = BotRoundContext

export interface BotInboundMessage {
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
  mentionedOthers?: boolean
  text: string
  replyText?: string
  nativeAnswer?: boolean
  replyToMessageId?: string
  rootId?: string
  parentId?: string
  refId?: string
  url?: string
  createdAt: string
  raw?: Record<string, unknown>
  round?: BotRoundContext
}

export interface BotInboundOutcome {
  action: 'triggered' | 'buffered' | 'answered' | 'approved' | 'rejected' | 'deduped' | 'dropped' | 'ignored'
  reason?: string
  triggerId?: string
  threadId?: string
  askId?: string
}

export interface BotInteractionAction {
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

export interface BotInteractionResult {
  ok: boolean
  status: 'approved' | 'rejected' | 'answered' | 'already_decided' | 'denied' | 'not_found'
  summary?: ChatApprovalSummary
  answerText?: string
  question?: string
  reason?: string
}

export interface BotOutboundRequest {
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
}

export interface BotOutboundResult {
  remoteId: string
  remoteIdAliases?: string[]
  url?: string
  usedFallback?: boolean
}

export type BotReadMode = 'message' | 'thread' | 'around' | 'root' | 'parent'

export interface BotReadOptions {
  includeDismissed?: boolean
  pattern?: string
  latest?: boolean
  mode?: BotReadMode
}

export interface BotHistoryQuery {
  mode: BotReadMode
  scope: ChatScope
  chatId: string
  threadId: string
  refId: string
  messageId?: string
  rootId?: string
  parentId?: string
  limit?: number
}

export interface BotHistoryItem {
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

export interface BotDriverHooks {
  onMessage: (message: BotInboundMessage) => Promise<BotInboundOutcome | void>
  onInteraction: (action: BotInteractionAction) => Promise<BotInteractionResult>
  onStatusChange: (status: BotChannelStatus) => void
}

export interface BotDriverHandle {
  stop: () => Promise<void>
  status?: () => BotChannelStatus
  send?: (request: BotOutboundRequest, signal?: AbortSignal) => Promise<BotOutboundResult>
}

export interface BotDriver {
  readonly id: BotChannelId
  readonly name: string
  readonly category: 'bot'
  readonly capabilities: ReadonlySet<BotCapability> | readonly BotCapability[]
  probe: (credentials: BotCredentials, signal?: AbortSignal) => Promise<BotProfile>
  connect: (credentials: BotCredentials, hooks: BotDriverHooks, signal?: AbortSignal) => Promise<BotDriverHandle>
  send: (request: BotOutboundRequest, credentials: BotCredentials, signal?: AbortSignal) => Promise<BotOutboundResult>
  fetchHistory?: (query: BotHistoryQuery, credentials: BotCredentials, signal?: AbortSignal) => Promise<BotHistoryItem[]>
  listRooms?: (credentials: BotCredentials, signal?: AbortSignal) => Promise<BotRoomInfo[]>
  fetchRoomInfo?: (chatId: string, credentials: BotCredentials, signal?: AbortSignal) => Promise<BotRoomInfo | null>
  isGoneError?: (error: unknown) => boolean
}

export interface BotChannelDeps {
  loadCredentials: () => Promise<BotCredentials | null>
  loadConfig: () => Promise<ChatChannelConfig>
  isEnabled?: () => Promise<boolean>
  resolveMainAgentId?: () => Promise<string | null>
  onStatusChange?: (status: BotChannelStatus) => void
  wakeInbox?: () => Promise<void>
}

export interface BotChannelInstance extends MessagingChannelRuntime {
  readonly id: BotChannelId
  readonly category: 'bot'
  readonly driver: BotDriver
  probe: (projectId?: string, signal?: AbortSignal) => Promise<ChannelIdentity>
  connectionStatus: () => BotChannelStatus
  handleInbound: (message: BotInboundMessage, signal?: AbortSignal) => Promise<BotInboundOutcome>
  handleInteraction: (action: BotInteractionAction) => Promise<BotInteractionResult>
  syncApprovalDecision?: (summary: ChatApprovalSummary, options?: { excludeMessageId?: string }) => Promise<void>
  read: (
    resource: string,
    offset?: number,
    limit?: number,
    signal?: AbortSignal,
    options?: BotReadOptions,
  ) => Promise<ResourceReaded>
  readThread: (
    threadId: string,
    offset?: number,
    limit?: number,
    signal?: AbortSignal,
    options?: BotReadOptions,
  ) => Promise<ResourceReaded>
  readTrigger: (
    triggerId: string,
    mode: BotReadMode,
    offset?: number,
    limit?: number,
    signal?: AbortSignal,
    options?: BotReadOptions,
  ) => Promise<ResourceReaded>
}
