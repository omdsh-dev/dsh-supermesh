import { defineTool } from '@/ai/_shared/tools/define'
import { db } from '@/database'
import { forge } from '@/service/forge'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const report = defineTool({
  name: 'report',
  description: '报告进度。发完继续干活，不等回复。要对方动脑子的走 ask。',
  parameters: {
    state: {
      type: 'string',
      enum: ['progress', 'ready', 'failed', 'dropped'],
      required: true,
      description: 'progress 在跑 / ready 干完了（有 PR 就进 review，没有就正常完成）/ failed 失败了 / dropped 不用做了。「我在等答复」不占状态位。',
    },
    summary: {
      type: 'string',
      required: true,
      description: '一句话摘要，短。给机器和面板看，详细解释写正文。',
    },
    changeRequest: {
      type: 'string',
      description: '变更请求的真实 Web 地址（GitHub PR / GitLab MR）。开完或接手 PR/MR 后带上，插件据此把票挂到变更请求上；不要编造。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：recorded 票号 · state。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'worker' || !identity.workerId || !identity.ticketId)
      throw new Error('仅 Worker 可调用')
    const worker = await db.worker.findById(identity.workerId)
    if (!worker || worker.status === 'ended')
      throw new Error('Worker 已结束')
    // 先挂变更请求再写 report：ready 会在同一笔事务里结算票，晚挂就会先被判成「没有 PR」。
    if (args.changeRequest !== undefined) {
      const bound = await forge.bind(identity.ticketId, args.changeRequest)
      if (!bound.ok) {
        const ticket = await db.ticket.findById(identity.ticketId)
        if (!ticket || ['done', 'completed', 'cancelled'].includes(ticket.status))
          throw new Error('工单已结束')
        if (bound.reason === 'owned')
          throw new Error(`这个变更请求已经绑定在 ${bound.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`)
        throw new Error('changeRequest 不是这个项目仓库的 PR/MR 地址')
      }
    }
    await db.worker.reportProgress(worker.id, args.state, args.summary)
    return `recorded ${identity.ticketId} · ${args.state}`
  },
})

export const ask = defineTool({
  name: 'ask',
  description: '问项目编排。发完这条工作线停下，等答案被 prompt 回来。不要一边问一边继续做。',
  parameters: {
    question: {
      type: 'string',
      required: true,
      description: '要问的问题，一句话说清卡在哪。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：queued ask 短 id → manager。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'worker' || !identity.workerId || !identity.ticketId)
      throw new Error('仅 Worker 可调用')
    const ticket = await db.ticket.requireOpen(identity.ticketId)
    const worker = await db.worker.findById(identity.workerId)
    if (!worker || worker.status === 'ended')
      throw new Error('Worker 已结束')
    const refs = await references.load(identity)
    const row = await db.inbox.enqueueAsk({ type: 'manager', projectId: ticket.projectId, origin: 'worker', kind: 'ask', ticketId: ticket.id, workerId: worker.id, message: args.question })
    return `queued ask ${refs.short('i', row.id)} → manager`
  },
})
