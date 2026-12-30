import type {
  ChatApprovalAdminNotice,
  ChatApprovalPayload,
  ChatApprovalSummary,
  ChatChannelConfig,
  ChatScope,
  MessagingChannelId,
  PassiveTicketPolicy,
} from '@/types/chat'
import { answerLines } from '@/channel/_shared/answers'
import { now } from '@/channel/_shared/primitives'
import { isBotChannelId } from '@/channel/bot/registry'
import { CHAT_SCENARIO_PRESET_LABELS, evaluateChatAccess, extractChatScopeAndId, resolveBoundAccount, resolveGroupPolicy } from '@/channel/chat/config'
import { getChatDriver, isChatChannelId, listChatChannelIds } from '@/channel/chat/registry'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { chatAdministratorsFor } from '@/service/admission'
import { inbox } from '@/service/inbox'
import { triggerRouting } from '@/service/trigger-routing'

const APPROVAL_KEY_PREFIX = 'approval:'
const GRANT_KEY_PREFIX = 'approval_grant:'
export const MAX_PENDING_APPROVALS_PER_REQUESTER = 3
export const MAX_PENDING_APPROVALS_PER_CHAT = 5

const APPROVE_KEYWORDS = /^(?:同意|允许(?:建单|切换)?|确认(?:建单|切换)?|批准(?:建单|切换)?|建单|切换|approve|approved|yes)$/i
const REJECT_KEYWORDS = /^(?:拒绝|不同意|不允许|忽略|取消|不建单|不切换|保持不变|reject|rejected|ignore|ignored|cancel|no)$/i

const deciding = new Map<string, Promise<unknown>>()

export type GroupPresetApprovalExecutor = (summary: ChatApprovalSummary, decidedBy: string) => Promise<void>
let groupPresetApprovalExecutor: GroupPresetApprovalExecutor | null = null

export function setGroupPresetApprovalExecutor(executor: GroupPresetApprovalExecutor | null): void {
  groupPresetApprovalExecutor = executor
}

export type ApprovalDecisionListener = (summary: ChatApprovalSummary, options?: { excludeMessageId?: string }) => Promise<void>
let approvalDecisionListener: ApprovalDecisionListener | null = null

export function setApprovalDecisionListener(listener: ApprovalDecisionListener | null): void {
  approvalDecisionListener = listener
}

export interface RegisterTicketApprovalInput {
  askId: string
  channelId: MessagingChannelId
  threadId: string
  triggerId: string
  scope?: ChatScope
  chatId?: string
  requesterId?: string
  requesterName?: string
  question: string
  payload?: ChatApprovalPayload
  createdAt?: string
  skipRateLimit?: boolean
}

export interface ParsedApprovalReply {
  decision?: 'approve' | 'reject'
  askId?: string
  answerText: string
  isExplicitAnswerCommand: boolean
}

export interface TicketApprovalGrant {
  askId: string
  channelId: MessagingChannelId
  triggerId: string
  threadId: string
  approvedBy: string
  approvedActorId?: string
  approvedOrigin: 'channel' | 'web'
  approvedAt: string
  cardMessageId?: string
}

export interface DecideTicketApprovalInput {
  askId: string
  decision: 'approve' | 'reject'
  origin: 'channel' | 'web'
  channelId?: MessagingChannelId
  actorId?: string
  actorName?: string
  config?: ChatChannelConfig
  answerText?: string
  excludeMessageId?: string
  wakeAnswers?: () => Promise<void>
}

export interface DecideTicketApprovalResult {
  ok: boolean
  status: 'approved' | 'rejected' | 'already_decided' | 'denied' | 'not_found'
  summary?: ChatApprovalSummary
  reason?: string
}

export type ApprovalGrantTarget
  = | string
    | {
      projectId?: string
      triggerId?: string | null
      threadId?: string | null
      threadIds?: readonly string[]
    }

function parseStoredApproval(raw: string): ChatApprovalSummary | undefined {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return undefined
    const obj = parsed as Record<string, unknown>
    if (
      typeof obj.askId !== 'string'
      || typeof obj.channelId !== 'string'
      || !obj.channelId.trim()
      || typeof obj.threadId !== 'string'
      || typeof obj.triggerId !== 'string'
      || typeof obj.question !== 'string'
      || (obj.status !== 'pending' && obj.status !== 'approved' && obj.status !== 'rejected')
      || typeof obj.createdAt !== 'string'
    ) {
      return undefined
    }
    return parsed as ChatApprovalSummary
  }
  catch {
    return undefined
  }
}

function classifyDecisionKeyword(value: string): 'approve' | 'reject' | undefined {
  const cleaned = value
    .trim()
    .replace(/^(?:@\S+\s+)+/, '')
    .replace(/[。.!！,，~～]+$/g, '')
    .trim()
  if (!cleaned)
    return undefined
  if (APPROVE_KEYWORDS.test(cleaned))
    return 'approve'
  if (REJECT_KEYWORDS.test(cleaned))
    return 'reject'
  return undefined
}

export function parseApprovalTextReply(body: string): ParsedApprovalReply | null {
  for (const rawLine of answerLines(body)) {
    const line = rawLine.trim().replace(/^(?:@\S+\s+)+/, '').trim()
    if (!line)
      continue

    if (/^answer(?:[ \t[:：]|$)/i.test(line)) {
      const rest = line.slice(6).trim()
      if (rest.startsWith('[')) {
        const closeBracket = rest.indexOf(']')
        if (closeBracket > 1) {
          const askId = rest.slice(1, closeBracket).trim()
          const afterBracket = rest.slice(closeBracket + 1).trim()
          if (/^[\w:-]+$/.test(askId) && (afterBracket.startsWith(':') || afterBracket.startsWith('：'))) {
            const answerText = afterBracket.slice(1).trim()
            if (answerText) {
              return {
                decision: classifyDecisionKeyword(answerText),
                askId,
                answerText,
                isExplicitAnswerCommand: true,
              }
            }
          }
        }
      }

      if (!rest.startsWith(':') && !rest.startsWith('：')) {
        const colonIdx = rest.indexOf(':')
        const fullWidthColonIdx = rest.indexOf('：')
        const sepIdx = colonIdx > 0 && fullWidthColonIdx > 0
          ? Math.min(colonIdx, fullWidthColonIdx)
          : (colonIdx > 0 ? colonIdx : fullWidthColonIdx)
        if (sepIdx >= 4) {
          const candidate = rest.slice(0, sepIdx).trim()
          const answerText = rest.slice(sepIdx + 1).trim()
          if (/^[\w-]+(?::[\w-]+)*$/.test(candidate) && answerText) {
            return {
              decision: classifyDecisionKeyword(answerText),
              askId: candidate,
              answerText,
              isExplicitAnswerCommand: true,
            }
          }
        }
      }

      const anonymous = (rest.startsWith(':') || rest.startsWith('：') ? rest.slice(1) : rest).trim()
      if (anonymous) {
        return {
          decision: classifyDecisionKeyword(anonymous),
          answerText: anonymous,
          isExplicitAnswerCommand: true,
        }
      }
      continue
    }

    const decision = classifyDecisionKeyword(line)
    if (decision) {
      return {
        decision,
        answerText: line,
        isExplicitAnswerCommand: false,
      }
    }
  }
  return null
}

export async function normalizeAndValidateTicketApproval(params: {
  approval: ChatApprovalPayload
  trigger: { id: string } | null | undefined
  thread: { id: string, kind: string, channelId: string } | null | undefined
}): Promise<ChatApprovalPayload & { title: string }> {
  const title = params.approval.title?.trim() ?? ''
  const projectId = params.approval.projectId?.trim() || undefined
  const summary = params.approval.summary?.trim() || undefined

  if (!params.trigger || !params.thread || params.thread.kind !== 'chat' || !params.thread.channelId.trim())
    throw new Error('附带 approval 发起建单确认时，必须提供聊天渠道触发的 triggerId')
  if (!title)
    throw new Error('approval.title 不能为空，请写清拟创建的工单标题')
  if (projectId && !(await db.project.findById(projectId)))
    throw new Error(`approval.projectId "${projectId}" 不存在，请通过 inbox_read 或 read_channel 核对可用项目 ID`)

  return {
    title,
    ...(projectId ? { projectId } : {}),
    ...(summary ? { summary } : {}),
  }
}

export function collectReachableAdminIds(
  channelId: MessagingChannelId,
  config: ChatChannelConfig,
  administrators: readonly string[] = [],
): string[] {
  const denySet = new Set(config.access.denyUsers.map(entry => entry.trim().toLowerCase()).filter(Boolean))
  const globalAdmins = new Set(administrators.map(entry => entry.trim().toLowerCase()).filter(Boolean))
  const allowSet = new Set(config.access.allowUsers.map(entry => entry.trim().toLowerCase()).filter(Boolean))
  const candidates: string[] = []
  for (const id of config.access.allowUsers) {
    const trimmed = id.trim()
    if (trimmed)
      candidates.push(trimmed)
  }
  for (const binding of config.access.bindings ?? []) {
    const account = binding.account.trim().toLowerCase()
    if (!account || denySet.has(account))
      continue
    if (allowSet.has(account) || globalAdmins.has(account)) {
      for (const userId of binding.userIds) {
        const trimmed = userId.trim()
        if (trimmed)
          candidates.push(trimmed)
      }
    }
  }
  const isValidAdminId = getChatDriver(channelId)?.facets.auth?.isValidAdminId
  const seen = new Set<string>()
  const result: string[] = []
  for (const id of candidates) {
    const key = id.toLowerCase()
    if (seen.has(key) || denySet.has(key))
      continue
    if (isValidAdminId && !isValidAdminId(id))
      continue
    seen.add(key)
    result.push(id)
  }
  return result
}

export async function registerTicketApproval(input: RegisterTicketApprovalInput): Promise<ChatApprovalSummary> {
  const existing = await lookupTicketApproval(input.askId, input.channelId)
  if (existing)
    return existing

  const createdAt = input.createdAt ?? now()
  const resolvedScope = extractChatScopeAndId(input.channelId, input.threadId)
  const scope = input.scope ?? resolvedScope.scope
  const chatId = input.chatId ?? resolvedScope.chatId
  const requesterId = input.requesterId?.trim() || undefined
  const requesterName = input.requesterName?.trim() || undefined

  if (!input.skipRateLimit && input.payload?.kind !== 'group_preset') {
    const pending = await listPendingApprovals(input.channelId)
    if (requesterId) {
      const requesterPending = pending.filter(item =>
        item.kind !== 'group_preset'
        && item.requesterId?.trim().toLowerCase() === requesterId.toLowerCase(),
      ).length
      if (requesterPending >= MAX_PENDING_APPROVALS_PER_REQUESTER)
        throw new Error(`当前发起人已有 ${requesterPending} 条待审批提案（上限 ${MAX_PENDING_APPROVALS_PER_REQUESTER} 条），请等待管理员批复后再提交新提案。`)
    }
    if (scope === 'group' && chatId) {
      const chatPending = pending.filter(item => item.kind !== 'group_preset' && item.chatId === chatId).length
      if (chatPending >= MAX_PENDING_APPROVALS_PER_CHAT)
        throw new Error(`本群当前已有 ${chatPending} 条待审批提案（上限 ${MAX_PENDING_APPROVALS_PER_CHAT} 条），请等待管理员批复后再发起新审批。`)
    }
  }

  const summary: ChatApprovalSummary = {
    askId: input.askId,
    ...(input.payload?.kind ? { kind: input.payload.kind } : {}),
    channelId: input.channelId,
    threadId: input.threadId,
    triggerId: input.triggerId,
    scope,
    chatId,
    ...(requesterId ? { requesterId } : {}),
    ...(requesterName ? { requesterName } : {}),
    ...(input.payload?.chatName?.trim() ? { chatName: input.payload.chatName.trim() } : {}),
    ...(input.payload?.targetPreset ? { targetPreset: input.payload.targetPreset } : {}),
    question: input.question,
    ...(input.payload?.title?.trim() ? { title: input.payload.title.trim() } : {}),
    ...(input.payload?.projectId?.trim() ? { projectId: input.payload.projectId.trim() } : {}),
    ...(input.payload?.summary?.trim() ? { summary: input.payload.summary.trim() } : {}),
    status: 'pending',
    createdAt,
  }
  await db.sourceState.set(input.channelId, `${APPROVAL_KEY_PREFIX}${input.askId}`, JSON.stringify(summary), createdAt)
  return summary
}

export async function attachApprovalRemoteMessage(
  channelId: MessagingChannelId,
  askId: string,
  remoteMessageId: string,
): Promise<void> {
  const current = await lookupTicketApproval(askId, channelId)
  if (!current)
    return
  const updated: ChatApprovalSummary = { ...current, remoteMessageId }
  await db.sourceState.set(channelId, `${APPROVAL_KEY_PREFIX}${askId}`, JSON.stringify(updated), now())
}

export async function attachApprovalAdminNotices(
  channelId: MessagingChannelId,
  askId: string,
  adminNotices: ChatApprovalAdminNotice[],
): Promise<void> {
  const current = await lookupTicketApproval(askId, channelId)
  if (!current || adminNotices.length === 0)
    return
  const existing = current.adminNotices ?? []
  const merged = [...existing]
  for (const notice of adminNotices) {
    if (!merged.some(item => item.remoteMessageId === notice.remoteMessageId))
      merged.push(notice)
  }
  const updated: ChatApprovalSummary = { ...current, adminNotices: merged }
  await db.sourceState.set(channelId, `${APPROVAL_KEY_PREFIX}${askId}`, JSON.stringify(updated), now())
}

export async function lookupTicketApproval(
  askId: string,
  channelId?: MessagingChannelId,
): Promise<ChatApprovalSummary | undefined> {
  if (!askId.trim())
    return undefined
  const key = `${APPROVAL_KEY_PREFIX}${askId.trim()}`
  if (channelId) {
    const row = await db.sourceState.find(channelId, key)
    return row ? parseStoredApproval(row.value) : undefined
  }
  const matches = await db.sourceState.listBySuffix(askId.trim())
  for (const row of matches) {
    if (row.name !== key || !row.channelId.trim())
      continue
    const parsed = parseStoredApproval(row.value)
    if (parsed)
      return parsed
  }
  return undefined
}

export async function listPendingApprovals(channelId?: MessagingChannelId): Promise<ChatApprovalSummary[]> {
  const channels = channelId
    ? [channelId]
    : [...new Set<string>([...listChatChannelIds(), ...(await db.channel.listAll()).map(row => row.id)])]
  const pending: ChatApprovalSummary[] = []
  for (const ch of channels) {
    const rows = await db.sourceState.listByChannel(ch)
    for (const row of rows) {
      if (!row.name.startsWith(APPROVAL_KEY_PREFIX))
        continue
      const summary = parseStoredApproval(row.value)
      if (!summary || summary.status !== 'pending')
        continue
      const ask = await db.inbox.findById(summary.askId)
      if (!ask || !isOpenAsk(ask))
        continue
      pending.push(summary)
    }
  }
  return pending.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

function grantCandidateKeys(target: ApprovalGrantTarget): string[] {
  if (typeof target === 'string') {
    const trimmed = target.trim()
    return trimmed ? [`${GRANT_KEY_PREFIX}${trimmed}`] : []
  }
  const ids = new Set<string>()
  if (target.triggerId?.trim())
    ids.add(target.triggerId.trim())
  if (target.threadId?.trim())
    ids.add(target.threadId.trim())
  if (target.threadIds) {
    for (const id of target.threadIds) {
      if (id.trim())
        ids.add(id.trim())
    }
  }
  return [...ids].map(id => `${GRANT_KEY_PREFIX}${id}`)
}

function parseGrant(raw: string): TicketApprovalGrant | undefined {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return undefined
    const obj = parsed as Record<string, unknown>
    if (typeof obj.triggerId !== 'string' || typeof obj.threadId !== 'string' || typeof obj.askId !== 'string')
      return undefined
    return parsed as TicketApprovalGrant
  }
  catch {
    return undefined
  }
}

async function matchesGrant(channelId: MessagingChannelId, target: ApprovalGrantTarget, value: string): Promise<boolean> {
  if (typeof target === 'string' || !target.projectId || !target.threadId?.includes(':group:'))
    return true
  const grant = parseGrant(value)
  if (!grant)
    return false
  const approval = await lookupTicketApproval(grant.askId, channelId)
  if (!approval?.projectId)
    return true
  if (target.triggerId && grant.triggerId !== target.triggerId)
    return false
  if (grant.threadId !== target.threadId)
    return false
  return approval.status === 'approved' && approval.projectId === target.projectId && approval.triggerId === grant.triggerId
}

export async function findTicketApprovalGrant(
  channelId: MessagingChannelId,
  target: ApprovalGrantTarget,
): Promise<TicketApprovalGrant | undefined> {
  for (const key of grantCandidateKeys(target)) {
    const row = await db.sourceState.find(channelId, key)
    if (row && await matchesGrant(channelId, target, row.value))
      return parseGrant(row.value)
  }
  return undefined
}

export async function hasTicketApprovalGrant(
  channelId: MessagingChannelId,
  target: ApprovalGrantTarget,
): Promise<boolean> {
  return Boolean(await findTicketApprovalGrant(channelId, target))
}

export async function consumeTicketApprovalGrant(
  channelId: MessagingChannelId,
  target: ApprovalGrantTarget,
): Promise<boolean> {
  const keys = grantCandidateKeys(target)
  let consumed = false
  for (const key of keys) {
    const row = await db.sourceState.find(channelId, key)
    if (!row || !await matchesGrant(channelId, target, row.value))
      continue
    consumed = true
    const grant = parseGrant(row.value)
    await db.sourceState.remove(channelId, key)
    if (!grant)
      continue
    for (const alias of grantCandidateKeys(grant)) {
      if (alias === key)
        continue
      const peer = await db.sourceState.find(channelId, alias)
      if (peer?.value !== row.value)
        continue
      await db.sourceState.remove(channelId, alias)
    }
  }
  return consumed
}

async function writeApprovalGrant(summary: ChatApprovalSummary, decidedBy: string, origin: 'channel' | 'web', decidedAt: string, actorId?: string): Promise<void> {
  const grant: TicketApprovalGrant = {
    askId: summary.askId,
    channelId: summary.channelId,
    triggerId: summary.triggerId,
    threadId: summary.threadId,
    approvedBy: decidedBy,
    approvedActorId: actorId ?? (origin === 'web' ? 'web' : undefined),
    approvedOrigin: origin,
    approvedAt: decidedAt,
    ...(summary.remoteMessageId?.trim() ? { cardMessageId: summary.remoteMessageId.trim() } : {}),
  }
  const serialized = JSON.stringify(grant)
  await db.sourceState.set(summary.channelId, `${GRANT_KEY_PREFIX}${summary.triggerId}`, serialized, decidedAt)
  await db.sourceState.set(summary.channelId, `${GRANT_KEY_PREFIX}${summary.threadId}`, serialized, decidedAt)
}

export async function decideTicketApproval(input: DecideTicketApprovalInput): Promise<DecideTicketApprovalResult> {
  const key = input.askId.trim()
  if (!key)
    return { ok: false, status: 'not_found', reason: 'approval_not_found' }

  const previous = deciding.get(key) ?? Promise.resolve()
  const task = previous.then(async (): Promise<DecideTicketApprovalResult> => {
    const summary = await lookupTicketApproval(key, input.channelId)
    if (!summary)
      return { ok: false, status: 'not_found', reason: 'approval_not_found' }

    if (input.origin === 'channel' && input.config) {
      const actorId = input.actorId ?? ''
      const administrators = await chatAdministratorsFor(summary.channelId, actorId)
      if (isBotChannelId(summary.channelId)) {
        const check = (await import('@/service/bot')).bot.checkAccess(input.config, actorId, administrators, summary.channelId)
        if (!check.isAdmin) {
          await triggerRouting.recordApprovalDenied(summary.triggerId, check.reason ?? 'user_not_allowed', check.account || input.actorName || actorId || 'unknown', now())
          return { ok: false, status: 'denied', summary, reason: check.reason ?? 'user_not_allowed' }
        }
      }
      else {
        const extracted = extractChatScopeAndId(summary.channelId, summary.threadId)
        const check = evaluateChatAccess(input.config, {
          channelId: summary.channelId,
          userId: actorId,
          scope: summary.scope ?? extracted.scope,
          chatId: summary.chatId ?? extracted.chatId,
          administrators,
        })
        if (check.role !== 'admin') {
          await triggerRouting.recordApprovalDenied(summary.triggerId, check.reason ?? 'user_not_allowed', check.account || input.actorName || actorId || 'unknown', now())
          return { ok: false, status: 'denied', summary, reason: check.reason ?? 'user_not_allowed' }
        }
      }
    }

    if (summary.status !== 'pending')
      return { ok: true, status: 'already_decided', summary }

    const ask = await db.inbox.findById(summary.askId)
    if (!ask)
      return { ok: false, status: 'not_found', reason: 'ask_not_found' }

    const decidedAt = now()
    const resolvedAccount = input.origin === 'channel' && input.config && input.actorId
      ? resolveBoundAccount(input.config, input.actorId)
      : undefined
    const decidedBy = input.origin === 'web'
      ? 'web'
      : (resolvedAccount || input.actorName?.trim() || input.actorId?.trim() || 'channel_user')

    if (!isOpenAsk(ask)) {
      const parsedExisting = ask.answer ? parseApprovalTextReply(ask.answer) : null
      const syncedStatus = parsedExisting?.decision === 'approve' ? 'approved' : 'rejected'
      if (syncedStatus === 'approved')
        await writeApprovalGrant(summary, summary.decidedBy ?? decidedBy, summary.decidedOrigin ?? input.origin, ask.answeredAt ?? decidedAt, summary.decidedOrigin === 'web' || input.origin === 'web' ? 'web' : input.actorId)
      const synced: ChatApprovalSummary = {
        ...summary,
        status: syncedStatus,
        decidedBy: summary.decidedBy ?? decidedBy,
        decidedOrigin: summary.decidedOrigin ?? input.origin,
        decidedAt: summary.decidedAt ?? ask.answeredAt ?? decidedAt,
      }
      await db.sourceState.set(summary.channelId, `${APPROVAL_KEY_PREFIX}${summary.askId}`, JSON.stringify(synced), decidedAt)
      return { ok: true, status: 'already_decided', summary: synced }
    }

    const isPresetChange = summary.kind === 'group_preset'
    const presetLabel = summary.targetPreset ? CHAT_SCENARIO_PRESET_LABELS[summary.targetPreset] : '自定义'
    const answer = input.decision === 'approve'
      ? (input.answerText?.trim() || (isPresetChange
          ? `已批准将本群场景预设切换为「${presetLabel}」，配置已即时生效。`
          : (summary.title ? `已批准建单（${summary.title}），请立即调用 dispatch_ticket 派发工单。` : '已批准建单，请立即调用 dispatch_ticket 派发工单。')))
      : (input.answerText?.trim() || (isPresetChange
          ? '已拒绝切换本群场景预设，保持原配置不变。'
          : '已拒绝建单（忽略本次群聊触发），请勿创建工单并结束本条邮件。'))

    if (input.decision === 'approve') {
      if (isPresetChange) {
        if (groupPresetApprovalExecutor) {
          await groupPresetApprovalExecutor(summary, decidedBy)
        }
        else if (summary.chatId && summary.targetPreset && isChatChannelId(summary.channelId)) {
          const { chat } = await import('@/service/chat')
          await chat.updateGroupPreset(summary.channelId, summary.chatId, summary.targetPreset, {
            actor: 'reception',
            chatName: summary.chatName,
            reason: `管理员（${decidedBy}）批准切换预设为「${presetLabel}」${summary.summary ? `：${summary.summary}` : ''}`,
          })
        }
      }
      else {
        await writeApprovalGrant(summary, decidedBy, input.origin, decidedAt, input.origin === 'web' ? 'web' : input.actorId)
      }
    }

    await db.inbox.answerByUser(summary.askId, answer, decidedAt)

    const updated: ChatApprovalSummary = {
      ...summary,
      status: input.decision === 'approve' ? 'approved' : 'rejected',
      decidedBy,
      decidedOrigin: input.origin,
      decidedAt,
    }
    await db.sourceState.set(summary.channelId, `${APPROVAL_KEY_PREFIX}${summary.askId}`, JSON.stringify(updated), decidedAt)

    const syncOptions = input.excludeMessageId ? { excludeMessageId: input.excludeMessageId } : undefined
    if (approvalDecisionListener) {
      await approvalDecisionListener(updated, syncOptions).catch(() => undefined)
    }
    else if (isChatChannelId(summary.channelId)) {
      const { chat } = await import('@/service/chat')
      await chat.getChannel(summary.channelId)?.syncApprovalDecision?.(updated, syncOptions).catch(() => undefined)
    }
    else if (isBotChannelId(summary.channelId)) {
      const { bot } = await import('@/service/bot')
      await bot.getChannel(summary.channelId)?.syncApprovalDecision?.(updated, syncOptions).catch(() => undefined)
    }

    if (input.wakeAnswers) {
      await input.wakeAnswers()
    }
    else {
      await inbox.deliverAnswers().catch(() => undefined)
      await inbox.deliver().catch(() => undefined)
    }

    return {
      ok: true,
      status: input.decision === 'approve' ? 'approved' : 'rejected',
      summary: updated,
    }
  })

  const barrier = task.then(() => undefined, () => undefined)
  deciding.set(key, barrier)
  try {
    return await task
  }
  finally {
    if (deciding.get(key) === barrier)
      deciding.delete(key)
  }
}

export async function resolveEffectiveTicketPolicy(
  channelId: MessagingChannelId,
  threadId: string,
  loadConfig: (channelId: MessagingChannelId) => Promise<ChatChannelConfig> | ChatChannelConfig,
): Promise<PassiveTicketPolicy> {
  const config = await loadConfig(channelId)
  const { scope, chatId } = extractChatScopeAndId(channelId, threadId)
  if (scope === 'direct')
    return 'auto_create'
  return resolveGroupPolicy(config, chatId).passiveTicketPolicy
}
