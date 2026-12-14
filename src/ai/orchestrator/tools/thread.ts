import { defineTool } from '@deepseek-ai/dsh-tools'
import { requireMeshProject } from '@/ai/_shared/tools/mesh'
import { shortJson } from '@/ai/_shared/tools/rows'
import { ticketAllowed } from '@/channel/_shared/admission'
import { consumeTicketApprovalGrant, hasTicketApprovalGrant, isChatChannelId, resolveEffectiveTicketPolicy } from '@/channel/chat'
import { db } from '@/database'
import { latestTriggerStrength } from '@/service/admission'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { setting } from '@/service/setting'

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
    schema: { type: 'string', description: '写入后的 triage 结论。' },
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
    // 只剩人叫停的票时，话题等于没有票跟着：人叫停的是那张票，不是这条话题，新活可以重新接受。
    if (!followers.length && thread.triage !== 'pending')
      throw new Error('话题已分诊')
    if (args.action === 'claim') {
      if (!projectId || !(await db.project.findById(projectId)))
        throw new Error('claim 必须指定存在的 projectId')
      await requireMeshProject([thread.id], projectId)
      await db.thread.claim(thread.id, projectId, new Date().toISOString())
    }
    else {
      await db.thread.ignore(thread.id, new Date().toISOString())
    }
    return shortJson(refs, await db.thread.findById(thread.id), 'th')
  },
})

export const attach_thread_to_ticket = defineTool({
  name: 'attach_thread_to_ticket',
  description: '让一张已有的票接管一条新话题：建订阅并投递。跨项目也走它。只有消息明确指向那张票才挂。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '接管这条话题的票。已被人叫停（cancelled）的票挂不上。',
    },
    threadId: {
      type: 'string',
      required: true,
      description: '要挂上去的话题 id。',
    },
    note: {
      type: 'string',
      description: '一句话路由背景或人给的约束，不要写实现建议，也不要复述原文。',
    },
  },
  output: {
    schema: { type: 'string', description: '挂载结果。' },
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
    const refs = await references.load(identity)
    const thread = await db.thread.findById(refs.resolve('th', args.threadId))
    if (!thread)
      throw new Error('话题不存在')
    if (thread.kind === 'chat' && isChatChannelId(thread.channelId)) {
      const admission = await latestTriggerStrength([thread.id])
      if (admission) {
        const trigger = await db.trigger.findById(admission.triggerId)
        if (Boolean(trigger?.mentioned) && admission.strength !== 'explicit' && admission.strength !== 'self') {
          const granted = await hasTicketApprovalGrant(thread.channelId, {
            projectId: ticket.projectId,
            triggerId: admission.triggerId,
            threadId: thread.id,
          })
          if (!granted) {
            throw new Error(`触发 ${refs.short('tr', admission.triggerId)} 的发送者不是管理员，不能将群聊话题挂载到工单或驱动既有任务。`)
          }
        }
      }
    }
    const links = await db.ticketThread.listByTicket(ticket.id)
    if (links.some(row => row.threadId === thread.id))
      return JSON.stringify({ linked: true, existing: true })
    await requireMeshProject([thread.id], ticket.projectId)
    if (thread.kind === 'pull' && thread.url) {
      // 一条 PR 只归一张票：别人已经认领的 PR 不能再挂到这张票上，
      // 否则那条 PR 合并时两张票都会被结单，没做的那张成了静默的成功假象。
      const claim = await db.ticket.claimPullRequest(ticket.id, thread.id, thread.url, new Date().toISOString())
      if (!claim.ok) {
        if (claim.reason === 'owned')
          throw new Error(`这条变更请求已经绑定在 ${claim.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`)
        if (claim.reason === 'bound')
          throw new Error(`这张票已经绑定了另一个变更请求（${(await db.ticket.findById(ticket.id))?.prUrl}），不能再挂第二个。`)
        throw new Error('工单已结束')
      }
    }
    else if (!await db.ticketThread.link(ticket.id, thread.id, new Date().toISOString())) {
      return JSON.stringify({ linked: true, existing: true })
    }
    await db.inbox.enqueue({ type: 'manager', projectId: ticket.projectId, origin: 'orchestrator', kind: 'ticket', ticketId: ticket.id, threadId: thread.id, message: args.note ?? thread.title })
    return JSON.stringify({ linked: true })
  },
})

export const unlink_thread = defineTool({
  name: 'unlink_thread',
  description: '摘掉挂错的话题，和 attach 严格对称：只删订阅一行，不动话题归属。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要摘掉订阅的票。',
    },
    threadId: {
      type: 'string',
      required: true,
      description: '要摘掉的话题 id。这张票的触发来源那条不许摘。',
    },
    reason: {
      type: 'string',
      required: true,
      description: '一句话说明为什么不相关，写进记录供回溯。',
    },
  },
  output: {
    schema: { type: 'string', description: '摘除结果。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')
    if (!(await db.ticket.findById(args.ticketId)))
      throw new Error('工单不存在')
    const refs = await references.load(identity)
    const threadId = refs.resolve('th', args.threadId)
    const links = await db.ticketThread.listByTicket(args.ticketId)
    if (links[0]?.threadId === threadId)
      throw new Error('不能摘掉触发来源话题：那是这张票从哪来的唯一记录。要在同一话题上重新开工，另开一张票即可。')
    if (!links.some(row => row.threadId === threadId))
      throw new Error('订阅不存在')
    await db.ticketThread.unlink(args.ticketId, threadId)
    const ticket = (await db.ticket.findById(args.ticketId))!
    await db.inbox.enqueue({ type: 'manager', projectId: ticket.projectId, origin: 'orchestrator', kind: 'notice', ticketId: ticket.id, threadId, message: args.reason })
    return JSON.stringify({ unlinked: true })
  },
})

export const delegate_manager = defineTool({
  name: 'delegate_manager',
  description: '把仓库级整理（triage）、PR 评审（review）、改动简化（simplify）等既有工作流请求直接路由给目标项目编排，不额外建票。须核实项目已启用并遵守与建票相同的准入与权限边界。',
  parameters: {
    projectId: {
      type: 'string',
      required: true,
      description: '目标已启用项目的 id。',
    },
    workflow: {
      type: 'string',
      enum: ['triage', 'review', 'simplify'],
      description: '建议项目编排执行的内置工作流；省略表示一般项目级请求。',
    },
    title: {
      type: 'string',
      description: '一行摘要；省略时优先取关联话题标题。',
    },
    message: {
      type: 'string',
      required: true,
      description: '分诊结论、目标、范围与约束，以及相关上下文（不写实现方案）。',
    },
    threadId: {
      type: 'string',
      description: '关联话题 id，便于项目编排读取原上下文。',
    },
    triggerId: {
      type: 'string',
      description: '引起本次路由的触发 id，便于项目编排读取原触发并在需要时通过 reply_channel 回复。',
    },
  },
  output: {
    schema: { type: 'string', description: '入队到项目编排收件箱的记录。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    const refs = await references.load(identity)
    const threadId = args.threadId && refs.resolve('th', args.threadId)
    const triggerId = args.triggerId && refs.resolve('tr', args.triggerId)
    const project = await db.project.findById(refs.resolve('p', args.projectId))
    if (!project)
      throw new Error('项目不存在')
    if (!project.enabled)
      throw new Error('项目未启用，不能路由工作流')

    const trigger = triggerId ? await db.trigger.findById(triggerId) : undefined
    if (triggerId && !trigger)
      throw new Error('触发不存在')

    const resolvedThreadId = threadId ?? trigger?.threadId
    const thread = resolvedThreadId ? await db.thread.findById(resolvedThreadId) : undefined
    if (threadId && !thread)
      throw new Error('话题不存在')
    if (trigger && threadId && trigger.threadId !== threadId)
      throw new Error('触发不属于指定话题')
    if (thread)
      await requireMeshProject([thread.id], project.id)

    let consumeChatApproval: { channelId: Parameters<typeof consumeTicketApprovalGrant>[0], triggerId: string, threadId: string } | null = null
    if (trigger || thread) {
      const admission = await latestTriggerStrength(thread ? [thread.id] : [], trigger?.id)
      if (admission) {
        const source = refs.short('tr', admission.triggerId)
        const admittedTrigger = await db.trigger.findById(admission.triggerId)
        const admittedThread = admittedTrigger
          ? await db.thread.findById(admittedTrigger.threadId)
          : thread

        if (admittedThread?.kind === 'chat' && isChatChannelId(admittedThread.channelId)) {
          if (Boolean(admittedTrigger?.mentioned) && admission.strength !== 'self') {
            if (admission.strength !== 'explicit')
              throw new Error(`触发 ${source} 的发送者不是管理员，没有派活与路由工作流权限：只能正常聊天或礼貌婉拒。`)
          }
          else if (admission.strength !== 'self') {
            const policy = await resolveEffectiveTicketPolicy(admittedThread.channelId, admittedThread.id, id => chat.loadConfig(id))
            if (policy === 'require_approval') {
              const granted = await hasTicketApprovalGrant(admittedThread.channelId, {
                projectId: project.id,
                triggerId: admission.triggerId,
                threadId: admittedThread.id,
              })
              if (!granted)
                throw new Error(`触发 ${source} 来自群聊被动监听（inferred），当前策略为 require_approval，未经人工确认不能直接路由给项目编排。`)
              consumeChatApproval = {
                channelId: admittedThread.channelId,
                triggerId: admission.triggerId,
                threadId: admittedThread.id,
              }
            }
          }
        }
        else if (!ticketAllowed(admission.strength, (await setting.load()).inferred)) {
          throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能路由给项目编排执行。`)
        }
      }
    }

    const prefix = args.workflow ? `[workflow:${args.workflow}] ` : ''
    const row = await db.inbox.enqueue({
      type: 'manager',
      projectId: project.id,
      origin: 'orchestrator',
      kind: 'notice',
      title: `${prefix}${args.title?.trim() || thread?.title || '项目工作流'}`,
      message: args.message,
      threadId: thread?.id ?? null,
      triggerId: trigger?.id ?? null,
    })

    if (consumeChatApproval) {
      await consumeTicketApprovalGrant(consumeChatApproval.channelId, {
        projectId: project.id,
        triggerId: consumeChatApproval.triggerId,
        threadId: consumeChatApproval.threadId,
      })
    }

    return shortJson(refs, row, 'i')
  },
})
