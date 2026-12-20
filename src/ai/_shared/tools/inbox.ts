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
  description: '只读摘要当前角色未处理邮件，不标已读、不完成邮件。',
  parameters: {},
  output: { schema: { type: 'string', description: '未处理邮件摘要。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const id = exec.agent?.session.id ?? ''
    const refs = await mailRefs(id)
    const mailbox = await inbox.peek(id)
    if (!mailbox)
      throw new Error('unknown_session')
    const rows = mailbox.messages.map((row) => {
      const summary = row.title ?? row.message.split('\n')[0]
      return {
        id: row.id,
        kind: row.kind,
        summary: (row.origin === 'channel' ? summary : refs.text(summary)).slice(0, 120),
        ...(row.followup ? { followup: row.followup } : {}),
      }
    })
    return toon({ messages: shortenValue(refs, rows, 'i') as Record<string, unknown>[] })
  },
})

function defineMailboxReader(name: 'inbox_read' | 'read_mailbox') {
  return defineTool({
    name,
    description: '读取当前角色未处理邮件和投递失败的回复。默认按项目/话题分组返回精简摘要，传 ids 返回所选邮件完整正文，response_format=detailed 返回完整 JSON。渠道邮件带 trigger（聊天权限 senderRole、permission、canReadRepo、canPropose、canDispatch、strength，以及 inferred 候选当前启用的规则 rules）及 thread（channelId、triage、project、repository）。原文足够时可直接接话；需要渠道资料、群项目或历史消息时用 read_channel。strength=inferred 只是候选；自动建票时按 rules 判断并用 matchedRules 记录命中规则与理由；strength=self 是你自己开的 issue。读取标为已读，处理完用 inbox_kill，ask 按当前角色协议作答。',
    parameters: {
      ids: {
        type: 'array',
        items: { type: 'string' },
        description: '只读取这些邮件 id；省略则读取全部未处理邮件。',
      },
      response_format: responseFormat,
    },
    output: { schema: { type: 'string', description: '邮件摘要、所选邮件正文或完整 JSON。' }, render: (_args, value) => [{ type: 'text', text: value }] },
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
}

export const inbox_read = defineMailboxReader('inbox_read')

// 临时协调者预设仍注册旧名，随 supervisor 功能移除一并删除。
export const read_mailbox = defineMailboxReader('read_mailbox')

export const inbox_kill = defineTool({
  name: 'inbox_kill',
  description: '将自己的邮件显式标为 done；未回答的 ask 不能跳过。',
  parameters: { ids: { type: 'array', items: { type: 'string' }, required: true, description: '已处理邮件的 id。' } },
  output: { schema: { type: 'string', description: '单行回执：done=完成数。' }, render: (_args, value) => [{ type: 'text', text: value }] },
  execute: async (args, exec) => {
    const id = exec.agent?.session.id ?? ''
    const refs = await mailRefs(id)
    return `done=${await inbox.complete(id, args.ids.map(value => refs.resolve('i', value)))}`
  },
})
