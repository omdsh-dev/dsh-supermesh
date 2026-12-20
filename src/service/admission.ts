import type { AdmissionInput } from '@/channel/_shared/admission'
import type { ThreadRow, TriggerRow } from '@/channel/_shared/types'
import type { InferredMode, TriggerStrength } from '@/types/admission'
import type { ChatActorRole, ChatMemberPermission, ChatScope, MessagingChannelId } from '@/types/chat'
import { channelTriggerRejection, channelTriggerStrength, chatAdmissionScope, gitAdmissionScope, latestTrigger } from '@/channel/_shared/admission'
import { placeholderThread } from '@/channel/_shared/thread-id'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import {
  evaluateChatAccess,
  extractChatScopeAndId,
  isChatChannelId,
  isPrivateChatChannel,
  normalizeChatConfig,
} from '@/channel/chat'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { courier } from '@/service/courier'
import { setting } from '@/service/setting'
import { isBotListed, resolveAdmissionRow } from '@/types/admission'

const CLOSED_TICKET_STATUS = new Set(['done', 'completed', 'cancelled'])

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

export async function isChannelAdministrator(channelId: string, name: string | null | undefined): Promise<boolean> {
  return administrator.isAdministrator(channelId, name)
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

export async function triggerAdmission(trigger: TriggerRow, thread?: ThreadRow): Promise<{ strength: TriggerStrength | null, reason: string | null, input: AdmissionInput }> {
  const [resolvedThread, settings] = await Promise.all([
    thread ?? db.thread.findById(trigger.threadId),
    setting.load(),
  ])
  const sourceConfig = settings.admission[trigger.channelId]
  const messaging = isChatChannelId(trigger.channelId) || isBotChannelId(trigger.channelId)
  let input: AdmissionInput
  if (messaging) {
    const [authority, followers, self, meta] = await Promise.all([
      resolveChatTriggerAuthority(trigger, resolvedThread ?? undefined),
      db.ticketThread.listFollowers(trigger.threadId),
      ownAccount(trigger),
      courier.state<{ senderId?: string }>(trigger.channelId as MessagingChannelId, 'trigger_meta', trigger.id),
    ])
    const subscribed = trigger.ref !== 'passive_batch'
      && followers.some(row => !CLOSED_TICKET_STATUS.has(row.status))
    const scope = chatAdmissionScope(authority?.scope ?? 'group', authority?.chatId ?? '')
    input = {
      self,
      human: Boolean(trigger.human),
      historical: false,
      subscribed,
      admin: Boolean(trigger.human) && authority?.role === 'admin',
      mentioned: Boolean(trigger.mentioned),
      kind: trigger.kind,
      issue: false,
      ignored: false,
      inferred: settings.inferred,
      cells: resolveAdmissionRow(sourceConfig, trigger.channelId, scope),
      botListed: isBotListed(sourceConfig, [meta?.senderId, trigger.actorName]),
      receivesAll: true,
    }
  }
  else {
    const subscribed = (await db.ticketThread.listTicketIds(trigger.threadId)).length > 0
    const scope = gitAdmissionScope(trigger.kind, resolvedThread?.kind)
    input = {
      self: await ownAccount(trigger),
      human: Boolean(trigger.human),
      historical: false,
      subscribed,
      admin: Boolean(trigger.human) && await isChannelAdministrator(trigger.channelId, trigger.actorName),
      mentioned: Boolean(trigger.mentioned),
      kind: trigger.kind,
      issue: resolvedThread?.kind === 'issue',
      ignored: false,
      inferred: settings.inferred,
      cells: resolveAdmissionRow(sourceConfig, trigger.channelId, scope),
      botListed: isBotListed(sourceConfig, [trigger.actorName]),
      receivesAll: true,
    }
  }
  return { strength: channelTriggerStrength(input), reason: channelTriggerRejection(input), input }
}

export async function triggerStrength(trigger: TriggerRow): Promise<TriggerStrength | null> {
  return (await triggerAdmission(trigger)).strength
}

export async function isListedTriggerActor(trigger: TriggerRow, thread?: ThreadRow): Promise<boolean> {
  const resolved = thread ?? await db.thread.findById(trigger.threadId)
  if (isChatChannelId(trigger.channelId) || isBotChannelId(trigger.channelId)) {
    const authority = await resolveChatTriggerAuthority(trigger, resolved ?? undefined)
    return Boolean(trigger.human) && authority?.role === 'admin'
  }
  return Boolean(trigger.human) && await isChannelAdministrator(trigger.channelId, trigger.actorName)
}

export async function syncAdministrators(channelId: string, chatId?: string): Promise<{ channelId: string, chatId: string, administrators: Awaited<ReturnType<typeof administrator.replaceMembers>> }> {
  if (!isChatChannelId(channelId))
    throw new TypeError('sync_unsupported')
  const settings = await setting.load()
  const target = (chatId?.trim() || settings.admission[channelId]?.syncChat?.trim() || '')
  if (!/^oc_[A-Za-z0-9]+$/.test(target))
    throw new TypeError('invalid_sync_chat')
  const members = await chat.fetchMemberIdentities(channelId, target)
  const rows = await administrator.replaceMembers(channelId, members)
  return { channelId, chatId: target, administrators: rows }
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

export async function latestTriggerStrength(threadIds: string[], triggerId?: string): Promise<{ strength: TriggerStrength | null, triggerId: string } | undefined> {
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
