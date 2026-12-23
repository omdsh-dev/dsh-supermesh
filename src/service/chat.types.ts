import type { DeliveryResult } from '@/channel/_shared/types'
import type {
  AdminBindTokenView,
  BufferReadinessReason,
  ChatAttachmentRecord,
  ChatManualObserverResult,
  ChatObserverEvaluatingState,
} from '@/channel/chat'
import type { ChannelCredentialLocation } from '@/service/channel.types'
import type {
  ChatAccessPolicy,
  ChatChannelConfig,
  ChatChannelId,
  ChatConnectionStatus,
  ChatGroupScenarioPreset,
  ChatKnownMember,
  ChatMessageStatus,
  ChatObserverBudgetSnapshot,
  ChatObserverConfig,
  ChatObserverCriteria,
  ChatObserverCriteriaChangeRecord,
  ChatObserverRunRecord,
  ChatScope,
  MessagingChannelId,
  PassiveTicketPolicy,
} from '@/types/chat'

export interface ChatCredentialsSummary {
  hasCredential: boolean
  appId: string
  credentialLocations?: ChannelCredentialLocation[]
}

export interface ChatConfigSavePatch {
  host?: string
  enabled?: boolean
  appId?: string
  appSecret?: string
  chatConfig?: Partial<Omit<ChatChannelConfig, 'observer' | 'access'>> & {
    access?: Partial<ChatAccessPolicy>
    observer?: Partial<Omit<ChatObserverConfig, 'criteria'>> & {
      criteria?: Partial<ChatObserverCriteria>
    }
  }
}

export interface ChatMemberView extends ChatKnownMember {
  boundAccount?: string
}

export interface ChatMemberListResult {
  channelId: MessagingChannelId
  members: ChatMemberView[]
}

export interface ChatFlushOutcome extends DeliveryResult {
  channelId: ChatChannelId
  id: string
}

export type ChatRoomLivePhase = 'evaluating' | 'buffered' | 'cooldown' | 'idle' | 'disabled'

export interface ChatRoomLiveState {
  phase: ChatRoomLivePhase
  evaluating?: ChatObserverEvaluatingState
  bufferedCount: number
  firstBufferedAt?: string
  lastBufferedAt?: string
  readinessReason: BufferReadinessReason
  nextEvaluateAt?: string | null
  cooldownUntil?: string | null
  lastRun?: ChatObserverRunRecord
}

export interface ChatRoomSummary {
  channelId: MessagingChannelId
  chatId: string
  scope: ChatScope
  title: string
  configured: boolean
  listened: boolean
  passiveGroupEnabled: boolean
  passiveTicketPolicy: PassiveTicketPolicy
  defaultProjectId?: string
  archivedCount: number
  lastMessageAt?: string
  lastMessagePreview?: string
  lastSenderName?: string
  live: ChatRoomLiveState
}

export interface ChatChannelOverview {
  channelId: MessagingChannelId
  name: string
  enabled: boolean
  connectionStatus: ChatConnectionStatus
  observerEnabled: boolean
  budget: ChatObserverBudgetSnapshot
  criteria: ChatObserverCriteria
}

export interface ChatRoomListQuery {
  channelId?: ChatChannelId
  scope?: ChatScope | 'all'
  query?: string
}

export interface ChatRoomListResult {
  channels: ChatChannelOverview[]
  rooms: ChatRoomSummary[]
}

export interface ChatRoomMessageItem {
  messageId: string
  senderId: string
  senderName: string
  isBot: boolean
  text: string
  createdAt: string
  status: ChatMessageStatus
  kind?: 'notice' | 'ask' | 'approval'
  imagePaths?: string[]
  imageUrls?: string[]
  attachments?: ChatAttachmentRecord[]
  replyToMessageId?: string
  rootId?: string
  dismissedReason?: string
  runId?: string
  runTitle?: string
  triggerId?: string
  threadId?: string
}

export interface ChatRoomPolicyView {
  directEnabled: boolean
  passiveGroupEnabled: boolean
  passiveIntervalSeconds: number
  passiveMessageCount: number
  passiveTicketPolicy: PassiveTicketPolicy
  defaultProjectId?: string
  observer: Omit<ChatObserverConfig, 'criteria'>
}

export interface ChatRoomRulesView {
  channelCriteria: ChatObserverCriteria
  groupCriteria: Partial<ChatObserverCriteria>
  effectiveCriteria: ChatObserverCriteria
  inheritedFocusTopics: string[]
  ownFocusTopics: string[]
  inheritedIgnoreTopics: string[]
  ownIgnoreTopics: string[]
  inheritedTriggerKeywords?: string[]
  ownTriggerKeywords?: string[]
  changes: ChatObserverCriteriaChangeRecord[]
}

export interface ChatRoomDetailQuery {
  query?: string
  status?: 'all' | ChatMessageStatus
  includeDismissed?: boolean
  runLimit?: number
}

export interface ChatRoomDetailResult {
  room: ChatRoomSummary
  channel: ChatChannelOverview
  policy: ChatRoomPolicyView
  rules: ChatRoomRulesView
  totalMessages: number
  dismissedCount: number
  messages: ChatRoomMessageItem[]
  runs: ChatObserverRunRecord[]
}

export interface ChatGroupObserverSummary {
  chatId: string
  name?: string
  enabled: boolean
  passiveGroupEnabled: boolean
  scenarioPreset?: ChatGroupScenarioPreset
  passiveIntervalSeconds?: number
  passiveMessageCount?: number
  defaultProjectId?: string
  observerCriteria?: Partial<ChatObserverCriteria>
  effectiveCriteria: ChatObserverCriteria
  live?: ChatRoomLiveState
}

export interface ChatChannelObserverRules {
  channelId: ChatChannelId
  name: string
  channelEnabled: boolean
  connectionStatus: ChatConnectionStatus
  observerEnabled: boolean
  passiveGroupEnabled?: boolean
  passiveIntervalSeconds?: number
  passiveMessageCount?: number
  quietSeconds?: number
  cooldownSeconds?: number
  hourlyBudget?: number
  budget: ChatObserverBudgetSnapshot
  criteria: ChatObserverCriteria
  groups: ChatGroupObserverSummary[]
  targetGroup?: ChatGroupObserverSummary | null
  recentRuns?: ChatObserverRunRecord[]
  recentChanges: ChatObserverCriteriaChangeRecord[]
}

export interface ChatObserverRulesQuery {
  threadId?: string
  channelId?: ChatChannelId
  chatId?: string
  includeRuns?: boolean
  runLimit?: number
}

export interface ChatObserverRulesResult {
  channels: ChatChannelObserverRules[]
  resolvedTarget?: {
    channelId: ChatChannelId
    chatId?: string
  }
}

export interface UpdateChatObserverCriteriaInput {
  threadId?: string
  channelId?: ChatChannelId
  chatId?: string
  scope?: 'channel' | 'group'
  instructions?: string
  focusTopics?: string[]
  ignoreTopics?: string[]
  triggerKeywords?: string[]
  addFocusTopics?: string[]
  removeFocusTopics?: string[]
  replaceFocusTopics?: string[]
  addIgnoreTopics?: string[]
  removeIgnoreTopics?: string[]
  replaceIgnoreTopics?: string[]
  addTriggerKeywords?: string[]
  removeTriggerKeywords?: string[]
  replaceTriggerKeywords?: string[]
  passiveGroupEnabled?: boolean
  scenarioPreset?: 'inherit' | 'quiet' | 'smart' | 'active'
  passiveIntervalSeconds?: number
  passiveMessageCount?: number
  quietSeconds?: number
  cooldownSeconds?: number
  hourlyBudget?: number
  actor?: 'human' | 'orchestrator' | 'reception'
  reason?: string
}

export interface UpdateChatObserverCriteriaResult extends ChatChannelObserverRules {
  change: ChatObserverCriteriaChangeRecord
  notes?: string[]
}

export type ChatManualObserveResponse = ChatManualObserverResult

export type ChatAdminBindTokenView = AdminBindTokenView

export interface ChatAdminBindCreateInput {
  channelId?: ChatChannelId
  account?: string
  ttlSeconds?: number
}

export interface ChatAdminBindCreateResult {
  token: ChatAdminBindTokenView
  code: string
}

export interface ChatAdminBindListResult {
  tokens: ChatAdminBindTokenView[]
}

export interface ChatAdminBindRevokeResult {
  ok: boolean
}
