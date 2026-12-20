import type { ResponseFormat } from '@/ai/_shared/tools/output'
import { defineTool } from '@/ai/_shared/tools/define'
import { responseFormat, wantsDetailed } from '@/ai/_shared/tools/output'
import { formatTicketList } from '@/ai/_shared/tools/receipts'
import { shortJson } from '@/ai/_shared/tools/rows'
import { db } from '@/database'
import { authorization, authorizationDenialMessage } from '@/service/authorization'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { ticketStop } from '@/service/ticket-stop'
import { triggerRouting } from '@/service/trigger-routing'
import { worker as workerService } from '@/service/worker'

export const list_ticket = defineTool({
  name: 'list_ticket',
  description: '列本项目的任务。判重时必看。',
  parameters: {
    status: {
      type: 'string',
      enum: ['queued', 'running', 'idle', 'review', 'done', 'completed', 'cancelled'],
      description: '只看某个状态；省略表示不含已终态的票。',
    },
    attentionOnly: {
      type: 'boolean',
      description: 'true 时只返回存在指向它的 pending ask 的票。',
    },
    response_format: responseFormat,
  },
  output: {
    schema: { type: 'string', description: '任务列表；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const tickets = await db.ticket.listFiltered({
      ...(args.status !== undefined ? { status: args.status } : {}),
      ...(args.attentionOnly !== undefined ? { attentionOnly: args.attentionOnly } : {}),
      projectId: identity.projectId,
    })
    const rows = await Promise.all(tickets.map(async ticket => ({ ...ticket, followups: await triggerRouting.ticketFollowupsCompact(ticket.id) })))
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, rows)
    return formatTicketList(refs, rows)
  },
})

export const link_ticket = defineTool({
  name: 'link_ticket',
  description: '建一张工单到另一张工单的关联。限本项目。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '发起关联的票，必须是本项目的。',
    },
    relatedId: {
      type: 'string',
      required: true,
      description: '被指向的那张票。',
    },
    kind: {
      type: 'string',
      enum: ['depends', 'relates'],
      required: true,
      description: 'depends 前置依赖：relatedId 没做完，ticketId 停在 queued。relates 只是相关，谁都不等谁。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：两张票的关联关系。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId)
    const related = await db.ticket.findById(args.relatedId)
    if (!related || related.projectId !== identity.projectId)
      throw new Error('跨项目关联应由 Supervisor 处理')
    if (ticket.id === related.id)
      throw new Error('工单不能关联自己')
    await db.ticketLink.link(ticket.id, related.id, args.kind, new Date().toISOString())
    if (args.kind === 'depends' && !['done', 'completed', 'cancelled'].includes(related.status))
      await db.ticket.setOpenStatus(ticket.id, 'queued', new Date().toISOString())
    return `linked ${ticket.id} -[${args.kind}]-> ${related.id}`
  },
})

export const stop_ticket = defineTool({
  name: 'stop_ticket',
  description: '按人的明确要求取消工单，并撤回其排队或运行中的 Worker。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要停的票。',
    },
    triggerId: {
      type: 'string',
      required: true,
      description: '人说停的那条触发：必须是本票来源或跟进话题中的人类触发，或已验证管理员发出的触发。',
    },
    reason: {
      type: 'string',
      description: '一句话说明为什么停，写进记录。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已取消的票号。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId)
    const refs = await references.load(identity)
    const stopped = await ticketStop.stop({ ticketId: ticket.id, projectId: identity.projectId, triggerId: refs.resolve('tr', args.triggerId), reason: args.reason })
    await workerService.archiveSessions(stopped.ticketId)
    for (const link of await db.supervisorTicket.listByTicket(stopped.ticketId))
      await db.inbox.enqueue({ type: 'supervisor', supervisorId: link.supervisorId, projectId: identity.projectId, origin: 'manager', kind: 'ticket', ticketId: stopped.ticketId, title: 'dropped', message: stopped.reason })
    return `cancelled ${stopped.ticketId}`
  },
})

export const retry_ticket = defineTool({
  name: 'retry_ticket',
  description: '重开卡住的票：结束旧 Worker，开一个新的。只对还开着、卡在 failed 的票有效。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要重开的票。已到终态的票不适用 —— 那张只能由插件在人类消息到达时复活。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：新 Worker 短 id、票号与状态。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId)
    const workers = await db.worker.listByTicket(ticket.id)
    const old = workers.at(-1)
    if (!old || old.reportState !== 'failed')
      throw new Error('只允许重试 failed Worker')
    const decision = await authorization.recheck(ticket.id)
    if (!decision.allowed)
      throw new Error(authorizationDenialMessage(ticket.id, decision.reason))
    const refs = await references.load(identity)
    if (old.status === 'running')
      await session.cancel(old.id)
    await db.worker.end(old.id, 'restarted', new Date().toISOString())
    const priority = await workerService.queuePriority(ticket.id)
    const worker = await db.worker.queue(ticket.id, identity.projectId, old.branch ?? undefined, false, priority)
    if (old.branch && old.worktree)
      await db.worker.update(worker.id, { branch: old.branch, worktree: old.worktree })
    await workerService.reconcile()
    const created = await db.worker.findById(worker.id)
    if (!created)
      throw new Error('Worker 不存在')
    return `retried worker=${refs.short('s', created.id)} · ${created.ticketId} · status=${created.status}`
  },
})
