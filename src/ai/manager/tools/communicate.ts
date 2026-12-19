import { defineTool } from '@/ai/_shared/tools/define'
import { db } from '@/database'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const report = defineTool({
  name: 'report',
  description: '向主编排报阶段结果：状态 + 清晰摘要。发完继续，不等答复；过程进度由 DSH Timeline 呈现，不再上报 progress。',
  parameters: {
    state: {
      type: 'string',
      enum: ['ready', 'failed', 'dropped'],
      required: true,
      description: 'ready 已就绪待验收 / failed 失败卡住 / dropped 无需继续。',
    },
    summary: {
      type: 'string',
      required: true,
      description: '简明准确的阶段结论摘要。',
    },
    ticketId: {
      type: 'string',
      description: '只做溯源，写进 Inbox.ticketId，不参与路由。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已记录状态，可带票号。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    let ticketMainAgentId: string | null = null
    if (args.ticketId) {
      const ticket = await db.ticket.findById(args.ticketId)
      if (!ticket || ticket.projectId !== identity.projectId)
        throw new Error('工单不属于当前项目')
      ticketMainAgentId = ticket.mainAgentId
    }
    const project = await db.project.findById(identity.projectId)
    await db.inbox.enqueue({
      type: 'orchestrator',
      projectId: identity.projectId,
      mainAgentId: ticketMainAgentId ?? project?.defaultMainAgentId ?? null,
      origin: 'manager',
      kind: 'ticket',
      ticketId: args.ticketId ?? null,
      title: args.state,
      message: args.summary,
    })
    return `recorded${args.ticketId ? ` ${args.ticketId}` : ''} · ${args.state}`
  },
})

export const ask = defineTool({
  name: 'ask',
  description: '向主编排提问。发完这条工作线停下，答案到了会被 prompt 回来；会话本身继续处理别的票。',
  parameters: {
    question: {
      type: 'string',
      required: true,
      description: '要主编排回答或转问人类的问题，一句话说清。',
    },
    ticketId: {
      type: 'string',
      description: '只做溯源，写进 Inbox.ticketId，不参与路由。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已排队 ask 的短 id 与去向。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const ticket = args.ticketId ? await db.ticket.requireOpen(args.ticketId, identity.projectId) : undefined
    const project = await db.project.findById(identity.projectId)
    const refs = await references.load(identity)
    const row = await db.inbox.enqueueAsk({
      type: 'orchestrator',
      projectId: identity.projectId,
      mainAgentId: ticket?.mainAgentId ?? project?.defaultMainAgentId ?? null,
      origin: 'manager',
      kind: 'ask',
      ticketId: args.ticketId ?? null,
      message: args.question,
    })
    return `queued ask ${refs.short('i', row.id)} → orchestrator`
  },
})

export const escalate = defineTool({
  name: 'escalate',
  description: '把一条已有的 Worker ask 原样上交主编排：问题文本不改，就地改 type 换处理者。',
  parameters: {
    askId: {
      type: 'string',
      required: true,
      description: '要上交的那条 ask 的 Inbox id。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：上交后的 ask 短 id 与处理者。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const row = await db.inbox.escalateScoped(refs.resolve('i', args.askId), { type: 'manager', projectId: identity.projectId }, new Date().toISOString())
    return `escalated ${refs.short('i', row.id)} → orchestrator`
  },
})
