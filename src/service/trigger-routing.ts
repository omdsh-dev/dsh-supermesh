import type { ThreadRow, TicketRow } from '@/channel/_shared/types'
import type { InboxRow } from '@/database/inbox-roles'
import type { TicketThreadRelation } from '@/database/types'
import type { TriggerTarget } from '@/service/courier.types'
import { db } from '@/database'
import { Inbox } from '@/database/models/inbox'
import { TriggerRoute } from '@/database/models/trigger-route'
import { defineService } from '@/utils/service'

const CLOSED_STATUS: readonly TicketRow['status'][] = ['done', 'completed', 'cancelled']
const ACCEPTED_RELATIONS: readonly TicketThreadRelation[] = ['source', 'followed']

type FollowupState = 'delivered' | 'read' | 'claimed' | 'handed-back' | 'released' | 'returned' | 'context' | 'resolved'

export interface FollowupOwnerView {
  ticketId: string
  role: 'manager'
  read: boolean
  claimed: boolean
}

export interface FollowupView {
  relation: TicketThreadRelation | null
  state: FollowupState
  read: boolean
  claimed: boolean
  owners: FollowupOwnerView[]
  owner: { role: 'manager' | 'orchestrator', ticketId: string | null } | null
  ownerRole: 'manager' | 'orchestrator' | null
  ownerTicketId: string | null
  needsAction: boolean
}

export function isLiveTicket(ticket: Pick<TicketRow, 'status'>): boolean {
  return !CLOSED_STATUS.includes(ticket.status)
}

export function ticketTarget(ticket: Pick<TicketRow, 'id' | 'projectId'>): TriggerTarget {
  return { key: `${ticket.projectId}:ticket:${ticket.id}`, type: 'manager', projectId: ticket.projectId, ticketId: ticket.id }
}

export const triggerRouting = defineService({
  ticketTarget,
  isLiveTicket,
  async state(triggerId: string) {
    const trigger = await db.trigger.findById(triggerId)
    return trigger ? { trigger, state: await db.triggerRoute.find('', trigger.id) } : undefined
  },
  async recordFanout(triggerId: string, entries: readonly (string | { ticketId: string, relation: TicketThreadRelation })[], at = new Date().toISOString()) {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger)
      return undefined
    const normalized: { ticketId: string, relation: TicketThreadRelation }[] = []
    for (const entry of entries) {
      if (typeof entry === 'string') {
        const relation = await db.triggerRoute.relationOf(triggerId, entry)
        normalized.push({ ticketId: entry, relation: relation ?? 'followed' })
      }
      else {
        normalized.push(entry)
      }
    }
    await db.triggerRoute.ensure(triggerId, normalized, at)
    return db.triggerRoute.find('', triggerId)
  },
  async owners(triggerId: string): Promise<string[]> {
    return (await db.triggerRoute.owners(triggerId)).map(owner => owner.ticketId)
  },
  async isContextOnly(triggerId: string, ticketId: string): Promise<boolean> {
    return (await db.triggerRoute.relationOf(triggerId, ticketId)) === 'context'
  },
  async deliverToTicket(triggerId: string, thread: ThreadRow, ticket: TicketRow, title: string, message: string, relation: TicketThreadRelation): Promise<void> {
    const target = ticketTarget(ticket)
    if (relation === 'context') {
      await db.inbox.enqueue({
        id: `${triggerId}:inbox:${target.key}`,
        type: 'manager',
        origin: 'channel',
        kind: 'notice',
        message,
        title: `仅上下文 · ${title}`,
        projectId: ticket.projectId,
        ticketId: ticket.id,
        triggerId,
        threadId: thread.id,
      })
      return
    }
    await db.inbox.enqueue({
      id: `${triggerId}:inbox:${target.key}`,
      type: 'manager',
      origin: 'channel',
      kind: 'trigger',
      message,
      title,
      projectId: ticket.projectId,
      ticketId: ticket.id,
      triggerId,
      threadId: thread.id,
    })
  },
  async dispatchToSubscribedTickets(triggerId: string, thread: ThreadRow, titleOrTickets: string | TicketRow[], messageOrTitle: string, explicitMessage?: string): Promise<boolean> {
    const title = typeof titleOrTickets === 'string' ? titleOrTickets : messageOrTitle
    const message = typeof titleOrTickets === 'string' ? messageOrTitle : explicitMessage ?? title
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger || !trigger.human)
      return false
    const existing = await db.triggerRoute.find('', triggerId)
    if (existing) {
      if (existing.requeuedAt)
        return true
      return existing.entries.some(entry => entry.relation !== 'context')
    }
    const links = await db.ticketThread.listByThread(thread.id)
    if (!links.length)
      return false
    const live: { ticket: TicketRow, relation: TicketThreadRelation }[] = []
    for (const link of links) {
      const ticket = await db.ticket.findById(link.ticketId)
      if (ticket && isLiveTicket(ticket))
        live.push({ ticket, relation: link.relation })
    }
    if (!live.length)
      return false
    await db.triggerRoute.ensure(triggerId, live.map(item => ({ ticketId: item.ticket.id, relation: item.relation })), new Date().toISOString())
    for (const item of live)
      await triggerRouting.deliverToTicket(triggerId, thread, item.ticket, title, message, item.relation)
    return live.some(item => item.relation !== 'context')
  },
  async handback(ticketId: string, triggerId: string, reason: string, actor?: { role: 'manager' | 'worker' }) {
    const trimmed = reason.trim()
    if (!trimmed)
      throw new Error('交回触发必须说明原因')
    const [ticket, trigger] = await Promise.all([db.ticket.findById(ticketId), db.trigger.findById(triggerId)])
    if (!ticket || !trigger)
      throw new Error('工单或触发不存在')
    if (!trigger.human)
      throw new Error('只有人的消息需要判断归属，机器人消息只作上下文')
    if (ticket.status === 'cancelled')
      throw new Error('已取消的工单不再判断触发归属')
    const fanout = await db.triggerRoute.fanout(triggerId, ticketId)
    const mails = (await db.inbox.listByTicket(ticketId)).filter(row => row.triggerId === triggerId && row.kind === 'trigger')
    if ((!fanout || !ACCEPTED_RELATIONS.includes(fanout.relation)) && !mails.some(row => row.releasedAt === null)) {
      if (fanout?.relation === 'context' || (await db.triggerRoute.relationOf(triggerId, ticketId)) === 'context')
        throw new Error('仅上下文订阅不能接手或交回触发')
      throw new Error('该触发未投递给此工单')
    }
    const now = new Date().toISOString()
    return db.transaction().execute(async (trx) => {
      const route = new TriggerRoute(trx)
      const existingHandback = await route.handbackOf(triggerId, ticketId)
      if (existingHandback)
        return { handedBack: false, alreadyHandedBack: true, queued: false, owners: (await route.owners(triggerId)).map(owner => owner.ticketId) }
      const currentMail = mails.find(row => row.status === 'pending' || row.status === 'stalled' || row.releasedAt !== null)
      if (currentMail?.releasedAt) {
        const owners = (await route.owners(triggerId)).map(owner => owner.ticketId)
        return { handedBack: false, alreadyReleased: true, queued: false, owners }
      }
      const added = await route.handback(triggerId, ticketId, trimmed, now)
      if (!added.added) {
        return { handedBack: false, alreadyHandedBack: true, queued: false, owners: (await route.owners(triggerId)).map(owner => owner.ticketId) }
      }
      await trx
        .updateTable('inbox')
        .set({ status: 'done', doneAt: now })
        .where('triggerId', '=', triggerId)
        .where('ticketId', '=', ticketId)
        .where('kind', '=', 'trigger')
        .where('status', 'in', ['pending', 'stalled'])
        .execute()
      if (actor?.role === 'worker') {
        await new Inbox(trx).enqueue({
          id: `supermesh:handback:${triggerId}:${ticketId}`,
          type: 'manager',
          projectId: ticket.projectId,
          origin: 'worker',
          kind: 'notice',
          ticketId,
          threadId: trigger.threadId,
          triggerId,
          title: '触发已交回',
          message: `${ticketId} 已交回触发 ${triggerId}：${trimmed}。这条通知只做收尾，不需要据此派工或回复。`,
        })
      }
      const owners = (await route.owners(triggerId)).map(owner => owner.ticketId)
      if (owners.length)
        return { handedBack: true, queued: false, owners }
      const queued = await route.queueReassessment(triggerId, now)
      return { handedBack: true, queued, owners: [] }
    })
  },
  async attach(ticketId: string, triggerId: string, note?: string) {
    const [ticket, trigger] = await Promise.all([db.ticket.findById(ticketId), db.trigger.findById(triggerId)])
    if (!ticket || !trigger)
      throw new Error('工单或触发不存在')
    if (ticket.status === 'cancelled')
      throw new Error('已取消的工单不能再接收触发')
    const now = new Date().toISOString()
    const thread = await db.thread.findById(trigger.threadId)
    const currentRelation = await db.ticketThread.findRelation(ticket.id, trigger.threadId)
    const relation: TicketThreadRelation = currentRelation === 'context' ? 'followed' : currentRelation ?? 'followed'
    if (currentRelation === 'context')
      await db.ticketThread.setRelation(ticket.id, trigger.threadId, 'followed')
    else if (!currentRelation)
      await db.ticketThread.link(ticket.id, trigger.threadId, now, 'followed')
    const message = note?.trim() ? `${note.trim()}\n\n${trigger.text}` : trigger.text
    return db.transaction().execute(async (trx) => {
      const route = new TriggerRoute(trx)
      const state = await route.reattach(triggerId, ticketId, relation, now)
      const inbox = new Inbox(trx)
      const reopened = await inbox.reopenTrigger(triggerId, ticketId, message, thread?.title ?? null, ticket.projectId, `${triggerId}:inbox:${ticketTarget(ticket).key}`)
      if (!reopened) {
        const target = ticketTarget(ticket)
        await inbox.enqueue({
          id: `${triggerId}:inbox:${target.key}`,
          type: 'manager',
          origin: 'channel',
          kind: 'trigger',
          message,
          title: thread?.title ?? null,
          projectId: ticket.projectId,
          ticketId: ticket.id,
          triggerId,
          threadId: trigger.threadId,
        })
      }
      return { ticketId: ticket.id, triggerId: trigger.id, fanout: state.fanout, reopened: Boolean(reopened) }
    })
  },
  async claim(ticketId: string, triggerId: string) {
    return db.triggerRoute.claim(ticketId, triggerId, new Date().toISOString())
  },
  async claimPendingForTicket(ticketId: string): Promise<string[]> {
    return db.triggerRoute.claimPendingForTicket(ticketId, new Date().toISOString())
  },
  async claimForReply(projectId: string, triggerId: string): Promise<string | undefined> {
    return db.triggerRoute.claimForProject(projectId, triggerId, new Date().toISOString())
  },
  async reconcileClosed(at = new Date().toISOString()): Promise<number> {
    const rows = await db
      .selectFrom('inbox')
      .innerJoin('ticket', 'ticket.id', 'inbox.ticketId')
      .select(['inbox.ticketId', 'ticket.status'])
      .distinct()
      .where('inbox.kind', '=', 'trigger')
      .where('inbox.triggerId', 'is not', null)
      .where('inbox.status', 'in', ['pending', 'stalled'])
      .where('inbox.releasedAt', 'is', null)
      .where('ticket.status', 'in', [...CLOSED_STATUS])
      .execute()
    for (const row of rows) {
      if (!row.ticketId)
        continue
      await db.transaction().execute(trx => new TriggerRoute(trx).releaseTicket(row.ticketId!, row.status, at))
    }
    return rows.length
  },
  async followup(row: InboxRow, role: 'orchestrator' | 'manager' | 'supervisor' | 'user'): Promise<FollowupView | undefined> {
    if (!row.triggerId)
      return undefined
    const relation = row.ticketId ? await db.triggerRoute.relationOf(row.triggerId, row.ticketId) : undefined
    if (row.kind !== 'trigger' && !(row.kind === 'notice' && relation === 'context'))
      return undefined
    const [handback, ownerRows, route] = await Promise.all([
      row.ticketId ? db.triggerRoute.handbackOf(row.triggerId, row.ticketId) : Promise.resolve(undefined),
      db.triggerRoute.owners(row.triggerId),
      db.triggerRoute.route(row.triggerId),
    ])
    const owners: FollowupOwnerView[] = ownerRows.map(owner => ({ ticketId: owner.ticketId, role: 'manager', read: owner.read, claimed: owner.claimed }))
    const read = row.readAt !== null
    const claimed = row.claimedAt !== null
    let state: FollowupState
    if (relation === 'context' && row.kind !== 'trigger')
      state = row.releasedAt ? 'released' : row.status === 'done' ? 'resolved' : 'context'
    else if (handback)
      state = 'handed-back'
    else if (row.releasedAt)
      state = row.type === 'orchestrator' && row.releasedTo === 'orchestrator' && row.status !== 'done' ? 'returned' : 'released'
    else if (row.claimedAt)
      state = 'claimed'
    else if (row.readAt)
      state = 'read'
    else if (row.status === 'pending' || row.status === 'stalled')
      state = 'delivered'
    else
      state = 'resolved'
    let owner: FollowupView['owner'] = null
    if (owners.length === 1)
      owner = { role: 'manager', ticketId: owners[0]!.ticketId }
    else if (owners.length === 0 && (row.type === 'orchestrator' || row.releasedTo === 'orchestrator' || Boolean(route?.requeuedAt)))
      owner = { role: 'orchestrator', ticketId: null }
    let needsAction = false
    const active = row.status === 'pending' || row.status === 'stalled'
    if (active && !row.releasedAt && !handback) {
      if (role === 'manager')
        needsAction = row.type === 'manager' && Boolean(row.ticketId) && relation !== 'context'
      else if (role === 'orchestrator' && row.type === 'orchestrator')
        needsAction = owners.length === 0
    }
    else if (active && row.type === 'orchestrator' && row.releasedAt && row.releasedTo === 'orchestrator' && role === 'orchestrator') {
      needsAction = owners.length === 0
    }
    return {
      relation: relation ?? null,
      state,
      read,
      claimed,
      owners,
      owner,
      ownerRole: owner?.role ?? null,
      ownerTicketId: owner?.ticketId ?? null,
      needsAction,
    }
  },
  async ticketFollowups(ticketId: string): Promise<(InboxRow & { followup: FollowupView })[]> {
    const rows = await db.inbox.listByTicket(ticketId)
    const result: (InboxRow & { followup: FollowupView })[] = []
    for (const row of rows) {
      if (!row.triggerId)
        continue
      const relation = await db.triggerRoute.relationOf(row.triggerId, ticketId)
      if (row.kind !== 'trigger' && !(row.kind === 'notice' && relation === 'context'))
        continue
      const followup = await triggerRouting.followup(row, 'manager')
      if (followup)
        result.push({ ...row, followup })
    }
    return result.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.seq - left.seq)
  },
  async ticketFollowupsCompact(ticketId: string) {
    const rows = await triggerRouting.ticketFollowups(ticketId)
    return rows
      .filter(row => row.followup.state !== 'resolved')
      .map(row => ({
        triggerId: row.triggerId,
        threadId: row.threadId,
        relation: row.followup.relation,
        state: row.followup.state,
        read: row.followup.read,
        claimed: row.followup.claimed,
        ownerRole: row.followup.ownerRole,
        ownerTicketId: row.followup.ownerTicketId,
        owners: row.followup.owners,
        needsAction: row.followup.needsAction,
      }))
  },
})
