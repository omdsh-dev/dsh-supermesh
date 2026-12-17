import { defineTool } from '@/ai/_shared/tools/define'
import { db } from '@/database'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { triggerRouting } from '@/service/trigger-routing'

export const hand_back_trigger = defineTool({
  name: 'hand_back_trigger',
  description: '把不属于本票范围或属于别票的订阅触发交回主编排重新评估。只对已经投递给本票的人发触发有效；本票保持订阅，同一票同一触发只需交回一次。交回后不要继续处理这条消息。',
  parameters: {
    triggerId: {
      type: 'string',
      required: true,
      description: '要交回的触发，使用邮件或工具返回的 tr: 短 ID。',
    },
    ticketId: {
      type: 'string',
      description: '项目编排调用时必填，指定做出判断的票；Worker 调用时省略，固定为本票。',
    },
    reason: {
      type: 'string',
      required: true,
      description: '一句话说明为什么不属于本票，或应该由哪张票处理；会随重评候选交给主编排。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：是否交回、是否排入主编排重评、仍占有该触发的票。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    let ticketId: string
    if (identity.role === 'manager' && identity.projectId) {
      if (!args.ticketId)
        throw new Error('项目编排交回触发时必须指定 ticketId')
      const ticket = await db.ticket.findById(args.ticketId)
      if (!ticket || ticket.projectId !== identity.projectId)
        throw new Error('工单不存在或不属于当前项目')
      ticketId = ticket.id
    }
    else if (identity.role === 'worker' && identity.ticketId && identity.workerId) {
      if (args.ticketId && args.ticketId !== identity.ticketId)
        throw new Error('Worker 只能交回本票的触发')
      const worker = await db.worker.findById(identity.workerId)
      if (!worker || worker.status === 'ended')
        throw new Error('Worker 已结束')
      ticketId = identity.ticketId
    }
    else {
      throw new Error('仅项目编排或 Worker 可以交回触发')
    }
    const refs = await references.load(identity)
    const triggerId = refs.resolve('tr', args.triggerId)
    const result = await triggerRouting.handback(ticketId, triggerId, args.reason, { role: identity.role === 'worker' ? 'worker' : 'manager' })
    const owners = result.owners.length ? result.owners.join(',') : 'none'
    if (result.alreadyHandedBack)
      return `already_handed_back ${ticketId} · ${refs.short('tr', triggerId)} · queued=false · owners=${owners}`
    return `handed_back ${ticketId} · ${refs.short('tr', triggerId)} · queued=${result.queued} · owners=${owners}`
  },
})
