import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import type { AuthorizationDecision, AuthorizationGrantInput, PreparedAuthorization } from '@/service/authorization.types'
import type { AuthorizationBasis, AuthorizationReason, AuthorizationScope } from '@/types/authorization'
import type { ChatScope, MessagingChannelId } from '@/types/chat'
import { createHash, randomUUID } from 'node:crypto'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import { checkUserAccess, evaluateChatAccess, extractChatScopeAndId, isGroupListened, normalizeChatConfig, resolveGroupPolicy } from '@/channel/chat/config'
import { isChatChannelId, isPrivateChatChannel } from '@/channel/chat/registry'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { triggerAdmission } from '@/service/admission'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { setting } from '@/service/setting'
import { parseAuthorizationScope } from '@/utils/authorization'
import { defineService } from '@/utils/service'

const CLOSED_STATUS: readonly DB['ticket']['status'][] = ['done', 'completed', 'cancelled']

const REASON_LABELS: Record<AuthorizationReason, string> = {
  administrator_removed: '管理员身份已被移除',
  permission_denied: '当前渠道权限不足',
  group_disabled: '来源群已停用或权限降级',
  admission_revoked: '来源准入规则已不再允许该请求',
  inference_disabled: '自动推断已关闭或不再允许',
  approval_invalid: '审批确认已失效',
  trigger_missing: '来源触发已不存在',
  actor_mismatch: '来源发送者身份不匹配',
  source_unlinked: '来源话题已解除关联',
}

export function authorizationReasonLabel(reason: AuthorizationReason | string | null | undefined): string {
  return reason && reason in REASON_LABELS ? REASON_LABELS[reason as AuthorizationReason] : '授权已失效'
}

export function authorizationDenialMessage(ticketId: string, reason: AuthorizationReason | string | null | undefined): string {
  return `工单 ${ticketId} 授权复核未通过：${authorizationReasonLabel(reason)}。请在工单详情页点击「重新确认授权」，或由管理员重新确认后再继续。`
}

function canonical(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function sha256(value: unknown): string {
  return createHash('sha256').update(canonical(value)).digest('hex')
}

function isMessagingChannelId(value: string): value is MessagingChannelId {
  return isChatChannelId(value) || isBotChannelId(value)
}

function extractScopeAndId(channelId: MessagingChannelId, threadIdOrRefId: string) {
  return isBotChannelId(channelId)
    ? extractBotScopeAndId(channelId, threadIdOrRefId)
    : extractChatScopeAndId(channelId, threadIdOrRefId)
}

async function loadChatConfig(channelId: MessagingChannelId) {
  return isBotChannelId(channelId)
    ? bot.loadConfig(channelId).catch(() => normalizeChatConfig(null))
    : chat.loadConfig(channelId).catch(() => normalizeChatConfig(null))
}

async function triggerMeta(channelId: string, triggerId: string): Promise<{ senderId?: string, chatId?: string, scope?: ChatScope } | undefined> {
  const row = await db.sourceState.find(channelId, `trigger_meta:${triggerId}`)
  if (!row)
    return undefined
  try {
    const parsed: unknown = JSON.parse(row.value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as { senderId?: string, chatId?: string, scope?: ChatScope } : undefined
  }
  catch {
    return undefined
  }
}

async function chatAdminsFor(channelId: MessagingChannelId, senderId?: string): Promise<string[]> {
  if (isBotChannelId(channelId))
    return bot.administratorsFor(channelId, senderId)
  return administrator.identities(channelId)
}

async function effectiveTicketPolicy(channelId: MessagingChannelId, threadId: string) {
  const config = await loadChatConfig(channelId)
  const { scope, chatId } = extractScopeAndId(channelId, threadId)
  if (scope === 'direct')
    return 'auto_create' as const
  return resolveGroupPolicy(config, chatId).passiveTicketPolicy
}

async function actorIsAdmin(trigger: Selectable<DB['trigger']>, scope: AuthorizationScope): Promise<boolean> {
  if (!trigger.human)
    return false
  const channelId = trigger.channelId
  if (!isMessagingChannelId(channelId))
    return administrator.isAdministrator(channelId, trigger.actorName)
  const meta = await triggerMeta(channelId, trigger.id)
  const sender = meta?.senderId ?? trigger.actorName ?? ''
  if (!sender)
    return false
  const config = await loadChatConfig(channelId)
  const administrators = await chatAdminsFor(channelId, sender)
  if ((scope.chatScope ?? 'group') === 'group' && scope.chatId && !isGroupListened(config, scope.chatId))
    return false
  return isBotChannelId(channelId)
    ? bot.checkAccess(config, sender, administrators, channelId).isAdmin
    : checkUserAccess(config, sender, administrators, channelId).isAdmin
}

async function policyDigest(channelId: string, scope: AuthorizationScope): Promise<string> {
  const settings = await setting.load()
  const admins = (await administrator.identities(channelId)).sort()
  if (!isMessagingChannelId(channelId))
    return sha256({ version: 1, inferred: settings.inferred, admins, rules: settings.autoAcceptRules, admission: settings.admission[channelId] ?? null })
  const config = await loadChatConfig(channelId)
  const chatId = scope.chatId ?? ''
  const group = chatId ? resolveGroupPolicy(config, chatId) : null
  return sha256({
    version: 1,
    inferred: settings.inferred,
    rules: settings.autoAcceptRules,
    admission: settings.admission[channelId] ?? null,
    admins,
    channelId,
    chatScope: scope.chatScope ?? null,
    chatId: chatId || null,
    directEnabled: config.directEnabled,
    publicGroupChatEnabled: config.publicGroupChatEnabled,
    passiveGroupEnabled: config.passiveGroupEnabled,
    passiveTicketPolicy: config.passiveTicketPolicy,
    groupListenMode: config.groupListenMode,
    groupListened: chatId && (scope.chatScope ?? 'group') === 'group' ? isGroupListened(config, chatId) : null,
    effective: group
      ? {
          directEnabled: group.directEnabled,
          publicGroupChatEnabled: group.publicGroupChatEnabled,
          passiveGroupEnabled: group.passiveGroupEnabled,
          passiveTicketPolicy: group.passiveTicketPolicy,
        }
      : null,
    allowUsers: [...config.access.allowUsers].map(value => value.toLowerCase()).sort(),
    denyUsers: [...config.access.denyUsers].map(value => value.toLowerCase()).sort(),
    bindings: (config.access.bindings ?? []).map(binding => ({
      account: binding.account.toLowerCase(),
      userIds: binding.userIds.map(value => value.toLowerCase()).sort(),
    })).sort((left, right) => left.account.localeCompare(right.account)),
  })
}

async function scopeFor(ticketId: string, channelId: string, threadId: string | null, chatScope?: ChatScope, chatId?: string): Promise<AuthorizationScope> {
  const links = await db.ticketThread.listByTicket(ticketId)
  const ticket = await db.ticket.findById(ticketId)
  const threadIds = [...new Set(links.map(link => link.threadId))].sort()
  if (!isMessagingChannelId(channelId) || (chatScope && chatId))
    return { projectId: ticket?.projectId ?? '', threadIds, ...(chatScope ? { chatScope } : {}), ...(chatId ? { chatId } : {}) }
  const thread = threadId ? await db.thread.findById(threadId) : undefined
  if (!thread)
    return { projectId: ticket?.projectId ?? '', threadIds }
  const extracted = extractScopeAndId(channelId, thread.refId)
  return { projectId: ticket?.projectId ?? '', threadIds, chatScope: extracted.scope, chatId: extracted.chatId }
}

async function prepareGrant(input: AuthorizationGrantInput): Promise<PreparedAuthorization> {
  const trigger = input.triggerId ? await db.trigger.findById(input.triggerId) : undefined
  const threadId = input.threadId ?? trigger?.threadId ?? input.threadIds[0] ?? null
  const messaging = isMessagingChannelId(input.channelId)
  const meta = trigger && messaging
    ? await triggerMeta(input.channelId, trigger.id)
    : undefined
  let chatScope: ChatScope | undefined
  let chatId: string | undefined
  if (messaging) {
    chatScope = meta?.scope
    chatId = meta?.chatId
    if ((!chatScope || !chatId) && threadId) {
      const thread = await db.thread.findById(threadId)
      if (thread) {
        const extracted = extractScopeAndId(input.channelId as MessagingChannelId, thread.refId)
        chatScope ??= extracted.scope
        chatId ??= extracted.chatId
      }
    }
  }
  let actorName = input.actorName ?? trigger?.actorName ?? null
  let actorId = input.actorId
  if (actorId === undefined) {
    actorId = messaging
      ? meta?.senderId ?? trigger?.actorName ?? null
      : trigger?.actorName ?? null
  }
  actorName = actorName?.trim() || null
  actorId = actorId?.trim().toLowerCase() || null
  const scope: AuthorizationScope = {
    projectId: input.projectId,
    threadIds: [...new Set(input.threadIds)].sort(),
    ...(chatScope ? { chatScope } : {}),
    ...(chatId ? { chatId } : {}),
  }
  return {
    channelId: input.channelId,
    triggerId: trigger?.id ?? input.triggerId ?? null,
    threadId,
    actorName,
    actorId,
    basis: input.basis,
    scope: JSON.stringify(scope),
    policyDigest: await policyDigest(input.channelId, scope),
  }
}

async function resolvedScope(grant: Selectable<DB['ticket_authorization']>): Promise<AuthorizationScope> {
  const fallback = await scopeFor(grant.ticketId, grant.channelId, grant.threadId)
  const parsed = parseAuthorizationScope(grant.scope) ?? fallback
  if (!isMessagingChannelId(grant.channelId) || (parsed.chatScope && parsed.chatId))
    return parsed
  const threadId = grant.threadId ?? parsed.threadIds[0]
  const thread = threadId ? await db.thread.findById(threadId) : undefined
  if (!thread)
    return parsed
  const extracted = extractScopeAndId(grant.channelId, thread.refId)
  return {
    projectId: parsed.projectId,
    threadIds: parsed.threadIds,
    chatScope: parsed.chatScope ?? extracted.scope,
    chatId: parsed.chatId ?? extracted.chatId,
  }
}

async function nextAt(ticketId: string): Promise<string> {
  const latest = await db.ticketAuthorization.latest(ticketId)
  return new Date(Math.max(Date.now(), latest ? Date.parse(latest.createdAt) + 1 : 0)).toISOString()
}

async function appendGrant(ticketId: string, prepared: PreparedAuthorization): Promise<Selectable<DB['ticket_authorization']>> {
  return db.ticketAuthorization.append({
    id: randomUUID(),
    ticketId,
    ...prepared,
    createdAt: await nextAt(ticketId),
    recheckedAt: null,
    recheckResult: null,
    recheckReason: null,
    revokedAt: null,
  })
}

type Verdict = { allowed: true } | { allowed: false, reason: AuthorizationReason }

async function evaluateChatAdmin(channelId: MessagingChannelId, actorId: string | null, scope: AuthorizationScope): Promise<AuthorizationReason | null> {
  const config = await loadChatConfig(channelId)
  if ((scope.chatScope ?? 'group') === 'group' && scope.chatId && !isGroupListened(config, scope.chatId))
    return 'group_disabled'
  if (isChatChannelId(channelId) && isPrivateChatChannel(channelId))
    return null
  const sender = actorId ?? ''
  if (!sender)
    return 'actor_mismatch'
  const administrators = await chatAdminsFor(channelId, sender)
  const decision = isBotChannelId(channelId)
    ? bot.checkAccess(config, sender, administrators, channelId)
    : checkUserAccess(config, sender, administrators, channelId)
  if (decision.denied)
    return 'permission_denied'
  if (!decision.isAdmin)
    return 'administrator_removed'
  return null
}

async function evaluateChatInferred(channelId: MessagingChannelId, grant: Selectable<DB['ticket_authorization']>, scope: AuthorizationScope): Promise<AuthorizationReason | null> {
  const config = await loadChatConfig(channelId)
  if ((scope.chatScope ?? 'group') === 'group' && scope.chatId && !isGroupListened(config, scope.chatId))
    return 'group_disabled'
  if (!isChatChannelId(channelId) || !isPrivateChatChannel(channelId)) {
    const sender = grant.actorId ?? ''
    if (!sender)
      return 'actor_mismatch'
    const administrators = await chatAdminsFor(channelId, sender)
    const access = isBotChannelId(channelId)
      ? bot.evaluateAccess(config, { channelId, userId: sender, scope: scope.chatScope ?? 'group', chatId: scope.chatId, administrators })
      : evaluateChatAccess(config, { channelId, userId: sender, scope: scope.chatScope ?? 'group', chatId: scope.chatId, administrators })
    if (!access.allowed) {
      const group = scope.chatId ? resolveGroupPolicy(config, scope.chatId) : config
      if ((scope.chatScope ?? 'group') === 'group' && !group.publicGroupChatEnabled && !access.denied)
        return 'group_disabled'
      return 'permission_denied'
    }
  }
  const policy = scope.chatScope === 'direct'
    ? 'auto_create'
    : await effectiveTicketPolicy(channelId, grant.threadId ?? scope.chatId ?? '')
  return policy === 'auto_create' ? null : 'inference_disabled'
}

async function evaluateGrant(grant: Selectable<DB['ticket_authorization']>, ticket: Selectable<DB['ticket']>, scope: AuthorizationScope): Promise<Verdict> {
  if (grant.basis === 'manual' || grant.basis === 'self')
    return { allowed: true }
  if (grant.basis === 'admission') {
    const trigger = grant.triggerId ? await db.trigger.findById(grant.triggerId) : undefined
    if (!trigger)
      return { allowed: false, reason: 'trigger_missing' }
    const admission = await triggerAdmission(trigger)
    return admission.strength === 'explicit' ? { allowed: true } : { allowed: false, reason: 'admission_revoked' }
  }
  const channelId = grant.channelId
  if (grant.basis === 'approval') {
    const actorId = grant.actorId ?? (grant.actorName === 'web' ? 'web' : null)
    if (!actorId || actorId === 'web' || actorId === 'owner')
      return { allowed: true }
    if (isMessagingChannelId(channelId)) {
      const denied = await evaluateChatAdmin(channelId, actorId, scope)
      return denied ? { allowed: false, reason: denied } : { allowed: true }
    }
    return await administrator.isAdministrator(channelId, actorId) ? { allowed: true } : { allowed: false, reason: 'administrator_removed' }
  }
  if (grant.basis === 'inferred') {
    const settings = await setting.load()
    if (isMessagingChannelId(channelId)) {
      const denied = await evaluateChatInferred(channelId, grant, scope)
      if (denied)
        return { allowed: false, reason: denied }
    }
    else if (settings.inferred !== 'auto') {
      return { allowed: false, reason: 'inference_disabled' }
    }
    const matches = (await db.triggerDisposition.listByTicket(ticket.id)).filter(row => row.stage === 'rule')
    if (matches.length && !matches.some(row => settings.autoAcceptRules.some(rule => rule.id === row.outcome && rule.enabled)))
      return { allowed: false, reason: 'inference_disabled' }
    return { allowed: true }
  }
  const trigger = grant.triggerId ? await db.trigger.findById(grant.triggerId) : undefined
  if (!trigger)
    return { allowed: false, reason: 'trigger_missing' }
  if (!trigger.human)
    return { allowed: false, reason: 'actor_mismatch' }
  if (grant.basis === 'subscribed_follow' && !(await db.ticketThread.listByTicket(ticket.id)).some(link => link.threadId === trigger.threadId))
    return { allowed: false, reason: 'source_unlinked' }
  if (isMessagingChannelId(channelId)) {
    let sender = grant.actorId
    if (sender) {
      const meta = await triggerMeta(channelId, trigger.id)
      if (meta?.senderId && meta.senderId.toLowerCase() !== sender.toLowerCase())
        return { allowed: false, reason: 'actor_mismatch' }
    }
    else {
      const meta = await triggerMeta(channelId, trigger.id)
      sender = meta?.senderId ?? trigger.actorName?.toLowerCase() ?? null
    }
    const denied = await evaluateChatAdmin(channelId, sender, scope)
    return denied ? { allowed: false, reason: denied } : { allowed: true }
  }
  const identity = grant.actorId ?? grant.actorName
  if (!identity)
    return { allowed: false, reason: 'actor_mismatch' }
  return await administrator.isAdministrator(channelId, identity) ? { allowed: true } : { allowed: false, reason: 'administrator_removed' }
}

async function appendRecheck(grant: Selectable<DB['ticket_authorization']>, verdict: Verdict, digest: string): Promise<Selectable<DB['ticket_authorization']>> {
  const at = await nextAt(grant.ticketId)
  return db.ticketAuthorization.append({
    id: randomUUID(),
    ticketId: grant.ticketId,
    channelId: grant.channelId,
    triggerId: grant.triggerId,
    threadId: grant.threadId,
    actorName: grant.actorName,
    actorId: grant.actorId,
    basis: grant.basis,
    scope: grant.scope,
    policyDigest: digest,
    createdAt: at,
    recheckedAt: at,
    recheckResult: verdict.allowed ? 'allowed' : 'denied',
    recheckReason: verdict.allowed ? null : verdict.reason,
    revokedAt: verdict.allowed ? null : at,
  })
}

async function synthesizeLegacyGrant(ticket: Selectable<DB['ticket']>): Promise<Selectable<DB['ticket_authorization']>> {
  const links = await db.ticketThread.listByTicket(ticket.id)
  const threadIds = links.map(link => link.threadId)
  const thread = links.length ? await db.thread.findById(links[0]!.threadId) : undefined
  const trigger = thread ? await db.trigger.findLatestByThread(thread.id) : undefined
  if (!trigger) {
    return appendGrant(ticket.id, await prepareGrant({
      channelId: ticket.channelId,
      basis: 'manual',
      projectId: ticket.projectId,
      threadIds,
      threadId: links[0]?.threadId ?? null,
      triggerId: null,
      actorName: null,
      actorId: null,
    }))
  }
  const prepared = await prepareGrant({
    channelId: trigger.channelId,
    basis: 'inferred',
    projectId: ticket.projectId,
    threadIds: threadIds.length ? threadIds : [trigger.threadId],
    triggerId: trigger.id,
    threadId: trigger.threadId,
    actorName: trigger.actorName,
  })
  const scope = parseAuthorizationScope(prepared.scope)!
  const bots = await db.channelAccount.findByChannel(trigger.channelId)
  const actor = (trigger.actorName ?? '').toLowerCase()
  const self = actor !== '' && bots.some(account => account.role === 'bot' && account.name.toLowerCase() === actor)
  const followers = await db.ticketThread.listFollowers(trigger.threadId)
  const subscribed = trigger.ref !== 'passive_batch' && followers.some(row => !CLOSED_STATUS.includes(row.status))
  let basis: AuthorizationBasis = 'inferred'
  if (self)
    basis = 'self'
  else if (await actorIsAdmin(trigger, scope))
    basis = trigger.mentioned ? 'admin_mention' : subscribed ? 'subscribed_follow' : 'inferred'
  return appendGrant(ticket.id, { ...prepared, basis })
}

export const authorization = defineService({
  prepareGrant,
  async recheck(ticketId: string, options: { dedupe?: boolean } = {}): Promise<AuthorizationDecision> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('工单不存在')
    let grant = await db.ticketAuthorization.latestGrant(ticketId)
    if (!grant)
      grant = await synthesizeLegacyGrant(ticket)
    const scope = await resolvedScope(grant)
    const digest = await policyDigest(grant.channelId, scope)
    const latest = await db.ticketAuthorization.latest(ticketId)
    if (options.dedupe && latest && latest.id !== grant.id && latest.recheckResult && latest.createdAt >= grant.createdAt && latest.policyDigest === digest) {
      return {
        allowed: latest.recheckResult === 'allowed',
        reason: latest.recheckResult === 'denied' ? latest.recheckReason as AuthorizationReason | null : null,
        ticketId,
        grant,
        recheck: latest,
        recorded: false,
      }
    }
    const verdict = await evaluateGrant(grant, ticket, scope)
    const recheck = await appendRecheck(grant, verdict, digest)
    return {
      allowed: verdict.allowed,
      reason: verdict.allowed ? null : verdict.reason,
      ticketId,
      grant,
      recheck,
      recorded: true,
    }
  },
  async confirm(ticketId: string, actorName = 'owner'): Promise<{ grant: Selectable<DB['ticket_authorization']>, recheck: Selectable<DB['ticket_authorization']> }> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('工单不存在')
    if (CLOSED_STATUS.includes(ticket.status))
      throw new Error('工单已结束')
    const links = await db.ticketThread.listByTicket(ticketId)
    const prepared = await prepareGrant({
      channelId: ticket.channelId,
      basis: 'manual',
      projectId: ticket.projectId,
      threadIds: links.map(link => link.threadId),
      threadId: links[0]?.threadId ?? null,
      triggerId: null,
      actorName,
      actorId: 'owner',
    })
    const grant = await appendGrant(ticketId, prepared)
    const scope = await resolvedScope(grant)
    const digest = await policyDigest(grant.channelId, scope)
    const recheck = await appendRecheck(grant, { allowed: true }, digest)
    return { grant, recheck }
  },
  async list(ticketId: string) {
    return db.ticketAuthorization.listByTicket(ticketId)
  },
  async notifyDenied(ticketId: string, decision: AuthorizationDecision): Promise<void> {
    if (decision.allowed)
      return
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || CLOSED_STATUS.includes(ticket.status))
      return
    await db.inbox.enqueue({
      id: `supermesh:authorization-denied:${decision.recheck.id}`,
      type: 'manager',
      projectId: ticket.projectId,
      origin: 'system',
      kind: 'notice',
      ticketId: ticket.id,
      title: '授权复核未通过',
      message: authorizationDenialMessage(ticket.id, decision.reason),
    }).catch(() => undefined)
  },
})
