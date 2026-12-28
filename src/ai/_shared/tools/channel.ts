import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ChannelTriggerView } from '@/ai/_shared/tools/channel.output'
import type { ResponseFormat } from '@/ai/_shared/tools/output'
import type { ThreadRow } from '@/channel/_shared/types'
import type { ChatRoundContext } from '@/channel/bot/types'
import type { ChatReadMode, ChatReadOptions } from '@/channel/chat'
import type { InboxRow } from '@/database/inbox-roles'
import type { InternalRole } from '@/service/chat-environment'
import type { ChatEnvironmentIdentity, ChatEnvironmentTarget } from '@/service/chat-environment.types'
import type { VisualBlockInput } from '@/service/deliverable.types'
import type { MessagingChannelId } from '@/types/chat'
import type { ShortIds } from '@/utils/short-ids'
import {
  channelContext,
  channelMessages,
  channelThread,
  channelTrigger,
  renderChatTimeline,
  renderDiscussion,
  renderTargetMeta,
  renderThreadMeta,
  renderTicketDetail,
  renderTriggerMeta,
  shortenChannelItems,
} from '@/ai/_shared/tools/channel.output'
import {
  assertRoleCanReadThread,
  channelResource,
  filterContextThreadsForRole,
  filterTicketThreadsForRole,
  isThreadSubscribedForTrigger,
  looksLikeUncardedQuestion,
  markThread,
  relayChatReplyToReception,
  replyKey,
  requireObserved,
} from '@/ai/_shared/tools/channel.utils'
import { defineTool } from '@/ai/_shared/tools/define'
import { line, responseFormat, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortenValue, shortJson } from '@/ai/_shared/tools/rows'
import { visualBlockParameterSpec } from '@/ai/_shared/tools/visual-schema'
import { addressedToBot } from '@/channel/_shared/admission'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import {
  extractChatScopeAndId,
  isChatChannelId,
  isGroupListened,
  resolveEffectivePersona,
  resolveGroupPolicy,
} from '@/channel/chat'
import { readChatArchive } from '@/channel/chat/archive'
import { notifyTicketReady } from '@/channel/chat/result-card'
import { getGitProvider, isGitChannelId } from '@/channel/git'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { resolveChatTriggerAuthority, triggerStrength } from '@/service/admission'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { chatEnvironment, internalRoleOf } from '@/service/chat-environment'
import { courier } from '@/service/courier'
import { deliverable } from '@/service/deliverable'
import { git } from '@/service/git'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { triggerRouting } from '@/service/trigger-routing'

type ReadChannelView = 'messages' | 'meta' | 'message' | 'parent' | 'root' | 'around'

function isMessagingChannelId(value: string): value is MessagingChannelId {
  return isChatChannelId(value) || isBotChannelId(value)
}

function getMessagingChannel(channelId: string) {
  if (isBotChannelId(channelId))
    return bot.getChannel(channelId)
  if (isChatChannelId(channelId))
    return chat.getChannel(channelId)
  return undefined
}

function extractScopeAndId(channelId: MessagingChannelId, refId: string) {
  return isBotChannelId(channelId)
    ? extractBotScopeAndId(channelId, refId)
    : extractChatScopeAndId(channelId, refId)
}

async function triggerRound(trigger: { id: string, channelId: string }): Promise<ChatRoundContext | undefined> {
  const row = await db.sourceState.find(trigger.channelId, `trigger_meta:${trigger.id}`)
  if (!row)
    return
  try {
    const parsed: unknown = JSON.parse(row.value)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'round' in parsed)
      return (parsed as { round?: ChatRoundContext }).round
  }
  catch {}
  return undefined
}

async function readGroupTarget(
  refs: ShortIds,
  target: ChatEnvironmentTarget,
  offset: number,
  limit: number,
  exec: { agent?: { session?: object }, signal?: AbortSignal },
  detailed: boolean,
): Promise<string> {
  if (!isMessagingChannelId(target.channelId))
    throw new Error('目标渠道不可用')
  const messagingChannel = getMessagingChannel(target.channelId)
  if (!messagingChannel)
    throw new Error(`聊天渠道 ${target.channelId} 不可用`)
  if (isBotChannelId(target.channelId)) {
    const address = bot.parseChatId(target.targetId)
    if (address?.scope === 'group') {
      const threadId = `${target.channelId}:group:${target.targetId}`
      const thread = await db.thread.findById(threadId)
      if (thread) {
        await markThread(exec, thread.id)
        const result = await messagingChannel.readThread(thread.id, offset, limit, exec.signal)
        const rendered = channelMessages(refs, result, thread)
        if (detailed)
          return JSON.stringify(rendered)
        return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger)
      }
      const live = bot.readGroupHistory(address.roomId, address.botId)
      if (!live) {
        return detailed
          ? JSON.stringify({ thread: null, items: [], next_offset: null, next_resource: null, unavailable: 'history_unavailable' })
          : 'items=0\nunavailable=history_unavailable'
      }
      await markThread(exec, threadId)
      const page = live.items.slice(offset, offset + limit)
      const nextOffset = offset + page.length < live.items.length ? offset + page.length : null
      const threadView = {
        id: refs.short('th', threadId),
        channelId: target.channelId,
        kind: 'chat',
        title: live.title,
        url: `thread/${threadId}`,
      }
      const items = page.map(item => ({ ...item, id: refs.short('m', item.id) }))
      if (detailed)
        return JSON.stringify({ thread: threadView, items, next_offset: nextOffset, next_resource: null })
      return renderChatTimeline(threadView, items, nextOffset, null)
    }
  }
  const threads = (await db.thread.listByChannel(target.channelId))
    .filter(thread => thread.kind === 'chat' && extractScopeAndId(target.channelId, thread.refId).scope === 'group'
      && extractScopeAndId(target.channelId, thread.refId).chatId === target.targetId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  const thread = threads[0]
  if (thread) {
    await markThread(exec, thread.id)
    const result = await messagingChannel.readThread(thread.id, offset, limit, exec.signal)
    const rendered = channelMessages(refs, result, thread)
    if (detailed)
      return JSON.stringify(rendered)
    return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger)
  }
  const archived = await readChatArchive(target.channelId, target.targetId)
  const items = archived.map(item => ({
    id: item.messageId,
    kind: 'message' as const,
    actor: item.senderName || item.senderId,
    body: item.text,
    url: item.url ?? `thread/${target.channelId}:group:${target.targetId}`,
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
  }))
  const page = items.slice(offset, offset + limit)
  const nextOffset = offset + page.length < items.length ? offset + page.length : null
  if (detailed)
    return JSON.stringify({ thread: null, items: page, next_offset: nextOffset, next_resource: null })
  return renderDiscussion(shortenChannelItems(refs, page, target.channelId), nextOffset, null)
}

function matchDiscussionPattern(item: { body?: string, actor?: string }, pattern: string): boolean {
  const trimmed = pattern.trim()
  if (!trimmed)
    return true
  const haystack = `${item.actor ?? ''}\n${item.body ?? ''}`
  try {
    return new RegExp(trimmed, 'i').test(haystack)
  }
  catch {
    return haystack.toLowerCase().includes(trimmed.toLowerCase())
  }
}

async function readGitDiscussion(
  adapter: ReturnType<typeof git.getChannel>,
  normalized: Awaited<ReturnType<ReturnType<typeof git.getChannel>['normalize']>>,
  options: { offset: number, limit: number, latest?: boolean, pattern?: string },
  signal?: AbortSignal,
) {
  if (!options.latest && !options.pattern?.trim())
    return adapter.read(normalized, options.offset, options.limit, signal)
  const collected: Awaited<ReturnType<typeof adapter.read>>['items'] = []
  let cursor: number | null = 0
  const maxItems = 500
  while (cursor !== null && collected.length < maxItems) {
    const page = await adapter.read(normalized, cursor, Math.min(100, maxItems - collected.length), signal)
    collected.push(...page.items)
    cursor = page.next_offset
  }
  const filtered = options.pattern?.trim()
    ? collected.filter(item => matchDiscussionPattern(item, options.pattern!))
    : collected
  if (options.latest) {
    const end = Math.max(0, filtered.length - options.offset)
    const start = Math.max(0, end - options.limit)
    const items = filtered.slice(start, end)
    return {
      items,
      next_offset: start > 0 ? options.offset + items.length : null,
      next_resource: null,
    }
  }
  const items = filtered.slice(options.offset, options.offset + options.limit)
  return {
    items,
    next_offset: options.offset + items.length < filtered.length ? options.offset + items.length : null,
    next_resource: null,
  }
}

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

export async function readChatContext(thread: ThreadRow, identity: { role: string, projectId?: string, mainAgentId?: string }) {
  const channel = thread.channelId
  if (thread.kind !== 'chat' || !isMessagingChannelId(channel))
    return
  const isBot = isBotChannelId(channel)
  const { scope, chatId } = extractScopeAndId(channel, thread.refId)
  const config = isBot
    ? await bot.loadConfig(channel)
    : await chat.loadConfig(channel)
  const ownerAgentId = identity.mainAgentId ?? thread.mainAgentId
  const ownerAgent = ownerAgentId ? await db.mainAgent.findById(ownerAgentId) : undefined
  const groupOverride = scope === 'group' ? config.groups.find(g => g.chatId === chatId) : undefined
  const effectivePersona = resolveEffectivePersona({
    mainAgentPersona: ownerAgent?.persona,
    channelPersona: config.chatPersona,
    channelPersonaMode: config.chatPersonaMode,
    groupPersona: groupOverride?.chatPersona,
    groupPersonaMode: groupOverride?.chatPersonaMode,
  })
  const context = { channel, scope, chatId, ...(effectivePersona && { persona: effectivePersona }) }
  if (!isBot || scope !== 'group')
    return context
  const facts = isGroupListened(config, chatId) && thread.id === `${channel}:group:${chatId}`
    ? await bot.roomContext(chatId, resolveGroupPolicy(config, chatId).defaultProjectId)
    : undefined
  if (!facts)
    return { ...context, room: null }
  const projects = facts.projects.filter(project => identity.role === 'orchestrator' || identity.role === 'reception' || project.id === identity.projectId)
  return { ...context, room: { ...facts, projects, defaultProjectId: projects.find(p => p.id === facts.defaultProjectId)?.id } }
}

export const read_channel = defineTool({
  name: 'read_channel',
  description: '统一读取渠道话题、触发上下文、工单关联来源或外部 GitHub/GitLab 资源。默认返回精简文本；需要未摘要或未截断的完整信息时用 response_format=detailed。Worker 可只读本任务来源、所有群聊、工单与仓库 Issue/PR，不能读取非本任务私聊。',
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
    schema: { type: 'string', description: '渠道内容分片与续页游标。' },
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
    const handle = args.resource.trim()
    const handleRole = internalRoleOf(handle)
    if (handleRole)
      throw internalRoleTargetError(handleRole, identity.role)
    if (handle.startsWith('tgt_')) {
      const resolved = await chatEnvironment.readTarget(identity, handle)
      if (resolved.status === 'gone') {
        if (exec.agent)
          await chatEnvironment.targetGone(exec.agent, identity)
        throw new Error('target_gone: 目标已删除或已移出群')
      }
      if (resolved.status === 'denied')
        throw new Error('scope_denied: 当前角色无权访问该目标')
      if (resolved.status !== 'ok')
        throw new Error('target_gone: 目标已删除或已移出群')
      if (view && view !== 'messages' && view !== 'meta')
        throw new Error('读取 target 仅支持 view=messages 或 meta')
      if (view === 'meta' || chatReadOptions?.pattern !== undefined)
        return detailed ? JSON.stringify({ target: resolved.target }) : renderTargetMeta(resolved.target)
      if (resolved.target.targetType === 'group')
        return readGroupTarget(refs, resolved.target, offset, limit, exec, detailed)
      return detailed
        ? JSON.stringify({ target: resolved.target, thread: null, items: [], next_offset: null, next_resource: null, unavailable: 'history_unavailable' })
        : 'items=0\nunavailable=history_unavailable'
    }
    const links = identity.role === 'worker' && identity.ticketId
      ? await db.ticketThread.listSubscriptionsByTicket(identity.ticketId)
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
        const contexts = await filterContextThreadsForRole(identity.role, await db.triggerThread.listContextThreads(trigger.id), allowedThreads)
        const round = await triggerRound(trigger)
        const items = [channelTrigger(refs, trigger, thread, { round, contexts })].slice(offset, offset + limit)
        const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : undefined
        const strength = await triggerStrength(trigger)
        const authority = await resolveChatTriggerAuthority(trigger, thread)
        const facts = {
          strength,
          ...(authority
            ? {
                senderRole: authority.role,
                permission: authority.permission,
                canReadRepo: authority.canReadRepo,
                canPropose: authority.canPropose,
                canDispatch: authority.canDispatch,
                scope: authority.scope,
              }
            : {}),
        }
        if (detailed)
          return JSON.stringify({ items: items.map(item => ({ ...item, ...facts })), thread: channelThread(refs, thread), chatContext, next_offset: null, next_resource: null })
        if (!items.length)
          return 'items=0'
        return renderTriggerMeta({ ...items[0]!, ...facts } as ChannelTriggerView, channelThread(refs, thread), chatContext)
      }

      if (thread.kind === 'chat' && isMessagingChannelId(thread.channelId)) {
        const messagingChannel = getMessagingChannel(thread.channelId)
        if (!messagingChannel)
          throw new Error(`聊天渠道 ${thread.channelId} 不可用`)
        const mode: ChatReadMode = targetView === 'messages' ? 'thread' : targetView
        const result = await messagingChannel.readTrigger(trigger.id, mode, offset, limit, exec.signal, chatReadOptions)
        const round = await triggerRound(trigger)
        const rendered = channelMessages(refs, result, thread, trigger, { round })
        if (detailed)
          return JSON.stringify(rendered)
        return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger)
      }

      if (isGitChannelId(thread.channelId) && thread.url) {
        if (targetView !== 'messages')
          throw new Error(`view=${targetView} 仅适用于聊天渠道触发`)
        const adapter = git.getChannel(thread.channelId)
        const normalized = await adapter.normalize(thread.url)
        const result = await readGitDiscussion(adapter, normalized, {
          offset,
          limit,
          latest: args.latest,
          pattern: args.pattern,
        }, exec.signal)
        const round = await triggerRound(trigger)
        const triggerOut = channelTrigger(refs, trigger, thread, { round })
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

      if (thread.kind === 'chat' && isMessagingChannelId(thread.channelId)) {
        const messagingChannel = getMessagingChannel(thread.channelId)
        if (!messagingChannel)
          throw new Error(`聊天渠道 ${thread.channelId} 不可用`)
        const result = await messagingChannel.readThread(thread.id, offset, limit, exec.signal, chatReadOptions)
        const rendered = channelMessages(refs, result, thread)
        if (detailed)
          return JSON.stringify(rendered)
        return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger)
      }

      if (isGitChannelId(thread.channelId) && thread.url) {
        const adapter = git.getChannel(thread.channelId)
        const normalized = await adapter.normalize(thread.url)
        const result = await readGitDiscussion(adapter, normalized, {
          offset,
          limit,
          latest: args.latest,
          pattern: args.pattern,
        }, exec.signal)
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

      const [subscriptionLinks, contextLinks, ticketRepos] = await Promise.all([
        db.ticketThread.listSubscriptionsByTicket(ticket.id),
        db.ticketThread.listContextByTicket(ticket.id),
        db.ticketRepository.listWithRepositoryByTicket(ticket.id),
      ])
      const [accessibleLinks, accessibleContexts] = await Promise.all([
        filterTicketThreadsForRole(
          identity.role,
          identity.ticketId,
          ticket.id,
          subscriptionLinks,
          allowedThreads,
        ),
        filterContextThreadsForRole(
          identity.role,
          contextLinks,
          allowedThreads,
        ),
      ])
      for (const link of accessibleLinks)
        await markThread(exec, link.threadId)
      for (const link of accessibleContexts)
        await markThread(exec, link.threadId)

      const items = [
        { ...ticket, repositories: ticketRepos },
        ...accessibleLinks.map(link => ({ relation: 'source', resource: `thread/${refs.short('th', link.threadId)}` })),
        ...accessibleContexts.map(link => ({ relation: 'context', resource: `thread/${refs.short('th', link.threadId)}` })),
      ]
      const page = items.slice(offset, offset + limit)
      const followups = await triggerRouting.ticketFollowups(ticket.id)
      const nextOffset = offset + page.length < items.length ? offset + page.length : null
      if (detailed) {
        return shortJson(refs, {
          items: page,
          followups,
          next_offset: nextOffset,
          next_resource: null,
        })
      }
      const shortened = shortenValue(refs, {
        items: page,
        followups: followups.map(row => ({ ...row, id: refs.short('i', row.id) })),
        next_offset: nextOffset,
        next_resource: null,
      }) as { items: unknown[], followups?: Parameters<typeof renderTicketDetail>[3] }
      const asks = (await db.inbox.listByTicket(ticket.id)).filter(isOpenAsk)
      const pendingAsks = asks.map(row => ({ id: refs.short('i', row.id), message: refs.text(row.message) }))
      return renderTicketDetail(shortened.items, pendingAsks, nextOffset, shortened.followups)
    }

    const resolvedGit = await git.resolveForResource(resource)
    if (!resolvedGit)
      throw new Error('不支持的渠道资源（支持 thread/<id>、trigger/<id>、ticket/<id> 以及 GitHub/GitLab 地址）')

    if (view !== undefined && view !== 'messages')
      throw new Error('读取外部 GitHub/GitLab 地址时 view 仅支持 messages 或省略')
    assertNoChatOnlyOptions(args, 'GitHub/GitLab 资源')

    const target = await resolvedGit.channel.normalize(resource)
    try {
      const matched = await db.thread.findByRef(
        resolvedGit.provider.id,
        resolvedGit.provider.threadRefId(resolvedGit.resource),
      )
      if (matched)
        await markThread(exec, matched.id)
    }
    catch {}
    const result = await resolvedGit.channel.read(target, offset, limit, exec.signal)
    if (detailed)
      return JSON.stringify(result)
    return renderDiscussion(shortenChannelItems(refs, result.items), result.next_offset, result.next_resource)
  },
})

type ReplyPurpose = 'ack' | 'answer' | 'result' | 'notice'

interface ReplyArgs {
  purpose: ReplyPurpose
  triggerId?: string
  target?: string
  chat?: boolean
  idempotencyKey?: string
  text?: string
  mentionUserIds?: string[]
  cardMode?: 'auto' | 'text' | 'card'
  visual?: VisualBlockInput
}

function internalRoleTargetError(role: InternalRole, callerRole: string): Error {
  const guidance = role === 'orchestrator'
    ? callerRole === 'reception'
      ? '前台转交主编排请调用 delegate_to_orchestrator（写入同主代理主编排的内部收件箱）'
      : callerRole === 'manager'
        ? '项目编排向主编排请示或上送请调用 ask / escalate（写入内部收件箱）'
        : '主编排是内部后台角色，内部协作使用 inbox / ask，向人提问用 ask_user'
    : `内部角色 ${role} 不是聊天成员`
  return new Error(`仅支持把 target 用于外部聊天目标：内部角色 ${role} 不是聊天渠道 target，不能读取或通过 send_channel / notice 发送；${guidance}。主编排不是 Chief/admin/main 或任何聊天机器人。`)
}

function replyResponse(refs: ShortIds, row: InboxRow, purpose: ReplyPurpose, delivery?: 'queued' | 'panel'): string {
  const failed = row.deliveryState === 'failed' && row.nextRetryAt === null
  const status = row.status === 'cancelled' ? 'cancelled' : row.status === 'done' ? 'done' : failed ? 'stalled' : row.kind === 'ask' ? 'asked' : 'queued'
  return line(
    `${status} ${refs.short('i', row.id)}`,
    `purpose=${row.replyPurpose ?? purpose}`,
    `role=${row.origin}`,
    failed && row.deliveryError ? `error=${row.deliveryError}` : undefined,
    delivery ? `delivery=${delivery}` : undefined,
  )
}

async function assertResultReady(triggerId: string, threadId: string, identity: { role: string, projectId?: string }) {
  const linked = await db.inbox.listTriggerTicketIds(triggerId)
  let tickets = (await Promise.all(linked.map(id => db.ticket.findById(id))))
    .filter((ticket): ticket is NonNullable<typeof ticket> => Boolean(ticket))
  if (!tickets.length) {
    const links = await db.ticketThread.listByThread(threadId)
    tickets = (await Promise.all(links.map(link => db.ticket.findById(link.ticketId))))
      .filter((ticket): ticket is NonNullable<typeof ticket> => Boolean(ticket))
  }
  if (identity.role === 'manager' && identity.projectId)
    tickets = tickets.filter(ticket => ticket.projectId === identity.projectId)
  if (!tickets.length)
    throw new Error('result 需要关联工单支撑：当前触发没有属于本项目的工单，不能交付最终结果')
  for (const ticket of tickets) {
    if (ticket.status === 'cancelled')
      continue
    const ticketRepos = await db.ticketRepository.listByTicket(ticket.id)
    if (['ready', 'done'].includes(ticket.status) || ticketRepos.some(repo => repo.prState === 'merged'))
      return ticket
    const latest = (await db.worker.listByTicket(ticket.id))
      .toSorted((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
      .at(-1)
    if (latest && (latest.reportState === 'ready' || latest.reportState === 'dropped'))
      return ticket
  }
  const summary = tickets.map(ticket => `${ticket.id}(${ticket.status})`).join('、')
  throw new Error(`result 只能在工单就绪或结束后发送：当前工单未就绪（${summary}）`)
}

function isDirectBotDelegation(thread: Pick<ThreadRow, 'channelId' | 'kind' | 'refId'>): boolean {
  return thread.kind === 'chat' && isBotChannelId(thread.channelId) && bot.isDirectBotDelegation(thread)
}

async function triggerMentionedOthers(trigger: { human: number, kind: string, text: string }, thread: ThreadRow): Promise<boolean> {
  if (!trigger.human || trigger.kind !== 'comment' || !trigger.text || !isGitChannelId(thread.channelId))
    return false
  const provider = getGitProvider(thread.channelId)
  if (!provider)
    return false
  const bots = (await db.channelAccount.findByChannel(thread.channelId)).filter(account => account.role === 'bot')
  return provider.mentionedOthers(trigger.text, bots)
}

async function noticeReply(args: ReplyArgs, identity: ChatEnvironmentIdentity, exec: { agent?: Agent }, refs: ShortIds): Promise<string> {
  const targetHandle = args.target?.trim()
  if (!targetHandle)
    throw new Error('notice 必须提供环境注入的 target 句柄')
  if (!args.text?.trim())
    throw new Error('notice 必须提供 text')
  const handleRole = internalRoleOf(targetHandle)
  if (handleRole)
    throw internalRoleTargetError(handleRole, identity.role)
  if (!targetHandle.startsWith('tgt_'))
    throw new Error('target 仅支持环境注入的稳定聊天 target 句柄（tgt_group_… / tgt_bot_…），不接受显示名、角色名或 Chief/admin/main 等名称；主编排等内部角色不是聊天目标，转交主编排请用 delegate_to_orchestrator 或内部 ask / escalate。')
  const resolved = await chatEnvironment.readTarget(identity, targetHandle)
  if (resolved.status === 'gone') {
    if (exec.agent)
      await chatEnvironment.targetGone(exec.agent, identity)
    throw new Error('target_gone: 目标已删除或已移出群')
  }
  if (resolved.status === 'denied')
    throw new Error('scope_denied: 当前角色无权向该目标发送')
  if (resolved.status !== 'ok')
    throw new Error('target_gone: 目标已删除或已移出群')
  const target = resolved.target
  if (!isMessagingChannelId(target.channelId))
    throw new Error('notice 只能发往聊天渠道目标')
  if (target.targetType === 'bot' && args.chat !== true)
    throw new Error('发送给聊天机器人 target 的 notice 仅支持 chat=true，且仅限用户明确要求与该机器人成员聊天；内部反馈、通知、请示不得发给 Chief 等聊天机器人。前台转交主编排请调用 delegate_to_orchestrator，项目编排用 ask / escalate 走内部收件箱。')
  if (looksLikeUncardedQuestion(args.text))
    throw new Error('检测到正文包含需要用户回答或确认的问题：聊天渠道提问必须使用 ask_user 交互卡片（options/allowCustom），send_channel 只发结论或通知，不能夹带问题。')
  const idempotency = args.idempotencyKey?.trim()
  const dedupeKey = replyKey(JSON.stringify([
    target.channelId,
    target.targetType,
    target.targetId,
    idempotency ?? null,
    idempotency ? null : args.text,
  ]), 'notice')
  const row = await db.inbox.enqueueNotice({
    id: dedupeKey,
    type: 'user',
    origin: identity.role as InboxRow['origin'],
    kind: 'notice',
    replyPurpose: 'notice',
    dedupeKey,
    channelId: target.channelId,
    targetType: target.targetType,
    targetId: target.targetId,
    mainAgentId: identity.mainAgentId ?? null,
    projectId: identity.projectId ?? null,
    workerId: null,
    triggerId: null,
    threadId: null,
    ticketId: null,
    message: args.text,
  })
  if (args.visual && typeof args.visual === 'object') {
    await deliverable.saveVisualPackage(row.id, args.visual, {
      title: args.text?.slice(0, 60),
      summary: args.text,
    }).catch(() => undefined)
  }
  if (row.status === 'pending')
    void getMessagingChannel(target.channelId)?.publish(row.id).catch(() => undefined)
  return replyResponse(refs, row, 'notice')
}

export const send_channel = defineTool({
  name: 'send_channel',
  description: '统一对外发送入口：ack 确认收到，answer 回答已有问题或回复 Bot 委托，result 交付最终结果或回复 Bot 委托，notice 用环境 target 句柄单向通知外部聊天目标（群，或用户明确要求聊天时的聊天机器人成员）。ack/answer/result 用 triggerId，notice 不建立 ask。仅用于对外聊天；内部角色（orchestrator/reception/manager/worker）不是聊天 target：前台向主编排反馈、旁听提案、通知与请示用 delegate_to_orchestrator，项目编排用 ask/escalate，主编排用内部 inbox/ask_user，不得用 notice 发给 Chief 等聊天机器人。前台接待对聊天渠道直接发声；主编排与项目编排在 Git 渠道直接发言，聊天渠道自动中继前台接待统一转述。queued 不等于已送达。',
  parameters: {
    purpose: {
      type: 'string',
      enum: ['ack', 'answer', 'result', 'notice'],
      required: true,
      description: 'ack 确认收到一条触发，不占 result 位；answer 回答已有问题（含回复 DS Bot Bot 委托）；result 交付已就绪或已结束工单的最终结果（Bot 直接委托可直接最终回复）；notice 用 target 单向通知外部聊天目标，不建立 ask；发往聊天机器人成员 target 仅限用户明确要求聊天并传 chat: true，不得转交内部事项。',
    },
    triggerId: {
      type: 'string',
      description: '目标触发的 tr:… 或完整 ID；ack、answer、result 必填。',
    },
    target: {
      type: 'string',
      description: 'notice 必填：环境注入的稳定外部聊天 target 句柄（群或聊天机器人成员）；不接受显示名、角色名或 Chief/admin/main 等名称；主编排等内部角色不是聊天 target。',
    },
    chat: {
      type: 'boolean',
      description: '仅当用户明确要求与某位聊天机器人成员聊天时传 true；发往 bot target 的 notice 必填。主编排等内部角色不是聊天机器人，不得用本项或 notice 转交内部反馈、通知、请示。',
    },
    idempotencyKey: {
      type: 'string',
      description: 'notice 可选：与 target、purpose 一起参与去重的调用方键，重试沿用同一个键。',
    },
    text: {
      type: 'string',
      description: '正文，像人话；各 purpose 均必填。渠道上限由对应 skill 说明。',
    },
    mentionUserIds: {
      type: 'array',
      items: { type: 'string' },
      description: '可选，定向 @ 提醒的成员 ID 列表（如飞书 open_id），仅在支持 @ 的聊天渠道生效。',
    },
    cardMode: {
      type: 'string',
      enum: ['auto', 'text', 'card'],
      description: '可选，飞书卡片呈现模式：auto（默认，长文本/代码块/表格自动卡片）、text（强制纯文本/富文本）、card（强制卡片）。',
    },
    visual: visualBlockParameterSpec,
  },
  output: {
    schema: { type: 'string', description: '单行回执：状态、消息短 id、purpose 与 role；投递失败时附 error。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'reception' && identity.role !== 'orchestrator' && identity.role !== 'manager')
      throw new Error('仅前台接待、主编排或项目编排可调用')

    const refs = await references.load(identity)
    const purpose = args.purpose
    if (purpose === 'notice')
      return noticeReply(args as ReplyArgs, identity, exec, refs)
    if (!args.triggerId?.trim())
      throw new Error(`${purpose} 必须提供 triggerId`)
    if (!args.text?.trim())
      throw new Error(`${purpose} 必须提供 text`)
    const trigger = await db.trigger.findById(refs.resolve('tr', args.triggerId.trim()))
    if (!trigger)
      throw new Error('触发不存在')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread || thread.kind === 'ci' || (thread.kind !== 'chat' && !thread.url))
      throw new Error('该触发没有可回复地址')

    requireObserved(exec, thread.id, 'reply')
    if (thread.kind === 'chat' && isMessagingChannelId(thread.channelId) && looksLikeUncardedQuestion(args.text))
      throw new Error('检测到正文包含需要用户回答或确认的问题：聊天渠道提问必须使用 ask_user 交互卡片（options/allowCustom），send_channel 只发结论或通知，不能夹带问题。请把结论与问题拆开，问题改用 ask_user（项目编排经 escalate/ask 上送）。')

    if (identity.role === 'manager' && thread.projectId !== identity.projectId) {
      const tickets = await Promise.all((await db.ticketThread.listByThread(thread.id))
        .filter(link => link.relation !== 'context')
        .map(link => db.ticket.findById(link.ticketId)))
      const routed = identity.projectId ? await db.inbox.isRoutedToManager(identity.projectId, trigger.id) : false
      if (!routed && !tickets.some(ticket => ticket?.projectId === identity.projectId))
        throw new Error('触发不属于当前项目')
    }

    const resultTicket = purpose === 'result' && !isDirectBotDelegation(thread)
      ? await assertResultReady(trigger.id, thread.id, identity)
      : undefined
    const subscribed = await isThreadSubscribedForTrigger(thread.id, trigger.at)
    if (!addressedToBot({ mentioned: Boolean(trigger.mentioned), subscribed, mentionedOthers: await triggerMentionedOthers(trigger, thread) })) {
      if (thread.kind === 'chat')
        throw new Error('这条群聊消息没有 @ bot，也没有对应建单订阅，不能直接对外发言：若需人工确认建单请调用 ask_user（附 triggerId 与 approval），无需跟进则保持静默并结束邮件')
      throw new Error('这条消息没有 @ bot，也不是已订阅话题上的跟进：只做分诊记录，不对外发言')
    }

    if (resultTicket && thread.kind === 'chat' && isChatChannelId(thread.channelId) && !isDirectBotDelegation(thread)) {
      await deliverable.ensureForTicket(resultTicket.id).catch(() => undefined)
      const sent = await notifyTicketReady(resultTicket.id, { forceNew: true, triggerId: trigger.id })
      if (identity.role === 'manager' && identity.projectId)
        await triggerRouting.claimForReply(identity.projectId, trigger.id)
      if (sent) {
        return line(
          `sent_result_card ${resultTicket.id}`,
          refs.short('i', sent.inboxId),
          'purpose=result',
          `role=${identity.role}`,
        )
      }
    }

    const mentionUserIds = Array.isArray(args.mentionUserIds)
      ? args.mentionUserIds.map(id => id.trim()).filter(Boolean)
      : []
    const cardMode = args.cardMode === 'auto' || args.cardMode === 'text' || args.cardMode === 'card'
      ? args.cardMode
      : undefined

    const targetMainAgentId = identity.mainAgentId ?? thread.mainAgentId ?? undefined
    if (
      thread.kind === 'chat'
      && (identity.role === 'orchestrator' || identity.role === 'manager')
      && !isDirectBotDelegation(thread)
      && await session.findReception(targetMainAgentId)
    ) {
      const { row, mainAgentId } = await relayChatReplyToReception({
        origin: identity.role,
        mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
        projectId: identity.projectId ?? thread.projectId,
        triggerId: trigger.id,
        threadId: thread.id,
        text: args.text,
        mentionUserIds,
        cardMode,
      })
      if (args.visual && typeof args.visual === 'object') {
        await deliverable.saveVisualPackage(row.id, args.visual as VisualBlockInput, {
          title: args.text?.slice(0, 60),
          summary: args.text,
        }).catch(() => undefined)
      }
      void inbox.deliver().catch(() => undefined)
      return line(`relayed_to_reception ${refs.short('i', row.id)}`, `purpose=${purpose}`, `target=reception`, `mainAgentId=${mainAgentId}`)
    }

    const row = await db.inbox.enqueueReply({
      id: replyKey(trigger.id, purpose),
      type: 'user',
      origin: identity.role,
      kind: 'notice',
      replyPurpose: purpose,
      dedupeKey: `${purpose}:${trigger.id}`,
      mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
      projectId: identity.projectId ?? thread.projectId,
      workerId: null,
      triggerId: trigger.id,
      threadId: thread.id,
      ticketId: null,
      message: args.text,
    })
    if (identity.role === 'manager' && identity.projectId)
      await triggerRouting.claimForReply(identity.projectId, trigger.id)

    if (row.status === 'pending' && thread.kind === 'chat' && isMessagingChannelId(thread.channelId)) {
      if (args.visual && typeof args.visual === 'object') {
        await deliverable.saveVisualPackage(row.id, args.visual as VisualBlockInput, {
          title: args.text?.slice(0, 60),
          summary: args.text,
        }).catch(() => undefined)
      }
      if (mentionUserIds.length > 0 || cardMode) {
        await courier.record(thread.channelId, 'reply_meta', row.id, {
          ...(mentionUserIds.length > 0 ? { mentionUserIds } : {}),
          ...(cardMode ? { cardMode } : {}),
        })
      }
      void getMessagingChannel(thread.channelId)?.publish(row.id).catch(() => undefined)
    }

    return replyResponse(refs, row, purpose)
  },
})

export const react_channel = defineTool({
  name: 'react_channel',
  description: '对聊天渠道的某条触发消息添加轻量表情回应（如 THUMBSUP、OK、DONE、SMILE、HEART），无需发文字刷屏。仅在支持表情回应的渠道（如飞书）生效。',
  parameters: {
    triggerId: {
      type: 'string',
      required: true,
      description: '要添加表情回应的触发 id。',
    },
    emojiType: {
      type: 'string',
      required: true,
      description: '飞书表情类型编码，如 THUMBSUP、OK、DONE、SMILE、HEART、MUSCLE、APPLAUSE。',
    },
  },
  output: {
    schema: { type: 'string', description: '添加结果 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'reception' && identity.role !== 'orchestrator' && identity.role !== 'manager')
      throw new Error('仅前台接待、主编排或项目编排可调用')

    const refs = await references.load(identity)
    const trigger = await db.trigger.findById(refs.resolve('tr', args.triggerId.trim()))
    if (!trigger)
      throw new Error('触发不存在')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread || thread.kind !== 'chat' || !isChatChannelId(thread.channelId))
      throw new Error('仅聊天渠道触发支持表情回应')

    const chatChannel = chat.getChannel(thread.channelId)
    if (!chatChannel?.reactMessage)
      return JSON.stringify({ status: 'unsupported' })

    const meta = await courier.state<{ messageId?: string }>(thread.channelId, 'trigger_meta', trigger.id)
    const messageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
    if (!messageId)
      throw new Error('找不到对应的原始消息 ID')

    const reactionId = await chatChannel.reactMessage(messageId, args.emojiType, exec.signal)
    return JSON.stringify({
      status: reactionId ? 'reacted' : 'ignored',
      ...(reactionId ? { reactionId } : {}),
    })
  },
})
