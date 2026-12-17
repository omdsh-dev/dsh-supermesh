import type { ChannelTriggerView } from '@/ai/_shared/tools/channel.output'
import type { ResponseFormat } from '@/ai/_shared/tools/output'
import type { ThreadRow } from '@/channel/_shared/types'
import type { ChatReadMode, ChatReadOptions } from '@/channel/chat'
import {
  channelContext,
  channelMessages,
  channelThread,
  channelTrigger,
  renderChatTimeline,
  renderDiscussion,
  renderThreadMeta,
  renderTicketDetail,
  renderTriggerMeta,
  shortenChannelItems,
} from '@/ai/_shared/tools/channel.output'
import {
  assertRoleCanReadThread,
  channelResource,
  filterTicketThreadsForRole,
  isThreadSubscribedForTrigger,
  markThread,
  replyKey,
  requireObserved,
} from '@/ai/_shared/tools/channel.utils'
import { defineTool } from '@/ai/_shared/tools/define'
import { responseFormat, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortenValue, shortJson } from '@/ai/_shared/tools/rows'
import { addressedToBot } from '@/channel/_shared/admission'
import { extractChatScopeAndId, isChatChannelId, isGroupListened, resolveGroupPolicy } from '@/channel/chat'
import { meshRoomContext } from '@/channel/ds-bot/room'
import { github } from '@/channel/github/channel'
import { gitlab } from '@/channel/gitlab/channel'
import { db } from '@/database'
import { resolveChatTriggerAuthority, triggerStrength } from '@/service/admission'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { session } from '@/service/session'

type ReadChannelView = 'messages' | 'meta' | 'message' | 'parent' | 'root' | 'around'

function assertNoChatOnlyOptions(
  args: { includeDismissed?: boolean, pattern?: string, latest?: boolean },
  contextLabel: string,
): void {
  if (args.includeDismissed !== undefined || args.pattern !== undefined || args.latest !== undefined)
    throw new Error(`includeDismissed、pattern、latest 仅适用于读取聊天消息，不能用于 ${contextLabel}`)
}

function buildChatReadOptions(args: { includeDismissed?: boolean, pattern?: string, latest?: boolean }): ChatReadOptions | undefined {
  if (args.includeDismissed === undefined && args.pattern === undefined && args.latest === undefined)
    return undefined
  return {
    ...(args.includeDismissed !== undefined ? { includeDismissed: args.includeDismissed } : {}),
    ...(args.pattern !== undefined ? { pattern: args.pattern } : {}),
    ...(args.latest !== undefined ? { latest: args.latest } : {}),
  }
}

export async function readChatContext(thread: ThreadRow, identity: { role: string, projectId?: string }) {
  const channel = thread.channelId
  if (thread.kind !== 'chat' || !isChatChannelId(channel))
    return
  const { scope, chatId } = extractChatScopeAndId(channel, thread.refId)
  const config = await chat.loadConfig(channel)
  const context = { channel, scope, chatId, ...(config.chatPersona && { persona: config.chatPersona }) }
  if (channel !== 'ds-bot' || scope !== 'group')
    return context
  const facts = isGroupListened(config, chatId) && thread.id === `ds-bot:group:${chatId}`
    ? await meshRoomContext(chatId, resolveGroupPolicy(config, chatId).defaultProjectId)
    : undefined
  if (!facts)
    return { ...context, room: null }
  const projects = facts.projects.filter(project => identity.role === 'orchestrator' || project.id === identity.projectId)
  return { ...context, room: { ...facts, projects, defaultProjectId: projects.find(p => p.id === facts.defaultProjectId)?.id } }
}

export const read_channel = defineTool({
  name: 'read_channel',
  description: '统一读取渠道话题、触发上下文、工单关联来源或外部 GitHub/GitLab 资源。默认 concise：meta 为键值行，对话与评论为时间线，Issue/PR 正文保留 Markdown 并置于外部原文引用块，列表用 TOON；response_format=detailed 返回完整 JSON。Worker 可只读本任务来源、所有群聊、工单与仓库 Issue/PR，不能读取非本任务私聊。',
  parameters: {
    resource: {
      type: 'string',
      required: true,
      description: '话题 th:…（默认消息）、触发 tr:…（默认元信息），也可用完整 ID 或加 thread/、trigger/ 前缀；ticket/<工单号>；GitHub/GitLab URL 或 github/...、github:...、gitlab/...、gitlab:...。',
    },
    view: {
      type: 'string',
      enum: ['messages', 'meta', 'message', 'parent', 'root', 'around'],
      description: 'messages 读消息（话题默认，DS Bot 群含其他 Bot 的公开发言）；meta 读来源资料（触发默认），聊天返回 chatContext 人设，DS Bot 群的 chatContext.room 含成员、公告、目标、待办和关联项目。message/parent/root/around 仅用于聊天 trigger/<id> 取原消息、父消息、根消息或周边对话。',
    },
    offset: {
      type: 'integer',
      description: '从上一次的 next_offset 续读；0 表示起点（latest=true 时从末尾往前偏移）。',
    },
    limit: {
      type: 'integer',
      description: '本次最多返回多少条（1–100，默认 50）。',
    },
    latest: {
      type: 'boolean',
      description: '聊天记录传 true 时从最新消息往前取最近 limit 条（页内仍按时间正序排列，适合核对群聊近期上下文）。',
    },
    includeDismissed: {
      type: 'boolean',
      description: '群聊历史默认折叠旁听跳过的闲聊片段；传 true 时展开全部被折叠的原始闲聊消息。',
    },
    pattern: {
      type: 'string',
      description: '按正则表达式（忽略大小写，最长 200 字符）在聊天消息中检索匹配项；配合 includeDismissed=true 可一并搜索闲聊归档。',
    },
    response_format: responseFormat,
  },
  output: {
    schema: { type: 'string', description: '渠道内容分片（concise 文本或 detailed JSON），有续页时附 next_offset / next_resource。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')

    const offset = args.offset ?? 0
    const limit = args.limit ?? 50
    if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new Error('offset 必须非负，limit 必须在 1–100')
    const detailed = wantsDetailed(args.response_format as ResponseFormat | undefined)

    const refs = await references.load(identity)
    const { triggerId, threadId, ticketId, resource } = await channelResource(refs, args.resource)
    const view = args.view as ReadChannelView | undefined
    const chatReadOptions = buildChatReadOptions(args)
    const links = identity.role === 'worker' && identity.ticketId
      ? await db.ticketThread.listByTicket(identity.ticketId)
      : []
    const allowedThreads = new Set(links.map(link => link.threadId))

    if (triggerId !== undefined) {
      const trigger = await db.trigger.findById(triggerId)
      if (!trigger)
        throw new Error('触发不存在')
      const thread = await db.thread.findById(trigger.threadId)
      if (!thread || thread.channelId !== trigger.channelId)
        throw new Error('触发来源不存在')
      assertRoleCanReadThread(identity.role, thread, allowedThreads)
      await markThread(exec, thread.id)

      const targetView = view ?? 'meta'
      if (targetView === 'meta') {
        assertNoChatOnlyOptions(args, 'trigger/<id> 的 meta 视图')
        const items = [channelTrigger(refs, trigger, thread)].slice(offset, offset + limit)
        const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : undefined
        const strength = await triggerStrength(trigger)
        const authority = await resolveChatTriggerAuthority(trigger, thread)
        const facts = { strength, ...(authority ? { senderRole: authority.role, canDispatch: authority.canDispatch, scope: authority.scope } : {}) }
        if (detailed)
          return JSON.stringify({ items: items.map(item => ({ ...item, ...facts })), thread: channelThread(refs, thread), chatContext, next_offset: null, next_resource: null })
        if (!items.length)
          return 'items=0'
        return renderTriggerMeta({ ...items[0]!, ...facts } as ChannelTriggerView, channelThread(refs, thread), chatContext)
      }

      if (thread.kind === 'chat' && isChatChannelId(thread.channelId)) {
        const chatChannel = chat.getChannel(thread.channelId)
        if (!chatChannel)
          throw new Error(`聊天渠道 ${thread.channelId} 不可用`)
        const mode: ChatReadMode = targetView === 'messages' ? 'thread' : targetView
        const result = await chatChannel.readTrigger(trigger.id, mode, offset, limit, exec.signal, chatReadOptions)
        const rendered = channelMessages(refs, result, thread, trigger)
        if (detailed)
          return JSON.stringify(rendered)
        return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger)
      }

      if ((thread.channelId === 'github' || thread.channelId === 'gitlab') && thread.url) {
        if (targetView !== 'messages')
          throw new Error(`view=${targetView} 仅适用于聊天渠道触发`)
        assertNoChatOnlyOptions(args, 'GitHub/GitLab 触发')
        const adapter = thread.channelId === 'gitlab' ? gitlab : github
        const normalized = await adapter.normalize(thread.url)
        const result = await adapter.read(normalized, offset, limit, exec.signal)
        const triggerOut = channelTrigger(refs, trigger, thread)
        const threadOut = channelThread(refs, thread)
        if (detailed)
          return JSON.stringify({ trigger: triggerOut, thread: threadOut, ...result })
        return renderDiscussion(shortenChannelItems(refs, result.items, thread.id), result.next_offset, result.next_resource, {
          trigger: { ...triggerOut, strength: await triggerStrength(trigger) } as ChannelTriggerView,
          thread: threadOut,
        })
      }

      throw new Error(`当前触发不支持 view=${targetView}`)
    }

    if (threadId !== undefined) {
      const thread = await db.thread.findById(threadId)
      if (!thread)
        throw new Error('话题不存在')
      assertRoleCanReadThread(identity.role, thread, allowedThreads)
      await markThread(exec, thread.id)

      const targetView = view ?? 'messages'
      if (targetView === 'message' || targetView === 'parent' || targetView === 'root' || targetView === 'around')
        throw new Error('读取话题 thread/<id> 时 view 仅支持 messages 或 meta；查看单条/引用/周边消息请传 trigger/<triggerId>')

      if (targetView === 'meta' || thread.kind === 'ci') {
        assertNoChatOnlyOptions(args, thread.kind === 'ci' ? 'CI 话题' : 'thread/<id> 的 meta 视图')
        const metadata = channelThread(refs, thread)
        const items = [metadata].slice(offset, offset + limit)
        const nextResource = thread.kind === 'issue' || thread.kind === 'pull' ? metadata.url : null
        if (thread.kind === 'ci' && targetView === 'messages') {
          if (detailed)
            return JSON.stringify({ thread: metadata, items, next_offset: null, next_resource: null })
          return renderThreadMeta(metadata, undefined)
        }
        const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : undefined
        if (detailed)
          return JSON.stringify({ items, chatContext, next_offset: null, next_resource: nextResource })
        if (!items.length)
          return 'items=0'
        return renderThreadMeta(metadata, chatContext, nextResource)
      }

      if (thread.kind === 'chat' && isChatChannelId(thread.channelId)) {
        const chatChannel = chat.getChannel(thread.channelId)
        if (!chatChannel)
          throw new Error(`聊天渠道 ${thread.channelId} 不可用`)
        const result = await chatChannel.readThread(thread.id, offset, limit, exec.signal, chatReadOptions)
        const rendered = channelMessages(refs, result, thread)
        if (detailed)
          return JSON.stringify(rendered)
        return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger)
      }

      if ((thread.channelId === 'github' || thread.channelId === 'gitlab') && thread.url) {
        assertNoChatOnlyOptions(args, 'GitHub/GitLab 话题')
        const adapter = thread.channelId === 'gitlab' ? gitlab : github
        const normalized = await adapter.normalize(thread.url)
        const result = await adapter.read(normalized, offset, limit, exec.signal)
        const threadOut = channelThread(refs, thread)
        if (detailed)
          return JSON.stringify({ thread: threadOut, ...result })
        return renderDiscussion(shortenChannelItems(refs, result.items, thread.id), result.next_offset, result.next_resource, { thread: threadOut })
      }

      const metadata = channelThread(refs, thread)
      const items = [metadata].slice(offset, offset + limit)
      if (detailed)
        return JSON.stringify({ thread: metadata, items, next_offset: null, next_resource: null })
      if (!items.length)
        return 'items=0'
      return renderThreadMeta(metadata, undefined)
    }

    if (ticketId !== undefined) {
      if (view !== undefined && view !== 'meta')
        throw new Error('读取 ticket/<id> 不支持该 view，请省略或传 meta；读取正文请跟进返回的 thread/<id>')
      assertNoChatOnlyOptions(args, 'ticket/<id>')

      const ticket = await db.ticket.findById(ticketId)
      if (!ticket)
        throw new Error('工单不存在')

      const ticketLinks = await db.ticketThread.listByTicket(ticket.id)
      const accessibleLinks = await filterTicketThreadsForRole(
        identity.role,
        identity.ticketId,
        ticket.id,
        ticketLinks,
        allowedThreads,
      )
      for (const link of accessibleLinks)
        await markThread(exec, link.threadId)

      const items = [
        ticket,
        ...accessibleLinks.map(link => ({ resource: `thread/${refs.short('th', link.threadId)}` })),
      ]
      const page = items.slice(offset, offset + limit)
      const nextOffset = offset + page.length < items.length ? offset + page.length : null
      if (detailed) {
        return shortJson(refs, {
          items: page,
          next_offset: nextOffset,
          next_resource: null,
        })
      }
      const shortened = shortenValue(refs, {
        items: page,
        next_offset: nextOffset,
        next_resource: null,
      }) as { items: unknown[] }
      const asks = (await db.inbox.listByTicket(ticket.id)).filter(row => row.kind === 'ask' && row.status === 'pending')
      const pendingAsks = asks.map(row => ({ id: refs.short('i', row.id), message: refs.text(row.message) }))
      return renderTicketDetail(shortened.items, pendingAsks, nextOffset)
    }

    const gitResource = resource.startsWith('github/') ? `https://github.com/${resource.slice(7)}` : resource
    const isGitHub = gitResource.startsWith('github:') || (() => {
      try {
        const url = new URL(gitResource)
        return url.origin === 'https://github.com' && !url.username && !url.password
      }
      catch { return false }
    })()
    const isGitLab = !isGitHub && await gitlab.readable(gitResource)
    if (!isGitHub && !isGitLab)
      throw new Error('不支持的渠道资源（支持 thread/<id>、trigger/<id>、ticket/<id> 以及 GitHub/GitLab 地址）')

    if (view !== undefined && view !== 'messages')
      throw new Error('读取外部 GitHub/GitLab 地址时 view 仅支持 messages 或省略')
    assertNoChatOnlyOptions(args, 'GitHub/GitLab 资源')

    const adapter = isGitLab ? gitlab : github
    const target = await adapter.normalize(gitResource)
    try {
      const matched = await db.thread.findByRef(
        isGitLab ? 'gitlab' : 'github',
        gitResource.replace(/^https?:\/\/[^/]+\//, '').replace(/\/pull\//, ':').replace(/\/issues\//, ':'),
      )
      if (matched)
        await markThread(exec, matched.id)
    }
    catch {}
    const result = await adapter.read(target, offset, limit, exec.signal)
    if (detailed)
      return JSON.stringify(result)
    return renderDiscussion(shortenChannelItems(refs, result.items), result.next_offset, result.next_resource)
  },
})

export const reply_channel = defineTool({
  name: 'reply_channel',
  description: '按触发在对应渠道发言。仅主编排（orchestrator）与项目编排（manager）可调用；锚点是 triggerId，返回 queued 或 suppressed，排队成功不等于送达。',
  parameters: {
    triggerId: {
      type: 'string',
      required: true,
      description: '目标触发的 tr:… 或完整 ID；回复发到该触发所在的渠道地址。',
    },
    text: {
      type: 'string',
      required: true,
      description: '发言正文，像人话。渠道的上限由对应 skill 说明。',
    },
  },
  output: {
    schema: { type: 'string', description: '入队结果，例如 queued 或具体状态。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'manager')
      throw new Error('仅主编排或项目编排可调用')

    const refs = await references.load(identity)
    const trigger = await db.trigger.findById(refs.resolve('tr', args.triggerId))
    if (!trigger)
      throw new Error('触发不存在')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread || thread.kind === 'ci' || (thread.kind !== 'chat' && !thread.url))
      throw new Error('该触发没有可回复地址')

    requireObserved(exec, thread.id, 'reply')

    if (identity.role === 'manager' && thread.projectId !== identity.projectId) {
      const tickets = await Promise.all((await db.ticketThread.listByThread(thread.id)).map(link => db.ticket.findById(link.ticketId)))
      const routed = identity.projectId ? await db.inbox.isRoutedToManager(identity.projectId, trigger.id) : false
      if (!routed && !tickets.some(ticket => ticket?.projectId === identity.projectId))
        throw new Error('触发不属于当前项目')
    }

    if (await db.inbox.repliedByOther(thread.id, trigger.id, identity.role))
      return 'suppressed reason=another_role_already_replied'

    const subscribed = await isThreadSubscribedForTrigger(thread.id, trigger.at)
    if (!addressedToBot({ mentioned: Boolean(trigger.mentioned), subscribed })) {
      if (thread.kind === 'chat')
        throw new Error('这条群聊消息没有 @ bot，也没有对应建单订阅，不能直接对外发言：若需人工确认建单请调用 ask_user（附 triggerId 与 approval），无需跟进则保持静默并结束邮件')
      throw new Error('这条消息没有 @ bot，也不是已订阅话题上的跟进：只做分诊记录，不对外发言')
    }

    const row = await db.inbox.enqueue({
      id: replyKey(trigger.id, args.text),
      type: 'user',
      origin: identity.role,
      kind: 'notice',
      projectId: identity.projectId ?? thread.projectId,
      supervisorId: identity.supervisorId ?? null,
      workerId: null,
      triggerId: trigger.id,
      threadId: thread.id,
      ticketId: null,
      message: args.text,
    })

    if (thread.kind === 'chat' && isChatChannelId(thread.channelId))
      void chat.getChannel(thread.channelId)?.publish(row.id).catch(() => undefined)

    return `queued id=${refs.short('i', row.id)}`
  },
})
