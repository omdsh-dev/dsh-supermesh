import type { TicketStatus } from '@/database/types'
import { db } from '@/database'
import { authorization } from '@/service/authorization'
import { ticketMedia } from '@/service/ticket-media'

interface SubscriptionTicket { id: string, status: TicketStatus }

export interface SubscriptionPlan<T> {
  revive: T[]
  follow: T[]
  triage: boolean
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 评论正文里点名了哪些票：按完整票号匹配，避免 T-1 误命中 T-10 或更长的词。 */
export function referencedTicketIds(text: string, tickets: readonly { id: string }[]): string[] {
  const matched: string[] = []
  for (const ticket of tickets) {
    if (!ticket.id || matched.includes(ticket.id))
      continue
    const pattern = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(ticket.id)}(?![A-Za-z0-9_-])`, 'i')
    if (pattern.test(text))
      matched.push(ticket.id)
  }
  return matched
}

/**
 * 话题订阅票的投递计划：活票照旧跟进；已结束票只在人的新消息里恢复。
 * 同一话题只有一张结束票时直接恢复；多张结束票必须由票号或引用消息明确指向一张，
 * 指不清就交给主编排分诊，不能默认总拉起最后一张，也不能静默丢掉人的后续。
 */
export function planSubscriptionRecipients<T extends SubscriptionTicket>(input: {
  tickets: readonly T[]
  human: boolean
  fresh: boolean
  body?: string
  pointedTicketIds?: readonly string[]
}): SubscriptionPlan<T> {
  const followers = input.tickets.filter(ticket => ticket.status !== 'cancelled')
  const live = followers.filter(ticket => ticket.status !== 'done')
  const done = followers.filter(ticket => ticket.status === 'done')
  if (!input.human || !input.fresh)
    return { revive: [], follow: live, triage: false }
  const pointed = new Set(input.pointedTicketIds ?? [])
  for (const id of referencedTicketIds(input.body ?? '', input.tickets))
    pointed.add(id)
  const directed = input.tickets.filter(ticket => pointed.has(ticket.id))
  const explicit = directed.filter(ticket => ticket.status === 'done')
  const directedCancelled = directed.some(ticket => ticket.status === 'cancelled')
  if (!live.length) {
    if (directedCancelled)
      return { revive: [], follow: [], triage: done.length > 0 }
    if (explicit.length === 1)
      return { revive: explicit, follow: [], triage: false }
    if (explicit.length > 1)
      return { revive: [], follow: [], triage: true }
    if (done.length === 1 && explicit.length === 0)
      return { revive: done, follow: [], triage: false }
    return { revive: [], follow: [], triage: done.length > 0 }
  }
  if (!directedCancelled && explicit.length === 1)
    return { revive: explicit, follow: live, triage: false }
  return { revive: [], follow: live, triage: false }
}

/** 聊天里引用/回复到某张票的结果卡片或提问消息时，这条回复就明确指向那张票。 */
export async function quotedTicketIds(channelId: string, triggerId: string): Promise<string[]> {
  const row = await db.sourceState.find(channelId, `trigger_meta:${triggerId}`)
  if (!row)
    return []
  let meta: unknown
  try {
    meta = JSON.parse(row.value)
  }
  catch {
    return []
  }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta))
    return []
  const record = meta as Record<string, unknown>
  const remoteIds = [record.replyToMessageId, record.parentId]
    .filter((value): value is string => typeof value === 'string' && value.trim() !== '')
  const ticketIds = new Set<string>()
  for (const remoteId of remoteIds) {
    const quoted = await db.inbox.findByExternalMessageId(remoteId)
    if (quoted?.ticketId)
      ticketIds.add(quoted.ticketId)
  }
  return [...ticketIds]
}

export async function reviveTicketFromFollowup(input: {
  ticket: { id: string, projectId: string }
  triggerId: string
  body: string
  at: string
  human?: boolean
}): Promise<boolean> {
  const decision = await authorization.recheck(input.ticket.id)
  if (!decision.allowed) {
    await authorization.notifyDenied(input.ticket.id, decision)
    return false
  }
  if (!(await db.ticket.revive(input.ticket.id, input.at)))
    return false
  if (input.human !== false)
    await ticketMedia.ingestFromText(input.ticket.id, input.body, { sourceTriggerId: input.triggerId, createdAt: input.at }).catch(() => undefined)
  const previous = (await db.worker.listByTicket(input.ticket.id))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
    .at(-1)
  await db.worker.queue(input.ticket.id, input.ticket.projectId, previous ? previous.directCheckout === 1 : undefined, true, 'human')
  return true
}
