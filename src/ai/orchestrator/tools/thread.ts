import { defineTool } from '@/ai/_shared/tools/define'
import { issueRefs } from '@/ai/_shared/tools/issue-refs'
import { requireMeshProject } from '@/ai/_shared/tools/mesh'
import { formatTicketChange } from '@/ai/_shared/tools/receipts'
import { isBotChannelId } from '@/channel/bot'
import { hasTicketApprovalGrant, isChatChannelId } from '@/channel/chat'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { latestTriggerStrength, resolveChatTriggerAuthority } from '@/service/admission'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { ticketIssues } from '@/service/ticket-issues'
import { triggerRouting } from '@/service/trigger-routing'

export const triage_thread = defineTool({
  name: 'triage_thread',
  description: '给一条还没活票跟着的话题定归属。判一次就固定，之后不再打扰主编排；人叫停的票不占话题，可以重新判。',
  parameters: {
    threadId: {
      type: 'string',
      required: true,
      description: '话题 id，优先使用工具返回的 th: 短 ID，也可传历史完整 ID。',
    },
    action: {
      type: 'string',
      enum: ['claim', 'ignore'],
      required: true,
      description: 'claim 归给某个项目；ignore 判为不用处理，之后不投递，除非有人又 @ 了我们。',
    },
    projectId: {
      type: 'string',
      description: 'action=claim 时必给：话题归哪个项目。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：claimed 话题与项目，或 ignored 话题。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')
    const refs = await references.load(identity)
    const projectId = args.projectId && refs.resolve('p', args.projectId)
    const thread = await db.thread.findById(refs.resolve('th', args.threadId))
    if (!thread)
      throw new Error('话题不存在')
    const followers = await db.ticketThread.listFollowers(thread.id)
    const live = followers.filter(row => row.status !== 'cancelled')
    if (live.length)
      throw new Error(`已有工单订阅的话题不能分诊：${live.map(row => `${row.ticketId}（${row.status}）`).join('、')} 还跟着它。`)
    if (!followers.length && thread.triage !== 'pending')
      throw new Error('话题已分诊')
    if (args.action === 'claim') {
      if (!projectId || !(await db.project.findById(projectId)) || !(await db.mainAgent.isProjectVisible(identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID, projectId)))
        throw new Error('claim 必须指定存在的 projectId')
      await requireMeshProject([thread.id], projectId)
      await db.thread.claim(thread.id, projectId, new Date().toISOString())
    }
    else {
      await db.thread.ignore(thread.id, new Date().toISOString())
    }
    const updated = await db.thread.findById(thread.id)
    if (!updated)
      throw new Error('话题不存在')
    const short = refs.short('th', updated.id)
    return updated.triage === 'ignored' ? `ignored ${short}` : `claimed ${short} · project=${updated.projectId ? refs.short('p', updated.projectId) : 'null'}`
  },
})

export const attach_thread_to_ticket = defineTool({
  name: 'attach_thread_to_ticket',
  description: '为已有工单挂载话题或 Issue（统一写入 TicketThread）：默认 followed 作为跟进订阅，传 relation=context 作为仅参考上下文；提供 triggerId 时把该触发交给这张票判断。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '接管这条话题的票。已被人叫停（cancelled）的票挂不上。',
    },
    threadId: {
      type: 'string',
      description: '要挂上去的话题 id，与 issueRefs 至少提供一项。',
    },
    triggerId: {
      type: 'string',
      description: '可选：把一条已经收到但需要重新归属的触发同步交给这张票处理，使用 tr: 短 ID。提供时会校验触发属于该话题。',
    },
    issueRefs,
    note: {
      type: 'string',
      description: '一句话路由背景或人给的约束，不要写实现建议，也不要复述原文。',
    },
    relation: {
      type: 'string',
      enum: ['followed', 'context'],
      description: '默认 followed：作为该票的跟进订阅，参与归属判断与授权；context 仅上下文挂载：只作背景参考，不授予跟进所有权、不恢复已结束票、不作为授权。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：挂载结果与 Issue 校验明细。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')
    const ticket = await db.ticket.findById(args.ticketId)
    if (!ticket || ticket.status === 'cancelled')
      throw new Error('工单不存在或已 cancelled')
    if (args.threadId === undefined && !args.issueRefs?.length && args.triggerId === undefined)
      throw new Error('请提供 threadId、issueRefs 或 triggerId')
    const refs = await references.load(identity)
    let thread = args.threadId === undefined ? undefined : await db.thread.findById(refs.resolve('th', args.threadId))
    if (args.threadId !== undefined && !thread)
      throw new Error('话题不存在')
    const trigger = args.triggerId === undefined ? undefined : await db.trigger.findById(refs.resolve('tr', args.triggerId))
    if (args.triggerId !== undefined && !trigger)
      throw new Error('触发不存在')
    const relation = args.relation ?? 'followed'
    if (relation === 'context' && trigger)
      throw new Error('仅上下文挂载不能接收或接手触发')
    if (trigger) {
      if (thread && trigger.threadId !== thread.id)
        throw new Error('触发不属于指定话题')
      thread = await db.thread.findById(trigger.threadId)
      if (!thread)
        throw new Error('话题不存在')
    }
    if (relation !== 'context' && thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
      const admission = await latestTriggerStrength([thread.id])
      if (admission) {
        const latestTrigger = await db.trigger.findById(admission.triggerId)
        if (Boolean(latestTrigger?.mentioned) && admission.strength !== 'explicit' && admission.strength !== 'self') {
          const granted = await hasTicketApprovalGrant(thread.channelId, {
            projectId: ticket.projectId,
            triggerId: admission.triggerId,
            threadId: thread.id,
          })
          if (!granted) {
            const authority = latestTrigger ? await resolveChatTriggerAuthority(latestTrigger, thread) : null
            if (authority?.canPropose) {
              throw new Error(`触发 ${refs.short('tr', admission.triggerId)} 的发送者为普通成员，将群聊话题挂载到工单需先经管理员批准：请先调用 ask_user（附 triggerId 与 approval）发起确认。`)
            }
            throw new Error(`触发 ${refs.short('tr', admission.triggerId)} 的发送者不是管理员，不能将群聊话题挂载到工单或驱动既有任务。`)
          }
        }
      }
    }
    if (thread)
      await requireMeshProject([thread.id], ticket.projectId)
    const result = await ticketIssues.change(ticket.id, 'attach', args.issueRefs, thread?.id, args.note, relation)
    if (trigger && 'linked' in result) {
      const attached = await triggerRouting.attach(ticket.id, trigger.id, args.note)
      return formatTicketChange(refs, 'attach', { ...result, linked: Boolean(result.linked), triggerId: trigger.id, reopened: attached.reopened })
    }
    return formatTicketChange(refs, 'attach', result)
  },
})

export const unlink_thread = defineTool({
  name: 'unlink_thread',
  description: '解除工单与话题（含 followed 与 context）或 Issue 的关联，不删除或关闭 Issue，不能解除触发来源。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要摘掉关联的票。',
    },
    threadId: {
      type: 'string',
      description: '要摘掉的话题 id，与 issueRefs 至少提供一项。',
    },
    issueRefs,
    reason: {
      type: 'string',
      description: '一句话说明为什么不相关。传 threadId 时必填。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：摘除结果与 Issue 校验明细。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')
    if (args.threadId === undefined && !args.issueRefs?.length)
      throw new Error('请提供 threadId 或非空 issueRefs')
    if (args.threadId !== undefined && !args.reason?.trim())
      throw new Error('解除话题关联须提供 reason')
    const refs = await references.load(identity)
    const threadId = args.threadId === undefined ? undefined : refs.resolve('th', args.threadId)
    return formatTicketChange(refs, 'unlink', await ticketIssues.change(args.ticketId, 'unlink', args.issueRefs, threadId, args.reason))
  },
})
