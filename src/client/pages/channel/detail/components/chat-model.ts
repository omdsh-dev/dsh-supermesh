import type { ChatGroupDraft } from '@/client/pages/channel/detail/components/chat-groups'
import type { ChatUserBindingDraft } from '@/client/pages/channel/detail/components/chat-user-bindings'
import type {
  ChatChannelConfig,
  ChatGroupListenMode,
  ChatMemberPermission,
  ChatObserverConfig,
  ChatPersonaMode,
  ChatScenarioPreset,
  PassiveTicketPolicy,
} from '@/types/chat'
import {
  areGroupDraftsValid,
  isQuietHoursValid,
  isTopicListValid,
  MAX_CHAT_INTERVAL_SECONDS,
  MAX_CHAT_MESSAGE_COUNT,
  MAX_CHAT_PERSONA_LENGTH,
  MAX_OBSERVER_COOLDOWN_SECONDS,
  MAX_OBSERVER_FORCE_MESSAGE_COUNT,
  MAX_OBSERVER_FORCE_WAIT_SECONDS,
  MAX_OBSERVER_HOURLY_BUDGET,
  MAX_OBSERVER_INSTRUCTIONS_LENGTH,
  MAX_OBSERVER_QUIET_SECONDS,
  toGroupDrafts,
} from '@/client/pages/channel/detail/components/chat-groups'
import { areBindingDraftsValid, toBindingDrafts } from '@/client/pages/channel/detail/components/chat-user-bindings'

export type CredentialMethod = 'qr' | 'manual'
export type ScenarioPresetId = 'quiet' | 'smart' | 'active'
export type ChatDetailTab = 'connection' | 'groups' | 'access' | 'advanced'

export interface ChatConfigFormDraft {
  scenarioPreset: ChatScenarioPreset
  directEnabled: boolean
  memberPermission: ChatMemberPermission
  chatPersonaMode: ChatPersonaMode
  chatPersona: string
  inboundDebounceSeconds: number
  quietHoursEnabled: boolean
  quietHoursStart: string
  quietHoursEnd: string
  passiveGroupEnabled: boolean
  passiveIntervalSeconds: number
  passiveMessageCount: number
  passiveTicketPolicy: PassiveTicketPolicy
  groupListenMode: ChatGroupListenMode
  allowUsers: string[]
  denyUsers: string[]
  bindings: ChatUserBindingDraft[]
  observer: ChatObserverConfig
  groups: ChatGroupDraft[]
}

export interface ChatFormValidation {
  intervalValid: boolean
  countValid: boolean
  debounceValid: boolean
  quietHoursValid: boolean
  personaValid: boolean
  quietValid: boolean
  forceCountValid: boolean
  forceWaitValid: boolean
  cooldownValid: boolean
  budgetValid: boolean
  coalesceValid: boolean
  instructionsValid: boolean
  observerTopicsValid: boolean
  observerValid: boolean
  groupsValid: boolean
  bindingsValid: boolean
}

function createDefaultObserverDraft(): ChatObserverConfig {
  return {
    enabled: true,
    quietSeconds: 15,
    forceMessageCount: 30,
    forceWaitSeconds: 60,
    cooldownSeconds: 300,
    hourlyBudget: 120,
    keywordCoalesceSeconds: 3,
    keywordBypassCooldown: true,
    criteria: {
      instructions: '',
      focusTopics: [],
      ignoreTopics: [],
      triggerKeywords: [],
    },
  }
}

const DEFAULT_CHAT_FORM: Omit<ChatConfigFormDraft, 'groups' | 'observer' | 'bindings'> = {
  scenarioPreset: 'quiet',
  directEnabled: true,
  memberPermission: 'propose',
  chatPersonaMode: 'inherit',
  chatPersona: '',
  inboundDebounceSeconds: 1.8,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '09:00',
  passiveGroupEnabled: false,
  passiveIntervalSeconds: 300,
  passiveMessageCount: 20,
  passiveTicketPolicy: 'require_approval',
  groupListenMode: 'all',
  allowUsers: [],
  denyUsers: [],
}

function isWholeNumberInRange(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max
}

function isNumberInRange(value: number, max: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= max
}

export function toFormDraft(config?: ChatChannelConfig): ChatConfigFormDraft {
  if (!config) {
    return {
      ...DEFAULT_CHAT_FORM,
      allowUsers: [],
      denyUsers: [],
      bindings: [],
      observer: createDefaultObserverDraft(),
      groups: [],
    }
  }
  const observer = config.observer
  const inferredPreset: ChatScenarioPreset = config.scenarioPreset
    ?? (!config.passiveGroupEnabled ? 'quiet' : (observer?.cooldownSeconds <= 150 && observer?.quietSeconds <= 10) ? 'active' : 'smart')
  const memberPermission: ChatMemberPermission = config.memberPermission
    ?? (config.publicGroupChatEnabled === false ? 'disabled' : 'propose')
  return {
    scenarioPreset: inferredPreset,
    directEnabled: config.directEnabled,
    memberPermission,
    chatPersonaMode: config.chatPersonaMode ?? (config.chatPersona?.trim() ? 'override' : 'inherit'),
    chatPersona: config.chatPersona ?? '',
    inboundDebounceSeconds: config.inboundDebounceSeconds ?? 1.8,
    quietHoursEnabled: Boolean(config.quietHours?.enabled),
    quietHoursStart: config.quietHours?.start ?? '22:00',
    quietHoursEnd: config.quietHours?.end ?? '09:00',
    passiveGroupEnabled: config.passiveGroupEnabled,
    passiveIntervalSeconds: config.passiveIntervalSeconds,
    passiveMessageCount: config.passiveMessageCount,
    passiveTicketPolicy: config.passiveTicketPolicy,
    groupListenMode: config.groupListenMode,
    allowUsers: [...config.access.allowUsers],
    denyUsers: [...config.access.denyUsers],
    bindings: toBindingDrafts(config.access.bindings),
    observer: observer
      ? {
          enabled: observer.enabled,
          quietSeconds: observer.quietSeconds,
          forceMessageCount: observer.forceMessageCount,
          forceWaitSeconds: observer.forceWaitSeconds,
          cooldownSeconds: observer.cooldownSeconds,
          hourlyBudget: observer.hourlyBudget,
          keywordCoalesceSeconds: observer.keywordCoalesceSeconds ?? 3,
          keywordBypassCooldown: observer.keywordBypassCooldown ?? true,
          criteria: {
            instructions: observer.criteria.instructions,
            focusTopics: [...observer.criteria.focusTopics],
            ignoreTopics: [...observer.criteria.ignoreTopics],
            triggerKeywords: [...(observer.criteria.triggerKeywords ?? [])],
          },
        }
      : createDefaultObserverDraft(),
    groups: toGroupDrafts(config.groups),
  }
}

export function validateChatForm(form: ChatConfigFormDraft): ChatFormValidation {
  const intervalValid = isWholeNumberInRange(form.passiveIntervalSeconds, MAX_CHAT_INTERVAL_SECONDS)
  const countValid = isWholeNumberInRange(form.passiveMessageCount, MAX_CHAT_MESSAGE_COUNT)
  const debounceValid = isNumberInRange(form.inboundDebounceSeconds, 10)
  const quietHoursValid = isQuietHoursValid(form.quietHoursEnabled, form.quietHoursStart, form.quietHoursEnd)
  const personaValid = form.chatPersona.trim().length <= MAX_CHAT_PERSONA_LENGTH
  const quietValid = isWholeNumberInRange(form.observer.quietSeconds, MAX_OBSERVER_QUIET_SECONDS)
  const forceCountValid = isWholeNumberInRange(form.observer.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT)
  const forceWaitValid = isWholeNumberInRange(form.observer.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS)
  const cooldownValid = isWholeNumberInRange(form.observer.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS)
  const budgetValid = isWholeNumberInRange(form.observer.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET)
  const coalesceValid = isNumberInRange(form.observer.keywordCoalesceSeconds ?? 3, 15)
  const instructionsValid = form.observer.criteria.instructions.trim().length <= MAX_OBSERVER_INSTRUCTIONS_LENGTH
  const observerTopicsValid = isTopicListValid(form.observer.criteria.focusTopics)
    && isTopicListValid(form.observer.criteria.ignoreTopics)
    && isTopicListValid(form.observer.criteria.triggerKeywords ?? [])
  const observerValid = quietValid
    && forceCountValid
    && forceWaitValid
    && cooldownValid
    && budgetValid
    && coalesceValid
    && instructionsValid
    && observerTopicsValid
  const groupsValid = areGroupDraftsValid(form.groups)
  const bindingsValid = areBindingDraftsValid(form.bindings)
  return {
    intervalValid,
    countValid,
    debounceValid,
    quietHoursValid,
    personaValid,
    quietValid,
    forceCountValid,
    forceWaitValid,
    cooldownValid,
    budgetValid,
    coalesceValid,
    instructionsValid,
    observerTopicsValid,
    observerValid,
    groupsValid,
    bindingsValid,
  }
}

export function serializeDraftSignature(form: ChatConfigFormDraft): string {
  return JSON.stringify({
    scenarioPreset: form.scenarioPreset,
    directEnabled: form.directEnabled,
    memberPermission: form.memberPermission,
    chatPersonaMode: form.chatPersonaMode,
    chatPersona: form.chatPersona.trim(),
    inboundDebounceSeconds: form.inboundDebounceSeconds,
    quietHoursEnabled: form.quietHoursEnabled,
    quietHoursStart: form.quietHoursStart.trim(),
    quietHoursEnd: form.quietHoursEnd.trim(),
    passiveGroupEnabled: form.passiveGroupEnabled,
    passiveIntervalSeconds: form.passiveIntervalSeconds,
    passiveMessageCount: form.passiveMessageCount,
    passiveTicketPolicy: form.passiveTicketPolicy,
    groupListenMode: form.groupListenMode,
    allowUsers: form.allowUsers.map(item => item.trim()).filter(Boolean),
    denyUsers: form.denyUsers.map(item => item.trim()).filter(Boolean),
    bindings: form.bindings.map(binding => ({
      account: binding.account.trim(),
      userIds: binding.userIds.map(item => item.trim()).filter(Boolean),
    })),
    observer: {
      enabled: form.observer.enabled,
      quietSeconds: form.observer.quietSeconds,
      forceMessageCount: form.observer.forceMessageCount,
      forceWaitSeconds: form.observer.forceWaitSeconds,
      cooldownSeconds: form.observer.cooldownSeconds,
      hourlyBudget: form.observer.hourlyBudget,
      keywordCoalesceSeconds: form.observer.keywordCoalesceSeconds ?? 3,
      keywordBypassCooldown: form.observer.keywordBypassCooldown ?? true,
      criteria: {
        instructions: form.observer.criteria.instructions.trim(),
        focusTopics: form.observer.criteria.focusTopics.map(item => item.trim()).filter(Boolean),
        ignoreTopics: form.observer.criteria.ignoreTopics.map(item => item.trim()).filter(Boolean),
        triggerKeywords: (form.observer.criteria.triggerKeywords ?? []).map(item => item.trim()).filter(Boolean),
      },
    },
    groups: form.groups.map(group => ({
      chatId: group.chatId.trim(),
      name: group.name.trim(),
      enabled: group.enabled,
      scenarioPreset: group.scenarioPreset,
      directEnabled: group.directEnabled,
      memberPermission: group.memberPermission,
      passiveGroupEnabled: group.passiveGroupEnabled,
      passiveIntervalSeconds: group.passiveIntervalSeconds.trim(),
      passiveMessageCount: group.passiveMessageCount.trim(),
      passiveTicketPolicy: group.passiveTicketPolicy,
      defaultProjectId: group.defaultProjectId.trim(),
      chatPersonaMode: group.chatPersonaMode,
      chatPersona: group.chatPersona.trim(),
      quietHoursEnabled: group.quietHoursEnabled,
      quietHoursStart: group.quietHoursStart.trim(),
      quietHoursEnd: group.quietHoursEnd.trim(),
      observerInstructions: group.observerInstructions.trim(),
      observerFocusTopics: group.observerFocusTopics.map(item => item.trim()).filter(Boolean),
      observerIgnoreTopics: group.observerIgnoreTopics.map(item => item.trim()).filter(Boolean),
      observerTriggerKeywords: group.observerTriggerKeywords.map(item => item.trim()).filter(Boolean),
    })),
  })
}

export function isCredentialAuthError(error: unknown): boolean {
  return error instanceof Error && (error.message.includes('channel_auth_failed') || error.message.includes('invalid_channel_token'))
}
