import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Selectable } from 'kysely'
import type { ThreadRow } from '@/channel/_shared/types'
import type { ChatRoundContext } from '@/channel/bot/types'
import type { InboxRow as Message } from '@/database/inbox-roles'
import type { InboxScope } from '@/database/models/inbox'
import type { DB, ThreadKind, ThreadTriage } from '@/database/types'
import type { RepoActionOutcome, RepoActionPayload } from '@/service/repository.types'
import type { TriggerStrength } from '@/types/admission'
import type { ChatActorRole, ChatChannelConfig, ChatMemberPermission, ChatScope, MessagingChannelId } from '@/types/chat'
import type {} from '@/types/mailbox'
import type { TriggerDispositionView, TriggerFanoutView, TriggerHandbackView } from '@/types/trigger-trace'
import type { ShortIds } from '@/utils/short-ids'
import { boundContextSummary, createUserMessage } from '@deepseek-ai/dsh-llm'
import { markThread } from '@/ai/_shared/tools/channel.utils'
import { isBotChannelId } from '@/channel/bot'
import { getChatDriver, isChatChannelId, normalizeChatConfig, readChatArchive, resolveEffectivePersona } from '@/channel/chat'
import { isGitChannelId } from '@/channel/git'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { singlet } from '@/runtime/singlet'
import { resolveChatTriggerAuthority, triggerStrength } from '@/service/admission'
import { askScopeKeyOf, askWait } from '@/service/ask-wait'
import { authorization, authorizationReasonLabel } from '@/service/authorization'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { chatEnvironment } from '@/service/chat-environment'
import { processing } from '@/service/processing'
import { references } from '@/service/references'
import { repository } from '@/service/repository'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { triggerRouting } from '@/service/trigger-routing'
import { worker as workerService } from '@/service/worker'
import { summarizeAuthorization } from '@/utils/authorization'
import { isOpaqueIdentifier, sanitizeChatTitle } from '@/utils/display'
import { detectMonorepo, formatMonorepoSummary } from '@/utils/monorepo'
import { repositoryOf } from '@/utils/repository'
import { defineService } from '@/utils/service'
import { isSessionContentionError, isSessionContentionMessage } from '@/utils/session-errors'

const MAX_TRACKED_EXPLICIT_TRIGGERS = 256
const MAX_HIGHLIGHTED_PASSIVE_PROPOSALS = 3
const MAX_CHAT_CONTEXT_MESSAGES = 8
const MAX_CHAT_CONTEXT_TEXT_LENGTH = 300
const DELIVERY_WARNING_INTERVAL_MS = 60_000
const remindedExplicitChatTriggers = new Set<string>()
const deliveryWarnings = new Map<string, { reason: string, at: number }>()
let stopped = false

function isBotThreadId(threadId: string | null | undefined): boolean {
  if (!threadId)
    return false
  const sep = threadId.indexOf(':')
  return sep > 0 && isBotChannelId(threadId.slice(0, sep))
}

function chatNotices(items: (Message & { thread?: { title: string } })[], refs: ShortIds, seen: Set<string>): string[] {
  const lines: string[] = []
  for (const [threadId, group] of Map.groupBy(items, item => item.threadId)) {
    const botThread = isBotThreadId(threadId)
    const title = sanitizeChatTitle(group[0]!.thread?.title ?? '', botThread ? 'DS Bot' : '')
    const ids = new Set(group.map(item => refs.short('tr', item.triggerId!)))
    const first = threadId && !seen.has(threadId)
    if (first) {
      seen.add(threadId)
      if (!botThread)
        ids.add(refs.short('th', threadId))
    }
    const label = first && title && !isOpaqueIdentifier(title) ? `[${refs.text(title)}] ` : ''
    lines.push(`- ${label}${[...ids].join(' ')}`)
  }
  return lines
}

function rememberBounded(set: Set<string>, id: string): void {
  if (!id || set.has(id))
    return
  while (set.size >= MAX_TRACKED_EXPLICIT_TRIGGERS) {
    const oldest = set.values().next().value
    if (oldest === undefined)
      break
    set.delete(oldest)
  }
  set.add(id)
}

export const inbox = defineService({
  notify: singlet(
    agent => `inbox:notify:${agent.session.id}`,
    async (agent: Agent): Promise<void> => {
      if (await processing.isPaused())
        return
      if (agent.status !== 'idle')
        return
      const identity = await session.resolve(agent.session.id)
      if (identity)
        await chatEnvironment.syncAgent(agent, identity)
      // 开关关掉的只是这条通知：邮件照常入库、邮箱照常可读，编排不再被自动叫醒。
      if (!(await setting.load()).inboxPush)
        return
      const mailbox = await inbox.peek(agent.session.id)
      if (!mailbox)
        return
      const revision = mailbox.messages.map(message => [message.id, message.escalations]).sort().map(parts => parts.join(':')).join('|')
      if (!revision)
        return
      const { events } = await session.history(agent.session.id)
      const queuedMessages = [...agent.inbox.nextTurn, ...agent.inbox.nextStep]
      const pendingChat = mailbox.role === 'orchestrator'
        ? mailbox.messages.filter(msg => msg.status === 'pending' && msg.kind === 'trigger' && msg.thread?.kind === 'chat' && msg.triggerId)
        : []
      const hasNoticeRevision = (targetRevision: string): boolean => {
        if (queuedMessages.some(message => message.source.kind === 'supermesh-mailbox' && message.source.revision === targetRevision))
          return true
        return events.some(event =>
          (event.type === 'user/message' ? [event.data] : event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
            .some(message => message.source.kind === 'supermesh-mailbox' && message.source.revision === targetRevision),
        )
      }

      if (hasNoticeRevision(revision)) {
        if ((mailbox.role !== 'orchestrator' && mailbox.role !== 'reception') || queuedMessages.some(message => message.source.kind === 'supermesh-mailbox'))
          return

        const candidates = pendingChat.filter(msg => msg.trigger?.mentioned && !remindedExplicitChatTriggers.has(msg.triggerId!))
        if (candidates.length === 0)
          return

        const recentRows = await db.inbox.listRecent(200)
        const unanswered = candidates.filter((msg) => {
          const answered = recentRows.some(row =>
            row.type === 'user'
            && (row.kind === 'notice' || row.kind === 'ask')
            && (
              row.triggerId === msg.triggerId
              || (msg.threadId !== null && row.threadId === msg.threadId && row.createdAt >= msg.createdAt)
            ),
          )
          if (answered)
            rememberBounded(remindedExplicitChatTriggers, msg.triggerId!)
          return !answered
        })
        if (unanswered.length === 0)
          return

        const reminderRevision = `unanswered:${unanswered.map(item => item.triggerId!).sort().join('|')}`
        const refs = await references.load()
        for (const item of unanswered)
          rememberBounded(remindedExplicitChatTriggers, item.triggerId!)
        if (hasNoticeRevision(reminderRevision))
          return

        const summary = boundContextSummary(`提醒：${unanswered.length} 条点名/私聊消息尚未回复，请优先响应并完成邮件。`)
        const lines = [
          '提醒：以下明确点名/私聊消息仍处于待处理状态且尚未回复、回答或提问（send_channel / ask_user）：',
          ...chatNotices(unanswered, refs, new Set()),
          '请优先回复或询问对应会话，处理完成后调用 inbox_kill 收尾。',
        ]
        const reminderMessage = createUserMessage({
          content: [{ type: 'text', text: lines.join('\n') }],
          source: { kind: 'supermesh-mailbox', form: 'notice', summary, revision: reminderRevision },
        })
        if (stopped || !(await session.resolve(agent.session.id)))
          return
        agent.followup(reminderMessage)
        return
      }

      const headline = `你有${mailbox.pendingCount}个未处理邮件。用 inbox_read 读取邮件和项目上下文，处理完成后显式完成邮件。`
      const textParts: string[] = [headline]

      if (mailbox.role === 'reception' && mailbox.messages.length > 0 && mailbox.messages.length <= 3) {
        const nowIso = new Date().toISOString()
        const unreadIds = mailbox.messages.filter(item => !item.readAt).map(item => item.id)
        if (unreadIds.length > 0)
          await db.inbox.markRead(unreadIds, nowIso).catch(() => undefined)
        const inlineParts: string[] = [
          `你有 ${mailbox.pendingCount} 条待处理聊天/协作消息（已内联全文与近期上下文，可直接 send_channel / delegate_to_orchestrator / inbox_kill，无需额外调 inbox_read）：`,
        ]
        for (const item of mailbox.messages) {
          if (item.thread?.kind === 'chat' && item.threadId)
            await markThread({ agent }, item.threadId).catch(() => undefined)
          const meta: string[] = [
            `inboxId=${item.id}`,
            `kind=${item.kind}`,
            `origin=${item.origin}`,
          ]
          if (item.triggerId)
            meta.push(`triggerId=${item.triggerId}`)
          if (item.threadId)
            meta.push(`threadId=${item.threadId}`)
          if (item.trigger?.senderRole)
            meta.push(`senderRole=${item.trigger.senderRole}`)
          if (item.trigger?.permission)
            meta.push(`permission=${item.trigger.permission}`)
          if (item.trigger?.canReadRepo !== undefined)
            meta.push(`canReadRepo=${item.trigger.canReadRepo}`)
          if (item.trigger?.canPropose !== undefined)
            meta.push(`canPropose=${item.trigger.canPropose}`)
          if (item.trigger?.canDispatch !== undefined)
            meta.push(`canDispatch=${item.trigger.canDispatch}`)
          if (item.trigger?.actorName)
            meta.push(`actor=${item.trigger.actorName}`)
          if (item.thread?.title)
            meta.push(`title=${item.thread.title}`)
          inlineParts.push('', `--- [${meta.join(' | ')}] ---`)
          if (item.trigger?.senderRole === 'admin' || item.trigger?.canDispatch === true) {
            if (item.trigger?.mentioned || item.trigger?.scope === 'direct') {
              inlineParts.push('[实时权限校验] 发送者当前为管理员（canDispatch=true，显式点名/私聊），具备查询、建单、派活与审批权限；请严格以本条实时校验为准，勿沿用历史对话中该成员曾为普通成员的旧记录。')
            }
            else {
              inlineParts.push('[实时权限校验] 发送者当前为管理员，但本条来自群聊旁听（未 @ 机器人）；只读查询可直接响应，如需建单、改代码或执行写操作，请先发审批确认卡片由管理员确认后再开工。')
            }
          }
          else if (item.trigger?.senderRole === 'member' || item.trigger?.canDispatch === false) {
            if (item.trigger?.canPropose) {
              inlineParts.push('[实时权限校验] 发送者当前为普通成员（权限档位：只读+提议待批，canReadRepo=true, canPropose=true, canDispatch=false）。聊天、工单进度与只读查代码/查 issue 可直接响应或委派后台只读排查；若对方要求改代码、建单、建 issue 或执行写操作，请先向发起人问清关键细节，再发审批确认卡片（ask_user approval）请管理员批复后执行，严禁跳过审批直接建单或派工。')
            }
            else if (item.trigger?.canReadRepo) {
              inlineParts.push('[实时权限校验] 发送者当前为普通成员（权限档位：只读查询，canReadRepo=true, canPropose=false, canDispatch=false）。聊天、工单进度与只读查代码/查 issue 可直接响应或委派后台只读排查；若对方要求改代码、建单或执行写操作，请自然婉拒并请管理员亲自 @ 发起，不得发审批卡片。')
            }
            else {
              inlineParts.push('[实时权限校验] 发送者当前为普通成员（权限档位：仅聊天，canReadRepo=false, canPropose=false, canDispatch=false）。仅可闲聊、普通问答与查工单摘要；不得查仓库/查代码、不得委派后台、不得建单或发审批卡片。')
            }
          }
          if (item.chatContext?.persona)
            inlineParts.push(`[生效人设] ${item.chatContext.persona}`)
          if (item.chatContext?.replyBudgetHint)
            inlineParts.push(`[渠道约束] ${item.chatContext.replyBudgetHint}`)
          if (item.chatContext?.recentMessages.length) {
            inlineParts.push(
              '[近期聊天上下文]',
              ...item.chatContext.recentMessages.slice(-6).map(m => `${m.isBot ? '[bot] ' : ''}${m.senderName}: ${m.text}`),
            )
          }
          inlineParts.push('[当前消息]', item.message)
        }
        const inlineText = inlineParts.join('\n')
        const inlineMsg = createUserMessage({
          content: [{ type: 'text', text: inlineText }],
          source: { kind: 'supermesh-mailbox', form: 'notice', summary: boundContextSummary(`已内联 ${mailbox.pendingCount} 条待处理聊天消息`), revision },
        })
        if (stopped || !(await session.resolve(agent.session.id)))
          return
        agent.followup(inlineMsg)
        return
      }

      if (pendingChat.length) {
        const refs = await references.load()
        const seen = new Set<string>()
        const explicitChat = pendingChat.filter(msg => msg.trigger?.mentioned)
        const passiveChat = pendingChat.filter(msg => !msg.trigger?.mentioned)

        if (explicitChat.length > 0) {
          textParts.push(
            `优先待回点名/私聊（共 ${explicitChat.length} 条）：`,
            ...chatNotices(explicitChat, refs, seen),
          )
        }

        if (passiveChat.length > 0) {
          const highlighted = passiveChat.slice(0, MAX_HIGHLIGHTED_PASSIVE_PROPOSALS)
          const overflowHint = passiveChat.length > highlighted.length
            ? `，仅列出前 ${highlighted.length} 条`
            : ''
          textParts.push(
            `待审群聊旁听提案（共 ${passiveChat.length} 条${overflowHint}）：`,
            ...chatNotices(highlighted, refs, seen),
          )
        }
      }

      const text = textParts.join('\n')
      const message = createUserMessage({
        content: [{ type: 'text', text }],
        source: { kind: 'supermesh-mailbox', form: 'notice', summary: boundContextSummary(headline), revision },
      })
      if (stopped || !(await session.resolve(agent.session.id)))
        return
      agent.followup(message)
    },
  ),
  async peek(id: string, ids?: string[]) {
    const identity = await session.resolve(id)
    if (!identity)
      return null
    const scope = references.scope(identity)
    if (!scope)
      return null
    const pending = await db.inbox.listScoped(scope)
    const rows = ids?.length ? pending.filter(row => ids.includes(row.id)) : pending
    const triggers = new Map<string, {
      kind: string
      actorName: string | null
      human: boolean
      mentioned: boolean
      strength: TriggerStrength
      senderRole?: ChatActorRole
      permission?: 'admin' | ChatMemberPermission
      canReadRepo?: boolean
      canPropose?: boolean
      canDispatch?: boolean
      scope?: ChatScope
      round?: ChatRoundContext
      dispositions?: TriggerDispositionView[]
      route?: { requeued: boolean, requeuedAt: string | null, fanout: TriggerFanoutView[], handbacks: TriggerHandbackView[] }
    }>()
    const chatContexts = new Map<string, {
      channel: MessagingChannelId
      scope: ChatScope
      chatId: string
      recentMessages: { senderName: string, isBot: boolean, text: string, createdAt: string }[]
      persona?: string
      replyBudgetHint?: string
    }>()
    const chatConfigCache = new Map<MessagingChannelId, ChatChannelConfig>()
    const chatArchiveCache = new Map<string, Awaited<ReturnType<typeof readChatArchive>>>()
    const passiveTriggerIds = new Set<string>()
    for (const triggerId of new Set(rows.map(message => message.triggerId).filter(Boolean) as string[])) {
      const trigger = await db.trigger.findById(triggerId)
      if (trigger) {
        const isChat = isChatChannelId(trigger.channelId)
        const isBot = !isChat && isBotChannelId(trigger.channelId)
        const authority = (isChat || isBot) ? await resolveChatTriggerAuthority(trigger) : null
        const meta = await db.sourceState.find(trigger.channelId, `trigger_meta:${trigger.id}`)
        let round: ChatRoundContext | undefined
        if (meta) {
          try {
            const parsed: unknown = JSON.parse(meta.value)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'round' in parsed)
              round = (parsed as { round?: ChatRoundContext }).round
          }
          catch {}
        }
        const [strength, dispositions, route] = await Promise.all([
          triggerStrength(trigger),
          db.triggerDisposition.listByTrigger(trigger.id),
          db.triggerRoute.find(trigger.id),
        ])
        triggers.set(triggerId, {
          kind: trigger.kind,
          actorName: trigger.actorName,
          human: Boolean(trigger.human),
          mentioned: Boolean(trigger.mentioned),
          strength,
          ...(round ? { round } : {}),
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
          ...(dispositions.length ? { dispositions } : {}),
          ...(route
            ? {
                route: {
                  requeued: route.requeued,
                  requeuedAt: route.requeuedAt,
                  fanout: route.fanouts,
                  handbacks: route.handbacks,
                },
              }
            : {}),
        })
        if (scope.type === 'reception' && authority && (isChat || isBot)) {
          const messagingChannelId = trigger.channelId as MessagingChannelId
          let channelConfig = chatConfigCache.get(messagingChannelId)
          if (!channelConfig) {
            channelConfig = isBot
              ? await bot.loadConfig(messagingChannelId as Parameters<typeof bot.loadConfig>[0]).catch(() => normalizeChatConfig(null))
              : await chat.loadConfig(messagingChannelId as Parameters<typeof chat.loadConfig>[0]).catch(() => normalizeChatConfig(null))
            chatConfigCache.set(messagingChannelId, channelConfig)
          }
          const archiveKey = `${messagingChannelId}:${authority.chatId}`
          let archive = chatArchiveCache.get(archiveKey)
          if (!archive) {
            archive = await readChatArchive(messagingChannelId, authority.chatId).catch(() => [])
            chatArchiveCache.set(archiveKey, archive)
          }
          const recentMessages = archive
            .filter(item => item.triggerId !== trigger.id && item.messageId !== trigger.ref && item.text.trim().length > 0)
            .slice(-MAX_CHAT_CONTEXT_MESSAGES)
            .map(item => ({
              senderName: item.senderName || item.senderId || (item.isBot ? 'bot' : 'user'),
              isBot: Boolean(item.isBot),
              text: item.text.replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT_CONTEXT_TEXT_LENGTH),
              createdAt: item.createdAt,
            }))
          const groupOverride = authority.scope === 'group'
            ? channelConfig.groups.find(g => g.chatId === authority.chatId)
            : undefined
          const ownerAgent = identity.mainAgentId ? await db.mainAgent.findById(identity.mainAgentId) : undefined
          const effectivePersona = resolveEffectivePersona({
            mainAgentPersona: ownerAgent?.persona,
            channelPersona: channelConfig.chatPersona,
            channelPersonaMode: channelConfig.chatPersonaMode,
            groupPersona: groupOverride?.chatPersona,
            groupPersonaMode: groupOverride?.chatPersonaMode,
          })
          const replyBudgetHint = isChat
            ? getChatDriver(messagingChannelId)?.facets.quote?.replyBudgetHint
            : undefined
          chatContexts.set(triggerId, {
            channel: messagingChannelId,
            scope: authority.scope,
            chatId: authority.chatId,
            recentMessages,
            ...(effectivePersona ? { persona: effectivePersona } : {}),
            ...(replyBudgetHint ? { replyBudgetHint } : {}),
          })
        }
        if (trigger.ref === 'passive_batch')
          passiveTriggerIds.add(triggerId)
      }
    }
    // 话题归属和仓库名是服务端事实：主编排据此决定归哪个项目，不必拿显示名或远程地址猜。
    const threads = new Map<string, { id: string, channelId: string, kind: ThreadKind, refId: string, title: string, url: string | null, triage: ThreadTriage, projectId: string | null, repository: string | null, project: { id: string, name: string, enabled: boolean } | null }>()
    const threadInfo = async (thread: ThreadRow) => {
      const projectId = isMeshGroup(thread.id) ? null : thread.projectId
      const owner = projectId ? await db.project.findById(projectId) : undefined
      return { id: thread.id, channelId: thread.channelId, kind: thread.kind, refId: thread.refId, title: thread.title, url: thread.url, triage: thread.triage, projectId, repository: isGitChannelId(thread.channelId) ? repositoryOf(thread.url) : null, project: owner ? { id: owner.id, name: owner.name, enabled: Boolean(owner.enabled) } : null }
    }
    for (const threadId of new Set(rows.map(message => message.threadId).filter(Boolean) as string[])) {
      const thread = await db.thread.findById(threadId)
      if (!thread)
        continue
      threads.set(thread.id, await threadInfo(thread))
    }
    const triggerContexts = new Map<string, { relation: string, via: 'trigger', thread: Awaited<ReturnType<typeof threadInfo>> }[]>()
    for (const link of await db.triggerThread.listContextThreadsFor([...new Set(rows.map(message => message.triggerId).filter(Boolean) as string[])])) {
      const list = triggerContexts.get(link.triggerId) ?? []
      list.push({ relation: link.relation, via: 'trigger', thread: await threadInfo(link.thread) })
      triggerContexts.set(link.triggerId, list)
    }
    const ticketContexts = new Map<string, { relation: string, via: 'ticket', thread: Awaited<ReturnType<typeof threadInfo>> }[]>()
    for (const ticketId of new Set(rows.map(message => message.ticketId).filter((id): id is string => Boolean(id)))) {
      const links = await db.ticketThread.listContextByTicket(ticketId)
      if (!links.length)
        continue
      const list: { relation: string, via: 'ticket', thread: Awaited<ReturnType<typeof threadInfo>> }[] = []
      for (const link of links) {
        const thread = await db.thread.findById(link.threadId)
        if (thread)
          list.push({ relation: 'context', via: 'ticket', thread: await threadInfo(thread) })
      }
      if (list.length)
        ticketContexts.set(ticketId, list)
    }
    const authorizationByTicket = new Map<string, { state: 'pending' | 'allowed' | 'denied', basis: string, reason: string | null, recheckedAt?: string, policyDigest: string }>()
    for (const ticketId of new Set(rows.map(message => message.ticketId).filter((id): id is string => Boolean(id)))) {
      const records = await db.ticketAuthorization.listByTicket(ticketId)
      const summary = summarizeAuthorization(records)
      if (!summary.current)
        continue
      authorizationByTicket.set(ticketId, {
        state: summary.state,
        basis: summary.current.basis,
        reason: summary.reason,
        ...(summary.latestRecheck?.recheckedAt ? { recheckedAt: summary.latestRecheck.recheckedAt } : {}),
        policyDigest: summary.latestRecheck?.policyDigest ?? summary.current.policyDigest,
      })
    }
    const enriched = await Promise.all(rows.map(async (message) => {
      const followup = message.triggerId && scope.type !== 'reception' ? await triggerRouting.followup(message, scope.type) : undefined
      const seen = new Set<string>()
      const contexts: { relation: string, via: 'trigger' | 'ticket', thread: Awaited<ReturnType<typeof threadInfo>> }[] = []
      for (const item of [...(message.triggerId ? triggerContexts.get(message.triggerId) ?? [] : []), ...(message.ticketId ? ticketContexts.get(message.ticketId) ?? [] : [])]) {
        if (seen.has(item.thread.id))
          continue
        seen.add(item.thread.id)
        contexts.push(item)
      }
      return {
        ...message,
        ...(message.ticketId && authorizationByTicket.has(message.ticketId) ? { authorization: authorizationByTicket.get(message.ticketId)! } : {}),
        ...(message.triggerId && triggers.has(message.triggerId) ? { trigger: triggers.get(message.triggerId)! } : {}),
        ...(message.threadId && threads.has(message.threadId) ? { thread: threads.get(message.threadId)! } : {}),
        ...(message.triggerId && chatContexts.has(message.triggerId) ? { chatContext: chatContexts.get(message.triggerId)! } : {}),
        ...(contexts.length ? { contexts } : {}),
        ...((scope.type === 'orchestrator' || scope.type === 'reception') && message.kind === 'trigger' && isMeshGroup(message.threadId) ? { projectId: null } : {}),
        ...(followup ? { followup } : {}),
      }
    }))
    const messages = (scope.type === 'orchestrator' || scope.type === 'reception')
      ? [...enriched].sort((a, b) => orchestratorMessagePriority(a, passiveTriggerIds) - orchestratorMessagePriority(b, passiveTriggerIds) || a.createdAt.localeCompare(b.createdAt) || a.seq - b.seq)
      : enriched
    const hideProjectsForMesh = (scope.type === 'orchestrator' || scope.type === 'reception')
      && rows.some(row => isMeshGroup(row.threadId))
    const enabledProjects = hideProjectsForMesh
      ? []
      : (identity.role === 'orchestrator' || identity.role === 'reception')
          ? await db.project.listVisibleForMainAgent(identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID, true)
          : (await db.project.listVisible(true)).filter(project => project.id === identity.projectId)
    const allRepos = enabledProjects.length ? await db.repository.listByProjectIds(enabledProjects.map(p => p.id)) : []
    const reposByProject = new Map<string, typeof allRepos>()
    for (const repo of allRepos) {
      if (!repo.enabled)
        continue
      const list = reposByProject.get(repo.projectId)
      if (list)
        list.push(repo)
      else
        reposByProject.set(repo.projectId, [repo])
    }
    const projects = await Promise.all(enabledProjects.map(async ({ id, name }) => {
      const repos = await Promise.all((reposByProject.get(id) ?? []).map(async (repo) => {
        const monorepo = await detectMonorepo(repo.directory).catch(() => null)
        return {
          id: repo.id,
          name: repo.name,
          slug: repo.slug,
          directory: repo.directory,
          remoteUrl: repo.remoteUrl,
          defaultBranch: repo.defaultBranch,
          sourceKind: repo.sourceKind,
          repository: repositoryOf(repo.remoteUrl),
          ...(monorepo ? { monorepo: formatMonorepoSummary(monorepo, 12) } : {}),
        }
      }))
      const primary = repos[0]
      return {
        id,
        name,
        directory: primary?.directory ?? null,
        remoteUrl: primary?.remoteUrl ?? null,
        repository: primary?.repository ?? null,
        repositories: repos,
      }
    }))
    return { sessionId: id, role: scope.type, projects, pendingCount: pending.length, messages }
  },
  async read(id: string, ids?: string[]) {
    const mailbox = await inbox.peek(id, ids)
    if (!mailbox)
      throw new Error('unknown_session')
    const now = new Date().toISOString()
    await db.inbox.markRead(mailbox.messages.filter(message => !message.readAt).map(message => message.id), now)
    if (!ids?.length)
      return mailbox
    const missing = ids.filter(id => !mailbox.messages.some(message => message.id === id))
    return { ...mailbox, missing }
  },
  async complete(id: string, ids: string[]): Promise<number> {
    const identity = await session.resolve(id)
    if (!identity)
      throw new Error('unknown_session')
    const scope = references.scope(identity)
    if (!scope)
      throw new Error('unknown_session')
    if (identity.role === 'manager' && identity.projectId) {
      for (const messageId of new Set(ids)) {
        const row = await db.inbox.findById(messageId)
        if (row?.triggerId && row.ticketId && row.kind === 'trigger' && row.type === 'manager')
          await triggerRouting.claim(row.ticketId, row.triggerId)
      }
    }
    return db.inbox.completeScoped(ids, scope, new Date().toISOString())
  },
  start(): () => Promise<void> {
    if (singlet.busy('inbox:delivery') || singlet.busy('inbox:answers'))
      throw new Error('inbox_busy')
    stopped = false
    deliveryWarnings.clear()
    return async () => {
      stopped = true
      await Promise.allSettled([singlet.drain()])
    }
  },
  deliver: singlet('inbox:delivery', async () => {
    if (await processing.isPaused())
      return
    const settings = await setting.load()
    const woken = new Set<string>()
    const now = new Date().toISOString()
    const pending: Message[] = []
    for (const message of await db.inbox.listDelivery()) {
      if (stopped)
        break
      if (message.deliveryState === 'failed' && message.nextRetryAt === null && !isSessionContentionMessage(message.deliveryError))
        continue
      if (message.ticketId && (await db.ticket.findById(message.ticketId))?.paused)
        continue
      if (message.type === 'manager' && message.projectId && !(await db.project.findById(message.projectId))?.enabled)
        continue
      if (message.kind === 'notice' && message.ticketId && message.triggerId && await triggerRouting.isContextOnly(message.triggerId, message.ticketId))
        continue
      pending.push(message)
    }
    const groups = new Map<string, Message[]>()
    for (const message of pending) {
      const key = [message.type, message.mainAgentId ?? DEFAULT_MAIN_AGENT_ID, message.projectId, message.ticketId].join(':')
      const group = groups.get(key)
      if (group)
        group.push(message)
      else
        groups.set(key, [message])
    }
    for (const group of groups.values()) {
      if (stopped)
        break
      const due = group.filter(message => !(message.nextRetryAt && message.nextRetryAt > now))
      if (!due.length)
        continue
      const message = due[0]!
      try {
        const id = await recipient(message)
        if (!id)
          throw new Error('recipient_session_unavailable')
        if (askWait.isSessionWaiting(id)) {
          const detail = message.title || message.message.slice(0, 80)
          const scopeKey = message.type === 'manager'
            ? askScopeKeyOf({ role: 'manager', projectId: message.projectId })
            : message.type === 'reception'
              ? askScopeKeyOf({ role: 'reception', mainAgentId: message.mainAgentId })
              : askScopeKeyOf({ role: 'orchestrator', mainAgentId: message.mainAgentId })
          if (askWait.interruptScope(scopeKey, detail) === 0)
            askWait.interruptSession(id, detail)
        }
        const agent = await session.activate(id)
        if (stopped)
          break
        // 一条通知覆盖收件人当前所有待处理邮件，同一轮里不必为每条邮件重算一次。
        if (agent.status === 'idle' && !woken.has(id)) {
          woken.add(id)
          await inbox.notify(agent)
        }
        for (const row of group) {
          if (row.status === 'pending' && (row.deliveryState !== 'sent' || !row.deliveredAt))
            await db.inbox.resetDelivery(row.id)
          deliveryWarnings.delete(row.id)
        }
      }
      catch (error) {
        if (stopped)
          break
        const reason = error instanceof Error ? error.message : String(error)
        const contended = isSessionContentionError(error)
        let attempts = message.deliveryAttempts + 1
        let delay = 0
        for (const row of due) {
          attempts = row.deliveryAttempts + 1
          delay = Math.min(2 ** Math.min(attempts, 20), settings.deliveryRetryCeilingSeconds) * 1000
          await db.inbox.recordDeliveryFailure(row.id, reason, new Date(Date.now() + delay).toISOString())
          if (!contended && attempts >= settings.deliveryMaxAttempts)
            await db.inbox.markStalled(row.id, reason)
        }
        warnDeliveryFailure(message, reason, attempts, delay / 1000, error)
      }
    }
  }),
  async answerAskByUser(id: string, answer: string, at = new Date().toISOString()): Promise<{ inbox: Message, repoAction?: RepoActionOutcome } | undefined> {
    const row = await db.inbox.answerByUser(id, answer, at)
    if (!row)
      return undefined
    const repoAction = await maybeExecuteRepoAddAction(row)
    const resolvedAnswer = repoAction ? formatRepoActionAnswer(answer, repoAction) : answer
    if (askWait.resolveAnswered(id, resolvedAnswer)) {
      if (row.origin === 'worker')
        await db.inbox.finishAnswer(id, at)
      else
        await db.inbox.settleAnswer(id, at)
    }
    return { inbox: row, ...(repoAction ? { repoAction } : {}) }
  },
  async dismissAskByScope(id: string, scope: InboxScope, reason = '已撤回该提问', at = new Date().toISOString()): Promise<{ inbox: Message, related: Message[] } | undefined> {
    const row = await db.inbox.dismissScoped(id, scope, reason, at)
    if (!row)
      return undefined
    askWait.resolveDismissed(id, reason)
    const relatedOpen = row.ticketId
      ? (await db.inbox.listByTicket(row.ticketId)).filter(item => item.id !== row.id && item.kind === 'ask' && item.status === 'pending')
      : (await db.inbox.listRecent(200)).filter(item =>
          item.id !== row.id
          && item.kind === 'ask'
          && item.status === 'pending'
          && ((row.threadId && item.threadId === row.threadId) || (!row.threadId && row.triggerId && item.triggerId === row.triggerId)),
        )
    const allowedTargets = row.type === 'user'
      ? new Set(['reception', 'orchestrator', 'manager', 'user'])
      : row.type === 'reception'
        ? new Set(['user', 'reception', 'orchestrator', 'manager'])
        : new Set(['user', 'reception', 'orchestrator', 'manager'])
    const cascaded: Message[] = []
    for (const related of relatedOpen) {
      if (!allowedTargets.has(related.type))
        continue
      const cancelled = await db.inbox.dismissScoped(related.id, {
        type: related.type === 'user' ? (scope.type === 'manager' ? 'orchestrator' : scope.type) : related.type,
        mainAgentId: related.mainAgentId,
        projectId: related.projectId ?? undefined,
      } as InboxScope, 'parent_ask_dismissed', at).catch(() => undefined)
      if (cancelled) {
        askWait.resolveDismissed(related.id, reason)
        cascaded.push(cancelled)
      }
    }
    return { inbox: row, related: cascaded }
  },
  async dismissAskByUser(id: string, reason = '用户已关闭该提问', at = new Date().toISOString()): Promise<Message | undefined> {
    const row = await db.inbox.dismissByUser(id, reason, at)
    if (!row)
      return undefined
    const dismissedDirect = askWait.resolveDismissed(id, reason)
    const relatedOpen = row.ticketId
      ? (await db.inbox.listByTicket(row.ticketId)).filter(item => item.id !== row.id && item.kind === 'ask' && item.status === 'pending')
      : (await db.inbox.listRecent(200)).filter(item =>
          item.id !== row.id
          && item.kind === 'ask'
          && item.status === 'pending'
          && ((row.threadId && item.threadId === row.threadId) || (!row.threadId && row.triggerId && item.triggerId === row.triggerId)),
        )
    await db.inbox.closeRelatedPendingAsks(row, at, 'parent_ask_dismissed').catch(() => undefined)
    for (const related of relatedOpen)
      askWait.resolveDismissed(related.id, reason)
    if (!dismissedDirect && (row.origin === 'reception' || row.origin === 'orchestrator' || row.origin === 'manager')) {
      await db.inbox.enqueue({
        id: `supermesh:dismiss:${row.id}`,
        type: row.origin,
        origin: 'channel',
        kind: 'notice',
        title: row.title,
        message: `用户已关闭/忽略提问「${row.title || row.message.slice(0, 60)}」：${reason}`,
        mainAgentId: row.mainAgentId,
        projectId: row.projectId,
        ticketId: row.ticketId,
        workerId: row.workerId,
        threadId: row.threadId,
        triggerId: row.triggerId,
      }).catch(() => undefined)
    }
    return row
  },
  deliverAnswers: singlet('inbox:answers', async () => {
    if (await processing.isPaused())
      return
    for (const message of await db.inbox.listAnswered()) {
      if (stopped)
        break
      if (!message.answer || (message.nextRetryAt && message.nextRetryAt > new Date().toISOString()))
        continue
      try {
        if (message.origin !== 'worker') {
          const outcome = await maybeExecuteRepoAddAction(message)
          const resolvedAnswer = outcome ? formatRepoActionAnswer(message.answer, outcome) : message.answer
          if (askWait.hasWaiterForAsk(message.id) && askWait.resolveAnswered(message.id, resolvedAnswer)) {
            await db.inbox.settleAnswer(message.id, new Date().toISOString())
            continue
          }
          const relayed = outcome ? { ...message, answer: resolvedAnswer } : message
          await db.inbox.enqueueAnswer(relayed)
          await db.inbox.settleAnswer(message.id, new Date().toISOString())
          continue
        }
        if (message.ticketId && (await db.ticket.findById(message.ticketId))?.paused)
          continue
        const worker = message.workerId ? await db.worker.findById(message.workerId) : undefined
        if (!worker) {
          await db.inbox.relayAnswer(message.id, '提问的 Worker 记录已不存在，答案没能送到它手里', new Date().toISOString())
          continue
        }
        if (worker.status === 'queued')
          continue
        const ticket = message.ticketId ? await db.ticket.findById(message.ticketId) : undefined
        if (ticket && !['done', 'cancelled'].includes(ticket.status)) {
          const decision = await authorization.recheck(ticket.id, { dedupe: true })
          if (!decision.allowed) {
            await authorization.notifyDenied(ticket.id, decision)
            await db.inbox.relayAnswer(message.id, `授权复核未通过（${authorizationReasonLabel(decision.reason)}），答案未送达 Worker`, new Date().toISOString())
            continue
          }
        }
        if (askWait.hasWaiterForAsk(message.id) && askWait.resolveAnswered(message.id, message.answer)) {
          await db.inbox.finishAnswer(message.id, new Date().toISOString())
          continue
        }
        // ended 只是「这一轮跑完了」，会话还在就还能续：把 Worker 重新拉起来把答案送回去。
        // 只有会话已经归档（resolve 不到）才改投项目编排，并说明退回原因。
        if (!(await session.resolve(worker.id))) {
          await db.inbox.relayAnswer(message.id, `${worker.id} 的会话已归档或日志缺失，答案没能送到它手里`, new Date().toISOString())
          continue
        }
        const refs = await references.load()
        if (!(await resumeWorker(worker, message.answeredBy === 'user')))
          continue
        await session.activate(worker.id)
        await session.send(worker.id, `[Answer ${refs.short('i', message.id)}] ${refs.text(message.answer)}`, 'reply', `supermesh:answer:${message.id}`)
        await db.inbox.finishAnswer(message.id, new Date().toISOString())
      }
      catch (error) {
        if (stopped)
          break
        const reason = error instanceof Error ? error.message : String(error)
        const settings = await setting.load()
        const attempts = message.deliveryAttempts + 1
        const delays = Math.min(2 ** Math.min(attempts, 20), settings.deliveryRetryCeilingSeconds) * 1000
        await db.inbox.recordDeliveryFailure(message.id, reason, new Date(Date.now() + delays).toISOString())
        // 答案耗尽重试也要送到编排，不能只留在投递失败的行上。
        if (!isSessionContentionError(error) && attempts >= settings.deliveryMaxAttempts)
          await db.inbox.relayAnswer(message.id, `答案投递失败（${reason}）`, new Date().toISOString())
      }
    }
  }),
})

function warnDeliveryFailure(message: Message, reason: string, attempts: number, delaySeconds: number, error: unknown): void {
  const now = Date.now()
  const previous = deliveryWarnings.get(message.id)
  if (previous && previous.reason === reason && now - previous.at < DELIVERY_WARNING_INTERVAL_MS)
    return
  if (deliveryWarnings.size >= 256) {
    const oldest = deliveryWarnings.keys().next().value
    if (oldest !== undefined)
      deliveryWarnings.delete(oldest)
  }
  deliveryWarnings.set(message.id, { reason, at: now })
  const kind = isSessionContentionError(error) ? 'contention' : 'failed'
  console.warn(`[supermesh:inbox:delivery] ${kind} ${message.id} (${message.type}${message.projectId ? ` project=${message.projectId}` : ''}): ${reason}; attempt=${attempts} nextRetryAt=+${delaySeconds}s`)
}

/**
 * 把已经结束、但会话还在的 Worker 重新拉起来。
 *
 * 答案要送进一个 ended 的 Worker，光 send 不够：worker 记录不回到 running，
 * 这一轮结束时就没人收尾（observe 只认 running），票会一直停在原状态。
 */
async function resumeWorker(worker: Selectable<DB['worker']>, human: boolean): Promise<boolean> {
  if (worker.status !== 'ended')
    return true
  return workerService.resume(worker.id, new Date().toISOString(), human ? { priority: 'human' } : {})
}

function isMeshGroup(threadId: string | null): boolean {
  if (!threadId)
    return false
  const sep = threadId.indexOf(':')
  return sep > 0 && isBotChannelId(threadId.slice(0, sep)) && threadId.slice(sep + 1).startsWith('group:')
}

async function recipient(message: Message): Promise<string> {
  if (message.type === 'reception')
    return session.create('reception', { mainAgentId: message.mainAgentId ?? DEFAULT_MAIN_AGENT_ID })
  if (message.type === 'orchestrator')
    return session.create('orchestrator', { mainAgentId: message.mainAgentId ?? DEFAULT_MAIN_AGENT_ID })
  if (message.type === 'manager' && message.projectId)
    return session.create('manager', { projectId: message.projectId })
  throw new Error('invalid_inbox_recipient')
}

const APPROVED_RE = /^(?:批准|同意|允许|确认|通过|好的|可以|行|是|approve|approved|allow|yes|ok|confirm)(?:[\s。.!！,，:：-]|$)/i
const REJECTED_RE = /^(?:拒绝|不同意|取消|忽略|否|reject|rejected|deny|denied|cancel|no)(?:[\s。.!！,，:：-]|$)/i

function isApprovedAnswer(answer: string | null | undefined): boolean {
  const cleaned = (answer ?? '').trim()
  if (!cleaned || REJECTED_RE.test(cleaned))
    return false
  return APPROVED_RE.test(cleaned)
}

interface StoredRepoActionPayload extends RepoActionPayload {
  _executed?: RepoActionOutcome
}

async function maybeExecuteRepoAddAction(row: Message): Promise<RepoActionOutcome | undefined> {
  if (row.actionKind !== 'repo_add' || !row.actionPayload)
    return undefined
  let parsed: StoredRepoActionPayload
  try {
    parsed = JSON.parse(row.actionPayload) as StoredRepoActionPayload
  }
  catch {
    return undefined
  }
  if (!parsed || typeof parsed !== 'object')
    return undefined
  if (parsed._executed)
    return parsed._executed
  if (!isApprovedAnswer(row.answer))
    return undefined
  let outcome: RepoActionOutcome
  try {
    const result = await repository.executeRepoAction({
      ...parsed,
      mainAgentId: parsed.mainAgentId ?? row.mainAgentId ?? undefined,
    })
    outcome = {
      ok: true,
      projectId: result.project.id,
      projectName: result.project.name,
      repositoryId: result.repository.id,
      repositoryName: result.repository.name,
      directory: result.repository.directory,
    }
  }
  catch (error) {
    outcome = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
  await db.inbox.setActionPayload(row.id, JSON.stringify({ ...parsed, _executed: outcome })).catch(() => undefined)
  return outcome
}

function formatRepoActionAnswer(answer: string, outcome: RepoActionOutcome): string {
  if (outcome.ok)
    return `${answer}\n[仓库已自动落地] projectId=${outcome.projectId} (${outcome.projectName}), repositoryId=${outcome.repositoryId} (${outcome.repositoryName}), directory=${outcome.directory}`
  return `${answer}\n[仓库落地失败] ${outcome.error ?? 'unknown_error'}`
}

function orchestratorMessagePriority(
  message: Message & { trigger?: { mentioned: boolean, strength: TriggerStrength } },
  passiveTriggerIds: ReadonlySet<string>,
): number {
  const isPassive = Boolean(message.triggerId && passiveTriggerIds.has(message.triggerId))
  if (!isPassive) {
    if (
      message.id.startsWith('supermesh:answer:')
      || message.kind === 'ask'
      || (message.kind === 'trigger' && (message.trigger?.strength === 'explicit' || message.trigger?.mentioned === true))
    ) {
      return 0
    }
    return 1
  }
  return message.message.includes('· 紧急 ·') ? 2 : 3
}
