import type { BotChannelId } from '@/types/bot'

export type ChatPlatformId = 'feishu' | 'qq' | 'wechat'

export type ChatChannelId = ChatPlatformId | `${ChatPlatformId}:${string}`

export type MessagingChannelId = ChatChannelId | BotChannelId

export type ChatCapability
  = | 'text'
    | 'group'
    | 'mention'
    | 'quote'
    | 'thread'
    | 'history'
    | 'interactive_card'
    | 'card_update'
    | 'reaction'
    | 'inline_keyboard'
    | 'image_attachment'
    | 'file_attachment'
    | 'qr_bind'
    | 'streaming'
    | 'proactive'
    | 'private_only'

export type ChatScope = 'group' | 'direct'

export type ChatActorRole = 'admin' | 'member'

export type ChatMemberPermission = 'disabled' | 'chat_only' | 'readonly' | 'propose' | 'admin'

export type ChatGroupMemberPermission = 'inherit' | ChatMemberPermission

export type PassiveTicketPolicy = 'require_approval' | 'auto_create'

export type ChatScenarioPreset = 'quiet' | 'smart' | 'active' | 'custom'

export type ChatGroupScenarioPreset = 'inherit' | ChatScenarioPreset

export type ChatPersonaMode = 'inherit' | 'append' | 'override'

export type ChatApprovalKind = 'ticket' | 'group_preset'

export type ChatGroupListenMode = 'all' | 'allowlist'

export type ChatConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export type ChatObserverUrgency = 'normal' | 'urgent'

export type ChatObserverVerdictKind = 'ignore' | 'notify'

export type ChatObserverRunOutcome = 'ignore' | 'notify' | 'suppressed' | 'error'

export type ChatObserverTriggerReason = 'count' | 'interval' | 'force_count' | 'force_wait' | 'keyword' | 'manual'

export type ChatMessageStatus = 'buffered' | 'dismissed' | 'notified' | 'direct' | 'followed' | 'bot' | 'archived'

export interface ChatObserverCriteria {
  instructions: string
  focusTopics: string[]
  ignoreTopics: string[]
  triggerKeywords?: string[]
}

export interface ChatObserverConfig {
  enabled: boolean
  quietSeconds: number
  forceMessageCount: number
  forceWaitSeconds: number
  cooldownSeconds: number
  hourlyBudget: number
  keywordCoalesceSeconds?: number
  keywordBypassCooldown?: boolean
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
  channelId: MessagingChannelId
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
  channelId: MessagingChannelId
  chatId?: string
  scope: 'channel' | 'group'
  actor: 'human' | 'orchestrator' | 'reception'
  reason: string
  at: string
  before: Partial<ChatObserverCriteria>
  after: Partial<ChatObserverCriteria>
}

export type ChatGroupMode = 'group' | 'topic'

export interface ChatRoomMeta {
  chatId: string
  scope: ChatScope
  chatMode?: ChatGroupMode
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
  memberPermission?: ChatMemberPermission
  passiveGroupEnabled: boolean
  passiveIntervalSeconds: number
  passiveMessageCount: number
  passiveTicketPolicy: PassiveTicketPolicy
}

export interface ChatQuietHours {
  enabled: boolean
  /** 24 小时制 HH:MM，例如 '22:00' */
  start: string
  /** 24 小时制 HH:MM，例如 '09:00'（支持跨午夜） */
  end: string
}

export interface ChatGroupOverride {
  chatId: string
  name?: string
  enabled?: boolean
  scenarioPreset?: ChatGroupScenarioPreset
  directEnabled?: boolean
  publicGroupChatEnabled?: boolean
  memberPermission?: ChatGroupMemberPermission
  passiveGroupEnabled?: boolean
  passiveIntervalSeconds?: number
  passiveMessageCount?: number
  passiveTicketPolicy?: PassiveTicketPolicy
  defaultProjectId?: string
  chatPersonaMode?: ChatPersonaMode
  chatPersona?: string
  quietHours?: ChatQuietHours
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
  scenarioPreset?: ChatScenarioPreset
  groupListenMode: ChatGroupListenMode
  groups: ChatGroupOverride[]
  access: ChatAccessPolicy
  observer: ChatObserverConfig
  chatPersonaMode?: ChatPersonaMode
  chatPersona?: string
  /** 同一发送者连续发言微聚合秒数（0 表示禁用，默认 1.8） */
  inboundDebounceSeconds?: number
  quietHours?: ChatQuietHours
  updatedAt?: string
}

export interface ChatApprovalPayload {
  title?: string
  projectId?: string
  summary?: string
  kind?: ChatApprovalKind
  targetPreset?: ChatGroupScenarioPreset
  chatName?: string
}

export interface ChatApprovalAdminNotice {
  userId: string
  remoteMessageId: string
}

export interface ChatApprovalSummary {
  askId: string
  kind?: ChatApprovalKind
  channelId: MessagingChannelId
  threadId: string
  triggerId: string
  scope?: ChatScope
  chatId?: string
  chatName?: string
  requesterId?: string
  requesterName?: string
  targetPreset?: ChatGroupScenarioPreset
  question: string
  title?: string
  projectId?: string
  summary?: string
  status: 'pending' | 'approved' | 'rejected'
  decidedBy?: string
  decidedOrigin?: 'web' | 'channel'
  decidedAt?: string
  remoteMessageId?: string
  adminNotices?: ChatApprovalAdminNotice[]
  createdAt: string
}
