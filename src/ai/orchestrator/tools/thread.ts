import { defineTool } from '@/ai/_shared/tools/define'
import { issueRefs } from '@/ai/_shared/tools/issue-refs'
import { requireMeshProject } from '@/ai/_shared/tools/mesh'
import { formatTicketChange } from '@/ai/_shared/tools/receipts'
import { ticketAllowed } from '@/channel/_shared/admission'
import { isBotChannelId } from '@/channel/bot'
import { consumeTicketApprovalGrant, hasTicketApprovalGrant, isChatChannelId, resolveEffectiveTicketPolicy } from '@/channel/chat'
import { db } from '@/database'
import { latestTriggerStrength, resolveChatTriggerAuthority } from '@/service/admission'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { ticketIssues } from '@/service/ticket-issues'
import { triggerRouting } from '@/service/trigger-routing'
import { resolveAutoAcceptMatches } from '@/types/admission'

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
    const updated = await db.thread.findById(thread.id)
    if (!updated)
      throw new Error('话题不存在')
    const short = refs.short('th', updated.id)
    return updated.triage === 'ignored' ? `ignored ${short}` : `claimed ${short} · project=${updated.projectId ? refs.short('p', updated.projectId) : 'null'}`
  },
})

export const attach_thread_to_ticket = defineTool({
  name: 'attach_thread_to_ticket',
  description: '为已有工单追加明确指向它的话题或 Issue；提供 triggerId 时把该触发重新交给这张票判断。重复关联不重复订阅。',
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
      description: '默认 followed：作为该票的跟进订阅，参与归属判断与授权；context 仅上下文订阅：只投递上下文，不授予跟进所有权、不恢复已结束票、不作为授权。',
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
      throw new Error('仅上下文订阅不能接收或接手触发')
    if (trigger) {
      if (thread && trigger.threadId !== thread.id)
        throw new Error('触发不属于指定话题')
      thread = await db.thread.findById(trigger.threadId)
      if (!thread)
        throw new Error('话题不存在')
    }
    if (thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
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
            const authority = trigger ? await resolveChatTriggerAuthority(trigger, thread) : null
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
  description: '解除工单与话题或 Issue 的关联，不删除或关闭 Issue，不能解除触发来源。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要摘掉订阅的票。',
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

export const delegate_manager = defineTool({
  name: 'delegate_manager',
  description: '把仓库级工作流（workflow=query/triage/review/simplify）或项目级请求路由给目标项目编排；省略 workflow 且带 ticketId 时只发送事实通知，不建票、不派工、不授权。projectId 与 ticketId 至少提供一个：只传 ticketId 时解析所属项目，同传时校验工单隶属。带 threadId 或 triggerId 时执行准入、审批与权限校验；自动接单的 inferred 写工作流须按命中规则填写 matchedRules。',
  parameters: {
    projectId: {
      type: 'string',
      description: '目标已启用项目的 id；与 ticketId 至少提供一个。',
    },
    ticketId: {
      type: 'string',
      description: '目标工单号；传入时解析或校验项目。省略 workflow 时作为事实通知，不建票、不派工、不授权。',
    },
    workflow: {
      type: 'string',
      enum: ['query', 'triage', 'review', 'simplify'],
      description: '建议项目编排执行的内置工作流：query 为严格只读查询（查代码、查 issue/PR、排障答疑，不建票、不派 Worker、不改动代码与远端状态）；triage/review/simplify 为仓库级写/评审工作流；省略且无 ticketId 为项目级请求，省略且有 ticketId 为事实通知。',
    },
    title: {
      type: 'string',
      description: '一行摘要；省略时优先取关联工单或话题标题。',
    },
    message: {
      type: 'string',
      required: true,
      description: '工作流或项目级请求写分诊结论、目标、范围与约束（不写实现方案）；事实通知只写发生了什么，不写成任务要求或实现建议。',
    },
    threadId: {
      type: 'string',
      description: '关联话题 id，便于项目编排读取原上下文。',
    },
    triggerId: {
      type: 'string',
      description: '引起本次路由的触发 id，便于项目编排读取原触发并在需要时通过 send_channel 回复。',
    },
    matchedRules: {
      type: 'array',
      description: '自动接单的 inferred 写工作流必填：列出每条命中的启用规则与理由，至少一条；未命中不要路由写工作流。只读查询、事实通知、explicit、self 与已获管理员审批或授权的请求无需填写。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ruleId: { type: 'string', required: true, description: '设置中的规则 id。' },
          reason: { type: 'string', required: true, description: '命中这条规则的理由，最多 1000 字。' },
        },
      },
    },
  },
  output: {
    schema: { type: 'string', description: '单行入队回执：已交给项目编排收件箱。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    if (args.projectId === undefined && args.ticketId === undefined)
      throw new Error('projectId 与 ticketId 至少提供一个')
    const refs = await references.load(identity)
    const threadId = args.threadId && refs.resolve('th', args.threadId)
    const triggerId = args.triggerId && refs.resolve('tr', args.triggerId)
    const requestedProjectId = args.projectId === undefined ? undefined : refs.resolve('p', args.projectId)
    const ticket = args.ticketId === undefined ? undefined : await db.ticket.findById(args.ticketId)
    if (args.ticketId !== undefined && !ticket)
      throw new Error('工单不存在')
    if (requestedProjectId && ticket && ticket.projectId !== requestedProjectId)
      throw new Error('工单不属于指定项目')
    const project = await db.project.findById(requestedProjectId ?? ticket!.projectId)
    if (!project)
      throw new Error('项目不存在')
    if (!project.enabled)
      throw new Error('项目未启用，不能路由工作流')
    const notifyOnly = args.workflow === undefined && ticket !== undefined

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

    const isReadOnlyQuery = args.workflow === 'query'
    const settings = await setting.load()
    const matched = resolveAutoAcceptMatches(settings.autoAcceptRules, args.matchedRules)
    let consumeChatApproval: { channelId: Parameters<typeof consumeTicketApprovalGrant>[0], triggerId: string, threadId: string } | null = null
    if (trigger || thread) {
      const admission = await latestTriggerStrength(thread ? [thread.id] : [], trigger?.id)
      if (admission) {
        if (admission.strength === null)
          throw new Error(`触发 ${refs.short('tr', admission.triggerId)} 未通过当前来源准入，不能路由或建票。`)
        const source = refs.short('tr', admission.triggerId)
        const admittedTrigger = await db.trigger.findById(admission.triggerId)
        const admittedThread = admittedTrigger
          ? await db.thread.findById(admittedTrigger.threadId)
          : thread

        if (admittedThread?.kind === 'chat' && (isChatChannelId(admittedThread.channelId) || isBotChannelId(admittedThread.channelId))) {
          if (isReadOnlyQuery) {
            const authority = admittedTrigger ? await resolveChatTriggerAuthority(admittedTrigger, admittedThread) : null
            if (authority && !authority.canReadRepo)
              throw new Error(`触发 ${source} 的发送者当前权限档位不允许只读查询仓库（canReadRepo=false）：请直接自然婉拒。`)
          }
          else if (Boolean(admittedTrigger?.mentioned) && admission.strength !== 'self') {
            if (admission.strength !== 'explicit') {
              const granted = await hasTicketApprovalGrant(admittedThread.channelId, {
                projectId: project.id,
                triggerId: admission.triggerId,
                threadId: admittedThread.id,
              })
              if (!granted) {
                const authority = admittedTrigger ? await resolveChatTriggerAuthority(admittedTrigger, admittedThread) : null
                if (authority?.canPropose) {
                  throw new Error(`触发 ${source} 的发送者为普通成员，执行该工作流需管理员批准：请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId: "${refs.short('p', project.id)}", summary }）发起确认，待管理员批准后再路由。若只是只读查代码或查 issue/PR，请改传 workflow: "query"。`)
                }
                throw new Error(`触发 ${source} 的发送者不是管理员，没有派活与路由写工作流权限：只能正常聊天或礼貌婉拒。`)
              }
              consumeChatApproval = {
                channelId: admittedThread.channelId,
                triggerId: admission.triggerId,
                threadId: admittedThread.id,
              }
            }
          }
          else if (admission.strength !== 'self') {
            const policy = await resolveEffectiveTicketPolicy(admittedThread.channelId, admittedThread.id, id => isBotChannelId(id) ? bot.loadConfig(id) : chat.loadConfig(id))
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
        else if (!isReadOnlyQuery && !ticketAllowed(admission.strength, settings.inferred, false, matched.length)) {
          if (admission.strength === 'inferred' && settings.inferred === 'auto' && matched.length === 0)
            throw new Error(`触发 ${source} 是 inferred 候选，自动接单必须至少命中一条启用的自动接单规则。请在 matchedRules 记录命中的 ruleId 与理由；未命中不要路由写工作流或建票。`)
          throw new Error(`触发 ${source} 只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能路由给项目编排执行。`)
        }
        if (!isReadOnlyQuery && !notifyOnly && admission.strength === 'inferred' && !consumeChatApproval && matched.length === 0)
          throw new Error(`触发 ${source} 是 inferred 候选，自动建票或路由写工作流必须至少命中一条启用的自动接单规则。请在 matchedRules 记录命中的 ruleId 与理由；未命中保持静默或只做分诊记录。`)
        if (matched.length && admission.strength === 'inferred' && !isReadOnlyQuery && !notifyOnly)
          await triggerRouting.recordRuleMatches(admission.triggerId, ticket?.id ?? null, matched)
      }
    }

    if (notifyOnly)
      consumeChatApproval = null
    const prefix = args.workflow ? `[workflow:${args.workflow}] ` : ''
    const messageBody = isReadOnlyQuery
      ? `[只读查询模式：严格只读，禁止建票、禁止调用 dispatch_worker/send、禁止修改本地文件或远端 issue/PR 状态，禁止读取或输出任何凭据/密钥/.env 及他人私聊；查清后请通过 send_channel（purpose: "answer"）答复原触发]\n\n${args.message}`
      : args.message
    const fallbackTitle = ticket?.title ?? thread?.title ?? (notifyOnly ? '事实通知' : args.workflow ? '项目工作流' : '项目请求')
    const row = await db.inbox.enqueue({
      type: 'manager',
      projectId: project.id,
      mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
      origin: 'orchestrator',
      kind: 'notice',
      title: `${prefix}${args.title?.trim() || fallbackTitle}`,
      message: messageBody,
      threadId: thread?.id ?? null,
      triggerId: trigger?.id ?? null,
      ticketId: ticket?.id ?? null,
    })

    if (consumeChatApproval) {
      await consumeTicketApprovalGrant(consumeChatApproval.channelId, {
        projectId: project.id,
        triggerId: consumeChatApproval.triggerId,
        threadId: consumeChatApproval.threadId,
      })
    }

    if (notifyOnly)
      return `queued ${ticket.id} → manager · ${refs.short('i', row.id)}`
    return `queued ${args.workflow ?? 'workflow'} → manager · project=${refs.short('p', project.id)} · ${refs.short('i', row.id)}`
  },
})
