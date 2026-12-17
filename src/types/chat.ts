export type ChatChannelId = 'feishu' | 'qq' | 'wechat' | 'ds-bot'

export type ChatCapability
  = | 'text'
    | 'mention'
    | 'quote'
    | 'thread'
    | 'history'
    | 'interactive_card'
    | 'inline_keyboard'
    | 'image_attachment'
    | 'file_attachment'
    | 'qr_bind'
    | 'streaming'
    | 'private_only'

export type ChatScope = 'group' | 'direct'

export type ChatActorRole = 'admin' | 'member'

export type PassiveTicketPolicy = 'require_approval' | 'auto_create'

export type ChatGroupListenMode = 'all' | 'allowlist'

export type ChatConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export type ChatObserverUrgency = 'normal' | 'urgent'

export type ChatObserverVerdictKind = 'ignore' | 'notify'

export type ChatObserverRunOutcome = 'ignore' | 'notify' | 'suppressed' | 'error'

export type ChatObserverTriggerReason = 'count' | 'interval' | 'force_count' | 'force_wait' | 'manual'

export type ChatMessageStatus = 'buffered' | 'dismissed' | 'notified' | 'direct' | 'followed' | 'bot' | 'archived'

export interface ChatObserverCriteria {
  instructions: string
  focusTopics: string[]
  ignoreTopics: string[]
}

export interface ChatObserverConfig {
  enabled: boolean
  quietSeconds: number
  forceMessageCount: number
  forceWaitSeconds: number
  cooldownSeconds: number
  hourlyBudget: number
  criteria: ChatObserverCriteria
}

export interface ChatObserverBudgetSnapshot {
  used: number
  limit: number
  remaining: number | null
  windowResetAt: string | null
}

export interface ChatObserverRunRecord {
  id: string
  channelId: ChatChannelId
  chatId: string
  chatTitle?: string
  startedAt: string
  finishedAt: string
  durationMs: number
  triggerReason: ChatObserverTriggerReason
  messageCount: number
  fromMessageId?: string
  toMessageId?: string
  fromAt?: string
  toAt?: string
  model?: string
  outcome: ChatObserverRunOutcome
  verdict?: ChatObserverVerdictKind
  urgency?: ChatObserverUrgency
  suppressionReason?: string
  title?: string
  summary?: string
  keyQuotes?: string[]
  reason: string
  triggerId?: string
  threadId?: string
  error?: string
}

export interface ChatObserverCriteriaChangeRecord {
  id: string
  channelId: ChatChannelId
  chatId?: string
  scope: 'channel' | 'group'
  actor: 'human' | 'orchestrator'
  reason: string
  at: string
  before: Partial<ChatObserverCriteria>
  after: Partial<ChatObserverCriteria>
}

export interface ChatRoomMeta {
  chatId: string
  scope: ChatScope
  title?: string
  lastMessageAt?: string
  lastMessagePreview?: string
  lastSenderName?: string
}

export interface ChatDismissedRange {
  fromMessageId: string
  toMessageId: string
  fromAt: string
  toAt: string
  count: number
  reason: string
}

export interface ChatTriggerPolicy {
  directEnabled: boolean
  publicGroupChatEnabled: boolean
  passiveGroupEnabled: boolean
  passiveIntervalSeconds: number
  passiveMessageCount: number
  passiveTicketPolicy: PassiveTicketPolicy
}

export interface ChatGroupOverride {
  chatId: string
  name?: string
  enabled?: boolean
  directEnabled?: boolean
  publicGroupChatEnabled?: boolean
  passiveGroupEnabled?: boolean
  passiveIntervalSeconds?: number
  passiveMessageCount?: number
  passiveTicketPolicy?: PassiveTicketPolicy
  defaultProjectId?: string
  observerCriteria?: Partial<ChatObserverCriteria>
}

export interface ChatUserBinding {
  account: string
  userIds: string[]
}

export interface ChatKnownMember {
  senderId: string
  senderName: string
  scope: ChatScope
  chatId: string
  chatTitle?: string
  lastSeenAt: string
  lastDroppedReason?: 'user_denied' | 'user_not_allowed'
}

export interface ChatAccessPolicy {
  allowUsers: string[]
  denyUsers: string[]
  bindings?: ChatUserBinding[]
}

export interface ChatChannelConfig extends ChatTriggerPolicy {
  groupListenMode: ChatGroupListenMode
  groups: ChatGroupOverride[]
  access: ChatAccessPolicy
  observer: ChatObserverConfig
  chatPersona?: string
  updatedAt?: string
}

export interface ChatApprovalPayload {
  title?: string
  projectId?: string
  summary?: string
}

export interface ChatApprovalSummary {
  askId: string
  channelId: ChatChannelId
  threadId: string
  triggerId: string
  chatId?: string
  question: string
  title?: string
  projectId?: string
  summary?: string
  status: 'pending' | 'approved' | 'rejected'
  decidedBy?: string
  decidedOrigin?: 'web' | 'channel'
  decidedAt?: string
  remoteMessageId?: string
  createdAt: string
}
