import { defineTool } from '@deepseek-ai/dsh-tools'
import { shortJson } from '@/ai/_shared/tools/rows'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { threadContext } from '@/service/thread-context'

export const link_context_thread = defineTool({
  name: 'link_context_thread',
  description: '给一条触发或工单附加其他话题作为仅上下文关联。只补参考上下文：不改变订阅与路由，不授予授权，不唤醒已结束的票，也不代替票间依赖。重复关联幂等，不产生重复投递。',
  parameters: {
    triggerId: {
      type: 'string',
      description: '要附加上下文的触发 id（tr: 短 ID）；与 ticketId 二选一。',
    },
    ticketId: {
      type: 'string',
      description: '要附加上下文的工单号（如 T-105）；与 triggerId 二选一。',
    },
    threadId: {
      type: 'string',
      required: true,
      description: '作为上下文关联的话题 id（th: 短 ID），必须是已存在的话题，不会从外链自动抓取内容。',
    },
  },
  output: {
    schema: { type: 'string', description: '关联结果，包含 relation 与是否新建或已存在。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (args.triggerId === undefined && args.ticketId === undefined)
      throw new Error('请提供 triggerId 或 ticketId')
    if (args.triggerId !== undefined && args.ticketId !== undefined)
      throw new Error('triggerId 与 ticketId 只能提供一项')
    const refs = await references.load(identity)
    const threadId = refs.resolve('th', args.threadId)
    const result = args.triggerId !== undefined
      ? await threadContext.linkTrigger(identity, refs.resolve('tr', args.triggerId), threadId)
      : await threadContext.linkTicket(identity, args.ticketId!, threadId)
    return shortJson(refs, result)
  },
})

export const unlink_context_thread = defineTool({
  name: 'unlink_context_thread',
  description: '解除触发或工单上的仅上下文关联。只删关联行，不删除话题、不解除来源订阅、不影响既有路由和授权；不能解除触发来源话题。重复解除幂等。',
  parameters: {
    triggerId: {
      type: 'string',
      description: '要解除上下文的触发 id（tr: 短 ID）；与 ticketId 二选一。',
    },
    ticketId: {
      type: 'string',
      description: '要解除上下文的工单号（如 T-105）；与 triggerId 二选一。',
    },
    threadId: {
      type: 'string',
      required: true,
      description: '要解除关联的上下文话题 id（th: 短 ID）。',
    },
  },
  output: {
    schema: { type: 'string', description: '解除结果与是否实际删除。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (args.triggerId === undefined && args.ticketId === undefined)
      throw new Error('请提供 triggerId 或 ticketId')
    if (args.triggerId !== undefined && args.ticketId !== undefined)
      throw new Error('triggerId 与 ticketId 只能提供一项')
    const refs = await references.load(identity)
    const threadId = refs.resolve('th', args.threadId)
    const result = args.triggerId !== undefined
      ? await threadContext.unlinkTrigger(identity, refs.resolve('tr', args.triggerId), threadId)
      : await threadContext.unlinkTicket(identity, args.ticketId!, threadId)
    return shortJson(refs, result)
  },
})
