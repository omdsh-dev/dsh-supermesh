import type { ResponseFormat } from '@/ai/_shared/tools/output'
import type { TicketDeliveryMode, TicketStatus } from '@/database/types'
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
  description: '列本项目的任务（含参与仓库与交付摘要；detailed 返回 JSON 字符串，在 run_code 中请用 JSON.parse 解析）。判重时必看。',
  parameters: {
    status: {
      type: 'string',
      enum: ['queued', 'running', 'ready', 'done', 'cancelled'],
      description: '只看某个状态；省略表示不含已终态（done / cancelled）的票。',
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
      ...(args.status !== undefined ? { status: args.status as TicketStatus } : {}),
      ...(args.attentionOnly !== undefined ? { attentionOnly: args.attentionOnly } : {}),
      projectId: identity.projectId,
    })
    const ticketRepos = await db.ticketRepository.listWithRepositoryByTickets(tickets.map(ticket => ticket.id))
    const reposByTicket = new Map<string, typeof ticketRepos>()
    for (const item of ticketRepos) {
      const list = reposByTicket.get(item.ticketId)
      if (list)
        list.push(item)
      else
        reposByTicket.set(item.ticketId, [item])
    }
    const rows = await Promise.all(tickets.map(async ticket => ({
      ...ticket,
      repositories: reposByTicket.get(ticket.id) ?? [],
      followups: await triggerRouting.ticketFollowupsCompact(ticket.id),
    })))
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, rows)
    return formatTicketList(refs, rows)
  },
})

export const link_ticket = defineTool({
  name: 'link_ticket',
  description: '建一张本项目工单到另一张工单的关联（支持同项目或跨项目依赖/关联）。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '发起关联的票，必须是本项目的。',
    },
    relatedId: {
      type: 'string',
      required: true,
      description: '被指向的那张票（可为同项目或跨项目工单）。',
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
    if (!related)
      throw new Error('关联目标工单不存在')
    if (ticket.id === related.id)
      throw new Error('工单不能关联自己')
    await db.ticketLink.link(ticket.id, related.id, args.kind, new Date().toISOString())
    if (args.kind === 'depends' && !['done', 'cancelled'].includes(related.status))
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
    if (!old || (old.reportState !== 'failed' && !(old.endedReason === 'failed' && old.startedAt)))
      throw new Error('只允许重试 failed Worker')
    const decision = await authorization.recheck(ticket.id)
    if (!decision.allowed)
      throw new Error(authorizationDenialMessage(ticket.id, decision.reason))
    const refs = await references.load(identity)
    if (old.status === 'running')
      await session.cancel(old.id)
    await db.worker.end(old.id, 'restarted', new Date().toISOString())
    const priority = await workerService.queuePriority(ticket.id)
    const worker = await db.worker.queue(ticket.id, identity.projectId, old.directCheckout === 1, false, priority)
    await workerService.reconcile()
    const created = await db.worker.findById(worker.id)
    if (!created)
      throw new Error('Worker 不存在')
    return `retried worker=${refs.short('s', created.id)} · ${created.ticketId} · status=${created.status}`
  },
})

export const close_ticket = defineTool({
  name: 'close_ticket',
  description: '在确认无需改代码即可收口时（例如已在目标分支修复、纯调研/排查结论已明确、无需开 PR）直接将本项目工单结案为 done，写入交付摘要、清理工作树、归档已结束 Worker 并推送结果通知。存在运行中/排队中 Worker 或未关闭 PR 时拒绝。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要直接结案的工单号，必须是本项目的未结束工单。',
    },
    summary: {
      type: 'string',
      required: true,
      description: '面向人类的结案结论摘要（说明为何无需改代码或排查结论）。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已结案的工单号与状态。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const closedTicket = await workerService.closeTicketWithoutChanges(args.ticketId, identity.projectId, args.summary)
    return `closed ${closedTicket.id} · status=${closedTicket.status}`
  },
})

export const set_ticket_delivery_mode = defineTool({
  name: 'set_ticket_delivery_mode',
  description: '切换本项目未结束工单的交付模式（例如 task 非代码任务中途确认需要改代码交付时升级为 code）。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要调整的工单号，必须是本项目的未结束工单。',
    },
    deliveryMode: {
      type: 'string',
      enum: ['code', 'task'],
      required: true,
      description: '目标交付模式：code 代码交付（需人工审 Diff/PR 合入）或 task 非代码执行（交付即自动 done）。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已更新后的工单号与交付模式。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId)
    const nextMode = args.deliveryMode as TicketDeliveryMode
    const updated = await db.ticket.setDeliveryMode(ticket.id, nextMode)
    if (!updated)
      throw new Error('工单已结束')
    return `updated ${updated.id} · deliveryMode=${updated.deliveryMode}`
  },
})
