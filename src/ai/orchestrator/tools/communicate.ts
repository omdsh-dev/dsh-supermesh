import type { AskWaitOutcome } from '@/service/ask-wait'
import type { VisualBlockInput } from '@/service/deliverable.types'
import type { ShortIds } from '@/utils/short-ids'
import { relayChatAskToReception } from '@/ai/_shared/tools/channel.utils'
import { defineTool } from '@/ai/_shared/tools/define'
import { currentRoom, requireMeshProject } from '@/ai/_shared/tools/mesh'
import { visualBlockParameterSpec } from '@/ai/_shared/tools/visual-schema'
import { questionParameters } from '@/channel/_shared/question'
import { enqueueQuestion, isBotChannelId } from '@/channel/bot'
import { isChatChannelId, normalizeAndValidateTicketApproval, registerTicketApproval } from '@/channel/chat'
import { db } from '@/database'
import { resolveChatTriggerAuthority } from '@/service/admission'
import { askScopeKeyOf, askWait } from '@/service/ask-wait'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { deliverable } from '@/service/deliverable'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'

function formatAskWaitResult(refs: ShortIds, askId: string, outcome: AskWaitOutcome): string {
  if (outcome.status === 'answered')
    return `answered ${refs.short('i', askId)} · ${outcome.answer}`
  if (outcome.status === 'dismissed')
    return `dismissed ${refs.short('i', askId)} · ${outcome.reason}`
  return `interrupted ${refs.short('i', askId)} · reason=${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ''} · 原提问保持待答，处理完新消息后可传 waitAskId="${refs.short('i', askId)}" 继续等待`
}

function summarizeVisualNote(visual: VisualBlockInput): string {
  const parts: string[] = []
  if (visual.headline?.trim())
    parts.push(`结论：${visual.headline.trim()}`)
  if (visual.steps?.length)
    parts.push(`步骤(${visual.steps.length})：${visual.steps.map(step => step.title).slice(0, 4).join(' → ')}`)
  if (visual.visuals?.length)
    parts.push(`图表(${visual.visuals.length})：${visual.visuals.map(item => `${item.kind}:${item.title}`).slice(0, 3).join('、')}`)
  return `[附带可视化块] ${parts.join('；') || '含结构化可视化内容'}（转交 ask_user 时可同步附带 visual 参数）`
}

export const ask_user = defineTool({
  name: 'ask_user',
  description: '向人类提问或发起建单审批确认（前台接待直接发出，主编排在聊天话题自动中继前台发声）。仅支持人类触发；机器人成员（如 Chief）不是人类或主编排，不能用 ask_user 向机器人发问。省略 triggerId 时仅留在 Web 行动中心。',
  parameters: {
    ...questionParameters,
    question: {
      type: 'string',
      description: '用一句话提问，选项放在 options，不在问题中编号。首次提问必填；传 waitAskId 恢复等待时可省略。',
    },
    triggerId: {
      type: 'string',
      description: '问题发到哪个渠道；给了就锚在这条触发上，省略则只留在面板里。',
    },
    approval: {
      type: 'object',
      additionalProperties: false,
      description: '群聊被动触发需要人工确认建单时附带的结构化审批信息；提供后必须同时传聊天触发的 triggerId 与非空 title，将在聊天渠道发送确认卡片/按钮并在面板待办提供一键允许/忽略。',
      properties: {
        title: {
          type: 'string',
          required: true,
          description: '拟创建的工单标题（非空）。',
        },
        projectId: {
          type: 'string',
          description: '拟归属的项目 ID（可选，若提供必须为可用项目 ID）。',
        },
        summary: {
          type: 'string',
          description: '简短背景摘要。',
        },
      },
    },
    waitAskId: {
      type: 'string',
      description: '恢复等待此前被中断的待答 ask（传原 ask 短 ID 或完整 ID）。',
    },
    wait: {
      type: 'boolean',
      description: '是否阻塞等待用户答复；运行中默认 true，传 false 仅发出后立即返回。',
    },
    visual: visualBlockParameterSpec,
  },
  output: {
    schema: { type: 'string', description: '单行回执：答复内容、关闭原因、打断提示或 ask 短 id 与 delivery=queued/panel。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')
    const refs = await references.load(identity)
    const resumeId = args.waitAskId?.trim()
    const shouldWait = args.wait === true || (args.wait !== false && (Boolean(resumeId) || Boolean(exec.toolStep)))

    if (resumeId) {
      const resolvedId = refs.resolve('i', resumeId)
      const existing = await db.inbox.findById(resolvedId)
      if (!existing || existing.kind !== 'ask')
        throw new Error('找不到对应的待答 ask')
      if (identity.mainAgentId && existing.mainAgentId && existing.mainAgentId !== identity.mainAgentId)
        throw new Error('该 ask 不属于当前主代理')
      if (!shouldWait)
        return `ask ${refs.short('i', existing.id)} · ${existing.status} · delivery=${existing.triggerId ? 'queued' : 'panel'}`
      const outcome = await askWait.wait({
        askId: existing.id,
        sessionId: exec.agent?.session.id ?? '',
        scopeKey: askScopeKeyOf({ role: identity.role, mainAgentId: identity.mainAgentId }),
        signal: exec.signal,
      })
      return formatAskWaitResult(refs, existing.id, outcome)
    }

    const question = args.question?.trim()
    if (!question)
      throw new Error('提问必须提供 question，或传 waitAskId 恢复等待')
    const visualInput = args.visual && typeof args.visual === 'object' ? args.visual as VisualBlockInput : undefined

    const triggerId = args.triggerId && refs.resolve('tr', args.triggerId)
    const approvalProject = args.approval?.projectId?.trim()
    const request = approvalProject ? { ...args.approval!, projectId: refs.resolve('p', approvalProject) } : args.approval
    const trigger = triggerId ? await db.trigger.findById(triggerId) : null
    if (triggerId && !trigger)
      throw new Error('触发不存在')
    if (trigger && !trigger.human)
      throw new Error('ask_user 仅支持向人类提问，不能发给聊天机器人成员（如 Chief）；回复 Bot 委托请用 send_channel 的 answer/result，面向主编排的内部请示请用 delegate_to_orchestrator 或内部 ask / escalate。')
    const thread = trigger ? await db.thread.findById(trigger.threadId) : null
    if (trigger && (!thread || thread.kind === 'ci' || (thread.kind !== 'chat' && !thread.url)))
      throw new Error('该触发没有可回复地址')

    const isMessagingChannel = Boolean(thread && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId)))
    const triggerAuthority = trigger && thread?.kind === 'chat' && isMessagingChannel
      ? await resolveChatTriggerAuthority(trigger, thread)
      : null

    if (request && trigger && thread?.kind === 'chat' && isMessagingChannel && Boolean(trigger.mentioned)) {
      if (triggerAuthority && !triggerAuthority.canPropose) {
        throw new Error(`触发 ${refs.short('tr', trigger.id)} 的发送者当前权限档位不允许发起建单审批提案（canPropose=false）：请直接用 send_channel 自然婉拒，提示由管理员亲自 @ 发起任务。`)
      }
    }

    const approval = request
      ? await normalizeAndValidateTicketApproval({ approval: request, trigger, thread })
      : undefined
    const meshGroup = thread?.id.startsWith('ds-bot:group:') ? thread.refId.slice('group:'.length) : undefined
    if (meshGroup && approval && !approval.projectId)
      throw new Error('群聊建单确认必须指定本群的项目 ID')
    if (thread && approval?.projectId)
      await requireMeshProject([thread.id], approval.projectId)

    const projectId = approval?.projectId ?? (meshGroup ? (await currentRoom(meshGroup))?.defaultProjectId : thread?.projectId) ?? null

    const targetMainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? undefined
    if (identity.role === 'orchestrator' && trigger && thread?.kind === 'chat' && await session.findReception(targetMainAgentId)) {
      const relayDetail = visualInput
        ? [args.detail?.trim(), summarizeVisualNote(visualInput)].filter(Boolean).join('\n')
        : args.detail
      const { row, mainAgentId } = await relayChatAskToReception({
        origin: 'orchestrator',
        mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
        projectId,
        triggerId: trigger.id,
        threadId: thread.id,
        question,
        summary: args.summary,
        detail: relayDetail,
        options: args.options,
        multiSelect: args.multiSelect,
        allowCustom: args.allowCustom,
        approval,
      })
      if (visualInput) {
        await deliverable.saveVisualPackage(row.id, visualInput, {
          title: approval?.title || question.slice(0, 60),
          summary: approval?.summary || question,
        }).catch(() => undefined)
      }
      void inbox.deliver().catch(() => undefined)
      if (shouldWait) {
        const outcome = await askWait.wait({
          askId: row.id,
          sessionId: exec.agent?.session.id ?? '',
          scopeKey: askScopeKeyOf({ role: identity.role, mainAgentId: identity.mainAgentId }),
          signal: exec.signal,
        })
        return formatAskWaitResult(refs, row.id, outcome)
      }
      return JSON.stringify({ id: row.id, status: 'relayed_to_reception', target: 'reception', mainAgentId })
    }

    const row = await enqueueQuestion({
      origin: identity.role,
      mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
      triggerId: trigger?.id ?? null,
      threadId: thread?.id ?? null,
      projectId,
    }, approval ? { question } : { ...args, question })

    if (visualInput) {
      await deliverable.saveVisualPackage(row.id, visualInput, {
        title: approval?.title || question.slice(0, 60),
        summary: approval?.summary || question,
      }).catch(() => undefined)
    }

    if (approval && trigger && thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
      try {
        await registerTicketApproval({
          askId: row.id,
          channelId: thread.channelId,
          threadId: thread.id,
          triggerId: trigger.id,
          scope: triggerAuthority?.scope,
          chatId: triggerAuthority?.chatId,
          requesterId: triggerAuthority?.senderId || undefined,
          requesterName: trigger.actorName ?? undefined,
          question,
          payload: approval,
          skipRateLimit: triggerAuthority?.canDispatch === true,
        })
      }
      catch (error) {
        await db.inbox.markDone(row.id, new Date().toISOString()).catch(() => undefined)
        throw error
      }
      const publisher = isBotChannelId(thread.channelId)
        ? bot.getChannel(thread.channelId)
        : chat.getChannel(thread.channelId)
      void publisher?.publish(row.id).catch(() => undefined)
    }
    else if (trigger && thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
      const publisher = isBotChannelId(thread.channelId)
        ? bot.getChannel(thread.channelId)
        : chat.getChannel(thread.channelId)
      void publisher?.publish(row.id).catch(() => undefined)
    }

    if (shouldWait) {
      const outcome = await askWait.wait({
        askId: row.id,
        sessionId: exec.agent?.session.id ?? '',
        scopeKey: askScopeKeyOf({ role: identity.role, mainAgentId: identity.mainAgentId }),
        signal: exec.signal,
      })
      return formatAskWaitResult(refs, row.id, outcome)
    }

    return `ask ${refs.short('i', row.id)} · pending · delivery=${row.triggerId ? 'queued' : 'panel'}`
  },
})
