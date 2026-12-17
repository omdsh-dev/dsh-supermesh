import type {
  ChatApprovalPayload,
  ChatApprovalSummary,
  ChatChannelConfig,
  ChatChannelId,
  PassiveTicketPolicy,
} from '@/types/chat'
import { answerLines } from '@/channel/_shared/answers'
import { now } from '@/channel/_shared/primitives'
import { checkUserAccess, extractChatScopeAndId, isMeshBotSender, resolveBoundAccount, resolveGroupPolicy } from '@/channel/chat/config'
import { isChatChannelId, listChatChannelIds } from '@/channel/chat/registry'
import { db } from '@/database'
import { chatAdministratorsFor } from '@/service/admission'
import { inbox } from '@/service/inbox'

const APPROVAL_KEY_PREFIX = 'approval:'
const GRANT_KEY_PREFIX = 'approval_grant:'

const APPROVE_KEYWORDS = /^(?:同意|允许(?:建单)?|确认(?:建单)?|批准(?:建单)?|建单|approve|approved|yes)$/i
const REJECT_KEYWORDS = /^(?:拒绝|不同意|不允许|忽略|取消|不建单|reject|rejected|ignore|ignored|cancel|no)$/i

const deciding = new Map<string, Promise<unknown>>()

export interface RegisterTicketApprovalInput {
  askId: string
  channelId: ChatChannelId
  threadId: string
  triggerId: string
  chatId?: string
  question: string
  payload?: ChatApprovalPayload
  createdAt?: string
}

export interface ParsedApprovalReply {
  decision?: 'approve' | 'reject'
  askId?: string
  answerText: string
  isExplicitAnswerCommand: boolean
}

export interface TicketApprovalGrant {
  askId: string
  channelId: ChatChannelId
  triggerId: string
  threadId: string
  approvedBy: string
  approvedActorId?: string
  approvedOrigin: 'channel' | 'web'
  approvedAt: string
}

export interface DecideTicketApprovalInput {
  askId: string
  decision: 'approve' | 'reject'
  origin: 'channel' | 'web'
  channelId?: ChatChannelId
  actorId?: string
  actorName?: string
  config?: ChatChannelConfig
  answerText?: string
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
      || !isChatChannelId(obj.channelId)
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

  if (!params.trigger || !params.thread || params.thread.kind !== 'chat' || !isChatChannelId(params.thread.channelId))
    throw new Error('附带 approval 发起建单确认时，必须提供聊天渠道触发的 triggerId')
  if (!title)
    throw new Error('approval.title 不能为空，请写清拟创建的工单标题')
  if (projectId && !(await db.project.findById(projectId)))
    throw new Error(`approval.projectId "${projectId}" 不存在，请通过 ${params.thread.channelId === 'ds-bot' && params.thread.id.startsWith('ds-bot:group:') ? 'read_channel 的 meta 视图' : 'read_mailbox'} 核对可用项目 ID`)

  return {
    title,
    ...(projectId ? { projectId } : {}),
    ...(summary ? { summary } : {}),
  }
}

export async function registerTicketApproval(input: RegisterTicketApprovalInput): Promise<ChatApprovalSummary> {
  const existing = await lookupTicketApproval(input.askId, input.channelId)
  if (existing)
    return existing

  const createdAt = input.createdAt ?? now()
  const resolvedScope = extractChatScopeAndId(input.channelId, input.threadId)
  const summary: ChatApprovalSummary = {
    askId: input.askId,
    channelId: input.channelId,
    threadId: input.threadId,
    triggerId: input.triggerId,
    chatId: input.chatId ?? resolvedScope.chatId,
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
  channelId: ChatChannelId,
  askId: string,
  remoteMessageId: string,
): Promise<void> {
  const current = await lookupTicketApproval(askId, channelId)
  if (!current)
    return
  const updated: ChatApprovalSummary = { ...current, remoteMessageId }
  await db.sourceState.set(channelId, `${APPROVAL_KEY_PREFIX}${askId}`, JSON.stringify(updated), now())
}

export async function lookupTicketApproval(
  askId: string,
  channelId?: ChatChannelId,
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
    if (row.name !== key || !isChatChannelId(row.channelId))
      continue
    const parsed = parseStoredApproval(row.value)
    if (parsed)
      return parsed
  }
  return undefined
}

export async function listPendingApprovals(channelId?: ChatChannelId): Promise<ChatApprovalSummary[]> {
  const channels = channelId ? [channelId] : listChatChannelIds()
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
      if (!ask || ask.status !== 'pending')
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

async function matchesGrant(channelId: ChatChannelId, target: ApprovalGrantTarget, value: string) {
  if (channelId !== 'ds-bot' || typeof target === 'string' || !target.threadId?.startsWith('ds-bot:group:') || !target.projectId)
    return true
  const grant = parseGrant(value)
  if (!grant || grant.triggerId !== target.triggerId || grant.threadId !== target.threadId)
    return false
  const approval = await lookupTicketApproval(grant.askId, channelId)
  return approval?.status === 'approved' && approval.projectId === target.projectId && approval.triggerId === grant.triggerId && approval.threadId === grant.threadId
}

export async function findTicketApprovalGrant(
  channelId: ChatChannelId,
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
  channelId: ChatChannelId,
  target: ApprovalGrantTarget,
): Promise<boolean> {
  return Boolean(await findTicketApprovalGrant(channelId, target))
}

export async function consumeTicketApprovalGrant(
  channelId: ChatChannelId,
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
      if (channelId === 'ds-bot' && grant.threadId.startsWith('ds-bot:group:')) {
        const peer = await db.sourceState.find(channelId, alias)
        if (peer?.value !== row.value)
          continue
      }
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

    if (input.origin === 'channel' && isMeshBotSender(summary.channelId, input.actorId ?? ''))
      return { ok: false, status: 'denied', summary, reason: 'user_not_allowed' }
    if (input.origin === 'channel' && input.config) {
      const actorId = input.actorId ?? ''
      const administrators = await chatAdministratorsFor(summary.channelId, actorId)
      const check = checkUserAccess(input.config, actorId, administrators, summary.channelId)
      if (!check.isAdmin) {
        await db.sourceState.set(
          summary.channelId,
          'admission:last_drop',
          JSON.stringify({
            reason: check.reason ?? 'user_not_allowed',
            actor: check.account || input.actorName || actorId || 'unknown',
            ...(actorId ? { senderId: actorId } : {}),
            threadId: summary.threadId,
            at: now(),
          }),
          now(),
        )
        return { ok: false, status: 'denied', summary, reason: check.reason ?? 'user_not_allowed' }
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

    if (ask.status !== 'pending') {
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

    const answer = input.decision === 'approve'
      ? (input.answerText?.trim() || (summary.title ? `已批准建单（${summary.title}），请立即调用 create_ticket 创建工单。` : '已批准建单，请立即调用 create_ticket 创建工单。'))
      : (input.answerText?.trim() || '已拒绝建单（忽略本次群聊触发），请勿创建工单并结束本条邮件。')

    if (input.decision === 'approve')
      await writeApprovalGrant(summary, decidedBy, input.origin, decidedAt, input.origin === 'web' ? 'web' : input.actorId)

    await db.inbox.answerByUser(summary.askId, answer, decidedAt)

    const updated: ChatApprovalSummary = {
      ...summary,
      status: input.decision === 'approve' ? 'approved' : 'rejected',
      decidedBy,
      decidedOrigin: input.origin,
      decidedAt,
    }
    await db.sourceState.set(summary.channelId, `${APPROVAL_KEY_PREFIX}${summary.askId}`, JSON.stringify(updated), decidedAt)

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
  channelId: ChatChannelId,
  threadId: string,
  loadConfig: (channelId: ChatChannelId) => Promise<ChatChannelConfig> | ChatChannelConfig,
): Promise<PassiveTicketPolicy> {
  const config = await loadConfig(channelId)
  const { scope, chatId } = extractChatScopeAndId(channelId, threadId)
  if (scope === 'direct')
    return 'auto_create'
  return resolveGroupPolicy(config, chatId).passiveTicketPolicy
}
