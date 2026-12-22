import type { VisualBlockInput } from '@/service/deliverable.types'
import { defineTool } from '@/ai/_shared/tools/define'
import { visualBlockParameterSpec } from '@/ai/_shared/tools/visual-schema'
import { db } from '@/database'
import { askScopeKeyOf, askWait } from '@/service/ask-wait'
import { deliverable } from '@/service/deliverable'
import { inbox } from '@/service/inbox'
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
  description: '向主编排提问。运行中默认原地异步阻塞等待答复（有新消息到达时自动让出并可传 waitAskId 续等）；传 wait=false 仅排队立即返回。',
  parameters: {
    question: {
      type: 'string',
      description: '要主编排回答或转问人类的问题，一句话说清。首次提问必填；传 waitAskId 恢复等待时可省略。',
    },
    ticketId: {
      type: 'string',
      description: '只做溯源，写进 Inbox.ticketId，不参与路由。',
    },
    waitAskId: {
      type: 'string',
      description: '恢复等待此前被中断的待答 ask（传原 ask 短 ID 或完整 ID）。',
    },
    wait: {
      type: 'boolean',
      description: '是否阻塞等待答复；运行中默认 true，传 false 仅排队后立即返回。',
    },
    dismiss: {
      type: 'boolean',
      description: '配合 waitAskId 使用：true 时主动撤回/取消本项目发起的该条待答 ask（含级联取消中继子 ask）。',
    },
    visual: visualBlockParameterSpec,
  },
  output: {
    schema: { type: 'string', description: '单行回执：答复内容、关闭原因、打断提示或已排队 ask 的短 id 与去向。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)

    let askId: string
    const resumeId = args.waitAskId?.trim()
    if (resumeId) {
      const resolvedId = refs.resolve('i', resumeId)
      const existing = await db.inbox.findById(resolvedId)
      if (!existing || existing.kind !== 'ask' || existing.origin !== 'manager' || existing.projectId !== identity.projectId)
        throw new Error('找不到属于当前项目的待答 ask')
      if (args.dismiss) {
        const reason = args.question?.trim() || '项目编排已主动撤回该提问'
        const outcome = await inbox.dismissAskByScope(existing.id, { type: 'manager', projectId: identity.projectId }, reason, new Date().toISOString())
        if (!outcome)
          return `dismissed ${refs.short('i', existing.id)} · already_closed`
        return `dismissed ${refs.short('i', existing.id)} · cancelled`
      }
      askId = existing.id
    }
    else {
      const question = args.question?.trim()
      if (!question)
        throw new Error('提问必须提供 question，或传 waitAskId 恢复等待')
      const ticket = args.ticketId ? await db.ticket.requireOpen(args.ticketId, identity.projectId) : undefined
      const project = await db.project.findById(identity.projectId)
      const row = await db.inbox.enqueueAsk({
        type: 'orchestrator',
        projectId: identity.projectId,
        mainAgentId: ticket?.mainAgentId ?? project?.defaultMainAgentId ?? null,
        origin: 'manager',
        kind: 'ask',
        ticketId: args.ticketId ?? null,
        message: question,
      })
      if (args.visual && typeof args.visual === 'object') {
        await deliverable.saveVisualPackage(row.id, args.visual as VisualBlockInput, {
          workspaceDir: ticket?.workspaceDir,
          title: ticket?.title ?? project?.name,
          projectName: project?.name,
          summary: question,
        }).catch(() => undefined)
      }
      void inbox.deliver().catch(() => undefined)
      askId = row.id
    }

    const shouldWait = args.wait === true || (args.wait !== false && (Boolean(resumeId) || Boolean(exec.toolStep)))
    if (!shouldWait)
      return `queued ask ${refs.short('i', askId)} → orchestrator`

    const outcome = await askWait.wait({
      askId,
      sessionId: exec.agent?.session.id ?? '',
      scopeKey: askScopeKeyOf({ role: 'manager', projectId: identity.projectId }),
      signal: exec.signal,
    })
    if (outcome.status === 'answered')
      return `answered ${refs.short('i', askId)} · ${outcome.answer}`
    if (outcome.status === 'dismissed')
      return `dismissed ${refs.short('i', askId)} · ${outcome.reason}`
    return `interrupted ${refs.short('i', askId)} · reason=${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ''} · 原提问保持待答，处理完新消息后可传 waitAskId="${refs.short('i', askId)}" 继续等待`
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
