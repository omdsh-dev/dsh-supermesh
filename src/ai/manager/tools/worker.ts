import type { ResponseFormat } from '@/ai/_shared/tools/output'
import { defineTool } from '@/ai/_shared/tools/define'
import { responseFormat, toon, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortenValue, shortJson } from '@/ai/_shared/tools/rows'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { authorization, authorizationDenialMessage } from '@/service/authorization'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { triggerRouting } from '@/service/trigger-routing'
import { worker as workerService } from '@/service/worker'
import { PROJECT_CHECKOUT } from '@/utils/branch'

export const dispatch_worker = defineTool({
  name: 'dispatch_worker',
  description: '给本项目的一张票开 Worker；人工触发或人工跟进的任务优先派工，其余并发满了就留在 queued。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要开跑的票，必须是本项目的。',
    },
    worktree: {
      type: 'boolean',
      description: '默认 true，使用独立工作树。发布版本或用户明确要求直接推送当前分支时可传 false，直接使用项目目录，不建树、不切分支。',
    },
    branch: {
      type: 'string',
      description: '使用独立工作树时必填，传英文短语，自动加 dsh/ 前缀。worktree 为 false 时不传。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：Worker 短 id、票号、状态与分支。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const isolated = args.worktree ?? true
    const branch = args.branch?.trim()
    if (isolated && !branch)
      throw new Error('使用独立工作树时必须指定 branch')
    if (!isolated && args.branch !== undefined)
      throw new Error('worktree 为 false 时使用项目当前分支，不要指定 branch')
    const refs = await references.load(identity)
    const current = await db.ticket.findById(args.ticketId)
    if (current && current.projectId === identity.projectId && !['done', 'completed', 'cancelled'].includes(current.status)) {
      const decision = await authorization.recheck(current.id)
      if (!decision.allowed)
        throw new Error(authorizationDenialMessage(current.id, decision.reason))
    }
    const priority = await workerService.queuePriority(args.ticketId)
    const worker = await db.worker.queue(args.ticketId, identity.projectId, isolated ? `dsh/${branch}` : PROJECT_CHECKOUT, false, priority)
    if (worker.status === 'running' && session.isArchived(worker.id))
      await db.worker.requeue(worker.id)
    await triggerRouting.claimPendingForTicket(args.ticketId)
    await workerService.reconcile()
    // 轮换会换掉 worker 记录：按 createdAt+id 确定性地取最新一条，同毫秒也不会漂。
    const latest = (await db.worker.listByTicket(args.ticketId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .at(-1)
    const result = latest ?? await db.worker.findById(worker.id)
    if (!result)
      throw new Error('Worker 不存在')
    const resultBranch = result.branch === PROJECT_CHECKOUT ? null : result.branch
    return `created worker=${refs.short('s', result.id)} · ${result.ticketId} · status=${result.status} · branch=${resultBranch ?? 'null'}`
  },
})

export const send = defineTool({
  name: 'send',
  description: '直接把消息交给 Worker，跳过业务排队；这一轮已结束、会话还在时会把它重新拉起来。只有需要立刻止损才用 interrupt。Worker 没有收件箱。票已结束不拦，Worker 还活着就能收到。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '目标 Worker。',
    },
    text: {
      type: 'string',
      required: true,
      description: '要说的话。',
    },
    mode: {
      type: 'string',
      enum: ['queue', 'interrupt', 'reply'],
      required: true,
      description: 'queue 在 Worker 运行中 steer 到最近一步，空闲时开新回合；interrupt 中止当前回合再 steer；reply 回答它的 ask，投递规则同 queue。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：消息已入队，或 ask 答案已入队等待投递。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const worker = await db.worker.findById(refs.resolve('s', args.workerId))
    if (!worker)
      throw new Error('Worker 不存在')
    const ticket = await db.ticket.findById(worker.ticketId)
    if (!ticket || ticket.projectId !== identity.projectId)
      throw new Error('Worker 不属于当前项目')
    // reply 只落答案：投递交给 inbox.deliverAnswers —— Worker 等答案时这一轮已经结束，
    // 在这里判「已结束」就等于把答案丢掉。会话已归档时由投递侧改投项目编排。
    if (args.mode === 'reply') {
      const asks = (await db.inbox.listByTicket(ticket.id)).filter(row => row.workerId === worker.id && isOpenAsk(row))
      if (asks.length !== 1 || !db.inbox.owns(asks[0]!, { type: 'manager', projectId: identity.projectId }))
        throw new Error('reply 必须唯一对应当前项目编排待答的 ask')
      await db.inbox.answerScoped(asks[0]!.id, args.text, { type: 'manager', projectId: identity.projectId }, new Date().toISOString())
      return `answered ${refs.short('i', asks[0]!.id)} · done · delivery=queued`
    }
    if (worker.status === 'queued')
      throw new Error('Worker 还在排队，派工完成后再发送')
    const human = await workerService.queuePriority(ticket.id) === 'human'
    if (human && worker.priority !== 'human')
      await db.worker.setPriority(worker.id, 'human')
    const decision = await authorization.recheck(ticket.id)
    if (!decision.allowed)
      throw new Error(authorizationDenialMessage(ticket.id, decision.reason))
    // ended 只是「这一轮跑完了」，会话还在就还能续：记录回到 running，续发的一轮才有人收尾。
    // 只有会话已归档（resolve 不到）才是真的发不出去。
    if (!(await session.resolve(worker.id)))
      throw new Error('Worker 会话已归档或日志缺失，不能直接发送')
    if (worker.status === 'ended') {
      const resumed = await workerService.resume(worker.id, new Date().toISOString(), human ? { priority: 'human' } : {})
      if (!resumed)
        throw new Error('Worker 槽位已满，暂时无法直接发送，请稍后重试或改为排队派工')
    }
    await session.activate(worker.id)
    await db.worker.resume(worker.id, new Date().toISOString())
    await session.send(worker.id, refs.text(args.text), args.mode === 'interrupt' ? 'interrupt' : 'wake')
    // send 与回合结束并发时，finish 可能刚好把记录写成 ended：再拉一次，
    // 别让续发的消息没有收尾方。
    await db.worker.resume(worker.id, new Date().toISOString())
    await triggerRouting.claimPendingForTicket(ticket.id)
    return `queued worker=${refs.short('s', worker.id)} · mode=${args.mode}`
  },
})

export const view = defineTool({
  name: 'view',
  description: '读 Worker 会话正文，分片返回。这不是 report —— report 是结构化状态通道。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '要读的 Worker。',
    },
    offset: {
      type: 'integer',
      description: '从上次的 next_offset 续读；0 表示从头读。',
    },
    response_format: responseFormat,
  },
  output: {
    schema: { type: 'string', description: '会话正文分片与 next_offset；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const worker = await db.worker.findById(refs.resolve('s', args.workerId))
    if (!worker || (await db.ticket.findById(worker.ticketId))?.projectId !== identity.projectId)
      throw new Error('Worker 不属于当前项目')
    if (args.offset !== undefined && (!Number.isInteger(args.offset) || args.offset < 0))
      throw new Error('offset 必须是非负整数')
    const page = await session.view(worker.id, args.offset)
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, page)
    return `${refs.text(page.text)}\nnext_offset=${page.next_offset === null ? 'null' : page.next_offset}`
  },
})

export const cancel = defineTool({
  name: 'cancel',
  description: '取消 Worker：运行中中断当前回合，排队中撤回排队且不再自动启动。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '要取消的 Worker。',
    },
    keepInbox: {
      type: 'boolean',
      description: 'true 保留官方 Agent 尚未接收的输入；省略则清除。不涉及业务收件箱。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：取消已受理的 Worker 短 id。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const worker = await db.worker.findById(refs.resolve('s', args.workerId))
    if (!worker)
      throw new Error('Worker 不存在')
    const ticket = await db.ticket.findById(worker.ticketId)
    if (!ticket || ticket.projectId !== identity.projectId)
      throw new Error('Worker 不属于当前项目')
    if (worker.status === 'ended')
      throw new Error('Worker 已结束')
    if (worker.status === 'queued') {
      const outcome = await workerService.withdraw(worker.id)
      if (outcome === 'missing')
        throw new Error('Worker 不存在')
      if (outcome === 'ended')
        throw new Error('Worker 已结束')
      if (outcome === 'withdrawn')
        return `accepted worker=${refs.short('s', worker.id)} · cancelled`
    }
    await session.cancel(worker.id, args.keepInbox)
    return `accepted worker=${refs.short('s', worker.id)} · cancelled`
  },
})

export const list_worker = defineTool({
  name: 'list_worker',
  description: '列出本项目还能接消息的 Worker 和当前回合状态。running 表示正在跑；inactive 表示没有回合在跑，可以 send 继续。会话已归档的不会列出。',
  parameters: { response_format: responseFormat },
  output: {
    schema: { type: 'string', description: 'Worker 列表；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const rows = []
    for (const ticket of await db.ticket.listByProject(identity.projectId)) {
      if (['done', 'completed', 'cancelled'].includes(ticket.status))
        continue
      for (const worker of await db.worker.listByTicket(ticket.id)) {
        // ended 只表示这一轮跑完了：会话还在就仍能 send 续上，不能从列表里消失。
        if (!(await session.resolve(worker.id)))
          continue
        const agent = await session.lookup(worker.id)
        rows.push({ id: worker.id, ticketId: ticket.id, title: ticket.title, status: agent?.status === 'running' ? 'running' : 'inactive' })
      }
    }
    const refs = await references.load(identity)
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, rows, 's')
    return toon({ workers: shortenValue(refs, rows, 's') as Record<string, unknown>[] })
  },
})
