import { extractChatScopeAndId } from '@/channel/chat/config'
import { parseDsBotChatId } from '@/channel/ds-bot/inbound'
import { db } from '@/database'
import { DS_BOT_TICKET_RECEIPT_PREFIX } from '@/database/models/inbox'
import { chat } from '@/service/chat'
import { courier } from '@/service/courier'
import { defineService } from '@/utils/service'

export const ticketReceipt = defineService({
  async created(ticketId: string, triggerId: string): Promise<boolean> {
    try {
      const trigger = await db.trigger.findById(triggerId)
      if (trigger?.channelId !== 'ds-bot' || !trigger.human)
        return false
      const thread = await db.thread.findById(trigger.threadId)
      if (thread?.channelId !== 'ds-bot' || thread.kind !== 'chat' || (await db.ticketThread.listByTicket(ticketId))[0]?.threadId !== thread.id)
        return false

      const { scope, chatId } = extractChatScopeAndId('ds-bot', thread.refId)
      const target = parseDsBotChatId(chatId)
      if (!target || target.workId || target.scope !== scope)
        return false
      const meta = await courier.state<{ chatId: string, scope: string, senderId: string }>('ds-bot', 'trigger_meta', triggerId)
      if (meta?.chatId !== chatId || meta.scope !== scope || meta.senderId !== `ds-bot:${target.botId}:user`)
        return false

      const ticket = await db.ticket.findById(ticketId)
      if (ticket?.channelId !== 'ds-bot' || ticket.status !== 'queued' || ticket.paused)
        return false
      const row = await db.inbox.enqueue({
        id: `${DS_BOT_TICKET_RECEIPT_PREFIX}${ticketId}`,
        type: 'user',
        origin: 'system',
        kind: 'notice',
        projectId: ticket.projectId,
        ticketId,
        threadId: thread.id,
        triggerId,
        message: `工单 ${ticketId} 已创建，正在排队，等待项目编排派工。要补充信息，请在这里${scope === 'group' ? ' @ 我并' : ''}带上工单号。`,
      })
      if (row.triggerId !== triggerId || row.status === 'stalled')
        return false
      if (row.status === 'pending')
        void chat.getChannel('ds-bot')?.publish(row.id).catch(() => console.warn(`[supermesh:ds-bot] ${ticketId} 建票回执投递异常，等待重试`))
      return true
    }
    catch (error) {
      console.warn(`[supermesh:ds-bot] ${ticketId} 建票回执入队失败`, error)
      return false
    }
  },
})
