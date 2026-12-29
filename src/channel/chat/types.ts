import type { UserQuestion } from '@/channel/_shared/question'
import type { ChannelIdentity, MessagingChannelRuntime, ResourceReaded } from '@/channel/_shared/types'
import type { RedeemAdminBindOutcome, RedeemAdminBindTokenInput } from '@/channel/chat/admin-bind'
import type { BufferedChatMessage } from '@/channel/chat/buffer'
import type { CiState, PullRequestState, RepositorySourceKind, TicketDeliveryMode, TicketRepositoryStatus, TicketStatus } from '@/database/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import type { RepoActionOutcome, RepoActionPayload } from '@/service/repository.types'
import type { MergeMethod } from '@/service/result.types'
import type {
  ChatApprovalSummary,
  ChatChannelConfig,
  ChatChannelId,
  ChatConnectionStatus,
  ChatGroupMode,
  ChatObserverBudgetSnapshot,
  ChatObserverCriteria,
  ChatObserverRunRecord,
  ChatObserverTriggerReason,
  ChatObserverUrgency,
  ChatObserverVerdictKind,
  ChatScope,
} from '@/types/chat'

export interface ChatResultCardRepo {
  repositoryId: string
  name: string
  slug: string
  status: TicketRepositoryStatus
  sourceKind: RepositorySourceKind
  branch: string | null
  baseBranch: string | null
  prUrl: string | null
  prState: PullRequestState | null
  ciState: CiState | null
  filesChanged: number
  additions: number
  deletions: number
  mergeError: string | null
  availableMergeMethods?: MergeMethod[]
}

export interface ChatTicketImageRef {
  id?: string
  name: string
  path: string
  url?: string
  caption?: string | null
}

export interface ChatResultCardData {
  ticketId: string
  title: string
  projectName: string
  status: TicketStatus
  deliveryMode: TicketDeliveryMode
  summary: string
  resultUrl: string
  repositories: ChatResultCardRepo[]
  totals: {
    filesChanged: number
    additions: number
    deletions: number
  }
  hasConflicts: boolean
  conflictFiles: string[]
  canMerge: boolean
  deliverables?: DeliveryPackage | null
  inputImages?: ChatTicketImageRef[]
  outputImages?: ChatTicketImageRef[]
  feishuImageKeys?: Record<string, string>
  feishuInputImageKeys?: Record<string, string>
}

export interface ChatRepoAddPrompt {
  askId: string
  question: string
  payload: RepoActionPayload
}

export interface ChatCredentials {
  appId: string
  appSecret: string
  domain?: string
}

export interface ChatQrInfo {
  qrUrl: string
  qrCodeDataUrl: string
}

export interface ChatQrCredentials {
  appId: string
  appSecret: string
  domain?: string
  userOpenid?: string
}

export interface ChatQrCallbacks {
  onQr: (info: ChatQrInfo) => void
  onScanned?: () => void
  onSuccess: (credentials: ChatQrCredentials) => void
  onExpired?: () => void
  onFailure: (error: Error) => void
}

export interface ChatQrStartOptions {
  signal?: AbortSignal
  baseUrl?: string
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
  chatMode?: ChatGroupMode
  senderId: string
  senderName: string
  isBot?: boolean
  isSelf?: boolean
  mentionedBot: boolean
  mentionedOthers?: boolean
  text: string
  replyText?: string
  attachments?: ChatAttachment[]
  replyToMessageId?: string
  rootId?: string
  parentId?: string
  platformThreadId?: string
  refId?: string
  url?: string
  createdAt: string
  raw?: Record<string, unknown>
}

export interface ChatInteractionAction {
  actionId?: string
  askId: string
  ticketId?: string
  decision: 'approve' | 'reject' | 'answer' | 'ask_dismiss' | 'result_merge' | 'result_dismiss' | 'result_reject' | 'repo_add_approve' | 'repo_add_reject'
  mergeMethod?: MergeMethod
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
  status: 'approved' | 'rejected' | 'answered' | 'already_decided' | 'denied' | 'not_found' | 'merged' | 'conflict' | 'dismissed' | 'failed'
  summary?: ChatApprovalSummary
  answerText?: string
  question?: string
  reason?: string
  resultCard?: ChatResultCardData
  conflictFiles?: string[]
  repoAction?: RepoActionOutcome
  repoPayload?: RepoActionPayload
}

export interface ChatOutboundRequest {
  inboxId: string
  kind: 'notice' | 'ask' | 'approval' | 'result' | 'repo_add'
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
  platformThreadId?: string
  approval?: ChatApprovalSummary
  resultCard?: ChatResultCardData
  visualPackage?: DeliveryPackage | null
  inputImages?: ChatTicketImageRef[]
  feishuImageKeys?: Record<string, string>
  feishuInputImageKeys?: Record<string, string>
  repoAction?: ChatRepoAddPrompt
  target?: { type: 'bot' | 'group', id: string }
  mentionUserIds?: string[]
  cardMode?: 'auto' | 'text' | 'card'
}

export interface ChatOutboundResult {
  remoteId: string
  remoteIdAliases?: string[]
  platformThreadId?: string
  rootId?: string
  url?: string
  usedFallback?: boolean
  sentImagePaths?: string[]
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
  platformThreadId?: string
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
  chatMode?: ChatGroupMode
}

export interface ChatAuthFacet {
  modes: readonly ('credentials' | 'qr')[]
  customHost?: boolean
  startQr?: (callbacks: ChatQrCallbacks, options?: ChatQrStartOptions) => () => void
  resetSession?: () => Promise<void>
  isValidAdminId?: (id: string) => boolean
}

export interface ChatGroupFacet {
  supported: boolean
  passiveSupported?: boolean
}

export interface ChatThreadingFacet {
  perMessageRoot?: boolean
  engagedThreadAutoTrigger?: boolean
  parseRef: (refId: string) => { scope: ChatScope, chatId: string, rootId?: string }
  formatDirectRef: (chatId: string) => string
  formatGroupRef: (chatId: string, rootId?: string) => string
  resolveThreadRef?: (message: ChatInboundMessage) => { refId: string, title?: string, url?: string }
}

export interface ChatQuoteFacet {
  replyHint?: { direct?: string, group?: string }
  replyBudgetHint?: string
}

export interface ChatMentionFacet {
  supportsOutboundMention?: boolean
}

export interface ChatHistoryFacet {
  fetch: (
    query: ChatHistoryQuery,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<ChatHistoryItem[]>
}

export interface ChatInteractiveFacet {
  kind: 'card' | 'inline_keyboard'
  updatable?: boolean
  updateMessage?: (
    messageId: string,
    card: unknown,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<void>
  buildApprovalDecisionCard?: (summary: ChatApprovalSummary, statusText: string) => unknown
  prepareResultCard?: (data: ChatResultCardData, credentials: ChatCredentials, signal?: AbortSignal) => Promise<ChatResultCardData>
  buildResultCard?: (data: ChatResultCardData, options?: { note?: string }) => unknown
  buildRepoAddDecisionCard?: (payload: RepoActionPayload, status: 'approved' | 'rejected' | 'failed', note: string) => unknown
  buildAskClosedCard?: (input: { question: string, status: 'answered' | 'dismissed', answer?: string, note: string }) => unknown
}

export interface ChatReactionFacet {
  add: (
    messageId: string,
    emojiType: string,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<string | null>
  remove?: (
    messageId: string,
    reactionId: string,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<void>
}

export interface ChatMediaFacet {
  download: (
    attachment: ChatAttachment,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<Uint8Array | ArrayBuffer | { data: Uint8Array, mimeType?: string }>
}

export interface ChatDirectoryFacet {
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
}

export interface ChatStreamingFacet {
  supported: boolean
}

export interface ChatProactiveFacet {
  supported: boolean
  note?: string
}

export interface ChatDriverFacets {
  auth?: ChatAuthFacet
  group?: ChatGroupFacet
  threading?: ChatThreadingFacet
  quote?: ChatQuoteFacet
  mention?: ChatMentionFacet
  history?: ChatHistoryFacet
  interactive?: ChatInteractiveFacet
  reaction?: ChatReactionFacet
  media?: ChatMediaFacet
  directory?: ChatDirectoryFacet
  streaming?: ChatStreamingFacet
  proactive?: ChatProactiveFacet
}

export type ChatFacetName = keyof ChatDriverFacets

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
  readonly category: 'chat'
  readonly credentialKeys: { appId: string, appSecret: string }
  readonly facets: ChatDriverFacets
  probe: (credentials: ChatCredentials, signal?: AbortSignal) => Promise<ChatBotProfile>
  connect: (credentials: ChatCredentials, hooks: ChatDriverHooks, signal?: AbortSignal) => Promise<ChatDriverHandle>
  send: (request: ChatOutboundRequest, credentials: ChatCredentials, signal?: AbortSignal) => Promise<ChatOutboundResult>
  isGoneError?: (error: unknown) => boolean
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

export interface ChatChannelInstance extends MessagingChannelRuntime {
  readonly id: ChatChannelId
  readonly category: 'chat'
  readonly driver: ChatDriver
  probe: (projectId?: string, signal?: AbortSignal) => Promise<ChannelIdentity>
  tickPassiveFlush: (nowMs?: number) => Promise<string[]>
  getObserverRuntimeState: (nowMs?: number) => Promise<ChatChannelObserverRuntimeState>
  triggerManualObserver: (chatId: string, signal?: AbortSignal) => Promise<ChatManualObserverResult>
  connectionStatus: () => ChatDriverStatus
  handleInbound: (message: ChatInboundMessage, signal?: AbortSignal) => Promise<ChatInboundOutcome>
  handleInteraction: (action: ChatInteractionAction) => Promise<ChatInteractionResult>
  syncApprovalDecision?: (summary: ChatApprovalSummary, options?: { excludeMessageId?: string }) => Promise<void>
  updateResultCard?: (messageId: string, data: ChatResultCardData, options?: { note?: string }) => Promise<void>
  updateMessage?: (messageId: string, card: unknown) => Promise<void>
  rememberParticipatedThread?: (ids: readonly (string | undefined)[]) => Promise<void>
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
