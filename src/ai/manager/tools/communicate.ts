import { defineTool } from '@/ai/_shared/tools/define'
import { db } from '@/database'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const report = defineTool({
  name: 'report',
  description: '向上级报事实：状态 + 一句话摘要。发完继续，不等答复。',
  parameters: {
    state: {
      type: 'string',
      enum: ['progress', 'ready', 'failed', 'dropped'],
      required: true,
      description: 'progress 在跑 / ready 干完了 / failed 失败了 / dropped 不用做了。',
    },
    summary: {
      type: 'string',
      required: true,
      description: '一句话摘要。给机器和面板看，短。',
    },
    supervisorId: {
      type: 'string',
      description: '本票在某个 Supervisor 下且进入终态时必须带，否则那边一直等。不带则报给主编排。',
    },
    ticketId: {
      type: 'string',
      description: '只做溯源，写进 Inbox.ticketId，不参与路由。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：recorded [票号] · state。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    if (args.ticketId) {
      const ticket = await db.ticket.findById(args.ticketId)
      if (!ticket || ticket.projectId !== identity.projectId)
        throw new Error('工单不属于当前项目')
    }
    const refs = await references.load(identity)
    const supervisorId = args.supervisorId && refs.resolve('sv', args.supervisorId)
    if (supervisorId && !(await db.supervisor.findById(supervisorId)))
      throw new Error('Supervisor 不存在')
    await db.inbox.enqueue({ type: supervisorId ? 'supervisor' : 'orchestrator', projectId: identity.projectId, supervisorId: supervisorId ?? null, origin: 'manager', kind: 'ticket', ticketId: args.ticketId ?? null, title: args.state, message: args.summary })
    return `recorded${args.ticketId ? ` ${args.ticketId}` : ''} · ${args.state}`
  },
})

export const ask = defineTool({
  name: 'ask',
  description: '向上级提问。发完这条工作线停下，答案到了会被 prompt 回来；会话本身继续处理别的票。',
  parameters: {
    question: {
      type: 'string',
      required: true,
      description: '要上级回答的问题，一句话说清。',
    },
    supervisorId: {
      type: 'string',
      description: '本票在某个 Supervisor 下时，问题直接进它，不再绕主编排。',
    },
    ticketId: {
      type: 'string',
      description: '只做溯源，写进 Inbox.ticketId，不参与路由。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：queued ask 短 id → supervisor/orchestrator。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    if (args.ticketId)
      await db.ticket.requireOpen(args.ticketId, identity.projectId)
    const refs = await references.load(identity)
    const supervisorId = args.supervisorId && refs.resolve('sv', args.supervisorId)
    if (supervisorId && (await db.supervisor.findById(supervisorId))?.status !== 'active')
      throw new Error('Supervisor 不存在或已关闭')
    const row = await db.inbox.enqueueAsk({ type: supervisorId ? 'supervisor' : 'orchestrator', projectId: identity.projectId, supervisorId: supervisorId ?? null, origin: 'manager', kind: 'ask', ticketId: args.ticketId ?? null, message: args.question })
    return `queued ask ${refs.short('i', row.id)} → ${supervisorId ? 'supervisor' : 'orchestrator'}`
  },
})

export const escalate = defineTool({
  name: 'escalate',
  description: '把一条已有的 ask 原样上交：问题文本不改，就地改 type 换处理者。',
  parameters: {
    askId: {
      type: 'string',
      required: true,
      description: '要上交的那条 ask 的 Inbox id。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：escalated 短 id → 处理者。' },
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
    return `escalated ${refs.short('i', row.id)} → ${row.supervisorId ? 'supervisor' : 'orchestrator'}`
  },
})
