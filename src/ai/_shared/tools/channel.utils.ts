import type { ChatApprovalPayload } from '@/types/chat'
import type { ShortIds } from '@/utils/short-ids'
import { createHash } from 'node:crypto'
import { formatQuestion } from '@/channel/_shared/question'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import { extractChatScopeAndId, isChatChannelId } from '@/channel/chat'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { shortKind } from '@/utils/short-ids'

/**
 * 渠道观测策略：回复前必须先读过那条话题。
 *
 * 照官方 `dsh-fs-observation-policy` 的结构：按 owner（这里是会话对象，弱引用，
 * 会话回收时状态自动释放）持有每个话题的观测记录；写入前校验，未见即拒绝并给出错误码。
 * 目的是让 Agent 先看清渠道现状再决定要不要说话，避免重复发言。
 */
export interface Observation {
  /** 读到的最后一条消息 id，用作「读的是哪一版」的依据。 */
  version: string
}

export const observed = new WeakMap<object, Map<string, Observation>>()

export function owner(exec: { agent?: { session?: object } }): object | undefined {
  return exec.agent?.session
}

/** 同一条触发的同一回复目的只入队一次；首次发送和重试复用同一个幂等键。 */
export function replyKey(triggerId: string, purpose: string): string {
  return `reply:${createHash('sha256').update(JSON.stringify([triggerId, purpose])).digest('hex').slice(0, 32)}`
}

function isBareChannelKey(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || !trimmed.includes(':'))
    return false
  if (/\s/.test(trimmed) || /^https?:\/\//i.test(trimmed))
    return false
  return !trimmed.startsWith('/')
}

export async function isThreadId(value: string): Promise<boolean> {
  if (!isBareChannelKey(value))
    return false
  return Boolean(await db.thread.findById(value.trim()))
}

export async function isTriggerId(value: string): Promise<boolean> {
  if (!isBareChannelKey(value))
    return false
  return Boolean(await db.trigger.findById(value.trim()))
}

export async function channelResource(refs: ShortIds, value: string) {
  const resource = value.trim()
  const kind = shortKind(resource)
  if (kind === 'tr')
    return { triggerId: refs.resolve('tr', resource) }
  if (kind === 'th')
    return { threadId: refs.resolve('th', resource) }
  if (kind)
    throw new Error('读取渠道需要话题 th: 或触发 tr: 短 ID')
  if (resource.startsWith('trigger/'))
    return { triggerId: refs.resolve('tr', resource.slice('trigger/'.length).trim()) }
  if (resource.startsWith('thread/'))
    return { threadId: refs.resolve('th', resource.slice('thread/'.length).trim()) }
  if (resource.startsWith('ticket/')) {
    const ticketId = resource.slice('ticket/'.length).trim()
    if (shortKind(ticketId))
      throw new Error('ticket/ 需要工单编号')
    return { ticketId }
  }
  if (await isTriggerId(resource))
    return { triggerId: resource }
  if (await isThreadId(resource))
    return { threadId: resource }
  return { resource }
}

export function isPrivateChatThread(thread: { kind: string, channelId: string, refId: string }): boolean {
  if (thread.kind !== 'chat')
    return false
  if (isBotChannelId(thread.channelId))
    return extractBotScopeAndId(thread.channelId, thread.refId).scope === 'direct'
  if (isChatChannelId(thread.channelId))
    return extractChatScopeAndId(thread.channelId, thread.refId).scope === 'direct'
  return false
}

export function assertRoleCanReadThread(
  role: string,
  thread: { id: string, kind: string, channelId: string, refId: string },
  allowedThreads: ReadonlySet<string>,
): void {
  if (role === 'worker' && isPrivateChatThread(thread) && !allowedThreads.has(thread.id))
    throw new Error('Worker 不能读取非本任务的私聊内容')
}

export async function filterTicketThreadsForRole<T extends { threadId: string }>(
  role: string,
  ownTicketId: string | undefined,
  targetTicketId: string,
  links: readonly T[],
  allowedThreads: ReadonlySet<string>,
): Promise<T[]> {
  if (role !== 'worker' || targetTicketId === ownTicketId)
    return [...links]

  const accessible: T[] = []
  for (const link of links) {
    if (allowedThreads.has(link.threadId)) {
      accessible.push(link)
      continue
    }
    const thread = await db.thread.findById(link.threadId)
    if (thread && !isPrivateChatThread(thread))
      accessible.push(link)
  }
  return accessible
}

export async function filterContextThreadsForRole<T extends { threadId: string }>(
  role: string,
  links: readonly T[],
  allowedThreads: ReadonlySet<string>,
): Promise<T[]> {
  if (role !== 'worker')
    return [...links]
  const accessible: T[] = []
  for (const link of links) {
    if (allowedThreads.has(link.threadId)) {
      accessible.push(link)
      continue
    }
    const thread = await db.thread.findById(link.threadId)
    if (thread && !isPrivateChatThread(thread))
      accessible.push(link)
  }
  return accessible
}

export async function isThreadSubscribedForTrigger(threadId: string, triggerAt: string): Promise<boolean> {
  const followers = await db.ticketThread.listFollowers(threadId)
  if (followers.some(row => !['done', 'cancelled'].includes(row.status)))
    return true

  for (const row of followers) {
    if (row.status !== 'done')
      continue
    const ticket = await db.ticket.findById(row.ticketId)
    if (!ticket)
      continue
    const settledAt = ticket.endedAt ?? ticket.updatedAt
    if (triggerAt <= settledAt)
      return true
  }
  return false
}

export function observe(exec: { agent?: { session?: object } }, threadId: string, version: string): void {
  const holder = owner(exec)
  if (!holder)
    return
  let byTarget = observed.get(holder)
  if (!byTarget) {
    byTarget = new Map()
    observed.set(holder, byTarget)
  }
  byTarget.set(threadId, { version })
}

/** 与官方 `requirePresent` 同义：没读过就抛出带错误码的拒绝。 */
export function requireObserved(exec: { agent?: { session?: object } }, threadId: string, verb: string): Observation {
  const holder = owner(exec)
  const prior = holder ? observed.get(holder)?.get(threadId) : undefined
  if (!prior) {
    const error = new Error(`${verb} 需要先读过这个话题：调用 read_channel，resource 用 thread/<id> 或 trigger/<triggerId>`)
    error.name = 'ChannelNotObserved'
    throw error
  }
  return prior
}

/** 话题的最新消息 id，用于判定「读的是哪一版」。 */
export async function latestVersion(threadId: string): Promise<string> {
  const triggers = await db.trigger.listRecent(1000)
  const latest = triggers.filter(item => item.threadId === threadId).sort((a, b) => b.at.localeCompare(a.at))[0]
  return latest?.id ?? 'empty'
}

/** 记下「这个会话读过这个话题」，并把读到的那一版留下来。 */
export async function markThread(exec: { agent?: { session?: object } }, threadId: string): Promise<void> {
  observe(exec, threadId, await latestVersion(threadId))
}

const NUMBERED_ITEM_RE = /^\s*(?:\d+[.)、）]|[A-D][.)、])\s*\S/i
const CONFIRMATION_HEADING_RE = /^\s*[^\n]{0,24}(?:需要|待|请)[^\n]{0,8}(?:确认|修改|决定|选择)[^\n]{0,12}[：:]\s*$/m
const EXPLICIT_CHOICE_RE = /^\s*(?:单选|多选)(?:[，,]\s*也可自填)?\s*[：:]/m

export function looksLikeUncardedQuestion(text: string): boolean {
  const normalized = text.trim()
  if (!normalized)
    return false
  if (EXPLICIT_CHOICE_RE.test(normalized))
    return true
  const lines = normalized.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (lines.some(line => /[？?]$/.test(line)))
    return true
  const numbered = lines.filter(line => NUMBERED_ITEM_RE.test(line)).length
  return numbered >= 2 && CONFIRMATION_HEADING_RE.test(normalized)
}

/**
 * 聊天渠道单口出声中继：后台主编排 / 项目编排对聊天话题的对外发言不直接发往平台，
 * 而是中继给同一主代理的前台接待（reception），由前台按单群人设与近期上下文统一转述，
 * 彻底杜绝前台与后台各自回复一句造成口吻割裂或刷屏。
 */
export async function relayChatReplyToReception(input: {
  origin: 'orchestrator' | 'manager'
  mainAgentId?: string | null
  projectId?: string | null
  triggerId: string
  threadId: string
  text: string
  mentionUserIds?: string[]
  cardMode?: 'auto' | 'text' | 'card'
}) {
  const mainAgentId = (input.mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
  const hints: string[] = []
  if (input.mentionUserIds?.length)
    hints.push(`建议定向 @：${input.mentionUserIds.join(', ')}`)
  if (input.cardMode)
    hints.push(`卡片模式：${input.cardMode}`)
  const body = [
    `[后台中继待转述] 来源：${input.origin === 'manager' ? '项目编排' : '后台主编排'}`,
    ...(hints.length ? [hints.join(' · ')] : []),
    '请结合近期聊天上下文与当前生效人设，用统一自然口吻通过 send_channel 向群/私聊转述以下内容（避免原样泄露内部仓库名或重复寒暄）；若内容包含需要用户回答或确认的问题，不要混在正文里，改用 ask_user 交互卡片提问（保留 options/allowCustom 与 detail）：',
    '',
    input.text,
  ].join('\n')
  const row = await db.inbox.enqueue({
    id: `supermesh:relay:${replyKey(input.triggerId, input.text)}`,
    type: 'reception',
    origin: input.origin,
    kind: 'notice',
    mainAgentId,
    projectId: input.projectId ?? null,
    workerId: null,
    triggerId: input.triggerId,
    threadId: input.threadId,
    ticketId: null,
    title: '后台进展待转述',
    message: body,
  })
  return { row, mainAgentId }
}

export async function relayChatAskToReception(input: {
  origin: 'orchestrator'
  mainAgentId?: string | null
  projectId?: string | null
  triggerId: string
  threadId: string
  question: string
  summary?: string
  detail?: string
  options?: { label: string, description?: string }[]
  multiSelect?: boolean
  allowCustom?: boolean
  approval?: ChatApprovalPayload
}) {
  const mainAgentId = (input.mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
  const formatted = input.approval
    ? input.question
    : formatQuestion({
        question: input.question,
        summary: input.summary,
        detail: input.detail,
        options: input.options,
        multiSelect: input.multiSelect,
        allowCustom: input.allowCustom,
      })
  const lines = [
    `[后台提问待转交] 请以统一口吻向用户确认；若你已从上下文或记忆中确知答案可直接 answer(askId)，否则必须调用 ask_user(triggerId="${input.triggerId}") 发送交互卡片向用户提问（保留 options/allowCustom 与 detail；带 [建单审批信息] 时原样传 approval 参数），并在收到答复后 answer(askId) 回传后台，禁止把问题写成普通文本发送。`,
    ...(input.approval
      ? [`[建单审批信息] ${JSON.stringify(input.approval)}`]
      : []),
    '',
    formatted,
  ]
  const row = await db.inbox.enqueueAsk({
    type: 'reception',
    origin: input.origin,
    mainAgentId,
    projectId: input.projectId ?? null,
    triggerId: input.triggerId,
    threadId: input.threadId,
    title: input.approval ? '后台建单确认待转交' : '后台提问待转交',
    message: lines.join('\n'),
  })
  return { row, mainAgentId }
}
