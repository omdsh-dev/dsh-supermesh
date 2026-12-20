import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { isBotChannelId } from '@/channel/bot'
import { isChatChannelId } from '@/channel/chat'
import { db } from '@/database'
import { isChannelAdministrator, resolveChatTriggerAuthority } from '@/service/admission'
import { result } from '@/service/result'
import { defineService } from '@/utils/service'

const closed = (ticket: Pick<Selectable<DB['ticket']>, 'status'>): boolean => ticket.status === 'done' || ticket.status === 'cancelled'

async function verifiedAdministrator(trigger: Selectable<DB['trigger']> & { threadId: string }): Promise<boolean> {
  if (isChatChannelId(trigger.channelId) || isBotChannelId(trigger.channelId)) {
    const authority = await resolveChatTriggerAuthority(trigger)
    return authority?.canDispatch === true
  }
  return isChannelAdministrator(trigger.channelId, trigger.actorName)
}

export const ticketStop = defineService({
  async stop(input: { ticketId: string, projectId: string, triggerId: string, reason?: string }): Promise<{ ticketId: string, endedAt: string, reason: string }> {
    const ticket = await db.ticket.findById(input.ticketId)
    if (!ticket || ticket.projectId !== input.projectId)
      throw new Error('工单不存在或不属于当前项目')
    if (closed(ticket))
      throw new Error('工单已结束')
    const trigger = await db.trigger.findById(input.triggerId)
    if (!trigger)
      throw new Error('触发不存在')
    if (!trigger.human)
      throw new Error('停止工单必须绑定人发出的触发')
    const linked = (await db.ticketThread.listByTicket(ticket.id)).some(row => row.threadId === trigger.threadId && row.relation !== 'context')
    if (!linked && !(await verifiedAdministrator(trigger)))
      throw new Error('停止工单必须绑定本票来源或跟进话题的人类触发，或已验证管理员发出的触发')
    const reason = input.reason?.trim() || '人类要求停止'
    await result.dismiss(ticket.id, reason)
    const endedAt = (await db.ticket.findById(ticket.id))?.endedAt ?? new Date().toISOString()
    await db.triggerDisposition.append({
      triggerId: trigger.id,
      stage: 'stop',
      outcome: 'cancelled',
      reason: `${reason} · 操作者=${trigger.actorName ?? '未知'} · 来源=${trigger.channelId} · 话题=${trigger.threadId}`,
      at: endedAt,
      ticketId: ticket.id,
    })
    return { ticketId: ticket.id, endedAt, reason }
  },
})
