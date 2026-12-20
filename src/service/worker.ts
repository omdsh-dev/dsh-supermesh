import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { Selectable } from 'kysely'
import type { InboxRow } from '@/database/inbox-roles'
import type { DB, WorkerPriority } from '@/database/types'
import type { TransientFailure } from '@/utils/worker-retry'
import { randomUUID } from 'node:crypto'
import { joinAssistantStreamText } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { getServerContext } from 'dsh-h3/utils'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { archive } from '@/service/archive'
import { authorization, authorizationDenialMessage } from '@/service/authorization'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { formatWorkerDispatchPrompt } from '@/service/worker.prompt'
import { worktree } from '@/service/worktree'
import { PROJECT_CHECKOUT, worktreeBranch } from '@/utils/branch'
import { defineService } from '@/utils/service'
import { decideTransientRetry, MAX_TRANSIENT_RETRIES } from '@/utils/worker-retry'
import { canStartWorker, countWorkerSlots, normalizeWorkerPriority } from '@/utils/worker-slots'

const eventQueues = new Map<string, Promise<void>>()
let recoveryId = randomUUID()
let stopped = false
let observing = false
let slotTail: Promise<void> = Promise.resolve()
let slotActive = 0

/** 终态：不再派工、不再投递、授权已收回。 */
const closed = (ticket: Selectable<DB['ticket']>): boolean => ticket.status === 'done' || ticket.status === 'completed' || ticket.status === 'cancelled'

async function withSlotLock<T>(work: () => Promise<T>): Promise<T> {
  const previous = slotTail
  let release!: () => void
  slotTail = new Promise<void>((resolve) => {
    release = resolve
  })
  slotActive++
  await previous
  try {
    return await work()
  }
  finally {
    slotActive--
    release()
  }
}

async function yieldBackgroundSlot(): Promise<boolean> {
  const ctx = getServerContext<Context>(server)
  const running = (await db.worker.listRunning())
    .filter(worker => normalizeWorkerPriority(worker.priority) === 'background')
    .sort((left, right) => {
      const settledLeft = left.reportState === 'ready' || left.reportState === 'failed' ? 1 : 0
      const settledRight = right.reportState === 'ready' || right.reportState === 'failed' ? 1 : 0
      return settledLeft - settledRight
        || (right.startedAt ?? right.createdAt).localeCompare(left.startedAt ?? left.createdAt)
        || right.createdAt.localeCompare(left.createdAt)
        || right.id.localeCompare(left.id)
    })
  for (const candidate of running) {
    const now = new Date().toISOString()
    const ticket = await db.ticket.findById(candidate.ticketId)
    if (!ticket || closed(ticket)) {
      await db.worker.end(candidate.id, 'stopped', now)
      return true
    }
    let agent: Agent | null = null
    try {
      agent = await session.lookup(candidate.id)
    }
    catch {
      agent = null
    }
    try {
      if (agent) {
        await session.cancel(candidate.id, false)
        await agent.whenIdle()
      }
      await db.worker.requeue(candidate.id)
      await db.ticket.setOpenStatus(ticket.id, 'queued', now)
      ctx.logger.info('supermesh: worker %s yielded its slot for human priority (ticket=%s)', candidate.id, candidate.ticketId)
      return true
    }
    catch (error) {
      ctx.logger.warn('supermesh: unable to yield background worker %s: %s', candidate.id, error instanceof Error ? error.message : String(error))
    }
  }
  return false
}

async function resumeWithPriority(
  id: string,
  at: string,
  options: { priority?: WorkerPriority, direct?: { current: Selectable<DB['worker']>, project: Selectable<DB['project']> }, allowOverCap?: boolean } = {},
): Promise<boolean> {
  return withSlotLock(async () => {
    const current = await db.worker.findById(id)
    if (!current || current.status !== 'ended')
      return false
    const priority = options.priority ?? normalizeWorkerPriority(current.priority)
    if (priority === 'human' && current.priority !== 'human')
      await db.worker.setPriority(id, 'human')
    const settings = await setting.load()
    let running = await db.worker.listRunning()
    if (!canStartWorker(priority, countWorkerSlots(running), settings) && priority === 'human' && running.some(worker => worker.id !== id && normalizeWorkerPriority(worker.priority) === 'background')) {
      if (await yieldBackgroundSlot())
        running = await db.worker.listRunning()
    }
    if (!canStartWorker(priority, countWorkerSlots(running), settings) && !options.allowOverCap)
      return false
    return db.worker.resume(id, at, options.direct)
  })
}

/** 重派复用同一个会话时只发这句：完整派工指令已经在会话里，不要再铺一遍。 */
const RESUME_NOTE = '恢复继续：会话里已有完整派工指令，不要重做已经做过的步骤。先核对目录、git 历史与渠道的当前事实，再决定下一步；不要重复开 PR 或发布评论。'
const DISPATCH_REMINDER_DELAY_MS = 60_000
const dispatchNoticeId = (ticketId: string): string => `supermesh:dispatch:${ticketId}`

/**
 * 票进终态后回收它名下所有已结束的 Worker：会话归档、.agents/worktrees 下的工作树删除，并留下审计日志。
 * 结单即视为任务完成，删除工作树不再以有没有未提交改动为前提；未结单的票只归档干净的专用会话。
 */
const archiveEndedWorkers = singlet(
  (ticketId: string) => `worker:archive:${ticketId}`,
  async (ticketId: string): Promise<void> => {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      return
    const finished = closed(ticket)
    const project = finished ? await db.project.findById(ticket.projectId) : undefined
    const ctx = getServerContext<Context>(server)
    for (const current of await db.worker.listByTicket(ticketId)) {
      if (current.status !== 'ended' || !current.startedAt)
        continue
      if (!finished && !(await session.isDedicatedWorker(current.id).catch(() => false)))
        continue
      const archived = await archive.session(current.id, finished ? { force: true } : undefined).catch((error: unknown) => {
        ctx.logger.warn('supermesh: archiving worker %s failed: %s', current.id, error instanceof Error ? error.message : String(error))
        return false
      })
      if (archived)
        ctx.logger.info('supermesh: reclaimed worker session ticket=%s session=%s at=%s', ticketId, current.id, new Date().toISOString())
      if (!finished || !project || !current.worktree || current.branch === PROJECT_CHECKOUT)
        continue
      // 工作树可能被新一轮复用：还有没结束的记录指着它就不能删。
      if (await db.worker.hasActiveWorktree(current.worktree, current.id))
        continue
      const reclaimed = await worktree.reclaim(project.directory, current.worktree).catch(() => null)
      if (!reclaimed || (!reclaimed.path && !reclaimed.missing))
        continue
      await db.worker.update(current.id, { worktree: null })
      if (reclaimed.path)
        ctx.logger.info('supermesh: reclaimed worker worktree ticket=%s session=%s path=%s at=%s', ticketId, current.id, reclaimed.path, new Date().toISOString())
    }
  },
)

const finish = singlet(
  (current: Selectable<DB['worker']>) => `worker:finish:${current.id}`,
  async (current: Selectable<DB['worker']>, reason?: 'failed' | 'stopped'): Promise<void> => {
    // 观察事件与后台回收可能同时到达：已经结束的 Worker 不再重复结单、重复通知。
    const worker = await db.worker.findById(current.id)
    if (!worker || worker.status === 'ended')
      return
    const asks = (await db.inbox.listByTicket(worker.ticketId)).filter(message => message.kind === 'ask' && message.workerId === worker.id)
    if (!reason) {
      if (asks.some(isOpenAsk)) {
        await deferWhileWaiting(worker)
        return
      }
      const answered = asks.filter(message => message.answer)
      if (answered.length) {
        const receipts = await session.receipts(worker.id)
        if (answered.some(message => !receipts.some(receipt => receipt.requestId === `supermesh:answer:${message.id}`))) {
          await deferWhileWaiting(worker)
          return
        }
      }
    }
    if (stopped)
      return
    // 投递侧可能在结算读取之后把这一轮重新续上（send 与回合结束并发）：
    // 还有回合在跑或排队时不能结束记录，否则续发的消息没有收尾方，票会卡住。
    const activity = await session.activity(worker.id).catch(() => null)
    if (stopped || !activity || activity.running || activity.queued)
      return
    const now = new Date().toISOString()
    await db.worker.setBackgroundUntil(worker.id, null)
    await db.worker.end(worker.id, reason ?? (worker.reportState === 'failed' ? 'failed' : 'completed'), now)
    const ticket = await db.ticket.findById(worker.ticketId)
    if (ticket && !closed(ticket)) {
      if (ticket.prState === 'merged' || ticket.prState === 'closed')
        await finishTicket(ticket.id, 'done', now, now)
      else if (!reason && worker.reportState === 'dropped')
        await finishTicket(ticket.id, 'completed', now, now)
      else if (!reason && worker.reportState === 'ready')
        await settleReady(ticket, now)
      else
        await db.ticket.setOpenStatus(ticket.id, 'idle', now)
    }
    const ended = await db.ticket.findById(worker.ticketId)
    // 只有票真正终结才归档会话。票还在 review / idle 时，后续的 review 意见要复用这个 worker，
    // 会话一旦归档，resolve 就返回 null，下一轮会直接以 unknown_session 失败。
    if (ended && closed(ended))
      await archiveEndedWorkers(ended.id)
    await notifyRouter(worker, reason)
  },
)

async function retryOrFail(current: Selectable<DB['worker']>, failure: TransientFailure): Promise<void> {
  const worker = await db.worker.findById(current.id)
  if (!worker || worker.status !== 'running')
    return
  const activity = await session.activity(worker.id).catch(() => null)
  if (activity && (activity.running || activity.queued))
    return
  const ticket = await db.ticket.findById(worker.ticketId)
  if (!ticket || closed(ticket) || ticket.paused || ticket.prState === 'merged' || ticket.prState === 'closed') {
    await finish(worker, 'failed')
    return
  }
  const asks = (await db.inbox.listByTicket(ticket.id)).filter(message => message.kind === 'ask' && message.workerId === worker.id && isOpenAsk(message))
  const decision = asks.length > 0
    ? { kind: 'fail' as const }
    : decideTransientRetry({ attempts: worker.retryAttempts, failure, now: Date.now() })
  if (decision.kind === 'fail') {
    await finish(worker, 'failed')
    return
  }
  await db.worker.scheduleRetry(worker.id, decision.attempt, decision.retryAt)
}

async function dispatchRetry(worker: Selectable<DB['worker']>, ticket: Selectable<DB['ticket']>, project: Selectable<DB['project']>, now: string): Promise<void> {
  const retryAt = worker.retryAt
  if (!retryAt || !(await db.worker.claimRetry(worker.id, now)))
    return
  try {
    const workspace = await session.workerWorkspace(project)
    if (!workspace.sessionIds.includes(SessionId(worker.id)))
      throw new Error('worker_workspace_conflict')
    const agent = await session.activate(worker.id)
    const direct = worker.branch === PROJECT_CHECKOUT
    if (!direct) {
      if (!worker.worktree || !worker.branch)
        throw new Error('worker_workspace_conflict')
      await worktree.resume(agent, project.directory, worker.worktree, worker.branch, true)
    }
    if (stopped) {
      await db.worker.restoreRetry(worker.id, retryAt)
      return
    }
    const activity = await session.activity(worker.id).catch(() => null)
    if (!activity || activity.background) {
      await db.worker.restoreRetry(worker.id, retryAt)
      return
    }
    if (activity.running || activity.queued)
      return
    const latestWorker = await db.worker.findById(worker.id)
    const latestTicket = await db.ticket.findById(ticket.id)
    if (!latestWorker || latestWorker.status !== 'running' || !latestTicket || latestTicket.paused || closed(latestTicket) || latestTicket.prState === 'merged' || latestTicket.prState === 'closed') {
      await db.worker.restoreRetry(worker.id, retryAt)
      return
    }
    await session.send(worker.id, RESUME_NOTE, 'queue', `supermesh:retry:${worker.id}:${worker.retryAttempts}:${randomUUID()}`)
  }
  catch (error) {
    if (stopped) {
      await db.worker.restoreRetry(worker.id, retryAt)
      return
    }
    getServerContext<Context>(server).logger.warn('supermesh: retry dispatch for worker %s failed: %s', worker.id, error instanceof Error ? error.message : String(error))
    await finish(worker, 'failed')
  }
}

export const worker = defineService({
  start(): () => Promise<void> {
    if (singlet.busy('worker:slots') || eventQueues.size || slotActive > 0)
      throw new Error('worker_busy')
    stopped = false
    observing = true
    recoveryId = randomUUID()
    return async () => {
      stopped = true
      observing = false
      const slotPending = (): boolean => slotActive > 0
      while (singlet.keys().some(key => key.startsWith('worker:')) || eventQueues.size || slotPending())
        await Promise.allSettled([singlet.drain(), slotTail, ...[...eventQueues.values()]])
    }
  },
  async resumeOnInput(agent: Agent, signal: AbortSignal, owner: boolean): Promise<{ allowed: boolean, notice?: string }> {
    const id = agent.session.id
    await eventQueues.get(id)
    if (stopped || signal.aborted)
      return { allowed: false }
    const identity = await session.resolve(id)
    if (identity?.role !== 'worker' || identity.workerId !== id || !identity.ticketId || !identity.projectId)
      return { allowed: false, notice: owner ? '当前执行会话没有可继续的 Worker 身份；请让项目编排重新派工。' : undefined }
    const ticket = await db.ticket.findById(identity.ticketId)
    if (!ticket)
      return { allowed: false, notice: owner ? '工单不存在，Worker 不能继续执行。' : undefined }
    if (closed(ticket)) {
      const status = ticket.status === 'cancelled' ? '已取消' : '已结束'
      const next = ticket.status === 'cancelled'
        ? '请在来源话题重新发起，由主编排重新分诊或让项目编排新建工单。'
        : '请回到来源话题重新唤起工单，或让项目编排新建工单。'
      return { allowed: false, notice: owner ? `工单 ${ticket.id} ${status}（${ticket.status}），Worker 不能继续执行或修改外部状态。${next}` : undefined }
    }
    const worker = await db.worker.findById(id)
    if (!worker)
      return { allowed: false, notice: owner ? `工单 ${ticket.id} 的 Worker 记录不存在；请让项目编排重新派工。` : undefined }
    if (worker.status !== 'ended') {
      if (owner)
        await db.worker.clearRetry(id, true)
      return { allowed: true }
    }
    if (!owner)
      return { allowed: false }
    const current = await db.worker.findDirectExecution(id)
    if (!current)
      return { allowed: false, notice: await directInputNotice(ticket, worker, identity.projectId) }
    const project = await db.project.findById(identity.projectId)
    if (!project?.enabled)
      return { allowed: false, notice: await directInputNotice(ticket, worker, identity.projectId) }
    try {
      if (!(await session.workerWorkspace(project)).sessionIds.includes(id))
        return { allowed: false, notice: await directInputNotice(ticket, worker, identity.projectId) }
    }
    catch {
      return { allowed: false, notice: `工单 ${ticket.id} 的项目工作区不可用；请修复工作区后再试，或让项目编排重新派工。` }
    }
    const ctx = getServerContext<Context>(server)
    if (current.worktree && current.branch) {
      try {
        await worktree.verify(project.directory, current.worktree, current.branch)
      }
      catch {
        return { allowed: false, notice: `工单 ${ticket.id} 的工作树或分支已变化，不能继续执行；请让项目编排重新派工。` }
      }
    }
    else if (current.branch !== PROJECT_CHECKOUT || current.worktree) {
      return { allowed: false, notice: `工单 ${ticket.id} 的执行环境不完整，不能继续执行；请让项目编排重新派工。` }
    }
    if (stopped || signal.aborted || session.isArchived(id) || ctx.agents.get(id) !== agent || ctx.workingDirectory.get(agent.session) !== (current.worktree ?? project.directory))
      return { allowed: false, notice: owner ? `工单 ${ticket.id} 的执行会话状态已变化，不能继续执行；请让项目编排重新派工后再试。` : undefined }
    const decision = await authorization.recheck(ticket.id, { dedupe: true })
    if (!decision.allowed) {
      await authorization.notifyDenied(ticket.id, decision)
      return { allowed: false, notice: owner ? authorizationDenialMessage(ticket.id, decision.reason) : undefined }
    }
    if (!(await resumeWithPriority(id, new Date().toISOString(), { priority: 'human', direct: { current, project }, allowOverCap: true }))) {
      const latest = await db.worker.findById(id)
      const latestTicket = await db.ticket.findById(ticket.id)
      if (latest?.status !== 'ended' && latestTicket && !closed(latestTicket))
        return { allowed: true }
      return { allowed: false, notice: await directInputNotice(ticket, worker, identity.projectId) }
    }
    return { allowed: true }
  },
  async notifyDispatch(ticketId: string, input: { origin: 'orchestrator' | 'supervisor', supervisorId?: string | null, message?: string }): Promise<InboxRow> {
    const ticket = await db.ticket.requireOpen(ticketId)
    return queueDispatchNotice(ticket, input)
  },
  async queuePriority(ticketId: string): Promise<WorkerPriority> {
    if (await db.inbox.hasPendingHumanTrigger(ticketId))
      return 'human'
    const latestTrigger = await db.trigger.findLatestByTicket(ticketId)
    if (!latestTrigger || latestTrigger.human !== 1)
      return 'background'
    const workers = await db.worker.listByTicket(ticketId)
    if (!workers.length)
      return 'human'
    const latestWorker = [...workers].sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id))[0]!
    const cutoff = latestWorker.endedAt ?? latestWorker.createdAt
    return latestTrigger.at > cutoff ? 'human' : 'background'
  },
  async resume(id: string, at = new Date().toISOString(), options: { priority?: WorkerPriority, allowOverCap?: boolean } = {}): Promise<boolean> {
    return resumeWithPriority(id, at, options)
  },
  reconcile: singlet('worker:slots', async () => {
    return withSlotLock(async () => {
      const settings = await setting.load()
      for (const worker of await db.worker.listRunning()) {
        if (stopped)
          break
        const ticket = await db.ticket.findById(worker.ticketId)
        if (!ticket) {
          await db.worker.end(worker.id, 'stopped', new Date().toISOString())
          continue
        }
        // 票进终态就是授权收回：必须结束它的 running Worker，否则它会一直占着槽位继续推代码。
        if (closed(ticket)) {
        // 冷会话没有可打断的回合：为它 resume 一个 Agent 只会留下一条永远等不到下一步的 steer。
          if (await session.lookup(worker.id))
            await session.send(worker.id, `票 ${ticket.id} 已${ticket.status === 'cancelled' ? '取消' : '完成'}，本次授权已收回：立即停手，不要再提交、推送或开 PR。`, 'interrupt').catch(() => undefined)
          await db.worker.end(worker.id, 'stopped', new Date().toISOString())
          await archiveEndedWorkers(ticket.id)
          continue
        }
        if (ticket.prState === 'merged' || ticket.prState === 'closed') {
          const now = new Date().toISOString()
          await db.worker.end(worker.id, 'stopped', now)
          await finishTicket(ticket.id, 'done', now, now)
          continue
        }
        if (ticket.paused)
          continue
        if (worker.retryAt)
          continue
        const activity = await session.activity(worker.id).catch(() => null)
        if (!activity || activity.running || activity.background || activity.queued)
          continue
        // 本轮刚启动时，会话里可能还只有上一轮的事件，最后活动时间远早于 startedAt。
        // 只按会话历史判活会让新一轮在若干毫秒内被判死，所以 startedAt 也给一段宽限。
        const started = worker.startedAt ? Date.parse(worker.startedAt) : Number.NaN
        if (Number.isFinite(started) && Date.now() - started < 120_000)
          continue
        const last = await session.lastActivity(worker.id)
        if (last && Date.now() - last < 120_000)
          continue
        const now = new Date().toISOString()
        await db.worker.end(worker.id, worker.reportState === 'ready' ? 'completed' : 'stopped', now)
        if (worker.reportState === 'ready')
          await settleReady(ticket, now)
        else
          await db.ticket.setOpenStatus(ticket.id, 'idle', now)
      }
      // 新票的派工通知由编排 dispatch_manager 发出；超过等待窗口仍没有派工通知的才兜底提醒一次。
      for (const queued of await db.ticket.listFiltered({ status: 'queued' })) {
        if (stopped)
          break
        await remindMissedDispatch(queued)
      }
      let counts = countWorkerSlots(await db.worker.listRunning())
      // 只有显式排队的 Worker 会被派工：dispatch_worker / retry_ticket / 渠道上的新事实。
      // 按 id 去重，同一个 worker 派两次会重复投递 prompt。
      const queueable = new Map<string, Selectable<DB['worker']>>()
      for (const worker of await db.worker.listQueued())
        queueable.set(worker.id, worker)
      const rotated = new Set<string>()
      for (const worker of queueable.values()) {
        if (stopped)
          break
        // 同一 tick 里前面的分支可能已经把它派出去，只派仍然在排队的。
        const current = await db.worker.findById(worker.id)
        if (!current || current.status !== 'queued')
          continue
        const priority = normalizeWorkerPriority(current.priority)
        const ticket = await db.ticket.findById(worker.ticketId)
        if (!ticket || closed(ticket)) {
          await db.worker.end(worker.id, 'stopped', new Date().toISOString())
          continue
        }
        if (ticket.prState === 'merged' || ticket.prState === 'closed') {
          const now = new Date().toISOString()
          await db.worker.end(worker.id, 'stopped', now)
          await finishTicket(ticket.id, 'done', now, now)
          continue
        }
        if (ticket.paused)
          continue
        if (await blockedByDependency(ticket.id))
          continue
        if ((await db.inbox.listByTicket(ticket.id)).some(message => isOpenAsk(message) && message.workerId === worker.id))
          continue
        if (!canStartWorker(priority, counts, settings) && !(priority === 'human' && counts.backgroundRunning > 0))
          continue
        const decision = await authorization.recheck(ticket.id, { dedupe: true })
        if (!decision.allowed) {
          await authorization.notifyDenied(ticket.id, decision)
          continue
        }
        const project = await db.project.findById(ticket.projectId)
        if (!project) {
          await db.ticket.setPrepareError(ticket.id, 'project_not_found', new Date().toISOString())
          continue
        }
        const direct = worker.branch === PROJECT_CHECKOUT
        if (direct && await db.worker.projectCheckoutBusy(project.id, worker.id))
          continue
        if (!canStartWorker(priority, counts, settings)) {
          if (priority === 'human' && counts.backgroundRunning > 0 && await yieldBackgroundSlot())
            counts = countWorkerSlots(await db.worker.listRunning())
          if (!canStartWorker(priority, counts, settings))
            continue
        }
        let started = false
        let createdSession = false
        try {
          const workspace = await session.workerWorkspace(project)
          if (!project.enabled)
            continue
          const existing = await session.resolve(worker.id)
          if (!existing) {
            if (session.isArchived(worker.id)) {
              if (worker.worktree)
                await worktree.waitForCleanup(SessionId(worker.id))
              throw new Error('session_identity_conflict')
            }
            await session.create('worker', { sessionId: worker.id, ticketId: ticket.id, projectId: project.id })
            createdSession = true
            if (stopped)
              throw new Error('worker_stopped')
          }
          // 复用同一 worker 时上一轮会话已 end-seed；prompt 的契约是「先显式恢复会话再投递」，
          // 不在这里恢复，后面的 send 只会进空气，Worker 永远收不到这一轮的 prompt。
          const agent = await session.activate(worker.id)
          if (!workspace.sessionIds.includes(agent.session.id))
            throw new Error('worker_workspace_conflict')
          if (!direct && worker.worktree && worker.branch) {
            await worktree.resume(agent, project.directory, worker.worktree, worker.branch, true)
          }
          else if (!direct) {
          // 没有工作树就补建：绝不退回项目主 clone，一票一树的隔离不能靠降级实现。
            const created = await worktree.create(agent, worker.branch ?? worktreeBranch(ticket.title, ticket.id))
            await db.worker.update(worker.id, { branch: created.branch, worktree: created.worktree })
          }
          if (stopped)
            throw new Error('worker_stopped')
          const threads = await db.ticketThread.listByTicket(ticket.id)
          const sources = await Promise.all(threads.map(async (link) => {
            const [thread, latest] = await Promise.all([
              db.thread.findById(link.threadId),
              db.trigger.findLatestByThread(link.threadId),
            ])
            return { threadId: link.threadId, thread, latest }
          }))
          // 完整派工指令只在会话里还没有派工记录时发一次。重派（dispatch_worker / retry_ticket /
          // 渠道新事实 / 重启恢复）复用同一个会话，Worker 已经读过票号、标题、执行配置和来源，
          // 再铺一遍只会让它重读范围，甚至把已经做过的外部动作再做一次。
          const dispatched = Boolean(existing) && await session.dispatched(worker.id)
          const prompt = formatWorkerDispatchPrompt({
            ticket,
            worktree: !direct,
            settings,
            sources,
            dispatched,
            recoveryNote: worker.recoveryNote,
            resumeNote: RESUME_NOTE,
          }, await references.load())
          const now = new Date().toISOString()
          if (!(await db.worker.start(worker.id, now)))
            continue
          await db.ticket.start(ticket.id, now, now)
          counts = priority === 'human'
            ? { ...counts, humanRunning: counts.humanRunning + 1 }
            : { ...counts, backgroundRunning: counts.backgroundRunning + 1 }
          started = true
          // requestId 必须每次派工唯一：会话控制器按 rpcId 去重（hasPromptRequest），
          // 固定 id 会让重派工被静默吞掉，worker 置 running 却收不到任何 prompt。
          await session.send(worker.id, prompt, 'queue', `supermesh:worker:${worker.id}:${randomUUID()}`)
        }
        catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          const now = new Date().toISOString()
          // 会话相关的失败（已归档 / id 被占）只有换新 worker 记录才能恢复：
          // 老 id 的会话归档后既激活不了、也建不了同 id。
          if (reason === 'unknown_session' || reason === 'session_identity_conflict') {
            if (started) {
              counts = priority === 'human'
                ? { ...counts, humanRunning: Math.max(0, counts.humanRunning - 1) }
                : { ...counts, backgroundRunning: Math.max(0, counts.backgroundRunning - 1) }
            }
            await db.worker.end(worker.id, 'stopped', now)
            const replacement = await db.worker.queue(ticket.id, ticket.projectId, worker.branch ?? undefined, true, priority).catch(() => undefined)
            if (replacement && !rotated.has(ticket.id)) {
              rotated.add(ticket.id)
              queueable.set(replacement.id, replacement)
            }
            if (stopped)
              break
            continue
          }
          if (started) {
            await session.stop(worker.id).catch(() => undefined)
            counts = priority === 'human'
              ? { ...counts, humanRunning: Math.max(0, counts.humanRunning - 1) }
              : { ...counts, backgroundRunning: Math.max(0, counts.backgroundRunning - 1) }
          }
          const neverDispatched = createdSession
            ? !(await session.dispatched(worker.id).catch(() => true))
            : !started && !(await session.dispatched(worker.id).catch(() => true))
          if (neverDispatched)
            await archive.session(worker.id, { force: true }).catch(() => undefined)
          // 派工没成：结束这条 worker 记录，票退回 queued 并留下原因。不自动重试 ——
          // 每轮扫描重撞同一个失败只会刷屏，原因留在票面上，由编排 dispatch_worker 显式重派。
          await db.worker.end(worker.id, 'failed', now)
          const latest = await db.ticket.findById(ticket.id)
          if (latest && latest.prState === 'merged' && !closed(latest))
            await finishTicket(latest.id, 'done', now, now)
          else if (await db.ticket.setOpenStatus(ticket.id, 'queued', now))
            await db.ticket.setPrepareError(ticket.id, reason, now)
          await notifyDispatchFailure(ticket.id, reason, now)
          if (stopped)
            break
        }
      }
    })
  }),

  reconcileBackground: singlet('worker:background', async () => {
    const now = new Date().toISOString()
    for (const worker of await db.worker.listRunning()) {
      if (stopped)
        break
      if (!worker.backgroundUntil)
        continue
      const ticket = await db.ticket.findById(worker.ticketId)
      if (!ticket || closed(ticket) || ticket.paused || session.isArchived(worker.id))
        continue
      const activity = await session.activity(worker.id)
      const expired = worker.backgroundUntil <= now
      if (!expired && (activity.running || activity.background || activity.queued))
        continue
      if (expired)
        await session.stop(worker.id)
      await finish(worker, expired ? 'stopped' : undefined)
    }
  }),
  reconcileRetries: singlet('worker:retries', async () => {
    const now = new Date().toISOString()
    for (const worker of await db.worker.listPendingRetries()) {
      if (stopped)
        break
      const ticket = await db.ticket.findById(worker.ticketId)
      if (!ticket || closed(ticket)) {
        await db.worker.end(worker.id, 'stopped', now)
        if (ticket)
          await archiveEndedWorkers(ticket.id)
        continue
      }
      if (ticket.paused) {
        await db.worker.clearRetry(worker.id)
        await db.worker.end(worker.id, 'stopped', now)
        await db.ticket.setOpenStatus(ticket.id, 'idle', now)
        continue
      }
      if (ticket.prState === 'merged' || ticket.prState === 'closed') {
        await db.worker.clearRetry(worker.id)
        await db.worker.end(worker.id, 'stopped', now)
        await finishTicket(ticket.id, 'done', now, now)
        continue
      }
      if (!worker.retryAt || worker.retryAt > now)
        continue
      if (worker.retryAttempts >= MAX_TRANSIENT_RETRIES) {
        await finish(worker, 'failed')
        continue
      }
      const project = await db.project.findById(ticket.projectId)
      if (!project) {
        await finish(worker, 'failed')
        continue
      }
      if (!project.enabled)
        continue
      if (session.isArchived(worker.id)) {
        await db.worker.end(worker.id, 'stopped', now)
        await db.ticket.setOpenStatus(ticket.id, 'idle', now)
        continue
      }
      const activity = await session.activity(worker.id).catch(() => null)
      if (!activity || activity.running || activity.background || activity.queued)
        continue
      const asks = await db.inbox.listByTicket(ticket.id)
      if (asks.some(message => isOpenAsk(message) && message.workerId === worker.id))
        continue
      const decision = await authorization.recheck(ticket.id, { dedupe: true })
      if (!decision.allowed) {
        await authorization.notifyDenied(ticket.id, decision)
        await db.worker.clearRetry(worker.id)
        await db.worker.end(worker.id, 'stopped', now)
        await db.ticket.setOpenStatus(ticket.id, 'idle', now)
        continue
      }
      await dispatchRetry(worker, ticket, project, now)
    }
  }),
  async cancelPendingRetry(ticketId: string): Promise<void> {
    const now = new Date().toISOString()
    for (const current of await db.worker.listByTicket(ticketId)) {
      if (current.status !== 'running' || !current.retryAt)
        continue
      await db.worker.clearRetry(current.id)
      await db.worker.end(current.id, 'stopped', now)
      await db.ticket.setOpenStatus(ticketId, 'idle', now)
    }
  },
  archiveSessions: archiveEndedWorkers,
  cancel: singlet(
    (ticketId: string) => `worker:cancel:${ticketId}`,
    async (ticketId: string): Promise<void> => {
      const now = new Date().toISOString()
      for (const current of await db.worker.listByTicket(ticketId)) {
        if (current.status === 'ended')
          continue
        await session.stop(current.id).catch(() => undefined)
        await db.worker.end(current.id, 'stopped', now)
      }
    },
  ),
  /** 事实结单的兜底：改动请求已经合并 / 关闭的票不再需要 Worker，直接收掉。 */
  rescue: singlet('worker:rescue', async () => {
    for (const ticket of await db.ticket.listOpen()) {
      if (stopped)
        break
      if (ticket.status !== 'idle' || (ticket.prState !== 'merged' && ticket.prState !== 'closed'))
        continue
      const now = new Date().toISOString()
      await finishTicket(ticket.id, 'done', now, now)
    }
  }),
  recover: singlet('worker:recovery', async () => {
    for (const previous of await db.worker.listFailedRestores()) {
      if (stopped)
        break
      try {
        await restoreInterruptedWorker(previous)
      }
      catch (error) {
        getServerContext<Context>(server).logger.warn('supermesh: cannot verify interrupted worker %s: %s', previous.id, error instanceof Error ? error.message : String(error))
      }
    }
    for (const worker of await db.worker.listRunning()) {
      if (stopped)
        break
      const ticket = await db.ticket.findById(worker.ticketId)
      if (!ticket)
        continue
      if (closed(ticket)) {
        if (await session.lookup(worker.id))
          await session.stop(worker.id)
        await db.worker.end(worker.id, 'stopped', new Date().toISOString())
        await archiveEndedWorkers(ticket.id)
        continue
      }
      if (ticket.paused)
        continue
      try {
        const project = await db.project.findById(ticket.projectId)
        if (ticket.prState === 'merged' || ticket.prState === 'closed') {
          await db.worker.end(worker.id, 'stopped', new Date().toISOString())
          await finishTicket(ticket.id, 'done', new Date().toISOString(), new Date().toISOString())
          continue
        }
        if (session.isArchived(worker.id)) {
          await db.worker.end(worker.id, 'stopped', new Date().toISOString())
          continue
        }
        if (!project)
          throw new Error('project_not_found')
        const workspace = await session.workerWorkspace(project)
        if (!project.enabled)
          continue
        if (!(await session.resolve(worker.id)))
          throw new Error('worker_session_unavailable')
        const decision = await authorization.recheck(ticket.id, { dedupe: true })
        if (!decision.allowed) {
          const endedAt = new Date().toISOString()
          await db.worker.end(worker.id, 'stopped', endedAt)
          await db.ticket.setOpenStatus(ticket.id, 'idle', endedAt)
          await authorization.notifyDenied(ticket.id, decision)
          continue
        }
        // 会话里还没有派工记录：上次在投递前就中断了。退回 queued 让派工补发完整指令，
        // 只发恢复提示会让它连票号都不知道。
        if (!(await session.dispatched(worker.id))) {
          await db.worker.requeue(worker.id)
          continue
        }
        const last = (await session.history(worker.id)).events.findLast(event => event.type === 'turn/end' || event.type === 'turn/start')
        if (last?.type === 'turn/end') {
          const reason = last.data.reason
          if (reason.kind === 'aborted' && reason.reason.kind !== 'disposed') {
            await db.worker.end(worker.id, 'stopped', new Date().toISOString())
            await db.ticket.setOpenStatus(ticket.id, 'idle', new Date().toISOString())
            continue
          }
          if (reason.kind === 'error') {
            if (!worker.retryAt)
              await retryOrFail(worker, reason.error)
            continue
          }
          if (worker.retryAt || worker.retryAttempts > 0) {
            await db.worker.clearRetry(worker.id, true)
            worker.retryAt = null
            worker.retryAttempts = 0
          }
        }
        if (worker.retryAt)
          continue
        const asks = await db.inbox.listByTicket(ticket.id)
        if (asks.some(message => isOpenAsk(message) && message.workerId === worker.id))
          continue
        if (!workspace.sessionIds.includes(SessionId(worker.id)))
          throw new Error('worker_workspace_conflict')
        const agent = await session.activate(worker.id)
        if (worker.worktree && worker.branch)
          await worktree.resume(agent, project.directory, worker.worktree, worker.branch)
        const activity = await session.activity(worker.id)
        if (activity.background && !worker.backgroundUntil) {
          const settings = await setting.load()
          await db.worker.setBackgroundUntil(worker.id, new Date(Date.now() + Math.min(30, settings.backgroundLimitMinutes) * 60000).toISOString())
        }
        if (activity.background)
          continue
        if (worker.backgroundUntil)
          await db.worker.setBackgroundUntil(worker.id, null)
        if (activity.running || stopped)
          continue
        const latest = await db.ticket.findById(ticket.id)
        if (!latest || latest.paused || closed(latest) || latest.prState === 'closed' || latest.prState === 'merged' || (await db.worker.findById(worker.id))?.status !== 'running' || session.isArchived(worker.id))
          continue
        const note = '运行已恢复。先检查目录、git 历史与渠道的当前事实，再决定是否重做外部动作；不要重复开 PR 或发布评论。'
        await session.send(worker.id, note, 'recover', `supermesh:recovery:${worker.id}:${recoveryId}`)
        if (latest.prepareError)
          await db.ticket.setPrepareError(ticket.id, null, new Date().toISOString())
        await db.worker.setRecoveryNote(worker.id, note)
      }
      catch (error) {
        if (stopped)
          break
        const now = new Date().toISOString()
        const latest = await db.ticket.findById(ticket.id)
        if (latest && (closed(latest) || latest.prState === 'merged')) {
          if (latest.prState === 'merged' && !closed(latest))
            await finishTicket(latest.id, 'done', now, now)
          await db.worker.end(worker.id, 'stopped', now)
          continue
        }
        const current = await db.worker.findById(worker.id)
        if (!current || current.status !== 'running' || !latest || closed(latest))
          continue
        await db.ticket.setPrepareError(ticket.id, error instanceof Error ? error.message : String(error), now, { workerId: worker.id })
      }
    }
    // 历史结单票的遗留工作树：启动补一次回收，规则与结单一致（已合并、已结单、已取消）。
    const staleTickets = new Set<string>()
    for (const worker of await db.worker.listEndedWorktrees()) {
      if (stopped)
        break
      const ticket = await db.ticket.findById(worker.ticketId)
      if (ticket && closed(ticket))
        staleTickets.add(ticket.id)
    }
    for (const ticketId of staleTickets)
      await archiveEndedWorkers(ticketId)
  }),
  observe: singlet(
    source => `worker:event:${source.id}`,
    async (source: Session, event: SessionEvent): Promise<void> => {
      if (!observing || stopped || event.type !== 'turn/end')
        return
      // 宿主卸载和崩溃补写的回合边界不是工单的终态。
      if (event.data.reason.kind === 'interrupted' || (event.data.reason.kind === 'aborted' && event.data.reason.reason.kind === 'disposed'))
        return
      const previous = eventQueues.get(source.id) ?? Promise.resolve()
      const action = (): Promise<void> => stopped
        ? Promise.resolve()
        : (async () => {
            // cancel 只停当前回合：回合作废，Worker 会话留着，后续 send 还能继续。
            if (event.data.reason.kind === 'aborted' && event.data.reason.reason.kind === 'hook' && event.data.reason.reason.reason === 'supermesh_cancel')
              return
            const identity = await session.resolve(source.id)
            if (!identity || identity.role !== 'worker' || !identity.workerId)
              return
            const current = await db.worker.findById(identity.workerId)
            if (!current || current.status !== 'running')
              return
            const activity = await session.activity(current.id)
            if (activity.background) {
              const settings = await setting.load()
              if (!current.backgroundUntil)
                await db.worker.setBackgroundUntil(current.id, new Date(Date.now() + Math.min(30, settings.backgroundLimitMinutes) * 60000).toISOString())
              return
            }
            if (activity.running || activity.queued)
              return
            if (event.data.reason.kind === 'error') {
              await retryOrFail(current, event.data.reason.error)
              return
            }
            await finish(current, event.data.reason.kind === 'aborted' ? 'stopped' : undefined)
          })()
      const current = previous.then(action, action).finally(() => {
        if (eventQueues.get(source.id) === current)
          eventQueues.delete(source.id)
      })
      eventQueues.set(source.id, current)
      return current
    },
  ),
})

/**
 * 报 ready 的落点：票归属某个变更请求就等人审，没有就是正常完成。
 * 没有 PR 可审的票不该停在 review，也不该退回 idle 等一个永远不会来的触发。
 */
async function settleReady(ticket: Selectable<DB['ticket']>, now: string): Promise<void> {
  if (await db.ticket.hasPullRequest(ticket.id))
    await db.ticket.setOpenStatus(ticket.id, 'review', now)
  else
    await finishTicket(ticket.id, 'completed', now, now)
}

async function restoreInterruptedWorker(previous: Selectable<DB['worker']>): Promise<void> {
  const { id, ticketId, branch, worktree: target, endedAt } = previous
  if (!branch || !target || !endedAt || session.isArchived(id) || await blockedByDependency(ticketId))
    return
  const identity = await session.resolve(id)
  if (identity?.role !== 'worker' || identity.workerId !== id || identity.ticketId !== ticketId || !identity.projectId)
    return
  const project = await db.project.findById(identity.projectId)
  if (!project?.enabled || !(await session.workerWorkspace(project)).sessionIds.includes(SessionId(id)))
    return
  if (!await session.dispatched(id))
    return
  await worktree.verify(project.directory, target, branch)
  const { events } = await session.history(id)
  const last = events.findLast(event => event.type === 'turn/end' || event.type === 'turn/start')
  if (last?.type !== 'turn/end' || !(last.time <= Date.parse(endedAt)))
    return
  const reason = last.data.reason
  if (reason.kind !== 'interrupted' && !(reason.kind === 'aborted' && reason.reason.kind === 'disposed'))
    return
  const activity = await session.activity(id)
  if (activity.running || activity.background || activity.queued || stopped || session.isArchived(id))
    return
  const decision = await authorization.recheck(ticketId, { dedupe: true })
  if (!decision.allowed) {
    await authorization.notifyDenied(ticketId, decision)
    return
  }
  await db.worker.claimFailedRestore(previous, project.id)
}

async function blockedByDependency(ticketId: string): Promise<boolean> {
  const links = await db.ticketLink.listDependsOn(ticketId)
  if (!links.length)
    return false
  for (const link of links) {
    const related = await db.ticket.findById(link.relatedId)
    if (!related || closed(related))
      continue
    return true
  }
  return false
}

async function directInputNotice(ticket: Selectable<DB['ticket']>, worker: Selectable<DB['worker']>, projectId: string): Promise<string> {
  const project = await db.project.findById(projectId)
  if (!project?.enabled)
    return `项目未启用，Worker 不能继续执行工单 ${ticket.id}；请先启用项目再重新发送消息。`
  if (ticket.paused)
    return `工单 ${ticket.id} 已暂停，Worker 不能开始这一轮；请先在工单面板解除暂停，再重新发送消息。`
  if (ticket.prState === 'merged' || ticket.prState === 'closed')
    return `工单 ${ticket.id} 的变更请求已${ticket.prState === 'merged' ? '合并' : '关闭'}，Worker 不能继续执行；请等待工单结单，或让项目编排新建工单。`
  if (ticket.status !== 'idle' && ticket.status !== 'review')
    return `工单 ${ticket.id} 当前状态为 ${ticket.status}，不能直接续跑；请等待当前调度完成，或让项目编排重新派工。`
  if (ticket.prepareError)
    return `工单 ${ticket.id} 准备失败（${ticket.prepareError}），Worker 不能继续执行；请让项目编排重新派工。`
  if (await blockedByDependency(ticket.id))
    return `工单 ${ticket.id} 有未完成的前置依赖，暂不能继续执行；请等待依赖完成后再试。`
  const workers = await db.worker.listByTicket(ticket.id)
  const latest = workers.reduce<Selectable<DB['worker']> | undefined>((current, row) => {
    if (!current)
      return row
    const order = current.createdAt.localeCompare(row.createdAt)
    return order < 0 || (order === 0 && current.id.localeCompare(row.id) < 0) ? row : current
  }, undefined)
  if (latest && latest.id !== worker.id)
    return `这个执行会话已被新的 Worker（${latest.id}）取代，不能继续执行；请使用最新执行会话或让项目编排重新派工。`
  if (workers.some(row => row.status !== 'ended' && row.id !== worker.id) || (worker.worktree && await db.worker.hasActiveWorktree(worker.worktree, worker.id)))
    return `工单 ${ticket.id} 已有其他 Worker 在执行或排队，不能重复开始这一轮；请等待当前执行结束。`
  return `工单 ${ticket.id} 当前执行状态不允许直接续跑；请让项目编排重新派工，或稍后重试。`
}

/**
 * 票进终态时通知它所属的 supervisor。
 * 不要求两票之间有 depends —— 跨项目协调里 supervisor 往往靠「这张做完了」才能派下一张，
 * 漏掉这条通知，整条链路就停在原地，票却不报错。
 */
/** 结单并通知相关方：所有终态路径都必须经过这里，否则 supervisor 收不到「这张做完了」。 */
async function finishTicket(id: string, status: 'done' | 'completed' | 'cancelled', endedAt: string, updatedAt: string): Promise<void> {
  await db.ticket.finish(id, status, endedAt, updatedAt)
  await archiveEndedWorkers(id)
  await notifySupervisor(id)
}

async function notifySupervisor(ticketId: string): Promise<void> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket || !closed(ticket))
    return
  for (const link of await db.supervisorTicket.listByTicket(ticketId)) {
    const supervisor = await db.supervisor.findById(link.supervisorId)
    if (!supervisor || supervisor.status !== 'active')
      continue
    await db.inbox.enqueue({
      id: `supervisor:${link.supervisorId}:ticket:${ticketId}:${ticket.status}`,
      type: 'supervisor',
      origin: 'system',
      kind: 'notice',
      supervisorId: link.supervisorId,
      message: `${ticketId} ${ticket.status === 'cancelled' ? '已取消' : '已完成'}：${ticket.title}`,
      title: ticket.title,
    }).catch(() => undefined)
  }
}

function isDispatchNotice(row: InboxRow): boolean {
  return row.type === 'manager'
    && row.kind === 'ticket'
    && row.ticketId !== null
    && row.threadId === null
    && row.workerId === null
    && (row.origin === 'orchestrator' || row.origin === 'supervisor' || row.origin === 'system')
}

async function findDispatchNotice(ticketId: string): Promise<InboxRow | undefined> {
  const rows = (await db.inbox.listByTicket(ticketId)).filter(isDispatchNotice)
  return rows.find(row => row.status !== 'done') ?? rows[0]
}

async function queueDispatchNotice(ticket: Selectable<DB['ticket']>, input: { origin: 'orchestrator' | 'supervisor', supervisorId?: string | null, message?: string }): Promise<InboxRow> {
  const payload = {
    origin: input.origin,
    projectId: ticket.projectId,
    supervisorId: input.supervisorId ?? null,
    ticketId: ticket.id,
    title: ticket.title,
    message: input.message ?? ticket.title,
  }
  const existing = await findDispatchNotice(ticket.id)
  if (!existing)
    return db.inbox.enqueue({ id: dispatchNoticeId(ticket.id), type: 'manager', kind: 'ticket', ...payload })
  if (existing.status !== 'done') {
    const updated = await db.inbox.rewriteTicketNotice(existing.id, payload)
    if (!updated)
      throw new Error('dispatch_notice_missing')
    return updated
  }
  return db.inbox.enqueue({ type: 'manager', kind: 'ticket', ...payload })
}

async function remindMissedDispatch(ticket: Selectable<DB['ticket']>): Promise<void> {
  if (ticket.paused || ticket.prepareError || ticket.prState === 'merged' || ticket.prState === 'closed')
    return
  const queuedAt = Math.min(Date.parse(ticket.createdAt), Date.parse(ticket.updatedAt))
  if (!Number.isFinite(queuedAt) || Date.now() - queuedAt < DISPATCH_REMINDER_DELAY_MS)
    return
  if (await findDispatchNotice(ticket.id))
    return
  if (await blockedByDependency(ticket.id))
    return
  if ((await db.worker.listByTicket(ticket.id)).length)
    return
  const project = await db.project.findById(ticket.projectId)
  if (!project?.enabled)
    return
  await db.inbox.enqueue({
    id: dispatchNoticeId(ticket.id),
    type: 'manager',
    projectId: project.id,
    origin: 'system',
    kind: 'ticket',
    ticketId: ticket.id,
    title: ticket.title,
    message: `${ticket.id} 可以派工：没有未完成的前置依赖。用 dispatch_worker 开工。`,
  })
}

/** 派工失败必须让编排看见原因：票退回 queued 后不会自动重试，只能由它显式重派。 */
async function notifyDispatchFailure(ticketId: string, reason: string, at: string): Promise<void> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket || closed(ticket))
    return
  await db.inbox.enqueue({
    id: `supermesh:dispatch-failed:${ticket.id}:${at}`,
    type: 'manager',
    projectId: ticket.projectId,
    origin: 'system',
    kind: 'notice',
    ticketId: ticket.id,
    title: ticket.title,
    message: `${ticket.id} 派工失败：${reason}。票已退回 queued；用 dispatch_worker 重新派工。`,
  }).catch(() => undefined)
}

async function deferWhileWaiting(current: Selectable<DB['worker']>): Promise<void> {
  const ticket = await db.ticket.findById(current.ticketId)
  if (!ticket || closed(ticket))
    return
  const now = new Date().toISOString()
  await db.worker.end(current.id, 'completed', now)
  if (ticket.prState === 'merged')
    await finishTicket(ticket.id, 'done', now, now)
  else
    await db.ticket.setOpenStatus(ticket.id, 'idle', now)
  await notifyRouter(current)
}

type SettlementStopReason = 'completed' | 'aborted' | 'error'

function settlementSummary(name: string, stopReason: SettlementStopReason): string {
  const subject = `Worker ${name}`
  if (stopReason === 'completed')
    return `${subject} finished. It cannot receive follow-up messages.`
  if (stopReason === 'aborted')
    return `${subject} was stopped before it finished.`
  return `${subject} failed before it finished.`
}

/** 官方结算只带子级最后一条非空 assistant 消息；没有正文时用流式拼接兜底。 */
async function closingText(id: string): Promise<string[]> {
  const { events } = await session.history(id)
  let message: string[] = []
  let streamed = ''
  for (const event of events) {
    if (event.type === 'assistant/message') {
      const content = event.data.message.content
      if (content.length > 0)
        message = content.flatMap(part => part.type === 'text' && part.text.length > 0 ? [part.text] : [])
      streamed += joinAssistantStreamText(event.data.stream)
    }
    else if (event.type === 'assistant/attempt') {
      streamed += joinAssistantStreamText(event.data.stream)
    }
  }
  return message.length ? message : streamed ? [streamed] : []
}

/**
 * Worker 是独立根会话，不在官方 subagent 树里，拿不到官方的结算通知。
 * 结算落成项目编排的一条邮件：会话里只留紧凑通知，收尾文本由 inbox_read 取。
 */
async function notifyRouter(current: Selectable<DB['worker']>, reason?: 'failed' | 'stopped'): Promise<void> {
  try {
    const ticket = await db.ticket.findById(current.ticketId)
    if (!ticket)
      return
    const project = await db.project.findById(ticket.projectId)
    if (!project?.enabled)
      return
    const stopReason: SettlementStopReason = reason === 'failed' ? 'error' : reason === 'stopped' ? 'aborted' : 'completed'
    const summary = settlementSummary(ticket.id, stopReason)
    const closing = await closingText(current.id)
    // 同一个 worker 记录可以被重新排队再跑一轮：结算 id 带上这一次的结束时刻，两轮各留一条。
    const settledAt = (await db.worker.findById(current.id))?.endedAt ?? new Date().toISOString()
    await db.inbox.enqueue({
      id: `supermesh:settlement:${current.id}:${settledAt}`,
      type: 'manager',
      projectId: project.id,
      origin: 'worker',
      kind: 'notice',
      ticketId: ticket.id,
      workerId: current.id,
      title: summary,
      message: [summary, ...closing.length === 0 ? ['It left no closing message.'] : ['Its closing message:', ...closing]].join(String.fromCharCode(10)),
    })
    const existing = project.orchestratorSessionId
    const id = existing && await session.resolve(existing).then(Boolean, () => false)
      ? existing
      : await session.create('manager', { projectId: project.id })
    await inbox.notify(await session.activate(id))
  }
  catch (error) {
    getServerContext<Context>(server).logger.warn('supermesh: worker %s settlement notice failed: %s', current.id, error instanceof Error ? error.message : String(error))
  }
}
