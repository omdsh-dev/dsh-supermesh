import type { ResponseFormat } from '@/ai/_shared/tools/output'
import type { TicketApprovalGrant } from '@/channel/chat'
import type { AuthorizationBasis } from '@/types/authorization'
import { defineTool } from '@/ai/_shared/tools/define'
import { issueRefs, issueWarning } from '@/ai/_shared/tools/issue-refs'
import { requireMeshProject, requireMeshSource } from '@/ai/_shared/tools/mesh'
import { responseFormat, wantsDetailed } from '@/ai/_shared/tools/output'
import { formatTicketCreated, formatTicketList } from '@/ai/_shared/tools/receipts'
import { resolveSources, shortJson } from '@/ai/_shared/tools/rows'
import { ticketAllowed, ticketAuthorizationRequired } from '@/channel/_shared/admission'
import { isBotChannelId } from '@/channel/bot'
import {
  consumeTicketApprovalGrant,
  findTicketApprovalGrant,
  isChatChannelId,
  resolveEffectiveTicketPolicy,
} from '@/channel/chat'
import { db } from '@/database'
import { isChannelAdministrator, isListedTriggerActor, latestTriggerStrength, resolveChatTriggerAuthority } from '@/service/admission'
import { authorization } from '@/service/authorization'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { ticketIssues } from '@/service/ticket-issues'
import { triggerRouting } from '@/service/trigger-routing'
import { resolveAutoAcceptMatches } from '@/types/admission'

export const create_ticket = defineTool({
  name: 'create_ticket',
  description: '开一张票。任务一旦存在，projectId 就必须确定。同一话题可以有多张票；订阅消息仍由相关活票判断归属，只有它们都交回或确认无人占有后才由你重评建票。inferred 候选在 inferred 模式不是 auto 时会被拒绝，除非管理员在会话里明确要求开工并传入经数据校验的 authorizedBy；auto 模式下以及聊天 auto_create 的自动建票必须至少命中一条启用的自动接单规则，并在 matchedRules 逐条记录规则与理由，未命中不建票。未入库但形式合法的来源话题在 auto 下会先登记再建票；聊天群聊被动触发（require_approval）须先经 ask_user(approval) 获批。explicit、self 与人工建票不走规则限制。',
  parameters: {
    title: {
      type: 'string',
      required: true,
      description: '一句话说清目标，用发起方的语言，不要附实现方案。',
    },
    projectId: {
      type: 'string',
      required: true,
      description: '这张票归哪个项目。',
    },
    threadIds: {
      type: 'array',
      items: { type: 'string' },
      required: true,
      description: '触发这张票的话题，至少一条。最早那条是「触发来源」。',
    },
    issueRefs,
    description: {
      type: 'string',
      description: '只写目标与约束，并把分诊结论、已确认的取舍和相关上下文随票带走，让项目编排不用重新猜；不写实现方案。没有可省略。',
    },
    triggerId: {
      type: 'string',
      description: '引起这张票的触发，取邮件里的 triggerId。省略时按 threadIds 里最新的一条触发判准入强度。',
    },
    authorizedBy: {
      type: 'string',
      description: '人明确要求开工时填写其身份（GitHub 登录名或渠道身份）；仅对原本会被拒绝的 inferred 触发生效，且必须是当前渠道管理员。',
    },
    matchedRules: {
      type: 'array',
      description: '自动建票的 inferred 候选必填：列出每条命中的启用规则与理由，至少一条，命中多条全部传入；未命中不要建票。其他触发无需填写。',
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
    schema: { type: 'string', description: '建票回执与 Issue 校验明细；未建票时保留 issueRefs 与 errors。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    const refs = await references.load(identity)
    const { projectId, threadIds, triggerId } = resolveSources(refs, args)
    const settings = await setting.load()
    const admission = await latestTriggerStrength(threadIds, triggerId)
    const trigger = admission ? await db.trigger.findById(admission.triggerId) : undefined
    if (triggerId !== undefined && (!trigger || trigger.id !== triggerId || !threadIds.includes(trigger.threadId)))
      throw new Error('触发不存在或不属于指定来源话题')
    requireMeshSource(threadIds, trigger?.threadId)
    await requireMeshProject(threadIds, projectId)
    const thread = trigger
      ? await db.thread.findById(trigger.threadId)
      : (threadIds[0] ? await db.thread.findById(threadIds[0]) : undefined)
    if (admission && admission.strength === null)
      throw new Error('该触发未通过当前来源准入，不能建票；请重新 @ bot 或检查来源准入规则。')
    const strength = admission?.strength ?? undefined
    const matched = resolveAutoAcceptMatches(settings.autoAcceptRules, args.matchedRules)
    const needsAuthorization = Boolean(admission) && ticketAuthorizationRequired(strength, settings.inferred, matched.length)
    const authorized = needsAuthorization && args.authorizedBy !== undefined
      ? await isChannelAdministrator(trigger?.channelId ?? thread?.channelId ?? '', args.authorizedBy)
      : false
    if (needsAuthorization && args.authorizedBy !== undefined && !authorized)
      throw new Error(`authorizedBy "${args.authorizedBy}" 不是管理员，不能作为开工授权。请让人在 issue 上 @ bot 一次，或先把该身份加入管理员名单。`)
    let approvalChannel: Parameters<typeof consumeTicketApprovalGrant>[0] | undefined
    let approvalGrant: TicketApprovalGrant | undefined
    if (admission) {
      const source = refs.short('tr', admission.triggerId)
      if (thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
        if (Boolean(trigger?.mentioned) && strength !== 'self') {
          if (strength !== 'explicit') {
            approvalGrant = await findTicketApprovalGrant(thread.channelId, {
              projectId,
              triggerId: admission.triggerId,
              threadId: thread.id,
              threadIds,
            })
            if (!approvalGrant) {
              const authority = trigger ? await resolveChatTriggerAuthority(trigger, thread) : null
              if (authority?.canPropose) {
                throw new Error(`触发 ${source} 的发送者为普通成员，需管理员批准后才能建单派活。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起审批确认，待管理员批准后再调用 create_ticket。`)
              }
              throw new Error(`触发 ${source} 的发送者不是管理员且当前权限档位不允许发起建单提案：只能正常聊天或礼貌婉拒，不得建票，也不要发起建单审批卡片。如需干活，请提示由管理员亲自 @ 发起。`)
            }
          }
        }
        else if (strength !== 'self') {
          const policy = await resolveEffectiveTicketPolicy(thread.channelId, thread.id, id => isBotChannelId(id) ? bot.loadConfig(id) : chat.loadConfig(id))
          if (policy === 'require_approval') {
            approvalGrant = await findTicketApprovalGrant(thread.channelId, {
              projectId,
              triggerId: admission.triggerId,
              threadId: thread.id,
              threadIds,
            })
            if (!approvalGrant) {
              throw new Error(`触发 ${source} 来自群聊被动监听（inferred），当前建单策略为 require_approval，未经人工确认不能直接建票。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起建单确认，待收到批准回复后再调用 create_ticket。`)
            }
          }
        }
        if (!authorized && strength === 'inferred' && !approvalGrant && matched.length === 0)
          throw new Error(`触发 ${source} 是 inferred 候选，自动建票必须至少命中一条启用的自动接单规则。请按邮件中的规则评估，命中后在 matchedRules 记录 ruleId 与 reason；未命中不要建票。`)
        approvalChannel = thread.channelId
      }
      else if (!ticketAllowed(strength, settings.inferred, authorized, matched.length)) {
        if (strength === 'inferred' && settings.inferred === 'auto' && matched.length === 0)
          throw new Error(`触发 ${source} 是 inferred 候选，自动接单必须至少命中一条启用的自动接单规则。请按邮件中的规则评估，命中后在 matchedRules 记录 ruleId 与 reason；未命中不要建票。`)
        throw new Error(`触发 ${source} 只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能建票。要开工请让人 @ bot 一次，或由管理员在会话里明确要求开工并传入 authorizedBy；也可以在设置里把 inferred 改成 auto。你自己开的 issue 强度是 self，不走这条限制。`)
      }
    }

    let basis: AuthorizationBasis = 'manual'
    let actorName: string | null = null
    let actorId: string | null = null
    if (authorized) {
      basis = 'approval'
      actorName = args.authorizedBy!.trim()
      actorId = actorName.toLowerCase()
    }
    else if (admission && trigger) {
      if (strength === 'self') {
        basis = 'self'
      }
      else if (approvalGrant) {
        basis = 'approval'
        actorName = approvalGrant.approvedBy
        actorId = approvalGrant.approvedActorId ?? (approvalGrant.approvedOrigin === 'web' ? 'web' : approvalGrant.approvedBy)
      }
      else if (strength === 'explicit') {
        basis = trigger && await isListedTriggerActor(trigger, thread) ? (trigger.mentioned ? 'admin_mention' : 'subscribed_follow') : 'admission'
      }
      else {
        basis = 'inferred'
      }
    }
    const prepared = await authorization.prepareGrant({
      channelId: trigger?.channelId ?? thread?.channelId ?? '',
      basis,
      projectId,
      threadIds,
      triggerId: trigger?.id ?? null,
      threadId: trigger?.threadId ?? threadIds[0] ?? null,
      actorName,
      actorId,
    })

    const result = await ticketIssues.create({ projectId, title: args.title, threadIds, description: args.description, issueRefs: args.issueRefs, inferred: settings.inferred, authorization: prepared, mainAgentId: identity.mainAgentId })
    if (!('id' in result))
      return formatTicketCreated(refs, result)
    const createdFrom = trigger?.id ?? admission?.triggerId
    if (createdFrom) {
      await triggerRouting.recordTicket(createdFrom, result.id, new Date().toISOString())
      if (matched.length && strength === 'inferred' && !authorized && !approvalGrant)
        await triggerRouting.recordRuleMatches(createdFrom, result.id, matched)
    }
    if (approvalChannel && trigger)
      await consumeTicketApprovalGrant(approvalChannel, { projectId, triggerId: trigger.id, threadId: trigger.threadId, threadIds })
    return formatTicketCreated(refs, { ...result, warning: issueWarning(result.issueRefs, args.title, args.description, trigger?.text) })
  },
})

export const list_ticket = defineTool({
  name: 'list_ticket',
  description: '列全部任务，可跨项目筛选。判重、找某张票的现状都靠它。',
  parameters: {
    status: {
      type: 'string',
      enum: ['queued', 'running', 'idle', 'review', 'done', 'completed', 'cancelled'],
      description: '只看某个状态；省略表示不含已终态的票。',
    },
    projectId: {
      type: 'string',
      description: '只看某个项目的票。省略表示所有项目。',
    },
    attentionOnly: {
      type: 'boolean',
      description: 'true 时只返回存在指向它的 pending ask 的票 —— 也就是需要人介入的那些。',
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
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')
    const refs = await references.load(identity)
    const projectId = args.projectId && refs.resolve('p', args.projectId)
    const tickets = await db.ticket.listFiltered({
      ...(args.status !== undefined ? { status: args.status } : {}),
      ...(args.attentionOnly !== undefined ? { attentionOnly: args.attentionOnly } : {}),
      ...(identity.mainAgentId ? { mainAgentId: identity.mainAgentId } : {}),
      projectId,
    })
    const rows = await Promise.all(tickets.map(async ticket => ({ ...ticket, followups: await triggerRouting.ticketFollowupsCompact(ticket.id) })))
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, rows)
    return formatTicketList(refs, rows)
  },
})
