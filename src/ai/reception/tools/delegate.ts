import { randomUUID } from 'node:crypto'
import { defineTool } from '@/ai/_shared/tools/define'
import { isBotChannelId } from '@/channel/bot'
import { isChatChannelId } from '@/channel/chat'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { resolveChatTriggerAuthority } from '@/service/admission'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const delegate_to_orchestrator = defineTool({
  name: 'delegate_to_orchestrator',
  description: '把需要后台主编排（orchestrator）处理的用户反馈、旁听提案、排查请求、通知、请示或跨项目协调事项异步写入同主代理主编排的内部收件箱。主编排是后台角色，不是 Chief/admin/main 等任何聊天机器人，也不是渠道 target；转交主编排只能用本工具，不得用 send_channel(notice) 发给聊天机器人。普通聊天、寒暄、简单问答、查工单进度和无权限越权婉拒直接回复，不转交。',
  parameters: {
    summary: {
      type: 'string',
      required: true,
      description: '一句话标题，概括要后台主编排处理的任务或问题。',
    },
    details: {
      type: 'string',
      required: true,
      description: '完整背景、用户原始诉求、已确认约束和必要上下文，避免后台重复追问。',
    },
    triggerId: {
      type: 'string',
      description: '来源聊天触发 ID（若有请务必传入，便于后台按触发溯源与建单准入校验）。',
    },
    threadId: {
      type: 'string',
      description: '来源话题 ID（省略时自动从 triggerId 解析）。',
    },
    projectId: {
      type: 'string',
      description: '已知目标项目 ID（可选）。',
    },
    ticketId: {
      type: 'string',
      description: '已知关联工单 ID（可选）。',
    },
  },
  output: {
    schema: { type: 'string', description: '已投递给后台主编排的邮件 ID 与状态 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'reception')
      throw new Error('仅前台接待可调用 delegate_to_orchestrator')

    const refs = await references.load(identity)
    const rawTriggerId = args.triggerId?.trim()
    const resolvedTriggerId = rawTriggerId ? refs.resolve('tr', rawTriggerId) : ''
    const trigger = resolvedTriggerId ? await db.trigger.findById(resolvedTriggerId) : null
    if (rawTriggerId && !trigger)
      throw new Error('来源触发不存在')
    if (trigger && !trigger.human)
      throw new Error('delegate_to_orchestrator 仅支持转交人类的用户反馈或请求；Chief 等聊天机器人成员的消息不是用户委托，也不是主编排回执，请按普通渠道聊天处理。')
    const rawThreadId = args.threadId?.trim()
    const threadId = (rawThreadId ? refs.resolve('th', rawThreadId) : '') || trigger?.threadId || null
    const thread = threadId ? await db.thread.findById(threadId) : null
    if (trigger && thread?.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId)) && Boolean(trigger.mentioned)) {
      const authority = await resolveChatTriggerAuthority(trigger, thread)
      if (authority && !authority.canReadRepo && !authority.canPropose && !authority.canDispatch)
        throw new Error(`触发 ${trigger.id} 的发送者当前权限档位为仅聊天（canReadRepo=false, canPropose=false），不得委派后台查仓库或建单：请直接自然回复或婉拒。`)
    }
    const mainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? 'default'

    const title = args.summary.trim()
    const body = args.details.trim()
    if (!title || !body)
      throw new Error('summary 和 details 不能为空')

    const rawProjectId = args.projectId?.trim()
    const projectId = (rawProjectId ? refs.resolve('p', rawProjectId) : '') || thread?.projectId || null
    const message = `[前台委派] ${title}\n\n${body}`

    const existingPending = (await db.inbox.listScoped({ type: 'orchestrator', mainAgentId }))
      .find(item =>
        item.origin === 'reception'
        && item.triggerId === (trigger?.id ?? null)
        && item.title === title
        && item.message === message,
      )
    const row = existingPending ?? await db.inbox.enqueue({
      id: `supermesh:delegate:${randomUUID()}`,
      type: 'orchestrator',
      origin: 'reception',
      kind: trigger ? 'trigger' : 'notice',
      mainAgentId,
      projectId,
      ticketId: args.ticketId?.trim() || null,
      triggerId: trigger?.id ?? null,
      threadId,
      title,
      message,
    })

    const triggerDeliver = () => inbox.deliver().catch(() => undefined)
    if (singlet.busy('inbox:delivery'))
      void triggerDeliver().then(() => triggerDeliver())
    else
      void triggerDeliver()
    return JSON.stringify({
      id: row.id,
      target: 'orchestrator',
      mainAgentId,
      status: row.status === 'pending' ? 'queued' : row.status,
      ...(existingPending ? { deduplicated: true } : {}),
    })
  },
})
