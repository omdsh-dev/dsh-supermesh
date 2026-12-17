import type { ShortIds } from '@/utils/short-ids'
import { createHash } from 'node:crypto'
import { extractChatScopeAndId, isChatChannelId } from '@/channel/chat'
import { db } from '@/database'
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

/** 同一条触发 + 同一正文只入队一次，与官方 `key('reply', triggerId, text)` 同义。 */
export function replyKey(triggerId: string, body: string): string {
  return `reply:${createHash('sha256').update(JSON.stringify([triggerId, body])).digest('hex').slice(0, 32)}`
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
  if (thread.kind !== 'chat' || !isChatChannelId(thread.channelId))
    return false
  return extractChatScopeAndId(thread.channelId, thread.refId).scope === 'direct'
}

export function assertRoleCanReadThread(
  role: string,
  thread: { id: string, kind: string, channelId: string, refId: string },
  allowedThreads: ReadonlySet<string>,
): void {
  if (role === 'worker' && isPrivateChatThread(thread) && !allowedThreads.has(thread.id))
    throw new Error('Worker 不能读取非本任务的私聊内容')
}

export async function filterTicketThreadsForRole(
  role: string,
  ownTicketId: string | undefined,
  targetTicketId: string,
  links: { threadId: string }[],
  allowedThreads: ReadonlySet<string>,
): Promise<{ threadId: string }[]> {
  if (role !== 'worker' || targetTicketId === ownTicketId)
    return links

  const accessible: { threadId: string }[] = []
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

/**
 * 关联上下文只补信息，不扩展 Worker 的私聊读取权限：
 * 仅本票来源订阅里已允许的私聊，或非私聊话题可见；其余角色沿用既有读取边界。
 */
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
  if (followers.some(row => !['done', 'completed', 'cancelled'].includes(row.status)))
    return true

  for (const row of followers) {
    if (row.status !== 'done' && row.status !== 'completed')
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
