import type { Selectable } from 'kysely'
import type { ChannelId, ChannelIdentity, ChannelRow, CollectOutcome, DeliveryResult, TriggerRow } from '@/channel/_shared/types'
import type { DB } from '@/database/types'
import type {
  AnswerPort,
  CollectContext,
  CollectPort,
  Cursor,
  DeliveryPort,
  FetchedPage,
  InboxRow,
  IngestPort,
  Receipt,
  StreamInput,
  ThreadRow,
  TicketRow,
  TriggerTarget,
} from '@/service/courier.types'
import type { TriggerDeliveryEntry } from '@/service/trigger-routing'
import type { TriggerReevaluationResult } from '@/types/trigger-trace'
import { channelTriggerRejection, channelTriggerStrength } from '@/channel/_shared/admission'
import { ChannelError, sanitizePlatformText } from '@/channel/_shared/error'
import { digest, identity, now, timestamp } from '@/channel/_shared/primitives'
import { repositoryAnswers, repositoryQuestion, repositoryReplies } from '@/channel/_shared/repository-answers'
import { isBotChannelId } from '@/channel/bot'
import { isChatChannelId } from '@/channel/chat/registry'
import { isGitChannelId } from '@/channel/git'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { isChannelAdministrator } from '@/service/admission'
import { authorization } from '@/service/authorization'
import { mainAgent } from '@/service/main-agent'
import { processing } from '@/service/processing'
import { setting } from '@/service/setting'
import { ticketMedia } from '@/service/ticket-media'
import { ticketTarget, triggerRouting } from '@/service/trigger-routing'
import { formatDeliveryError, formatDeliveryTarget } from '@/utils/display'
import { admissionReason } from '@/utils/disposition'
import { repositoryOf } from '@/utils/repository'
import { defineService } from '@/utils/service'

/** 没有活票的话题，最后一次活动超过这个时长就不再轮询（官方 POLL_HORIZON_MS）。 */
const POLL_HORIZON_MS = 14 * 24 * 3600_000

// 触发邮件 ID 使用历史收件人键，角色改名后重放仍命中同一封邮件。
const orchestratorDeliveryKey = 'main'

/** 做完的票：人再 @ 可以唤醒它，但它已经不占着这条话题。 */
const FINISHED_TICKET_STATUS: readonly TicketRow['status'][] = ['done']

/** 同话题投递串行化：同一时刻只允许一条在途，避免重复发言。 */
const publishing = new Map<string, Promise<void>>()

export const courier = defineService({
  async state<T>(channel: ChannelId, scope: string, name: string): Promise<T | undefined> {
    const row = await db.sourceState.find(channel, `${scope}:${name}`)
    return row ? JSON.parse(row.value) as T : undefined
  },
  async record(channel: ChannelId, scope: string, name: string, value: unknown): Promise<void> {
    await db.sourceState.set(channel, `${scope}:${name}`, JSON.stringify(value), now())
  },
  async pages(fetchPage: (page: number) => Promise<FetchedPage>): Promise<{ rows: ChannelRow[], notModified: boolean, etag: string | null }> {
    const rows: ChannelRow[] = []
    let etag: string | null = null
    for (let page = 1; ; page++) {
      const value = await fetchPage(page)
      if (page === 1) {
        if (value.notModified)
          return { rows: [], notModified: true, etag: value.etag ?? null }
        etag = value.etag ?? null
      }
      rows.push(...value.rows)
      if (value.rows.length < 100)
        return { rows, notModified: false, etag }
    }
  },
  page<T>(items: T[], offset: number, limit: number): { items: T[], next_offset: number | null } {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw new ChannelError('invalid_pagination')
    return { items: items.slice(offset, offset + limit), next_offset: offset + limit < items.length ? offset + limit : null }
  },
  async stream(input: StreamInput): Promise<void> {
    const cursor = await courier.state<Cursor>(input.channel, input.scope, `cursor:${input.name}`) ?? input.initial
    const startedAt = now()
    const value = await input.read(cursor)
    if (value.notModified)
      return
    const revisions: string[] = []
    let firstError: unknown
    for (const row of value.rows) {
      input.signal?.throwIfAborted()
      try {
        await input.accept(row)
      }
      catch (error) {
        if (input.signal?.aborted)
          throw error
        firstError ??= error
      }
      revisions.push(digest(row))
    }
    if (firstError)
      throw firstError
    const signature = digest(revisions.sort())
    const next: Cursor = { ...input.advance(cursor, value.rows, startedAt), signature, through: startedAt }
    if (value.etag !== undefined)
      next.etag = value.etag
    await courier.record(input.channel, input.scope, `cursor:${input.name}`, next)
  },
  /**
   * 触发邮件的收件人：有票跟着就投给票所在项目；没有票时按话题分诊结论投给主编排或项目。
   * 无论投给谁，都把话题已匹配的项目一起带上 —— 主编排据此知道该翻哪个项目的上下文，不必拿仓库名猜。
   */
  route(thread: ThreadRow, ticket: (Pick<TicketRow, 'id' | 'projectId'> & { mainAgentId?: string | null }) | null): TriggerTarget {
    if (ticket) {
      const owner = ticket.mainAgentId ?? thread.mainAgentId
      return { ...ticketTarget(ticket), ...(owner ? { mainAgentId: owner } : {}) }
    }
    const claimed = thread.triage === 'claimed' ? thread.projectId : null
    return { key: claimed ?? orchestratorDeliveryKey, type: claimed ? 'manager' : 'orchestrator', ...(thread.mainAgentId ? { mainAgentId: thread.mainAgentId } : {}), projectId: thread.projectId, ticketId: null }
  },
  /**
   * 一条触发在订阅里该投给谁。
   *
   * 人叫停的票保留订阅，但那条线已经停了：既不投递，也不借订阅把票拉回来。
   * 所以只剩已取消的票跟着时，人的话回主编排重新分诊 —— 那里的新活要重新接受；
   * 机器人和 CI 在同样的情况下只是上下文，不叫醒任何人。
   *
   * 一条话题可以先后跟过多张票（做完的那张不挡新活）。当前工作线是最后一张：
   * 只要还有活票跟着，人新的 @ 就归它，更早的终态票不能被一起拉起来变成两条并行的工作线。
   */
  recipients(input: { thread: ThreadRow, tickets: TicketRow[], human: boolean, mentioned: boolean, fresh: boolean, revive?: boolean }): { revive: { ticket: TicketRow, target: TriggerTarget }[], follow: { ticket: TicketRow, target: TriggerTarget }[], fallback: TriggerTarget | null } {
    const revive: { ticket: TicketRow, target: TriggerTarget }[] = []
    const follow: { ticket: TicketRow, target: TriggerTarget }[] = []
    const followers = input.tickets.filter(ticket => ticket.status !== 'cancelled')
    const current = followers.at(-1)
    const working = followers.some(ticket => !FINISHED_TICKET_STATUS.includes(ticket.status))
    for (const ticket of followers) {
      const target = courier.route(input.thread, ticket)
      if (FINISHED_TICKET_STATUS.includes(ticket.status)) {
        // 重读同一条旧 @ 不算新事实：只有第一次读到、或编辑后补上 @ 才唤醒。
        if (!working && (input.revive ?? input.fresh) && input.mentioned && ticket.id === current?.id)
          revive.push({ ticket, target })
        continue
      }
      follow.push({ ticket, target })
    }
    if (followers.length)
      return { revive, follow, fallback: null }
    // 判过 ignore 的话题不再打扰主编排，除非有人又 @ 了我们 —— 与未订阅话题的准入规则一致。
    const ignored = input.thread.triage === 'ignored' && !input.mentioned
    return { revive, follow, fallback: input.fresh && input.human && !ignored ? { key: orchestratorDeliveryKey, type: 'orchestrator', ...(input.thread.mainAgentId ? { mainAgentId: input.thread.mainAgentId } : {}), projectId: input.thread.projectId, ticketId: null } : null }
  },
  async ingest(port: IngestPort, thread: ThreadRow, row: ChannelRow, kind: 'open' | 'comment' | 'close', baseline: string, sourceKind: string): Promise<void> {
    const bots = await port.bots()
    const actorName = port.actor(row)
    const human = port.human(row, bots)
    const body = port.body(row)
    const mentioned = port.mentioned(body, bots)
    const mentionedOthers = port.mentionedOthers(body, bots)
    const at = port.at(row, kind)
    const id = `${thread.id}:${sourceKind}:${identity(row.id)}`
    // 采集游标回退 5 秒、靠确定性 id 去重：同一条消息会被反复重读。
    // 只有第一次读到的那条才算新消息 —— 重读既不是「人又说话了」，也不能再派一次工。
    // 编辑补 @ 是例外：mentioned 从 0 变 1 说明这条消息的语义变了，按新事实处理，
    // 否则 done 票上「先发评论、再编辑补 @」能过准入却唤不醒票。
    const previous = await db.trigger.findById(id)
    const fresh = !previous || (previous.mentioned === 0 && mentioned)
    const trigger = await db.trigger.ingest({ id, channelId: port.channel, threadId: thread.id, kind, actorName, human: Number(human), mentioned: Number(mentioned), text: body, url: port.url(row, sourceKind, thread), at, ref: port.ref(row) })
    const outcome = await evaluateTrigger(trigger, {
      thread,
      human,
      mentioned,
      mentionedOthers,
      text: body,
      historical: port.createdAt(row) < baseline,
      fresh,
      revive: fresh,
      reopen: false,
      liveOnly: false,
    })
    if (outcome.status === 'rejected' && mentioned && outcome.reason === admissionReason('not_administrator'))
      console.warn(`[${port.channel}:ingest] ${thread.url ?? thread.id} ${actorName} -> not_administrator`)
  },
  async reevaluate(triggerId: string): Promise<TriggerReevaluationResult> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger)
      throw new Error('trigger_not_found')
    if (!trigger.human)
      throw new Error('trigger_not_reevaluatable')
    if (await processing.isPaused())
      throw new Error('processing_paused')
    const rows = await db.inbox.listByTriggerIds([trigger.id])
    if (rows.some(row => row.kind === 'trigger' && row.status === 'pending' && row.releasedAt === null && !row.id.endsWith(':inbox:main:reassess')))
      return { triggerId: trigger.id, queued: false, already: true, outcome: 'already' }
    await db.inbox.cancelReassessment(trigger.id, now())
    await db.triggerRoute.reset(trigger.id)
    const outcome = await evaluateTrigger(trigger, {
      human: Boolean(trigger.human),
      mentioned: Boolean(trigger.mentioned),
      mentionedOthers: false,
      text: trigger.text,
      historical: false,
      fresh: true,
      revive: false,
      reopen: true,
      liveOnly: true,
    })
    return {
      triggerId: trigger.id,
      queued: outcome.status === 'delivered',
      already: false,
      outcome: outcome.status === 'delivered' ? 'queued' : outcome.status,
      ...(outcome.reason ? { reason: outcome.reason } : {}),
      ...(outcome.created ? { deliveries: outcome.created } : {}),
    }
  },
  async resumeDeferred(): Promise<number> {
    if (await processing.isPaused())
      return 0
    let resumed = 0
    for (const triggerId of await db.triggerDisposition.listDeferred()) {
      if (await processing.isPaused())
        break
      const trigger = await db.trigger.findById(triggerId)
      if (!trigger)
        continue
      try {
        const outcome = await evaluateTrigger(trigger, {
          human: Boolean(trigger.human),
          mentioned: Boolean(trigger.mentioned),
          mentionedOthers: false,
          text: trigger.text,
          historical: false,
          fresh: true,
          revive: true,
          reopen: true,
          liveOnly: false,
        })
        if (outcome.status !== 'deferred')
          resumed++
      }
      catch (error) {
        console.warn(`[supermesh:evaluation:resume] ${triggerId} -> ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return resumed
  },
  async answers(port: AnswerPort, thread: ThreadRow, row: ChannelRow, environment: ChannelIdentity, sourceKind: string): Promise<void> {
    if (thread.channelId !== port.channel || typeof row.body !== 'string')
      return
    const replies = repositoryReplies(row.body, environment.login)
    if (!replies.length || !(await port.admin(row)))
      return
    // 游标回退时不能拿原来有歧义的同一条评论，回答后来仅剩的问题。
    const previous = await db.trigger.findById(`${thread.id}:${sourceKind}:${identity(row.id)}`)
    if (previous?.text === row.body)
      return
    const at = timestamp(row.created_at ?? row.submitted_at)
    const scope = await port.scope(thread)
    const pending: InboxRow[] = []
    for (const ask of await db.inbox.listPendingAsk()) {
      if (ask.createdAt > at || (ask.threadId && ask.threadId !== thread.id))
        continue
      const trigger = ask.triggerId && await db.trigger.findById(ask.triggerId)
      if (!trigger || trigger.threadId !== thread.id)
        continue
      const receipt = await courier.state<Receipt>(port.channel, scope, `comment:${ask.id}`)
      if (receipt?.providerId !== environment.providerId)
        continue
      if (ask.ticketId) {
        const ticket = await db.ticket.findById(ask.ticketId)
        if (!ticket || ['done', 'cancelled'].includes(ticket.status))
          continue
      }
      pending.push(ask)
    }
    for (const [id, answer] of repositoryAnswers(replies, pending))
      await db.inbox.answerByUser(id, answer, now())
  },
  async publish<Resource>(port: DeliveryPort<Resource>, inboxId: string, signal?: AbortSignal): Promise<DeliveryResult> {
    if (await processing.isPaused())
      return { ok: false, reason: 'processing_paused' }
    const destination = async (row: InboxRow): Promise<{ thread: ThreadRow, target: Resource, project: { id: string }, trigger: TriggerRow }> => {
      if (row.type !== 'user' || !['notice', 'ask'].includes(row.kind) || !row.triggerId)
        throw new ChannelError('invalid_delivery')
      const trigger = await db.trigger.findById(row.triggerId)
      const thread = trigger && await db.thread.findById(trigger.threadId)
      if (!trigger || !thread?.url || thread.channelId !== port.channel || !['issue', 'pull'].includes(thread.kind) || (row.threadId && row.threadId !== thread.id))
        throw new ChannelError('no_reply_address')
      const target = await port.parse(thread.url)
      const ticket = row.ticketId ? await db.ticket.findById(row.ticketId) : undefined
      const project = await projectFor(port, thread, target, ticket?.projectId)
      if (row.ticketId) {
        if (row.kind === 'ask' && ticket && ['done', 'cancelled'].includes(ticket.status))
          throw new ChannelError('delivery_superseded')
        if (!ticket || ticket.projectId !== project.id)
          throw new ChannelError('scope_denied')
        if (ticket.paused)
          throw new ChannelError('human_paused')
        if (!(await db.ticketThread.listTicketIds(thread.id)).includes(ticket.id))
          throw new ChannelError('unsubscribed_thread')
      }
      return { thread, target, project, trigger }
    }
    const deliver = async (): Promise<DeliveryResult> => {
      let row = await db.inbox.findById(inboxId)
      if (!row)
        return { ok: false, reason: 'unknown_delivery' }
      if (row.status === 'done')
        return { ok: true }
      if (row.status === 'cancelled')
        return { ok: false, reason: 'delivery_superseded' }
      let posting = false
      try {
        const { thread, target, project } = await destination(row)
        const environment = await port.probe(project.id, signal)
        const scope = port.scope(target)
        const legacyMarker = `<!-- supermesh:${row.id} -->`
        let marker = row.kind === 'ask' ? `<!-- supermesh:${digest(row.id)} -->` : legacyMarker
        const receipt = await courier.state<Receipt>(port.channel, scope, `comment:${row.id}`)
        if (receipt) {
          if (receipt.providerId !== environment.providerId || (receipt.marker !== marker && receipt.marker !== legacyMarker))
            throw new ChannelError('managed_comment_mismatch')
          await db.inbox.resetDelivery(row.id, now())
          if (row.kind === 'notice')
            await db.inbox.markDone(row.id, now())
          return { ok: true, remoteId: receipt.remoteId }
        }
        if (row.nextRetryAt && row.nextRetryAt > now())
          return { ok: false, reason: 'retry_pending' }
        for (const previous of await db.inbox.listOutgoing()) {
          // 永久失败的行若继续挡路，会把同一话题后续回复永久堵死。
          if (previous.id === row.id || previous.seq >= row.seq || previous.ticketId !== row.ticketId || previous.status !== 'pending' || (previous.deliveryState !== 'sending' && previous.deliveryError !== 'publishing'))
            continue
          const priorThread = previous.threadId ?? (previous.triggerId ? (await db.trigger.findById(previous.triggerId))?.threadId : undefined)
          if (priorThread === thread.id && !(await courier.state<Receipt>(port.channel, scope, `comment:${previous.id}`))) {
            await courier.blocked(row, 'earlier_delivery_pending')
            return { ok: false, reason: 'earlier_delivery_pending' }
          }
        }
        const comments = await port.comments(target, signal)
        const existing = comments.filter(comment => port.authorId(comment) === environment.providerId && (port.body(comment).includes(marker) || port.body(comment).includes(legacyMarker)))
        if (existing.length > 1)
          throw new ChannelError('ambiguous_delivery')
        let remote = existing[0]
        if (remote && port.body(remote).includes(legacyMarker))
          marker = legacyMarker
        if (!remote) {
          if ((row.deliveryState === 'failed' && row.nextRetryAt === null) || row.deliveryState === 'sending' || row.deliveryError === 'publishing') {
            await db.inbox.markStalled(row.id, 'transport_unknown')
            return { ok: false, reason: 'transport_unknown' }
          }
          const current = await db.inbox.findById(row.id)
          if (!current || current.status !== 'pending' || current.type !== row.type || current.kind !== row.kind)
            return { ok: false, reason: 'delivery_superseded' }
          const { trigger } = await destination(current)
          await db.inbox.markSending(row.id)
          posting = true
          let body = row.kind === 'ask' ? repositoryQuestion(row.message, environment.login) : row.message
          if (row.replyPurpose === 'result' && row.ticketId) {
            const ticketId = row.ticketId
            const publicOrigin = setting.publicBaseUrl()?.trim().replace(/\/+$/, '')
            if (publicOrigin) {
              const resultLink = `${publicOrigin}/#/result/${encodeURIComponent(ticketId)}`
              const extraLines: string[] = []
              if (!body.includes(resultLink))
                extraLines.push(`查看完整交付结果：[${ticketId}](${resultLink})`)
              const mediaRows = await db.ticketMedia.listByTicket(ticketId).catch(() => [])
              const imageLinks = mediaRows
                .filter(item => item.kind === 'image')
                .slice(0, 4)
                .map(item => `![${item.caption || item.name}](${publicOrigin}/api/supermesh/ticket/${encodeURIComponent(ticketId)}/media/${encodeURIComponent(item.id)})`)
              if (imageLinks.length)
                extraLines.push(...imageLinks)
              if (extraLines.length)
                body = `${body}\n\n${extraLines.join('\n')}`
            }
          }
          remote = await port.post(target, `${body}\n\n${marker}`, signal, { triggerId: trigger.id, triggerUrl: trigger.url })
        }
        if (port.authorId(remote) !== environment.providerId || !port.body(remote).includes(marker))
          throw new ChannelError('managed_comment_mismatch')
        const result = { remoteId: identity(remote.id), providerId: environment.providerId, marker, url: port.commentUrl(remote, target) }
        await courier.record(port.channel, scope, `comment:${row.id}`, result)
        await db.inbox.resetDelivery(row.id, now())
        if (row.kind === 'notice')
          await db.inbox.markDone(row.id, now())
        return { ok: true, remoteId: result.remoteId }
      }
      catch (error) {
        const code = courier.failureCode(error)
        const reason = courier.failure(error, port.detail)
        if (posting && !['rate_limited', 'forbidden', 'not_found', 'not_logged_in', 'remote_rejected'].includes(code)) {
          await courier.stall(row, reason)
        }
        else if (!['human_paused', 'project_disabled', 'channel_disabled', 'retry_pending', ...port.skipReasons].includes(code)) {
          row = (await db.inbox.findById(row.id))!
          const settings = await setting.load()
          const attempts = row.deliveryAttempts + (posting ? 0 : 1)
          if (attempts >= settings.deliveryMaxAttempts) {
            await courier.stall(row, reason)
          }
          else {
            const seconds = courier.retryDelay(error, attempts, settings.deliveryRetryCeilingSeconds)
            const nextRetryAt = new Date(Date.now() + seconds * 1000).toISOString()
            if (posting)
              await db.inbox.recordAttemptFailure(row.id, reason, nextRetryAt)
            else
              await db.inbox.recordDeliveryFailure(row.id, reason, nextRetryAt)
          }
        }
        if (signal?.aborted)
          throw error
        return { ok: false, reason: posting && code === 'interrupted' ? 'transport_unknown' : reason }
      }
    }
    return singlet.immediate(`${port.channel}:exclusive:publish:${inboxId}`, async () => {
      const row = await db.inbox.findById(inboxId)
      const trigger = row?.triggerId ? await db.trigger.findById(row.triggerId) : undefined
      const key = `${port.channel}:${trigger ? trigger.threadId : inboxId}`
      const previous = publishing.get(key) ?? Promise.resolve()
      const task = previous.then(deliver)
      const barrier = task.then(() => undefined, () => undefined)
      publishing.set(key, barrier)
      try {
        return await task
      }
      finally {
        if (publishing.get(key) === barrier)
          publishing.delete(key)
      }
    })
  },
  /**
   * 被同话题更早的在途回复挡住：记一次失败，到上限就 stall 并通知编排。
   *
   * 排队保护自己不能静默：排在前面那条一旦永远送不出去，后面的回复必须让编排知道没到，
   * 否则工具早就回过 queued，人却一直等一条永远不来的消息。
   */
  async blocked(row: InboxRow, reason: string): Promise<void> {
    if (row.status !== 'pending')
      return
    const settings = await setting.load()
    const attempts = row.deliveryAttempts + 1
    if (attempts >= settings.deliveryMaxAttempts) {
      await courier.stall(row, reason)
      return
    }
    const seconds = Math.min(2 ** attempts, settings.deliveryRetryCeilingSeconds)
    await db.inbox.recordDeliveryFailure(row.id, reason, new Date(Date.now() + seconds * 1000).toISOString())
  },
  /**
   * reply_channel 只回 queued；投递耗尽后必须通知编排，否则人不会知道回复没送到。
   */
  async stall(row: InboxRow, reason: string): Promise<void> {
    await db.inbox.markStalled(row.id, reason)
    if (row.type !== 'user')
      return
    const target = await deliveryTargetSuffix(row)
    const stallTarget = row.origin === 'reception' && !row.projectId ? 'reception' : (row.projectId ? 'manager' : 'orchestrator')
    await db.inbox.enqueue({
      id: `supermesh:reply-failed:${row.id}`,
      type: stallTarget,
      mainAgentId: row.mainAgentId,
      projectId: row.projectId,
      origin: 'system',
      kind: 'notice',
      ticketId: row.ticketId,
      threadId: row.threadId,
      triggerId: row.triggerId,
      title: '回复没有送达',
      message: `这条回复没能发到渠道（${reason}）：${row.message}${target}`,
    }).catch(() => undefined)
  },
  async flush<Resource>(port: DeliveryPort<Resource>, signal?: AbortSignal): Promise<({ id: string } & DeliveryResult)[]> {
    signal?.throwIfAborted()
    if (await processing.isPaused())
      return []
    if (!(await db.channel.findById(port.channel))?.enabled)
      return []
    const results: ({ id: string } & DeliveryResult)[] = []
    for (const row of await db.inbox.listOutgoing()) {
      signal?.throwIfAborted()
      if (row.status !== 'pending' || (row.deliveryState === 'failed' && row.nextRetryAt === null))
        continue
      const trigger = row.triggerId && await db.trigger.findById(row.triggerId)
      if (trigger && trigger.channelId === port.channel)
        results.push({ id: row.id, ...await courier.publish(port, row.id, signal) })
    }
    return results
  },
  async harvest(port: CollectPort, signal?: AbortSignal): Promise<CollectOutcome[]> {
    signal?.throwIfAborted()
    if (!(await db.channel.findById(port.channel))?.enabled)
      return []
    const results: CollectOutcome[] = []
    for (const project of await db.project.listAll()) {
      signal?.throwIfAborted()
      if (!project.enabled || !(await port.scopes(project)).length)
        continue
      const outcome = await courier.collect(port, project.id, undefined, signal)
      if (!outcome.ok)
        port.onFailure?.(project, outcome.reason ?? 'channel_operation_failed')
      results.push(outcome)
    }
    return results
  },
  async collect(port: CollectPort, projectId: string, branch?: string, signal?: AbortSignal): Promise<CollectOutcome> {
    if (branch) {
      await port.collectBranch(projectId, branch, signal)
      return { projectId, ok: true }
    }
    return singlet.immediate(`${port.channel}:exclusive:collect:${projectId}`, async () => {
      const errors: string[] = []
      let project: Selectable<DB['project']> | undefined
      const fail: CollectContext['fail'] = (error, step) => {
        if (signal?.aborted)
          throw error
        errors.push(courier.reason(error, port.detail, step))
      }
      const attempt: CollectContext['attempt'] = async (step, operation) => {
        signal?.throwIfAborted()
        try {
          await operation()
        }
        catch (error) {
          fail(error, step)
        }
      }
      await attempt('probe', async () => {
        project = await port.project(projectId)
        const scopes = await port.scopes(project)
        if (!scopes.length)
          throw new ChannelError('unknown_repository')
        for (const requested of scopes) {
          await attempt('probe', async () => {
            const { scope, environment } = await port.probe(projectId, requested, signal)
            const baseline = await courier.state<string>(port.channel, scope, 'baseline') ?? now()
            await courier.record(port.channel, scope, 'baseline', baseline)
            await attempt('collect', () => port.collect({
              channel: port.channel,
              projectId,
              scope,
              baseline,
              environment,
              attempt,
              fail,
            }, signal))
          })
        }
      })
      // probe 失败时作用域解析不出来，仍要按项目记录状态，否则整条采集链无声消失。
      if (port.status && project)
        await courier.record(port.channel, projectId, 'collection_status', { ok: !errors.length, reasons: [...new Set(errors)], collectedAt: now() })
      return errors.length ? { projectId, ok: false, reason: [...new Set(errors)].join(',') } : { projectId, ok: true }
    })
  },
  async polled(ticketIds: string[], updatedAt: string | null, at = Date.now()): Promise<boolean> {
    if (!ticketIds.length)
      return true
    const tickets = await Promise.all(ticketIds.map(id => db.ticket.findById(id)))
    if (tickets.some(ticket => !!ticket && !['done', 'cancelled'].includes(ticket.status)))
      return true
    const times = [updatedAt ?? '', ...tickets.map(ticket => ticket?.endedAt ?? '')].map(value => Date.parse(value)).filter(Number.isFinite)
    return times.length > 0 && at - Math.max(...times) < POLL_HORIZON_MS
  },
  /** 失败分类码：重试、跳过和终态判断只看它；给人看的原因由 failure() 拼出平台明细。 */
  failureCode(error: unknown): string {
    if (error instanceof ChannelError)
      return error.code
    if (error instanceof Error)
      return error.name === 'AbortError' ? 'interrupted' : 'transport_unknown'
    return 'transport_unknown'
  },
  failure(error: unknown, detail: boolean): string {
    if (error instanceof ChannelError)
      return formatChannelFailure(error)
    if (error instanceof Error) {
      if (error.name === 'AbortError')
        return 'interrupted'
      const message = detail ? formatDeliveryError(sanitizePlatformText(error.message)) : undefined
      return message ? `transport_unknown(${message})` : 'transport_unknown'
    }
    return 'transport_unknown'
  },
  /** 采集失败要能定位到步骤或接口：错误自带位置优先，其次用调用方给的步骤名。 */
  reason(error: unknown, detail: boolean, step?: string): string {
    const code = courier.failure(error, detail)
    const place = error instanceof ChannelError ? error.location : undefined
    const located = place ?? step
    return located ? `${code}:${located}` : code
  },
  retryDelay(error: unknown, attempts: number, ceiling: number): number {
    return Math.max(error instanceof ChannelError ? error.retryAfterSeconds ?? 0 : 0, Math.min(ceiling, 2 ** Math.max(1, attempts)))
  },
})

/** 一条对外回复的失败原因：分类码在前，平台码和脱敏后的原话在后，能直接看出是窗口过期、权限还是网络。 */
function formatChannelFailure(error: ChannelError): string {
  const head = error.hint ? `${error.code}(${error.hint})` : error.code
  const codes = error.platform?.code ? `[${error.platform.code}]` : ''
  const raw = error.platform?.text ? `${head}${codes} ${error.platform.text}` : `${head}${codes}`
  return formatDeliveryError(raw) ?? `${head}${codes}`
}

interface TriggerEvaluationInput {
  human: boolean
  mentioned: boolean
  mentionedOthers: boolean
  text: string
  historical: boolean
  fresh: boolean
  revive: boolean
  reopen: boolean
  liveOnly: boolean
  thread?: ThreadRow
}

interface TriggerEvaluationOutcome {
  status: 'delivered' | 'rejected' | 'skipped' | 'deferred'
  reason?: string
  created: number
}

async function evaluateTrigger(trigger: TriggerRow, input: TriggerEvaluationInput): Promise<TriggerEvaluationOutcome> {
  if (await processing.isPaused()) {
    await triggerRouting.recordDeferred(trigger.id)
    return { status: 'deferred', created: 0 }
  }
  const thread = input.thread ?? await db.thread.findById(trigger.threadId)
  if (!thread)
    return { status: 'skipped', reason: '话题不存在', created: 0 }
  if (trigger.kind === 'ci')
    return evaluateCiTrigger(trigger, thread, input)
  if (isChatChannelId(trigger.channelId) || isBotChannelId(trigger.channelId))
    return evaluateChatTrigger(trigger, thread, input)
  return evaluateGitTrigger(trigger, thread, input)
}

async function evaluateCiTrigger(trigger: TriggerRow, thread: ThreadRow, input: TriggerEvaluationInput): Promise<TriggerEvaluationOutcome> {
  await triggerRouting.recordAdmitted(trigger.id, '检查结果变化，进入关联工单评估', now())
  const deliveries: TriggerDeliveryEntry[] = []
  for (const ticketId of await db.ticketThread.listTicketIds(thread.id)) {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || !triggerRouting.isLiveTicket(ticket))
      continue
    deliveries.push({
      target: ticketTarget(ticket),
      inboxId: `${trigger.id}:ticket:${ticketId}`,
      origin: 'system',
      kind: 'notice',
      title: trigger.text,
      message: trigger.text,
      threadId: thread.id,
      reason: `发给工单 ${ticketId} 的项目编排`,
    })
  }
  if (!deliveries.length) {
    await triggerRouting.recordEvaluationSkipped(trigger.id, '没有可接收该变化的工单', now())
    return { status: 'skipped', reason: '没有可接收该变化的工单', created: 0 }
  }
  const delivered = await triggerRouting.deliver(trigger.id, deliveries, undefined, now(), { reopen: input.reopen })
  return { status: 'delivered', created: delivered.created }
}

async function evaluateChatTrigger(trigger: TriggerRow, thread: ThreadRow, input: TriggerEvaluationInput): Promise<TriggerEvaluationOutcome> {
  if (trigger.ref !== 'passive_batch' && thread.triage === 'ignored' && !trigger.mentioned) {
    await triggerRouting.recordRejected(trigger.id, 'ignored_thread', now())
    return { status: 'rejected', reason: admissionReason('ignored_thread'), created: 0 }
  }
  const passedReason = trigger.ref === 'passive_batch'
    ? '群聊旁听聚合，进入评估'
    : trigger.mentioned ? '群聊 @ 提及，通过渠道准入' : '私聊消息，通过渠道准入'
  await triggerRouting.recordAdmitted(trigger.id, passedReason, now())
  if (trigger.ref !== 'passive_batch' && await triggerRouting.dispatchToSubscribedTickets(trigger.id, thread, thread.title, input.text))
    return { status: 'delivered', created: 1 }
  const mainAgentId = thread.mainAgentId ?? undefined
  let projectId = thread.projectId
  if (isBotChannelId(trigger.channelId)) {
    const meta = await courier.state<{ chatId?: string }>(trigger.channelId as ChannelId, 'trigger_meta', trigger.id)
    if (meta?.chatId?.startsWith('room:'))
      projectId = null
  }
  const inboxId = `${trigger.id}:inbox:reception`
  const delivered = await triggerRouting.deliver(trigger.id, [{
    target: { key: 'reception', type: 'reception', ...(mainAgentId ? { mainAgentId } : {}), projectId, ticketId: null },
    inboxId,
    origin: 'channel',
    kind: 'trigger',
    message: input.text,
    title: thread.title,
    threadId: thread.id,
    reason: trigger.ref === 'passive_batch' ? '群聊旁听聚合，发给主编排评估' : '发给主编排评估归属',
  }], '进入评估：主编排', now(), { reopen: input.reopen })
  return delivered.created
    ? { status: 'delivered', created: delivered.created }
    : { status: 'skipped', reason: '没有可投递的目标，未进入评估', created: 0 }
}

async function evaluateGitTrigger(trigger: TriggerRow, initialThread: ThreadRow, input: TriggerEvaluationInput): Promise<TriggerEvaluationOutcome> {
  let thread = initialThread
  const links = await db.ticketThread.listByThread(thread.id)
  const subscriptions = links.filter(link => link.relation !== 'context').map(link => link.ticketId)
  const relationByTicket = new Map(links.map(link => [link.ticketId, link.relation]))
  const { inferred } = await setting.load()
  const accounts = await db.channelAccount.findByChannel(trigger.channelId)
  const actor = (trigger.actorName ?? '').toLowerCase()
  const self = actor !== '' && accounts.some(account => account.role === 'bot' && account.name.toLowerCase() === actor)
  const admin = await isChannelAdministrator(trigger.channelId, trigger.actorName)
  const admission = {
    self,
    human: input.human,
    historical: input.historical,
    subscribed: subscriptions.length > 0,
    admin,
    mentioned: input.mentioned,
    mentionedOthers: input.mentionedOthers,
    kind: trigger.kind,
    issue: thread.kind === 'issue',
    ignored: thread.triage === 'ignored',
    inferred,
  }
  const strength = channelTriggerStrength(admission)
  if (!strength) {
    const rejection = channelTriggerRejection(admission) ?? 'rejected'
    await triggerRouting.recordRejected(trigger.id, rejection, now())
    return { status: 'rejected', reason: admissionReason(rejection), created: 0 }
  }
  const passedReason = admission.self
    ? '自己新建的 Issue，回到主编排处理'
    : admission.subscribed
      ? admission.human && admission.admin
        ? admission.mentioned ? '已订阅话题上的管理员 @ 提及跟进' : '已订阅话题上的管理员跟进'
        : admission.mentioned ? '已订阅话题上的 @ 提及跟进' : '已订阅话题上的消息跟进'
      : admission.mentioned && admin
        ? '管理员 @ 提及，进入评估'
        : '管理员新建话题，按自动分诊规则进入评估'
  await triggerRouting.recordAdmitted(trigger.id, passedReason, now())
  let resolvedMainAgentId = thread.mainAgentId ?? null
  if (!resolvedMainAgentId && isGitChannelId(trigger.channelId)) {
    const boundProject = thread.projectId ? await db.project.findById(thread.projectId) : undefined
    const boundRepos = thread.projectId ? await db.repository.listByProject(thread.projectId) : []
    const classified = await mainAgent.classifyGitTrigger({
      projectId: thread.projectId,
      projectName: boundProject?.name ?? null,
      repository: repositoryOf(thread.url ?? boundRepos.find(repo => repo.remoteUrl)?.remoteUrl ?? null),
      threadTitle: thread.title,
      body: input.text,
    })
    resolvedMainAgentId = classified.mainAgentId
    await db.thread.bindMainAgent(thread.id, resolvedMainAgentId)
    thread = { ...thread, mainAgentId: resolvedMainAgentId }
  }
  const deliveries = new Map<string, TriggerDeliveryEntry>()
  const offer = (target: TriggerTarget, reason: string, extra?: { kind?: 'trigger' | 'notice', title?: string }): void => {
    if (!deliveries.has(target.key))
      deliveries.set(target.key, { target: { ...target, ...(target.mainAgentId ?? resolvedMainAgentId ? { mainAgentId: target.mainAgentId ?? resolvedMainAgentId } : {}) }, origin: 'channel', kind: extra?.kind ?? 'trigger', message: input.text, title: extra?.title ?? thread.title, threadId: thread.id, reason })
  }
  const pendingClaims: string[] = []
  const contextTickets: TicketRow[] = []
  for (const link of links) {
    if (link.relation !== 'context')
      continue
    const ticket = await db.ticket.findById(link.ticketId)
    if (ticket && triggerRouting.isLiveTicket(ticket))
      contextTickets.push(ticket)
  }
  const offerContext = (): void => {
    for (const ticket of contextTickets)
      offer(ticketTarget(ticket), `仅上下文投递：${ticket.id}`, { kind: 'notice', title: `仅上下文 · ${thread.title}` })
  }
  const current = await triggerRouting.state(trigger.id)
  const state = current?.state
  const requeued = Boolean(state?.requeued)
  if (subscriptions.length) {
    let tickets = (await Promise.all(subscriptions.map(ticketId => db.ticket.findById(ticketId))))
      .filter((ticket): ticket is TicketRow => ticket !== undefined)
    if (input.liveOnly)
      tickets = tickets.filter(ticket => triggerRouting.isLiveTicket(ticket))
    const plan = courier.recipients({ thread, tickets, human: input.human, mentioned: input.mentioned, fresh: input.fresh, revive: input.revive })
    if (!state) {
      const fanout = [
        ...plan.revive.map(item => ({ ticketId: item.ticket.id, role: 'revive' as const, relation: relationByTicket.get(item.ticket.id) ?? 'followed' as const })),
        ...plan.follow.map(item => ({ ticketId: item.ticket.id, role: 'follow' as const, relation: relationByTicket.get(item.ticket.id) ?? 'followed' as const })),
        ...contextTickets.map(ticket => ({ ticketId: ticket.id, role: 'follow' as const, relation: 'context' as const })),
      ]
      if (fanout.length)
        await triggerRouting.recordFanout(trigger.id, fanout)
    }
    const returned = new Set(state?.handbacks?.map(item => item.ticketId))
    const allowed = (ticketId: string): boolean => {
      if (state?.requeued)
        return false
      return !state || (state.fanout.includes(ticketId) && !returned.has(ticketId))
    }
    for (const { ticket, target } of plan.revive.filter(item => allowed(item.ticket.id))) {
      const decision = await authorization.recheck(ticket.id)
      if (!decision.allowed) {
        await authorization.notifyDenied(ticket.id, decision)
        continue
      }
      if (!(await db.ticket.revive(ticket.id, trigger.at)))
        continue
      if (input.human)
        await ticketMedia.ingestFromText(ticket.id, input.text, { sourceTriggerId: trigger.id, createdAt: trigger.at }).catch(() => undefined)
      await db.worker.queue(ticket.id, ticket.projectId, undefined, false, 'human')
      offer(target, `发给工单 ${ticket.id} 的项目编排，并重新唤醒该工单`)
      pendingClaims.push(ticket.id)
    }
    for (const { ticket, target } of plan.follow.filter(item => allowed(item.ticket.id))) {
      if (input.human)
        await ticketMedia.ingestFromText(ticket.id, input.text, { sourceTriggerId: trigger.id, createdAt: trigger.at }).catch(() => undefined)
      if (input.fresh && input.human && trigger.kind === 'comment') {
        if (trigger.channelId === 'github' && ticket.status === 'ready' && !ticket.paused) {
          const decision = await authorization.recheck(ticket.id)
          if (!decision.allowed)
            await authorization.notifyDenied(ticket.id, decision)
          else
            await db.worker.queue(ticket.id, ticket.projectId, undefined, false, 'human').catch(() => undefined)
        }
        if (ticket.status === 'ready' && !ticket.paused)
          pendingClaims.push(ticket.id)
      }
      offer(target, `发给工单 ${ticket.id} 的项目编排`)
    }
    if (plan.fallback)
      offer(plan.fallback, '发给主编排评估归属')
    if (!state)
      offerContext()
  }
  else {
    if (!state && contextTickets.length) {
      await triggerRouting.recordFanout(trigger.id, contextTickets.map(ticket => ({ ticketId: ticket.id, role: 'follow' as const, relation: 'context' as const })))
      offerContext()
    }
    const target: TriggerTarget = strength === 'self'
      ? { key: orchestratorDeliveryKey, type: 'orchestrator', mainAgentId: resolvedMainAgentId, projectId: thread.projectId, ticketId: null }
      : courier.route(thread, null)
    offer(target, strength === 'self'
      ? '发给主编排（自己创建的 Issue）'
      : target.type === 'orchestrator' ? '发给主编排评估归属' : '发给项目编排处理')
  }
  if (deliveries.size) {
    const delivered = await triggerRouting.deliver(trigger.id, [...deliveries.values()], undefined, now(), { reopen: input.reopen })
    for (const ticketId of pendingClaims)
      await triggerRouting.claim(ticketId, trigger.id)
    return { status: 'delivered', created: delivered.created }
  }
  if (input.fresh)
    await triggerRouting.recordEvaluationSkipped(trigger.id, requeued ? '该触发已交回重新评估，不再投递给原工单' : '没有可投递的目标，未进入评估', now())
  return { status: 'skipped', reason: requeued ? '该触发已交回重新评估，不再投递给原工单' : '没有可投递的目标，未进入评估', created: 0 }
}

/** 失败回报里点名目标会话：人不用再翻宿主日志才知道是哪个群。 */
async function deliveryTargetSuffix(row: InboxRow): Promise<string> {
  const thread = row.threadId
    ? await db.thread.findById(row.threadId)
    : (row.triggerId ? await db.trigger.findById(row.triggerId).then(trigger => trigger ? db.thread.findById(trigger.threadId) : undefined) : undefined)
  return thread ? `\n目标会话：${formatDeliveryTarget(thread)}` : ''
}

/** 话题仓库对不上任何项目时把两边地址写进失败原因，否则回复只会停在 unknown_repository，看不出差在哪。 */
async function projectFor<Resource>(port: DeliveryPort<Resource>, thread: ThreadRow, target: Resource, ticketProjectId?: string): Promise<{ id: string }> {
  let project: { id: string } | undefined
  try {
    project = await port.projectFor(target, ticketProjectId)
  }
  catch (error) {
    if (!(error instanceof ChannelError) || error.code !== 'unknown_repository')
      throw error
  }
  if (project)
    return project
  const boundRepos = thread.projectId ? await db.repository.listByProject(thread.projectId) : []
  const remoteList = boundRepos.map(repo => repo.remoteUrl).filter(Boolean).join(', ')
  const scope = port.scope(target)
  throw new ChannelError('unknown_repository', undefined, undefined, remoteList ? `话题仓库 ${scope} 与项目远端地址 ${remoteList} 不一致` : `话题仓库 ${scope} 未登记为项目`)
}
