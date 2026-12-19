import type { ThreadRow, TriggerRow } from '@/channel/_shared/types'
import type { InferredMode, TriggerStrength } from '@/types/admission'
import type { ChatActorRole, ChatChannelId, ChatMemberPermission, ChatScope } from '@/types/chat'
import { latestTrigger, triggerStrengthOf } from '@/channel/_shared/admission'
import { placeholderThread } from '@/channel/_shared/thread-id'
import {
  evaluateChatAccess,
  extractChatScopeAndId,
  isChatChannelId,
  isPrivateChatChannel,
  normalizeChatConfig,
} from '@/channel/chat'
import { isMeshBotSender } from '@/channel/chat/config'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { channel } from '@/service/channel'
import { chat } from '@/service/chat'
import { courier } from '@/service/courier'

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

/** 有效管理员名单：全局管理员对所有渠道生效，渠道专属管理员只在该渠道追加。 */
export async function isChannelAdministrator(channelId: string, name: string | null | undefined): Promise<boolean> {
  return administrator.isAdministrator(channelId, name)
}

/** 触发作者是不是我们在该渠道的 bot 账号；读取时现查账号表，不额外存 self 列。 */
async function ownAccount(trigger: TriggerRow): Promise<boolean> {
  const name = (trigger.actorName ?? '').toLowerCase()
  return name !== '' && (await db.channelAccount.findByChannel(trigger.channelId)).some(account => account.role === 'bot' && account.name.toLowerCase() === name)
}

export async function chatAdministratorsFor(channelId: ChatChannelId, senderId?: string): Promise<string[]> {
  const identities = await administrator.identities(channelId)
  if (channelId === 'ds-bot' && senderId) {
    if (isMeshBotSender(channelId, senderId))
      return []
    const { appId } = await channel.meshBot()
    if (appId && senderId === `ds-bot:${appId}:user`)
      return [...identities, senderId]
  }
  return identities
}

export async function resolveChatTriggerAuthority(
  trigger: TriggerRow,
  thread?: ThreadRow,
): Promise<ChatTriggerAuthority | null> {
  if (!isChatChannelId(trigger.channelId))
    return null
  const resolvedThread = thread ?? await db.thread.findById(trigger.threadId)
  const [meta, config] = await Promise.all([
    courier.state<{ senderId?: string, chatId?: string, scope?: ChatScope }>(trigger.channelId, 'trigger_meta', trigger.id),
    chat.loadConfig(trigger.channelId).catch(() => trigger.channelId === 'ds-bot' ? null : normalizeChatConfig(null)),
  ])
  const extracted = resolvedThread
    ? extractChatScopeAndId(trigger.channelId, resolvedThread.refId)
    : extractChatScopeAndId(trigger.channelId, trigger.threadId)
  const scope = meta?.scope ?? extracted.scope
  const chatId = meta?.chatId ?? extracted.chatId
  const senderId = meta?.senderId || trigger.actorName || ''
  if (isPrivateChatChannel(trigger.channelId)) {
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
  if (!config || (trigger.channelId === 'ds-bot' && !trigger.human)) {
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
  const decision = evaluateChatAccess(config, {
    channelId: trigger.channelId,
    userId: senderId,
    scope,
    chatId,
    administrators: await chatAdministratorsFor(trigger.channelId, meta?.senderId),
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

/** 按触发自身的点名事实和话题订阅判强度；订阅状态每次现查，票可能在建票之后才挂上。 */
export async function triggerStrength(trigger: TriggerRow): Promise<TriggerStrength> {
  const thread = await db.thread.findById(trigger.threadId)
  if (isChatChannelId(trigger.channelId)) {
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

/**
 * 建票前的来源话题登记：auto 模式下把本地还没有记录、但形式合法的来源话题补成占位，
 * 主编排不必等人到那条话题上补一句话。非 auto 保持原样，仍由建票侧拒绝未入库话题。
 */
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
      if (row.channelId === 'ds-bot' && !row.human && (!trigger || row.at >= trigger.at))
        trigger = row
    }
  }
  return trigger ? { strength: await triggerStrength(trigger), triggerId: trigger.id } : undefined
}
