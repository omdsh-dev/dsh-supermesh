import type { ResponseFormat } from '@/ai/_shared/tools/output'
import { markThread } from '@/ai/_shared/tools/channel.utils'
import { defineTool } from '@/ai/_shared/tools/define'
import { formatMailbox } from '@/ai/_shared/tools/mailbox.output'
import { responseFormat, toon, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortenValue, shortJson } from '@/ai/_shared/tools/rows'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'

async function mailRefs(sessionId: string) {
  const identity = await session.resolve(sessionId)
  if (!identity || identity.role === 'worker')
    throw new Error('当前会话没有收件箱')
  return references.load(identity)
}

export const inbox_list = defineTool({
  name: 'inbox_list',
  description: '读取当前角色未处理邮件摘要，包含 pending 和 stalled。detail=true 返回完整 JSON；读取标为已读但不会完成。',
  parameters: { detail: { type: 'boolean', description: 'true 返回邮件详情；默认返回摘要。' } },
  output: { schema: { type: 'string', description: 'TOON 摘要行，或 detail=true 的完整邮件 JSON。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const id = exec.agent?.session.id ?? ''
    const refs = await mailRefs(id)
    const mailbox = await inbox.read(id)
    if (args.detail)
      return shortJson(refs, mailbox.messages, 'i')
    const rows = mailbox.messages.map((row) => {
      const summary = row.title ?? row.message.split('\n')[0]
      return { id: row.id, kind: row.kind, summary: (row.origin === 'channel' ? summary : refs.text(summary)).slice(0, 120) }
    })
    return toon({ messages: shortenValue(refs, rows, 'i') as Record<string, unknown>[] })
  },
})

export const read_mailbox = defineTool({
  name: 'read_mailbox',
  description: '读取当前角色未处理邮件和投递失败的回复。默认 concise：按项目/话题分组，TOON 摘要行保留短 ID、发送者、human、senderRole、strength、canDispatch、ticketId、status 与待办；传 ids 返回所选邮件完整正文；detailed 返回完整 JSON。原文足够时可直接接话；需要渠道资料、群项目或历史消息时用 read_channel。strength=inferred 只是候选，strength=self 是你自己开的 issue。读取标为已读，处理完用 inbox_kill，ask 按当前角色协议作答。',
  parameters: {
    ids: {
      type: 'array',
      items: { type: 'string' },
      description: '只读取这些邮件 id；省略则读取全部未处理邮件。',
    },
    response_format: responseFormat,
  },
  output: { schema: { type: 'string', description: '分组摘要/所选邮件正文，或 detailed 完整 JSON。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const id = exec.agent?.session.id ?? ''
    const refs = await mailRefs(id)
    const ids = args.ids?.map(value => refs.resolve('i', value))
    const mailbox = await inbox.read(id, ids)
    const chatThreadIds = new Set(
      mailbox.messages
        .filter(message => message.thread?.kind === 'chat' && message.threadId)
        .map(message => message.threadId!),
    )
    for (const threadId of chatThreadIds)
      await markThread(exec, threadId)
    if ('missing' in mailbox && args.ids) {
      const missing = new Set(mailbox.missing)
      mailbox.missing = args.ids.filter(value => missing.has(refs.resolve('i', value)))
    }
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, mailbox)
    return formatMailbox(refs, mailbox, { selected: Boolean(args.ids?.length) })
  },
})

export const inbox_kill = defineTool({
  name: 'inbox_kill',
  description: '将自己的邮件显式标为 done；未回答的 ask 不能跳过。返回 done=完成数。',
  parameters: { ids: { type: 'array', items: { type: 'string' }, required: true, description: '已处理邮件的 id。' } },
  output: { schema: { type: 'string', description: '完成数量。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const id = exec.agent?.session.id ?? ''
    const refs = await mailRefs(id)
    return `done=${await inbox.complete(id, args.ids.map(value => refs.resolve('i', value)))}`
  },
})
