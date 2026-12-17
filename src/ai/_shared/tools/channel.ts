import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserQuestion } from '@/channel/_shared/question'
import type { ThreadRow } from '@/channel/_shared/types'
import type { ChatReadMode, ChatReadOptions } from '@/channel/chat'
import type { ChatRoundContext } from '@/channel/chat/types'
import type { InboxRow } from '@/database/inbox-roles'
import type { ChatEnvironmentIdentity } from '@/service/chat-environment.types'
import type { ChatChannelId } from '@/types/chat'
import type { ShortIds } from '@/utils/short-ids'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { channelContext, channelMessages, channelThread, channelTrigger } from '@/ai/_shared/tools/channel.output'
import {
  assertRoleCanReadThread,
  channelResource,
  filterTicketThreadsForRole,
  isThreadSubscribedForTrigger,
  markThread,
  replyKey,
  requireObserved,
} from '@/ai/_shared/tools/channel.utils'
import { currentRoom, requireMeshProject } from '@/ai/_shared/tools/mesh'
import { shortJson } from '@/ai/_shared/tools/rows'
import { addressedToBot } from '@/channel/_shared/admission'
import { questionParameters } from '@/channel/_shared/question'
import {
  extractChatScopeAndId,
  isChatChannelId,
  isGroupListened,
  normalizeAndValidateTicketApproval,
  registerTicketApproval,
  resolveGroupPolicy,
} from '@/channel/chat'
import { readChatArchive } from '@/channel/chat/archive'
import { enqueueQuestion } from '@/channel/chat/question'
import { readDsBotGroupHistory } from '@/channel/ds-bot/driver'
import { parseDsBotChatId } from '@/channel/ds-bot/inbound'
import { meshRoomContext } from '@/channel/ds-bot/room'
import { github } from '@/channel/github/channel'
import { gitlab } from '@/channel/gitlab/channel'
import { db } from '@/database'
import { resolveChatTriggerAuthority } from '@/service/admission'
import { chat } from '@/service/chat'
import { chatEnvironment } from '@/service/chat-environment'
import { references } from '@/service/references'
import { session } from '@/service/session'

type ReadChannelView = 'messages' | 'meta' | 'message' | 'parent' | 'root' | 'around'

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
  target: { channelId: ChatChannelId, targetId: string },
  offset: number,
  limit: number,
  exec: { agent?: { session?: object }, signal?: AbortSignal },
) {
  if (!isChatChannelId(target.channelId))
    throw new Error('目标渠道不可用')
  const chatChannel = chat.getChannel(target.channelId)
  if (!chatChannel)
    throw new Error(`聊天渠道 ${target.channelId} 不可用`)
  if (target.channelId === 'ds-bot') {
    const address = parseDsBotChatId(target.targetId)
    if (address?.scope === 'group') {
      const threadId = `ds-bot:group:${target.targetId}`
      const thread = await db.thread.findById(threadId)
      if (thread) {
        await markThread(exec, thread.id)
        const result = await chatChannel.readThread(thread.id, offset, limit, exec.signal)
        return JSON.stringify(channelMessages(refs, result, thread))
      }
      const live = readDsBotGroupHistory(address.roomId, address.botId)
      if (!live)
        return JSON.stringify({ thread: null, items: [], next_offset: null, next_resource: null, unavailable: 'history_unavailable' })
      await markThread(exec, threadId)
      const page = live.items.slice(offset, offset + limit)
      return JSON.stringify({
        thread: {
          id: refs.short('th', threadId),
          channelId: 'ds-bot',
          kind: 'chat',
          title: live.title,
          url: `thread/${threadId}`,
        },
        items: page.map(item => ({ ...item, id: refs.short('m', item.id) })),
        next_offset: offset + page.length < live.items.length ? offset + page.length : null,
        next_resource: null,
      })
    }
  }
  const threads = (await db.thread.listByChannel(target.channelId))
    .filter(thread => thread.kind === 'chat' && extractChatScopeAndId(target.channelId, thread.refId).scope === 'group'
      && extractChatScopeAndId(target.channelId, thread.refId).chatId === target.targetId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  const thread = threads[0]
  if (thread) {
    await markThread(exec, thread.id)
    const result = await chatChannel.readThread(thread.id, offset, limit, exec.signal)
    return JSON.stringify(channelMessages(refs, result, thread))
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
  return JSON.stringify({
    thread: null,
    items: page,
    next_offset: offset + page.length < items.length ? offset + page.length : null,
    next_resource: null,
  })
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
  description: '统一读取渠道话题、触发上下文、工单关联来源或外部 GitHub/GitLab 资源。Worker 可只读本任务来源、所有群聊、工单与仓库 Issue/PR，不能读取非本任务私聊。',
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
  },
  output: {
    schema: { type: 'string', description: '渠道内容分片或元信息 JSON，末尾附 next_offset / next_resource。' },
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

    const refs = await references.load(identity)
    const { triggerId, threadId, ticketId, resource } = await channelResource(refs, args.resource)
    const view = args.view as ReadChannelView | undefined
    const chatReadOptions = buildChatReadOptions(args)
    const handle = args.resource.trim()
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
        return JSON.stringify({ target: resolved.target })
      if (resolved.target.targetType === 'group')
        return readGroupTarget(refs, resolved.target, offset, limit, exec)
      return JSON.stringify({ target: resolved.target, thread: null, items: [], next_offset: null, next_resource: null, unavailable: 'history_unavailable' })
    }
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
        const round = await triggerRound(trigger)
        const items = [channelTrigger(refs, trigger, thread, { round })].slice(offset, offset + limit)
        const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : undefined
        return JSON.stringify({ items, chatContext, next_offset: null, next_resource: null })
      }

      if (thread.kind === 'chat' && isChatChannelId(thread.channelId)) {
        const chatChannel = chat.getChannel(thread.channelId)
        if (!chatChannel)
          throw new Error(`聊天渠道 ${thread.channelId} 不可用`)
        const mode: ChatReadMode = targetView === 'messages' ? 'thread' : targetView
        const result = await chatChannel.readTrigger(trigger.id, mode, offset, limit, exec.signal, chatReadOptions)
        const round = await triggerRound(trigger)
        return JSON.stringify(channelMessages(refs, result, thread, trigger, { round }))
      }

      if ((thread.channelId === 'github' || thread.channelId === 'gitlab') && thread.url) {
        if (targetView !== 'messages')
          throw new Error(`view=${targetView} 仅适用于聊天渠道触发`)
        assertNoChatOnlyOptions(args, 'GitHub/GitLab 触发')
        const adapter = thread.channelId === 'gitlab' ? gitlab : github
        const normalized = await adapter.normalize(thread.url)
        const result = await adapter.read(normalized, offset, limit, exec.signal)
        const round = await triggerRound(trigger)
        return JSON.stringify({ trigger: channelTrigger(refs, trigger, thread, { round }), thread: channelThread(refs, thread), ...result })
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
        if (thread.kind === 'ci' && targetView === 'messages')
          return JSON.stringify({ thread: metadata, items, next_offset: null, next_resource: null })
        const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : undefined
        return JSON.stringify({ items, chatContext, next_offset: null, next_resource: nextResource })
      }

      if (thread.kind === 'chat' && isChatChannelId(thread.channelId)) {
        const chatChannel = chat.getChannel(thread.channelId)
        if (!chatChannel)
          throw new Error(`聊天渠道 ${thread.channelId} 不可用`)
        const result = await chatChannel.readThread(thread.id, offset, limit, exec.signal, chatReadOptions)
        return JSON.stringify(channelMessages(refs, result, thread))
      }

      if ((thread.channelId === 'github' || thread.channelId === 'gitlab') && thread.url) {
        assertNoChatOnlyOptions(args, 'GitHub/GitLab 话题')
        const adapter = thread.channelId === 'gitlab' ? gitlab : github
        const normalized = await adapter.normalize(thread.url)
        const result = await adapter.read(normalized, offset, limit, exec.signal)
        return JSON.stringify({ thread: channelThread(refs, thread), ...result })
      }

      const metadata = channelThread(refs, thread)
      const items = [metadata].slice(offset, offset + limit)
      return JSON.stringify({ thread: metadata, items, next_offset: null, next_resource: null })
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
      return shortJson(refs, {
        items: page,
        next_offset: offset + page.length < items.length ? offset + page.length : null,
        next_resource: null,
      })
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
    return JSON.stringify(await adapter.read(target, offset, limit, exec.signal))
  },
})

type ReplyPurpose = 'ack' | 'answer' | 'result' | 'attention' | 'notice'

interface ReplyArgs {
  purpose: ReplyPurpose
  triggerId?: string
  target?: string
  idempotencyKey?: string
  text?: string
  question?: string
  options?: UserQuestion['options']
  detail?: string
  multiSelect?: boolean
  allowCustom?: boolean
  approval?: {
    title: string
    projectId?: string
    summary?: string
  }
}

function replyResponse(refs: ShortIds, row: InboxRow, purpose: ReplyPurpose, delivery?: 'queued' | 'panel'): string {
  const status = row.status === 'done' ? 'done' : row.status === 'stalled' ? 'stalled' : row.kind === 'ask' ? 'asked' : 'queued'
  return shortJson(refs, {
    id: row.id,
    purpose: row.replyPurpose ?? purpose,
    role: row.origin,
    status,
    ...(row.status === 'stalled' && row.deliveryError ? { error: row.deliveryError } : {}),
    ...(delivery ? { delivery } : {}),
  }, 'i')
}

async function assertResultReady(triggerId: string, threadId: string, identity: { role: string, projectId?: string }): Promise<void> {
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
    if (['review', 'done', 'completed'].includes(ticket.status) || ticket.prState === 'merged')
      return
    const latest = (await db.worker.listByTicket(ticket.id))
      .toSorted((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
      .at(-1)
    if (latest && (latest.reportState === 'ready' || latest.reportState === 'dropped'))
      return
  }
  const summary = tickets.map(ticket => `${ticket.id}(${ticket.status})`).join('、')
  throw new Error(`result 只能在工单就绪或结束后发送：当前工单未就绪（${summary}）`)
}

async function attentionReply(args: ReplyArgs, identity: { role: string }, refs: ShortIds): Promise<string> {
  if (identity.role !== 'orchestrator')
    throw new Error('仅主编排可调用 attention 向人提问')
  const question = args.question?.trim()
  if (!question)
    throw new Error('attention 必须提供 question')
  const triggerId = args.triggerId?.trim() ? refs.resolve('tr', args.triggerId.trim()) : undefined
  const approvalProject = args.approval?.projectId?.trim()
  const request = approvalProject ? { ...args.approval!, projectId: refs.resolve('p', approvalProject) } : args.approval
  const trigger = triggerId ? await db.trigger.findById(triggerId) : null
  if (triggerId && !trigger)
    throw new Error('触发不存在')
  const thread = trigger ? await db.thread.findById(trigger.threadId) : null
  if (trigger && (!thread || thread.kind === 'ci' || (thread.kind !== 'chat' && !thread.url)))
    throw new Error('该触发没有可回复地址')

  if (request && trigger && thread?.kind === 'chat' && isChatChannelId(thread.channelId) && Boolean(trigger.mentioned)) {
    const authority = await resolveChatTriggerAuthority(trigger, thread)
    if (authority && !authority.canDispatch)
      throw new Error(`触发 ${refs.short('tr', trigger.id)} 的发送者不是管理员，不得发起建单审批卡片：请直接用 send_channel 的 answer 或 ack 自然婉拒，提示由管理员亲自 @ 发起任务。`)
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
  const row = await enqueueQuestion({
    triggerId: trigger?.id ?? null,
    threadId: thread?.id ?? null,
    projectId,
  }, approval
    ? { question: args.question! }
    : {
        question: args.question!,
        ...(args.options !== undefined ? { options: args.options } : {}),
        ...(args.detail !== undefined ? { detail: args.detail } : {}),
        ...(args.multiSelect !== undefined ? { multiSelect: args.multiSelect } : {}),
        ...(args.allowCustom !== undefined ? { allowCustom: args.allowCustom } : {}),
      })

  if (approval && trigger && thread?.kind === 'chat' && isChatChannelId(thread.channelId)) {
    await registerTicketApproval({
      askId: row.id,
      channelId: thread.channelId,
      threadId: thread.id,
      triggerId: trigger.id,
      question: args.question!,
      payload: approval,
    })
    void chat.getChannel(thread.channelId)?.publish(row.id).catch(() => undefined)
  }

  return replyResponse(refs, row, 'attention', row.triggerId ? 'queued' : 'panel')
}

async function noticeReply(args: ReplyArgs, identity: ChatEnvironmentIdentity, exec: { agent?: Agent }, refs: ShortIds): Promise<string> {
  const targetHandle = args.target?.trim()
  if (!targetHandle)
    throw new Error('notice 必须提供环境注入的 target 句柄')
  if (!args.text?.trim())
    throw new Error('notice 必须提供 text')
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
  if (!isChatChannelId(target.channelId))
    throw new Error('notice 只能发往聊天渠道目标')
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
    projectId: identity.projectId ?? null,
    supervisorId: identity.supervisorId ?? null,
    workerId: null,
    triggerId: null,
    threadId: null,
    ticketId: null,
    message: args.text,
  })
  if (row.status === 'pending')
    void chat.getChannel(target.channelId)?.publish(row.id).catch(() => undefined)
  return replyResponse(refs, row, 'notice')
}

export const send_channel = defineTool({
  name: 'send_channel',
  description: '统一对外发送入口：按 purpose 区分确认（ack）、回答已有问题（answer）、最终结果（result）、向人提问（attention）和单向通知（notice）。ack/answer/result 使用已有 triggerId；attention 仅主编排可用，triggerId 可省略为面板提问；notice 使用环境注入的 target 句柄单向送达，不建立 ask、不等待回答。主编排与项目编排可用，权限按分支与目标可见性校验。queued 不等于已送达，重复调用返回已有消息 id、角色和状态。',
  parameters: {
    purpose: {
      type: 'string',
      enum: ['ack', 'answer', 'result', 'attention', 'notice'],
      required: true,
      description: 'ack 确认收到（同一触发最多一条，不占 result 位）；answer 回答已有的人类问题（必须对应原问题或原触发，不能创建 ask）；result 最终结果（工单就绪或结束、或最新报告 ready/dropped 才能发送）；attention 向人发起问题或请求决定（仅主编排，用 question/options/approval，triggerId 可省略为面板提问）；notice 单向通知（用 target 句柄，不要求 triggerId，不等待回答）。',
    },
    triggerId: {
      type: 'string',
      description: '目标触发的 tr:… 或完整 ID；ack、answer、result 必填，attention 可省略（只留在面板里），notice 不使用。',
    },
    target: {
      type: 'string',
      description: 'notice 必填：环境注入里的稳定 target 句柄；显示名不能代替句柄，不按名称猜目标。',
    },
    idempotencyKey: {
      type: 'string',
      description: 'notice 可选：调用方幂等键；与 target、purpose 一起去重，重试沿用同一键。',
    },
    text: {
      type: 'string',
      description: '正文，像人话；purpose 为 ack、answer、result、notice 时必填。渠道的上限由对应 skill 说明。',
    },
    question: {
      type: 'string',
      description: 'attention 必填：用一句话提问，选项放在 options，不在问题中编号。',
    },
    options: questionParameters.options,
    detail: questionParameters.detail,
    multiSelect: questionParameters.multiSelect,
    allowCustom: questionParameters.allowCustom,
    approval: {
      type: 'object',
      additionalProperties: false,
      description: 'attention 用于群聊被动触发确认建单的结构化审批；提供后必须同时传聊天触发的 triggerId 与非空 title，将在聊天渠道发送确认卡片/按钮并在面板待办提供一键允许/忽略。',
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
    schema: { type: 'string', description: '统一发送结果：id、purpose、role 与状态（queued 已入队、asked 待回答、done 已送达、stalled 投递失败）。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'manager')
      throw new Error('仅主编排或项目编排可调用')

    const refs = await references.load(identity)
    const purpose = args.purpose
    if (purpose === 'attention')
      return attentionReply(args, identity, refs)
    if (purpose === 'notice')
      return noticeReply(args, identity, exec, refs)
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

    if (identity.role === 'manager' && thread.projectId !== identity.projectId) {
      const tickets = await Promise.all((await db.ticketThread.listByThread(thread.id)).map(link => db.ticket.findById(link.ticketId)))
      const routed = identity.projectId ? await db.inbox.isRoutedToManager(identity.projectId, trigger.id) : false
      if (!routed && !tickets.some(ticket => ticket?.projectId === identity.projectId))
        throw new Error('触发不属于当前项目')
    }

    if (purpose === 'answer' && !trigger.human)
      throw new Error('answer 只能回答已有的人类问题，必须对应原问题或原触发')
    if (purpose === 'result')
      await assertResultReady(trigger.id, thread.id, identity)

    const subscribed = await isThreadSubscribedForTrigger(thread.id, trigger.at)
    if (!addressedToBot({ mentioned: Boolean(trigger.mentioned), subscribed })) {
      if (thread.kind === 'chat')
        throw new Error('这条群聊消息没有 @ bot，也没有对应建单订阅，不能直接对外发言：若需人工确认建单请调用 send_channel 的 purpose: "attention"（附 triggerId 与 approval），无需跟进则保持静默并结束邮件')
      throw new Error('这条消息没有 @ bot，也不是已订阅话题上的跟进：只做分诊记录，不对外发言')
    }

    const row = await db.inbox.enqueueReply({
      id: replyKey(trigger.id, purpose),
      type: 'user',
      origin: identity.role,
      kind: 'notice',
      replyPurpose: purpose,
      dedupeKey: `${purpose}:${trigger.id}`,
      projectId: identity.projectId ?? thread.projectId,
      supervisorId: identity.supervisorId ?? null,
      workerId: null,
      triggerId: trigger.id,
      threadId: thread.id,
      ticketId: null,
      message: args.text,
    })

    if (row.status === 'pending' && thread.kind === 'chat' && isChatChannelId(thread.channelId))
      void chat.getChannel(thread.channelId)?.publish(row.id).catch(() => undefined)

    return replyResponse(refs, row, purpose)
  },
})
