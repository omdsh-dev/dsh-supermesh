import type { ThreadRow, TriggerRow } from '@/channel/_shared/types'
import type { InferredMode, TriggerStrength } from '@/types/admission'
import type { ChatActorRole, ChatMemberPermission, ChatScope, MessagingChannelId } from '@/types/chat'
import { latestTrigger, triggerStrengthOf } from '@/channel/_shared/admission'
import { placeholderThread } from '@/channel/_shared/thread-id'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import {
  evaluateChatAccess,
  extractChatScopeAndId,
  isChatChannelId,
  isPrivateChatChannel,
  normalizeChatConfig,
  readChatKnownMembers,
  resolveEffectiveMemberPermission,
} from '@/channel/chat'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { courier } from '@/service/courier'

const CLOSED_TICKET_STATUS = new Set(['done', 'cancelled'])

export interface ChatTriggerAuthority {
  role: ChatActorRole
  permission: 'admin' | ChatMemberPermission
  canReadRepo: boolean
  canPropose: boolean
  canDispatch: boolean
  scope: ChatScope
  chatId: string
  senderId: string
  account?: string
}

export async function isChannelAdministrator(
  channelId: string,
  name: string | null | undefined,
  options?: { scope?: ChatScope, chatId?: string },
): Promise<boolean> {
  if (await administrator.isAdministrator(channelId, name))
    return true
  const raw = name?.trim()
  if (!raw || !isChatChannelId(channelId))
    return false
  const target = raw.toLowerCase()
  const [config, adminIdentities, members] = await Promise.all([
    chat.loadConfig(channelId).catch(() => null),
    administrator.identities(channelId),
    readChatKnownMembers(channelId).catch(() => []),
  ])
  const deniedIds = new Set((config?.access.denyUsers ?? []).map(item => item.trim().toLowerCase()).filter(Boolean))
  if (deniedIds.has(target))
    return false
  const adminAccounts = new Set(adminIdentities.map(item => item.trim().toLowerCase()).filter(Boolean))
  const adminUserIds = new Set<string>(adminAccounts)
  for (const allowUser of config?.access.allowUsers ?? []) {
    const normalized = allowUser.trim().toLowerCase()
    if (normalized)
      adminUserIds.add(normalized)
  }
  for (const binding of config?.access.bindings ?? []) {
    const account = binding.account.trim().toLowerCase()
    const isAdminAccount = adminAccounts.has(account) || adminUserIds.has(account)
    if (!isAdminAccount)
      continue
    for (const userId of binding.userIds) {
      const normalized = userId.trim().toLowerCase()
      if (normalized)
        adminUserIds.add(normalized)
    }
  }
  if (adminUserIds.has(target))
    return true
  const matchedMember = members.find(member => member.senderName.trim().toLowerCase() === target)
  if (matchedMember) {
    const memberId = matchedMember.senderId.trim().toLowerCase()
    if (deniedIds.has(memberId))
      return false
    if (adminUserIds.has(memberId))
      return true
  }
  if (config && options?.scope) {
    const effectivePerm = resolveEffectiveMemberPermission(config, options.scope, options.chatId)
    if (effectivePerm === 'admin')
      return true
  }
  return false
}

async function ownAccount(trigger: TriggerRow): Promise<boolean> {
  const name = (trigger.actorName ?? '').toLowerCase()
  return name !== '' && (await db.channelAccount.findByChannel(trigger.channelId)).some(account => account.role === 'bot' && account.name.toLowerCase() === name)
}

export async function chatAdministratorsFor(channelId: MessagingChannelId, senderId?: string): Promise<string[]> {
  if (isBotChannelId(channelId))
    return bot.administratorsFor(channelId, senderId)
  return administrator.identities(channelId)
}

export async function resolveChatTriggerAuthority(
  trigger: TriggerRow,
  thread?: ThreadRow,
): Promise<ChatTriggerAuthority | null> {
  const isChat = isChatChannelId(trigger.channelId)
  const isBot = !isChat && isBotChannelId(trigger.channelId)
  if (!isChat && !isBot)
    return null
  const channelId = trigger.channelId as MessagingChannelId
  const resolvedThread = thread ?? await db.thread.findById(trigger.threadId)
  const [meta, config] = await Promise.all([
    courier.state<{ senderId?: string, chatId?: string, scope?: ChatScope }>(channelId, 'trigger_meta', trigger.id),
    isBot
      ? bot.loadConfig(channelId as Parameters<typeof bot.loadConfig>[0]).catch(() => null)
      : chat.loadConfig(channelId as Parameters<typeof chat.loadConfig>[0]).catch(() => normalizeChatConfig(null)),
  ])
  const refInput = resolvedThread ? resolvedThread.refId : trigger.threadId
  const extracted = isBot
    ? extractBotScopeAndId(channelId as Parameters<typeof extractBotScopeAndId>[0], refInput)
    : extractChatScopeAndId(channelId, refInput)
  const scope = meta?.scope ?? extracted.scope
  const chatId = meta?.chatId ?? extracted.chatId
  const senderId = meta?.senderId || trigger.actorName || ''
  if (isChat && isPrivateChatChannel(channelId as Parameters<typeof isPrivateChatChannel>[0])) {
    return {
      role: 'admin',
      permission: 'admin',
      canReadRepo: true,
      canPropose: true,
      canDispatch: true,
      scope: 'direct',
      chatId,
      senderId,
    }
  }
  if (!config || (isBot && !trigger.human)) {
    return {
      role: 'member',
      permission: 'chat_only',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
      scope,
      chatId,
      senderId,
    }
  }
  const administrators = await chatAdministratorsFor(channelId, meta?.senderId)
  const decision = isBot
    ? bot.evaluateAccess(config, {
        channelId: channelId as Parameters<typeof bot.evaluateAccess>[1]['channelId'],
        userId: senderId,
        scope,
        chatId,
        administrators,
      })
    : evaluateChatAccess(config, {
        channelId,
        userId: senderId,
        scope,
        chatId,
        administrators,
      })
  return {
    role: decision.role,
    permission: decision.permission,
    canReadRepo: decision.canReadRepo,
    canPropose: decision.canPropose,
    canDispatch: decision.canDispatch,
    scope,
    chatId,
    senderId,
    ...(decision.account ? { account: decision.account } : {}),
  }
}

export async function triggerStrength(trigger: TriggerRow): Promise<TriggerStrength> {
  const thread = await db.thread.findById(trigger.threadId)
  if (isChatChannelId(trigger.channelId) || isBotChannelId(trigger.channelId)) {
    const [authority, followers, self] = await Promise.all([
      resolveChatTriggerAuthority(trigger, thread ?? undefined),
      db.ticketThread.listFollowers(trigger.threadId),
      ownAccount(trigger),
    ])
    const subscribed = trigger.ref !== 'passive_batch'
      && followers.some(row => !CLOSED_TICKET_STATUS.has(row.status))
    const chatAdmin = authority?.canDispatch ?? false
    return triggerStrengthOf({
      self,
      kind: trigger.kind,
      issue: false,
      human: Boolean(trigger.human),
      mentioned: Boolean(trigger.mentioned),
      subscribed,
      admin: chatAdmin,
    })
  }
  const subscribed = (await db.ticketThread.listTicketIds(trigger.threadId)).length > 0
  return triggerStrengthOf({
    self: await ownAccount(trigger),
    kind: trigger.kind,
    issue: thread?.kind === 'issue',
    human: Boolean(trigger.human),
    mentioned: Boolean(trigger.mentioned),
    subscribed,
    admin: await isChannelAdministrator(trigger.channelId, trigger.actorName),
  })
}

export async function registerMissingThreads(threadIds: string[], inferred: InferredMode, threads = db.thread): Promise<void> {
  if (inferred !== 'auto')
    return
  const at = new Date().toISOString()
  for (const id of new Set(threadIds)) {
    if (await threads.findById(id))
      continue
    const row = placeholderThread(id, at)
    if (row)
      await threads.recordPlaceholder(row)
  }
}

export async function latestTriggerStrength(threadIds: string[], triggerId?: string): Promise<{ strength: TriggerStrength, triggerId: string } | undefined> {
  let trigger = triggerId ? await db.trigger.findById(triggerId) : undefined
  if (!triggerId) {
    const rows = (await Promise.all(threadIds.map(id => db.trigger.listByThread(id, 20)))).flat()
    trigger = latestTrigger(rows)
    // 不让同一话题里的新委派借用先前人类消息的授权。
    for (const row of rows) {
      if (isBotChannelId(row.channelId) && !row.human && (!trigger || row.at >= trigger.at))
        trigger = row
    }
  }
  return trigger ? { strength: await triggerStrength(trigger), triggerId: trigger.id } : undefined
}
