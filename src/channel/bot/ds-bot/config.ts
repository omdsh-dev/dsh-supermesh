import type { ChatAccessDecision, ChatInboundAccessDecision } from '@/channel/chat/config'
import type { BotChannelId } from '@/types/bot'
import type { ChatChannelConfig, ChatMemberPermission, ChatScope } from '@/types/chat'
import {
  DEFAULT_OBSERVER_CONFIG,
  memberPermissionCapabilities,
  resolveBoundAccount,
  resolveEffectiveMemberPermission,
} from '@/channel/chat/config'
import { parseDsBotChatId } from './inbound'

export function isMeshBotSender(channelId: string | undefined, userId: string): boolean {
  return channelId === 'ds-bot' && /^ds-bot:[^:\s]+:bot:/i.test(userId.trim())
}

export function sanitizeDsBotConfig(config: ChatChannelConfig): ChatChannelConfig {
  const memberPermission = resolveEffectiveMemberPermission(config, 'group')
  return {
    directEnabled: config.directEnabled,
    publicGroupChatEnabled: memberPermission !== 'disabled',
    memberPermission,
    passiveGroupEnabled: false,
    passiveIntervalSeconds: 0,
    passiveMessageCount: 0,
    passiveTicketPolicy: 'require_approval',
    groupListenMode: 'all',
    groups: config.groups.map(group => ({
      chatId: group.chatId,
      ...(group.name ? { name: group.name } : {}),
      ...(group.enabled !== undefined ? { enabled: group.enabled } : {}),
      ...(group.defaultProjectId ? { defaultProjectId: group.defaultProjectId } : {}),
    })),
    access: {
      allowUsers: [...config.access.allowUsers],
      denyUsers: [...config.access.denyUsers],
      ...(config.access.bindings?.length ? { bindings: config.access.bindings.map(binding => ({ account: binding.account, userIds: [...binding.userIds] })) } : {}),
    },
    observer: {
      ...DEFAULT_OBSERVER_CONFIG,
      enabled: false,
      criteria: { instructions: '', focusTopics: [], ignoreTopics: [] },
    },
    ...(config.chatPersonaMode ? { chatPersonaMode: config.chatPersonaMode } : {}),
    ...(config.chatPersona ? { chatPersona: config.chatPersona } : {}),
    ...(config.updatedAt ? { updatedAt: config.updatedAt } : {}),
  }
}

export function extractBotScopeAndId(channelId: BotChannelId, threadIdOrRefId: string): { scope: ChatScope, chatId: string } {
  const prefix = `${channelId}:`
  const refId = threadIdOrRefId.startsWith(prefix) ? threadIdOrRefId.slice(prefix.length) : threadIdOrRefId
  if (refId.startsWith('c2c:'))
    return { scope: 'direct', chatId: refId.slice(4) }
  if (refId.startsWith('dm:'))
    return { scope: 'direct', chatId: refId.slice(3) }
  if (refId.startsWith('group:'))
    return { scope: 'group', chatId: refId.slice(6) }
  return { scope: 'group', chatId: refId }
}

export function isDirectBotDelegation(thread: string | { refId?: string, id?: string }): boolean {
  const raw = typeof thread === 'string' ? thread : (thread.refId ?? thread.id ?? '')
  const { chatId } = extractBotScopeAndId('ds-bot', raw)
  return Boolean(parseDsBotChatId(chatId)?.workId)
}

export function checkBotUserAccess(
  config: ChatChannelConfig,
  userId: string,
  administrators: readonly string[] = [],
  channelId: string = 'ds-bot',
): ChatAccessDecision {
  const normalized = userId.trim().toLowerCase()
  if (!normalized)
    return { allowed: false, denied: false, isAdmin: false, reason: 'user_not_allowed' }
  const account = resolveBoundAccount(config, userId)
  const candidates = account ? [normalized, account.toLowerCase()] : [normalized]
  if (config.access.denyUsers.some(entry => candidates.includes(entry.trim().toLowerCase())))
    return { allowed: false, denied: true, isAdmin: false, reason: 'user_denied', ...(account ? { account } : {}) }
  if (isMeshBotSender(channelId, userId))
    return { allowed: false, denied: false, isAdmin: false, reason: 'user_not_allowed' }
  const inAllowList = config.access.allowUsers.some(entry => candidates.includes(entry.trim().toLowerCase()))
  const inGlobalAdmins = administrators.some(entry => candidates.includes(entry.trim().toLowerCase()))
  if (!inAllowList && !inGlobalAdmins)
    return { allowed: false, denied: false, isAdmin: false, reason: 'user_not_allowed', ...(account ? { account } : {}) }
  return { allowed: true, denied: false, isAdmin: true, ...(account ? { account } : {}) }
}

export function evaluateBotAccess(
  config: ChatChannelConfig,
  input: {
    channelId?: string
    userId: string
    scope: ChatScope
    chatId?: string
    administrators?: readonly string[]
  },
): ChatInboundAccessDecision {
  const channelId = input.channelId ?? 'ds-bot'
  const base = checkBotUserAccess(config, input.userId, input.administrators, channelId)
  if (base.denied) {
    return {
      allowed: false,
      denied: true,
      role: 'member',
      permission: 'disabled',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
      reason: 'user_denied',
      ...(base.account ? { account: base.account } : {}),
    }
  }
  if (base.isAdmin) {
    return {
      allowed: true,
      denied: false,
      role: 'admin',
      permission: 'admin',
      canReadRepo: true,
      canPropose: true,
      canDispatch: true,
      ...(base.account ? { account: base.account } : {}),
    }
  }
  const effectivePermission = resolveEffectiveMemberPermission(config, input.scope, input.chatId)
  if (isMeshBotSender(channelId, input.userId)) {
    const allowed = input.scope === 'direct'
      || config.access.allowUsers.some(entry => entry.trim().toLowerCase() === input.userId.trim().toLowerCase())
      || effectivePermission !== 'disabled'
    return {
      allowed,
      denied: false,
      role: 'member',
      permission: allowed ? 'chat_only' : 'disabled',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
      ...(!allowed ? { reason: 'user_not_allowed' as const } : {}),
      ...(base.account ? { account: base.account } : {}),
    }
  }
  const resolvedPermission: ChatMemberPermission = effectivePermission === 'disabled'
    ? 'chat_only'
    : effectivePermission
  const caps = memberPermissionCapabilities(resolvedPermission)
  return {
    allowed: true,
    denied: false,
    role: 'member',
    permission: resolvedPermission,
    ...caps,
    ...(base.account ? { account: base.account } : {}),
  }
}

export function isBotApprovalAllowed(
  config: ChatChannelConfig,
  userId: string,
  administrators: readonly string[] = [],
  channelId: string = 'ds-bot',
): boolean {
  return checkBotUserAccess(config, userId, administrators, channelId).isAdmin
}
