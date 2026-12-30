import type { ResponseFormat } from '@/ai/_shared/tools/output'
import type { TicketApprovalGrant } from '@/channel/chat'
import type { TicketDeliveryMode, TicketStatus } from '@/database/types'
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
  hasTicketApprovalGrant,
  isChatChannelId,
  notifyFeishuTicketCreated,
  resolveEffectiveTicketPolicy,
} from '@/channel/chat'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { isChannelAdministrator, latestTriggerStrength, resolveChatTriggerAuthority } from '@/service/admission'
import { authorization, authorizationDenialMessage } from '@/service/authorization'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { ticketIssues } from '@/service/ticket-issues'
import { triggerRouting } from '@/service/trigger-routing'
import { worker } from '@/service/worker'

const WORKFLOW_VALUES = ['query'] as const
type DispatchWorkflow = typeof WORKFLOW_VALUES[number]
const DELIVERY_MODES = ['code', 'task'] as const

async function resolveProjectRepositories(projectId: string, requested?: readonly string[]): Promise<{ ids: string[], slugs: string[] }> {
  const repos = await db.repository.listByProject(projectId)
  const enabled = repos.filter(repo => repo.enabled === 1)
  if (!enabled.length)
    throw new Error('目标项目当前没有已启用的仓库。请勿静默初始化空仓，先询问人类是否通过 request_add_repository 接入或启用对应仓库。')
  const uniqueRequested = requested ? [...new Set(requested.map(id => id.trim()).filter(Boolean))] : []
  if (uniqueRequested.length) {
    const byId = new Map(repos.map(repo => [repo.id, repo]))
    const bySlug = new Map(repos.map(repo => [repo.slug, repo]))
    const resolved: typeof repos = []
    const seen = new Set<string>()
    for (const ref of uniqueRequested) {
      const repo = byId.get(ref) ?? bySlug.get(ref)
      if (!repo)
        throw new Error(`仓库 "${ref}" 不属于目标项目或不存在`)
      if (!repo.enabled)
        throw new Error(`仓库 "${repo.slug}" 已停用，不能参与派单`)
      if (!seen.has(repo.id)) {
        seen.add(repo.id)
        resolved.push(repo)
      }
    }
    return { ids: resolved.map(repo => repo.id), slugs: resolved.map(repo => repo.slug) }
  }
  if (enabled.length === 1)
    return { ids: [enabled[0]!.id], slugs: [enabled[0]!.slug] }
  throw new Error(`目标项目绑定了多个已启用仓库（${enabled.map(repo => repo.slug).join(', ')}），请显式传入 repositoryIds 指定本次参与的仓库（1..N 个），禁止隐式全仓挂载。`)
}

async function validateDependsOn(dependsOn: readonly string[] | undefined, selfId?: string): Promise<string[]> {
  if (!dependsOn?.length)
    return []
  const unique = [...new Set(dependsOn.map(id => id.trim()).filter(Boolean))]
  for (const depId of unique) {
    if (selfId && depId === selfId)
      throw new Error('工单不能依赖自己')
    const upstream = await db.ticket.findById(depId)
    if (!upstream)
      throw new Error(`前置依赖工单 "${depId}" 不存在`)
  }
  return unique
}

export const dispatch_ticket = defineTool({
  name: 'dispatch_ticket',
  description: '主编排统一一步派单入口，支持三种模式：1) 新建工单并绑定目标仓库、交付模式（code 代码交付 / task 非代码执行，覆盖 OPS/运维/调研/整理/评审）与前置依赖并唤醒项目编排（传 projectId + title + threadIds，多仓项目必须显式传 repositoryIds）；2) 补充派发或提醒已有工单（传 ticketId + 可选 message/repositoryIds/dependsOn）；3) 路由只读查询工作流不建工单（传 workflow=query + projectId + message/description）。',
  parameters: {
    ticketId: {
      type: 'string',
      description: '补充派发或提醒已有工单时传此项；新建工单或路由 workflow 时不传。',
    },
    workflow: {
      type: 'string',
      enum: [...WORKFLOW_VALUES],
      description: '严格只读查询工作流（不建工单，允许有 canReadRepo 权限的普通成员查代码/issue/PR/排障答疑）。所有有执行过程或产出的任务（含 OPS/调研/triage/review/simplify）一律建 task 工单。',
    },
    deliveryMode: {
      type: 'string',
      enum: [...DELIVERY_MODES],
      description: '新建工单时的交付模式：code（默认，代码修改交付，需人工审 Diff/PR 合入）或 task（非代码执行，覆盖 OPS/运维/排障/调研/整理/评审，交付后自动 done 并回收工作树，不走代码合入）。',
    },
    projectId: {
      type: 'string',
      description: '目标已启用项目 ID（p: 短 ID 或完整 ID）。新建工单或路由 workflow 时必填；归属不明确时先向用户确认。',
    },
    repositoryIds: {
      type: 'array',
      items: { type: 'string' },
      description: '参与本工单的仓库 ID 或 slug 列表（须属于目标项目且已启用）。单仓项目可省略自动绑定；多仓项目新建工单时必填，禁止隐式全仓挂载。',
    },
    title: {
      type: 'string',
      description: '新建工单时必填：一句话说清目标，用发起方语言，不附实现方案。workflow 时可选作一行摘要。',
    },
    description: {
      type: 'string',
      description: '目标、约束、分诊结论与已确认取舍，不写实现方案。workflow 时可代替 message。',
    },
    message: {
      type: 'string',
      description: '附带给项目编排的场景说明或工作流说明（只写事实、目标与约束，不写实现方案）。',
    },
    threadIds: {
      type: 'array',
      items: { type: 'string' },
      description: '来源话题 ID 列表（th: 短 ID 或完整 ID）；新建工单时必填且至少一条，最早那条为触发来源。',
    },
    threadId: {
      type: 'string',
      description: '单条来源话题 ID 的便捷参数（新建工单可与 threadIds 二选一，workflow 可选）。',
    },
    triggerId: {
      type: 'string',
      description: '引起本次派单的触发 ID（tr: 短 ID）。省略时按来源话题最新触发判准入强度。',
    },
    issueRefs,
    dependsOn: {
      type: 'array',
      items: { type: 'string' },
      description: '可选前置依赖工单号列表（depends）；依赖单未结束前本单将排队等待。',
    },
    authorizedBy: {
      type: 'string',
      description: '管理员口头明确要求开工时的真实登录名或渠道用户名；非 explicit 且 inferred 非 auto 时用于校验管理员授权。',
    },
  },
  output: {
    schema: { type: 'string', description: '单步派单回执（新建票号、绑定仓库、项目编排邮件短 ID 与 Issue 校验明细）。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    const refs = await references.load(identity)
    const workflow = args.workflow as DispatchWorkflow | undefined

    if (workflow) {
      if (args.ticketId?.trim())
        throw new Error('指定 workflow 时不传 ticketId（工作流不创建或指向研发交付票）')
      if (!args.projectId?.trim())
        throw new Error('路由项目工作流必须提供 projectId')
      const body = (args.message ?? args.description ?? '').trim()
      if (!body)
        throw new Error('路由项目工作流必须提供 message 或 description')

      const project = await db.project.findById(refs.resolve('p', args.projectId.trim()))
      if (!project || project.isDefault || !(await db.mainAgent.isProjectVisible(identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID, project.id)))
        throw new Error('项目不存在')
      if (!project.enabled)
        throw new Error('项目未启用，不能路由工作流')

      const rawThreadId = args.threadId?.trim() || args.threadIds?.[0]?.trim()
      const threadId = rawThreadId ? refs.resolve('th', rawThreadId) : undefined
      const triggerId = args.triggerId?.trim() ? refs.resolve('tr', args.triggerId.trim()) : undefined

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

      const isReadOnlyQuery = workflow === 'query'
      let consumeChatApproval: { channelId: Parameters<typeof consumeTicketApprovalGrant>[0], triggerId: string, threadId: string } | null = null
      if (trigger || thread) {
        const admission = await latestTriggerStrength(thread ? [thread.id] : [], trigger?.id)
        if (admission) {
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
                    throw new Error(`触发 ${source} 的发送者为普通成员，执行该工作流需管理员批准：请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId: "${refs.short('p', project.id)}", summary }）发起确认，待管理员批准后再派发。若只是只读查代码或查 issue/PR，请改传 workflow: "query"。`)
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
          else if (!ticketAllowed(admission.strength, (await setting.load()).inferred)) {
            throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能路由给项目编排执行。`)
          }
        }
      }

      const messageBody = isReadOnlyQuery
        ? `[只读查询模式：严格只读，禁止建票、禁止调用 dispatch_worker/send、禁止修改本地文件或远端 issue/PR 状态，禁止读取或输出任何凭据/密钥/.env 及他人私聊；查清后请通过 send_channel（purpose: "answer"）答复原触发]\n\n${body}`
        : body
      const row = await db.inbox.enqueue({
        type: 'manager',
        projectId: project.id,
        mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
        origin: 'orchestrator',
        kind: 'notice',
        title: `[workflow:${workflow}] ${args.title?.trim() || thread?.title || '项目工作流'}`,
        message: messageBody,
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

      return `queued ${workflow} → manager · project=${refs.short('p', project.id)} · ${refs.short('i', row.id)}`
    }

    if (args.ticketId?.trim()) {
      const ticket = await db.ticket.requireOpen(args.ticketId.trim())
      const decision = await authorization.recheck(ticket.id)
      if (!decision.allowed)
        throw new Error(authorizationDenialMessage(ticket.id, decision.reason))
      if (args.repositoryIds?.length) {
        const resolvedRepos = await resolveProjectRepositories(ticket.projectId, args.repositoryIds)
        await db.ticketRepository.attachMany(ticket.id, resolvedRepos.ids)
      }
      const uniqueDepends = await validateDependsOn(args.dependsOn, ticket.id)
      if (uniqueDepends.length) {
        const now = new Date().toISOString()
        for (const depId of uniqueDepends)
          await db.ticketLink.link(ticket.id, depId, 'depends', now)
      }
      const row = await worker.notifyDispatch(ticket.id, { origin: 'orchestrator', message: args.message ?? args.description })
      return `queued ${ticket.id} → manager · ${refs.short('i', row.id)}`
    }

    const title = args.title?.trim()
    const rawThreadIds = args.threadIds?.length
      ? args.threadIds
      : args.threadId?.trim()
        ? [args.threadId.trim()]
        : []
    if (!args.projectId?.trim())
      throw new Error('新建并派发工单必须提供 projectId（已有工单请传 ticketId）')
    if (!title)
      throw new Error('新建并派发工单必须提供 title')
    if (!rawThreadIds.length)
      throw new Error('新建并派发工单必须提供至少一条来源话题 threadIds')

    const { projectId, threadIds, triggerId } = resolveSources(refs, {
      projectId: args.projectId.trim(),
      threadIds: rawThreadIds,
      triggerId: args.triggerId?.trim() || undefined,
    })
    const project = await db.project.findById(projectId)
    if (!project || project.isDefault || !(await db.mainAgent.isProjectVisible(identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID, project.id)))
      throw new Error('项目不存在')
    if (!project.enabled)
      throw new Error('项目未启用，不能派单')

    const selectedRepos = await resolveProjectRepositories(projectId, args.repositoryIds)
    const uniqueDepends = await validateDependsOn(args.dependsOn)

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
    const needsAuthorization = Boolean(admission) && ticketAuthorizationRequired(admission!.strength, settings.inferred)
    const isChatThread = Boolean(thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId)))
    const authorized = needsAuthorization && args.authorizedBy !== undefined
      ? await isChannelAdministrator(trigger?.channelId ?? thread?.channelId ?? '', args.authorizedBy)
      : false
    if (!isChatThread && needsAuthorization && args.authorizedBy !== undefined && !authorized)
      throw new Error(`authorizedBy "${args.authorizedBy}" 不是管理员，不能作为开工授权。请让人在 issue 上 @ bot 一次，或先把该身份加入管理员名单。`)
    let approvalChannel: Parameters<typeof consumeTicketApprovalGrant>[0] | undefined
    let approvalGrant: TicketApprovalGrant | undefined
    if (admission) {
      const source = refs.short('tr', admission.triggerId)
      if (thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
        if (Boolean(trigger?.mentioned) && admission.strength !== 'self') {
          if (admission.strength !== 'explicit' && !authorized) {
            approvalGrant = await findTicketApprovalGrant(thread.channelId, {
              projectId,
              triggerId: admission.triggerId,
              threadId: thread.id,
              threadIds,
            })
            if (!approvalGrant) {
              const authority = trigger ? await resolveChatTriggerAuthority(trigger, thread) : null
              if (authority?.canPropose) {
                throw new Error(`触发 ${source} 的发送者为普通成员，需管理员批准后才能建单派活。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起审批确认，待管理员批准后再调用 dispatch_ticket。`)
              }
              throw new Error(`触发 ${source} 的发送者不是管理员且当前权限档位不允许发起建单提案：只能正常聊天或礼貌婉拒，不得派单，也不要发起建单审批卡片。如需干活，请提示由管理员亲自 @ 发起。`)
            }
          }
        }
        else if (admission.strength !== 'self') {
          const policy = await resolveEffectiveTicketPolicy(thread.channelId, thread.id, id => isBotChannelId(id) ? bot.loadConfig(id) : chat.loadConfig(id))
          if (policy === 'require_approval' && !authorized) {
            approvalGrant = await findTicketApprovalGrant(thread.channelId, {
              projectId,
              triggerId: admission.triggerId,
              threadId: thread.id,
              threadIds,
            })
            if (!approvalGrant) {
              throw new Error(`触发 ${source} 来自群聊被动监听（inferred），当前建单策略为 require_approval，未经人工确认不能直接派单。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起建单确认，待收到批准回复后再调用 dispatch_ticket。`)
            }
          }
        }
        approvalChannel = thread.channelId
      }
      else if (!ticketAllowed(admission.strength, settings.inferred, authorized)) {
        throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能派单。要开工请让人 @ bot 一次，或由管理员在会话里明确要求开工并传入 authorizedBy；也可以在设置里把 inferred 改成 auto。你自己开的 issue 强度是 self，不走这条限制。`)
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
      if (admission.strength === 'self') {
        basis = 'self'
      }
      else if (approvalGrant) {
        basis = 'approval'
        actorName = approvalGrant.approvedBy
        actorId = approvalGrant.approvedActorId ?? (approvalGrant.approvedOrigin === 'web' ? 'web' : approvalGrant.approvedBy)
      }
      else if (admission.strength === 'explicit') {
        basis = trigger.mentioned ? 'admin_mention' : 'subscribed_follow'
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

    const deliveryMode: TicketDeliveryMode = args.deliveryMode === 'task' ? 'task' : 'code'
    const result = await ticketIssues.create({
      projectId,
      title,
      threadIds,
      description: args.description,
      issueRefs: args.issueRefs,
      inferred: settings.inferred,
      authorization: prepared,
      mainAgentId: identity.mainAgentId,
      repositoryIds: selectedRepos.ids,
      deliveryMode,
    })
    if (!('id' in result))
      return formatTicketCreated(refs, result)

    const now = new Date().toISOString()
    if (uniqueDepends.length) {
      for (const depId of uniqueDepends)
        await db.ticketLink.link(result.id, depId, 'depends', now)
    }

    const createdFrom = trigger?.id ?? admission?.triggerId
    if (createdFrom)
      await triggerRouting.recordTicket(createdFrom, result.id, now)
    if (approvalChannel && trigger)
      await consumeTicketApprovalGrant(approvalChannel, { projectId, triggerId: trigger.id, threadId: trigger.threadId, threadIds })

    const dispatchRow = await worker.notifyDispatch(result.id, { origin: 'orchestrator', message: args.message })
    void notifyFeishuTicketCreated(result.id, {
      ...(approvalGrant?.cardMessageId ? { fromApprovalMessageId: approvalGrant.cardMessageId } : {}),
    }).catch(() => undefined)

    return formatTicketCreated(refs, {
      ...result,
      repositories: selectedRepos.slugs,
      dependsOn: uniqueDepends,
      dispatched: refs.short('i', dispatchRow.id),
      warning: issueWarning(result.issueRefs, title, args.description, trigger?.text),
    })
  },
})

export const note_ticket = defineTool({
  name: 'note_ticket',
  description: '把在别处得到的事实告诉这张票的项目编排：只传信息，不给授权，不改任何状态。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要通知的票。消息进它所属项目编排的收件箱。',
    },
    text: {
      type: 'string',
      required: true,
      description: '要说的事实，一句话，例如「A 把接口改成了 Y」。只说发生了什么，不要写成任务要求或实现建议。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行入队回执；不代表项目编排已读。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可通知项目')
    const ticket = await db.ticket.findById(args.ticketId)
    if (!ticket)
      throw new Error('工单不存在')
    const refs = await references.load(identity)
    const row = await db.inbox.enqueue({
      type: 'manager',
      projectId: ticket.projectId,
      mainAgentId: ticket.mainAgentId ?? identity.mainAgentId ?? null,
      origin: 'orchestrator',
      kind: 'notice',
      ticketId: ticket.id,
      message: args.text,
    })
    return `queued ${ticket.id} → manager · ${refs.short('i', row.id)}`
  },
})

export const list_ticket = defineTool({
  name: 'list_ticket',
  description: '列全部任务，可跨项目筛选（含各工单绑定仓库与交付摘要）。判重、找某张票的现状都靠它。',
  parameters: {
    status: {
      type: 'string',
      enum: ['queued', 'running', 'ready', 'done', 'cancelled'],
      description: '只看某个状态；省略表示不含已终态（done / cancelled）的票。',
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
      ...(args.status !== undefined ? { status: args.status as TicketStatus } : {}),
      ...(args.attentionOnly !== undefined ? { attentionOnly: args.attentionOnly } : {}),
      ...(identity.mainAgentId ? { mainAgentId: identity.mainAgentId } : {}),
      projectId,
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
