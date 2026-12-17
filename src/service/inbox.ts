import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Selectable } from 'kysely'
import type { ThreadRow } from '@/channel/_shared/types'
import type { ChatRoundContext } from '@/channel/chat/types'
import type { InboxRow as Message } from '@/database/inbox-roles'
import type { DB, ThreadKind, ThreadTriage } from '@/database/types'
import type { TriggerStrength } from '@/types/admission'
import type { ChatActorRole, ChatScope } from '@/types/chat'
import type {} from '@/types/mailbox'
import type { TriggerDispositionView, TriggerFanoutView, TriggerHandbackView } from '@/types/trigger-trace'
import type { ShortIds } from '@/utils/short-ids'
import { boundContextSummary, createUserMessage } from '@deepseek-ai/dsh-llm'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { resolveChatTriggerAuthority, triggerStrength } from '@/service/admission'
import { authorization, authorizationReasonLabel } from '@/service/authorization'
import { chatEnvironment } from '@/service/chat-environment'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { triggerRouting } from '@/service/trigger-routing'
import { worker as workerService } from '@/service/worker'
import { summarizeAuthorization } from '@/utils/authorization'
import { isOpaqueIdentifier, sanitizeChatTitle } from '@/utils/display'
import { repositoryOf } from '@/utils/repository'
import { defineService } from '@/utils/service'

const MAX_TRACKED_EXPLICIT_TRIGGERS = 256
const MAX_HIGHLIGHTED_PASSIVE_PROPOSALS = 3
const remindedExplicitChatTriggers = new Set<string>()
let stopped = false

function chatNotices(items: (Message & { thread?: { title: string } })[], refs: ShortIds, seen: Set<string>): string[] {
  const lines: string[] = []
  for (const [threadId, group] of Map.groupBy(items, item => item.threadId)) {
    const title = sanitizeChatTitle(group[0]!.thread?.title ?? '', threadId?.startsWith('ds-bot:') ? 'DS Bot' : '')
    const ids = new Set(group.map(item => refs.short('tr', item.triggerId!)))
    const first = threadId && !seen.has(threadId)
    if (first) {
      seen.add(threadId)
      if (!threadId.startsWith('ds-bot:'))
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
        if (mailbox.role !== 'orchestrator' || queuedMessages.some(message => message.source.kind === 'supermesh-mailbox'))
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

      const headline = `你有${mailbox.pendingCount}个未处理邮件。用 read_mailbox 读取邮件和项目上下文，处理完成后显式完成邮件。`
      const textParts: string[] = [headline]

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
      canDispatch?: boolean
      scope?: ChatScope
      round?: ChatRoundContext
      dispositions?: TriggerDispositionView[]
      route?: { requeued: boolean, requeuedAt: string | null, fanout: TriggerFanoutView[], handbacks: TriggerHandbackView[] }
    }>()
    const passiveTriggerIds = new Set<string>()
    for (const triggerId of new Set(rows.map(message => message.triggerId).filter(Boolean) as string[])) {
      const trigger = await db.trigger.findById(triggerId)
      if (trigger) {
        const authority = await resolveChatTriggerAuthority(trigger)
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
        const [dispositions, route] = await Promise.all([
          db.triggerDisposition.listByTrigger(trigger.id),
          db.triggerRoute.find(trigger.id),
        ])
        triggers.set(triggerId, {
          kind: trigger.kind,
          actorName: trigger.actorName,
          human: Boolean(trigger.human),
          mentioned: Boolean(trigger.mentioned),
          strength: await triggerStrength(trigger),
          ...(round ? { round } : {}),
          ...(authority ? { senderRole: authority.role, canDispatch: authority.canDispatch, scope: authority.scope } : {}),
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
        if (trigger.ref === 'passive_batch')
          passiveTriggerIds.add(triggerId)
      }
    }
    // 话题归属和仓库名是服务端事实：主编排据此决定归哪个项目，不必拿显示名或远程地址猜。
    const threads = new Map<string, { id: string, channelId: string, kind: ThreadKind, refId: string, title: string, url: string | null, triage: ThreadTriage, projectId: string | null, repository: string | null, project: { id: string, name: string, enabled: boolean } | null }>()
    const threadInfo = async (thread: ThreadRow) => {
      const projectId = isMeshGroup(thread.id) ? null : thread.projectId
      const owner = projectId ? await db.project.findById(projectId) : undefined
      return { id: thread.id, channelId: thread.channelId, kind: thread.kind, refId: thread.refId, title: thread.title, url: thread.url, triage: thread.triage, projectId, repository: thread.channelId === 'github' || thread.channelId === 'gitlab' ? repositoryOf(thread.url) : null, project: owner ? { id: owner.id, name: owner.name, enabled: Boolean(owner.enabled) } : null }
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
    for (const link of await db.ticketContextThread.listEntriesFor([...new Set(rows.map(message => message.ticketId).filter(Boolean) as string[])])) {
      const list = ticketContexts.get(link.ticketId) ?? []
      list.push({ relation: 'context', via: 'ticket', thread: await threadInfo(link.thread) })
      ticketContexts.set(link.ticketId, list)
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
      const followup = message.triggerId ? await triggerRouting.followup(message, scope.type) : undefined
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
        ...(contexts.length ? { contexts } : {}),
        ...(scope.type === 'orchestrator' && message.kind === 'trigger' && isMeshGroup(message.threadId) ? { projectId: null } : {}),
        ...(followup ? { followup } : {}),
      }
    }))
    const messages = scope.type === 'orchestrator'
      ? [...enriched].sort((a, b) => orchestratorMessagePriority(a, passiveTriggerIds) - orchestratorMessagePriority(b, passiveTriggerIds) || a.createdAt.localeCompare(b.createdAt) || a.seq - b.seq)
      : enriched
    const projects = scope.type === 'orchestrator' && rows.some(row => isMeshGroup(row.threadId))
      ? []
      : (await db.project.listAll()).filter(project => project.enabled && (identity.role === 'orchestrator' || project.id === identity.projectId)).map(({ id, name, directory, remoteUrl }) => ({ id, name, directory, remoteUrl, repository: repositoryOf(remoteUrl) }))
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
    return async () => {
      stopped = true
      await Promise.allSettled([singlet.drain()])
    }
  },
  deliver: singlet('inbox:delivery', async () => {
    const settings = await setting.load()
    const notified = new Set<string>()
    const woken = new Set<string>()
    for (const message of await db.inbox.listDelivery()) {
      if (stopped)
        break
      const key = [message.type, message.projectId, message.supervisorId, message.ticketId].join(':')
      if (message.ticketId && (await db.ticket.findById(message.ticketId))?.paused)
        continue
      if (message.type === 'manager' && message.projectId && !(await db.project.findById(message.projectId))?.enabled)
        continue
      if (message.type === 'supervisor' && message.supervisorId && (await db.supervisor.findById(message.supervisorId))?.status !== 'active')
        continue
      if (message.kind === 'notice' && message.ticketId && message.triggerId && await triggerRouting.isContextOnly(message.triggerId, message.ticketId))
        continue
      if (notified.has(key))
        continue
      if ((message.deliveryState === 'failed' && message.nextRetryAt === null) || (message.nextRetryAt && message.nextRetryAt > new Date().toISOString()))
        continue
      try {
        const id = await recipient(message)
        if (!id)
          throw new Error('recipient_session_unavailable')
        const agent = await session.activate(id)
        if (stopped)
          break
        // 一条通知覆盖收件人当前所有待处理邮件，同一轮里不必为每条邮件重算一次。
        if (agent.status === 'idle' && !woken.has(id)) {
          woken.add(id)
          await inbox.notify(agent)
        }
        notified.add(key)
        if (message.deliveryState !== 'sent' || !message.deliveredAt)
          await db.inbox.resetDelivery(message.id)
      }
      catch (error) {
        if (stopped)
          break
        const reason = error instanceof Error ? error.message : String(error)
        const attempts = message.deliveryAttempts + 1
        const delay = Math.min(2 ** Math.min(attempts, 20), settings.deliveryRetryCeilingSeconds) * 1000
        await db.inbox.recordDeliveryFailure(message.id, reason, new Date(Date.now() + delay).toISOString())
        if (attempts >= settings.deliveryMaxAttempts)
          await db.inbox.markStalled(message.id, reason)
      }
    }
  }),
  deliverAnswers: singlet('inbox:answers', async () => {
    for (const message of await db.inbox.listAnswered()) {
      if (stopped)
        break
      if (!message.answer || (message.nextRetryAt && message.nextRetryAt > new Date().toISOString()))
        continue
      try {
        // 编排会话只收紧凑通知：答案落成一条邮件，由收件人自己 read_mailbox 取。
        if (message.origin !== 'worker') {
          await db.inbox.enqueueAnswer(message)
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
        // 还没派工的 Worker 先不收答案：等它跑起来的那一轮再送，别把记录直接改成 running。
        if (worker.status === 'queued')
          continue
        const ticket = message.ticketId ? await db.ticket.findById(message.ticketId) : undefined
        if (ticket && !['done', 'completed', 'cancelled'].includes(ticket.status)) {
          const decision = await authorization.recheck(ticket.id, { dedupe: true })
          if (!decision.allowed) {
            await authorization.notifyDenied(ticket.id, decision)
            await db.inbox.relayAnswer(message.id, `授权复核未通过（${authorizationReasonLabel(decision.reason)}），答案未送达 Worker`, new Date().toISOString())
            continue
          }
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
        if (attempts >= settings.deliveryMaxAttempts)
          await db.inbox.relayAnswer(message.id, `答案投递失败（${reason}）`, new Date().toISOString())
      }
    }
  }),
})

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
  return threadId?.startsWith('ds-bot:group:') ?? false
}

async function recipient(message: Message): Promise<string> {
  if (message.type === 'orchestrator')
    return session.create('orchestrator', {})
  if (message.type === 'manager' && message.projectId)
    return session.create('manager', { projectId: message.projectId })
  if (message.type === 'supervisor' && message.supervisorId)
    return session.create('supervisor', { supervisorId: message.supervisorId })
  throw new Error('invalid_inbox_recipient')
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
