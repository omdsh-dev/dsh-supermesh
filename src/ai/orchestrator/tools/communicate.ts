import { relayChatAskToReception } from '@/ai/_shared/tools/channel.utils'
import { defineTool } from '@/ai/_shared/tools/define'
import { currentRoom, requireMeshProject } from '@/ai/_shared/tools/mesh'
import { questionParameters } from '@/channel/_shared/question'
import { enqueueQuestion, isBotChannelId } from '@/channel/bot'
import { isChatChannelId, normalizeAndValidateTicketApproval, registerTicketApproval } from '@/channel/chat'
import { db } from '@/database'
import { resolveChatTriggerAuthority } from '@/service/admission'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const ask_user = defineTool({
  name: 'ask_user',
  description: '向用户提问或发起建单审批确认（前台接待直接发出，主编排在聊天话题自动中继前台发声）。省略 triggerId 时仅留在 Web 行动中心。',
  parameters: {
    ...questionParameters,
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
  },
  output: {
    schema: { type: 'string', description: '单行回执：ask 短 id 与 delivery=queued/panel。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')
    const refs = await references.load(identity)
    const triggerId = args.triggerId && refs.resolve('tr', args.triggerId)
    const approvalProject = args.approval?.projectId?.trim()
    const request = approvalProject ? { ...args.approval!, projectId: refs.resolve('p', approvalProject) } : args.approval
    const trigger = triggerId ? await db.trigger.findById(triggerId) : null
    if (triggerId && !trigger)
      throw new Error('触发不存在')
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
      const { row, mainAgentId } = await relayChatAskToReception({
        origin: 'orchestrator',
        mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
        projectId,
        triggerId: trigger.id,
        threadId: thread.id,
        question: args.question,
        detail: args.detail,
        options: args.options,
        multiSelect: args.multiSelect,
        allowCustom: args.allowCustom,
        approval,
      })
      void inbox.deliver().catch(() => undefined)
      return JSON.stringify({ id: row.id, status: 'relayed_to_reception', target: 'reception', mainAgentId })
    }

    const row = await enqueueQuestion({
      origin: identity.role,
      mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
      triggerId: trigger?.id ?? null,
      threadId: thread?.id ?? null,
      projectId,
    }, approval ? { question: args.question } : args)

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
          question: args.question,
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

    return `ask ${refs.short('i', row.id)} · pending · delivery=${row.triggerId ? 'queued' : 'panel'}`
  },
})
