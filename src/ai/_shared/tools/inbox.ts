import { defineTool } from '@deepseek-ai/dsh-tools'
import { markThread } from '@/ai/_shared/tools/channel.utils'
import { meshMailbox } from '@/ai/_shared/tools/mesh'
import { inbox } from '@/service/inbox'

export const inbox_list = defineTool({
  name: 'inbox_list',
  description: '读取当前角色未处理邮件和原渠道任务，包含 pending 和 stalled。读取标为已读但不会完成。',
  parameters: { detail: { type: 'boolean', description: 'true 返回完整上下文；默认返回摘要。' } },
  output: { schema: { type: 'string', description: '当前角色未处理邮件。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const mailbox = await inbox.read(exec.agent?.session.id ?? '')
    return JSON.stringify(args.detail ? (await meshMailbox(mailbox)).messages : mailbox.messages.map(row => ({ id: row.id, kind: row.kind, summary: row.title ?? row.message.split('\n')[0].slice(0, 120) })))
  },
})

export const read_mailbox = defineTool({
  name: 'read_mailbox',
  description: '读取当前角色未处理邮件及可用项目。可传 ids 一次读取指定多条邮件。投递失败的对外回复也会出现在这里，可用 inbox_kill 放弃。渠道邮件带 trigger 事实（actor / human / mentioned / strength / 聊天渠道的 senderRole 与 canDispatch）、thread 事实（triage / project / repository）以及聊天渠道的近期上下文与人设（chatContext）：聊天邮件读完后可直接 reply_channel 接话，无需为普通聊天再多调一次 read_channel。strength=inferred 只是候选，按建票策略处理；strength=self 是你自己开的 issue。读取标为已读，处理完用 inbox_kill，ask 按当前角色的回复协议作答。',
  parameters: {
    ids: {
      type: 'array',
      items: { type: 'string' },
      description: '只读取这些邮件 id；省略则读取全部未处理邮件。',
    },
  },
  output: { schema: { type: 'string', description: '完整角色邮箱，或所选邮件。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const mailbox = await inbox.read(exec.agent?.session.id ?? '', args.ids)
    const chatThreadIds = new Set(
      mailbox.messages
        .filter(message => message.thread?.kind === 'chat' && message.threadId)
        .map(message => message.threadId!),
    )
    for (const threadId of chatThreadIds)
      await markThread(exec, threadId)
    return JSON.stringify(await meshMailbox(mailbox))
  },
})

export const inbox_kill = defineTool({
  name: 'inbox_kill',
  description: '将自己角色的邮件显式标为 done；未回答的 ask 不能跳过。',
  parameters: { ids: { type: 'array', items: { type: 'string' }, required: true, description: '已处理邮件的 id。' } },
  output: { schema: { type: 'string', description: '完成数量。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => String(await inbox.complete(exec.agent?.session.id ?? '', args.ids)),
})
