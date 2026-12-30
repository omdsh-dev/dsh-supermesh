import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { Selectable } from 'kysely'
import type { InboxRow } from '@/database/inbox-roles'
import type { DB, WorkerPriority } from '@/database/types'
import type { TransientFailure } from '@/utils/worker-retry'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access, realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { joinAssistantStreamText } from '@deepseek-ai/dsh-llm'
import { getServerContext } from 'dsh-h3/utils'
import { isBotChannelId } from '@/channel/bot'
import { finalizeFeishuProgressCard, startFeishuProgressCard } from '@/channel/chat/progress-card'
import { isChatChannelId } from '@/channel/chat/registry'
import { notifyTicketReady } from '@/channel/chat/result-card'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { archive } from '@/service/archive'
import { askWait } from '@/service/ask-wait'
import { authorization, authorizationDenialMessage } from '@/service/authorization'
import { deliverable } from '@/service/deliverable'
import { inbox } from '@/service/inbox'
import { processing } from '@/service/processing'
import { references } from '@/service/references'
import { repository as repositoryService } from '@/service/repository'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { shell } from '@/service/shell'
import { ticketMedia } from '@/service/ticket-media'
import { timeline } from '@/service/timeline'
import { formatWorkerDispatchPrompt } from '@/service/worker.prompt'
import { worktree } from '@/service/worktree'
import { defineService } from '@/utils/service'
import { isSessionContentionError, isSessionContentionMessage, sessionErrorMessage } from '@/utils/session-errors'
import { summarizeTicketPullRequests, workerAwaitingReport } from '@/utils/ticket-state'
import { decideTransientRetry, formatFailureDiagnostic, MAX_TRANSIENT_RETRIES } from '@/utils/worker-retry'
import { canStartWorker, countWorkerSlots, normalizeWorkerPriority } from '@/utils/worker-slots'

const execGit = promisify(execFile)

const eventQueues = new Map<string, Promise<void>>()
let recoveryId = randomUUID()
let stopped = false
let observing = false
let slotTail: Promise<void> = Promise.resolve()
let slotActive = 0
let recoveryRetryAt = 0
const recoveryContentionLogAt = new Map<string, number>()
const RECOVERY_CONTENTION_DELAY_MS = 5_000
const CONTENTION_LOG_INTERVAL_MS = 15_000

const closed = (ticket: Selectable<DB['ticket']>): boolean => ticket.status === 'done' || ticket.status === 'cancelled'

async function allPullRequestsSettled(ticketId: string): Promise<boolean> {
  const repos = await db.ticketRepository.listByTicket(ticketId)
  const withPr = repos.filter(repo => Boolean(repo.prUrl))
  if (!withPr.length)
    return false
  return repos.every(repo =>
    repo.status === 'merged'
    || repo.status === 'closed'
    || repo.prState === 'merged'
    || repo.prState === 'closed',
  )
}

async function repoHasLocalChanges(repo: { directory: string, worktreePath: string | null, branch: string | null, baseBranch: string | null, defaultBranch: string | null }): Promise<boolean> {
  const cwd = repo.worktreePath && await access(repo.worktreePath).then(() => true, () => false)
    ? repo.worktreePath
    : repo.directory
  if (!(await access(cwd).then(() => true, () => false)))
    return false
  const env = { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }
  const statusOut = await execGit('git', ['status', '--porcelain=v1'], { cwd, timeout: 15_000, windowsHide: true, env })
    .then(res => res.stdout.trim(), () => '')
  if (statusOut.length > 0)
    return true
  const baseBranch = repo.baseBranch || repo.defaultBranch || await worktree.detectDefaultBranch(cwd).catch(() => null)
  if (!baseBranch)
    return true
  const compareTarget = repo.worktreePath ? 'HEAD' : (repo.branch || 'HEAD')
  const aheadRaw = await execGit('git', ['rev-list', '--count', `${baseBranch}..${compareTarget}`], { cwd, timeout: 15_000, windowsHide: true, env })
    .then(res => res.stdout.trim(), () => null)
  if (aheadRaw === null)
    return true
  return (Number.parseInt(aheadRaw, 10) || 0) > 0
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right)
}

async function withSlotLock<T>(work: () => Promise<T>): Promise<T> {
  const previous = slotTail
  let release!: () => void
  slotTail = new Promise<void>((resolveLock) => {
    release = resolveLock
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

const RESUME_NOTE = '恢复继续：会话里已有完整派工指令，不要重做已经做过的步骤。先核对目录、git 历史与渠道的当前事实，再决定下一步；不要重复开 PR 或发布评论。'
const DISPATCH_REMINDER_DELAY_MS = 60_000
const ARCHIVE_SWEEP_INTERVAL_MS = 30_000
let archiveSweepAt = 0
const dispatchNoticeId = (ticketId: string): string => `supermesh:dispatch:${ticketId}`

const archiveEndedWorkers = singlet(
  (ticketId: string) => `worker:archive:${ticketId}`,
  async (ticketId: string): Promise<void> => {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      return
    const finished = closed(ticket)
    const endedWorkers = (await db.worker.listByTicket(ticketId)).filter(current => current.status === 'ended' && current.startedAt)
    if (endedWorkers.length) {
      const ctx = getServerContext<Context>(server)
      for (const current of endedWorkers) {
        if (!finished && (ticket.status !== 'ready' || current.endedReason !== 'completed' || !(await session.isDedicatedWorker(current.id).catch(() => false))))
          continue
        const archived = await archive.session(current.id, finished ? { force: true } : undefined).catch((error: unknown) => {
          ctx.logger.warn('supermesh: archiving worker %s failed: %s', current.id, error instanceof Error ? error.message : String(error))
          return false
        })
        if (archived)
          ctx.logger.info('supermesh: reclaimed worker session ticket=%s session=%s at=%s', ticketId, current.id, new Date().toISOString())
        if (finished)
          await worktree.waitForCleanup(current.id).catch(() => undefined)
      }
    }
    if (finished) {
      const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
      await worktree.cleanupTicketWorkspace(ticketId, repos).catch(() => undefined)
      const now = new Date().toISOString()
      for (const repo of repos) {
        if (repo.worktreePath && !(await access(repo.worktreePath).then(() => true, () => false)))
          await db.ticketRepository.setWorktree(ticketId, repo.repositoryId, { worktreePath: null, branch: repo.branch, baseBranch: repo.baseBranch }, now).catch(() => undefined)
      }
    }
  },
)

async function sweepClosedWorkers(): Promise<void> {
  if (stopped)
    return
  if (Date.now() - archiveSweepAt < ARCHIVE_SWEEP_INTERVAL_MS)
    return
  let ctx: Context
  try {
    ctx = getServerContext<Context>(server)
  }
  catch {
    return
  }
  archiveSweepAt = Date.now()
  const archived = new Set<string>(ctx.workspaceRegistry.archivedSessionIds)
  const tickets = new Set<string>()
  for (const ended of await db.worker.listArchiveCandidates()) {
    if (!archived.has(ended.id))
      tickets.add(ended.ticketId)
  }
  if (!tickets.size)
    return
  for (const ticketId of tickets) {
    if (stopped)
      break
    await archiveEndedWorkers(ticketId).catch((error: unknown) => {
      ctx.logger.warn('supermesh: archive sweep for ticket %s failed: %s', ticketId, error instanceof Error ? error.message : String(error))
    })
  }
}

const finish = singlet(
  (current: Selectable<DB['worker']>) => `worker:finish:${current.id}`,
  async (current: Selectable<DB['worker']>, reason?: 'failed' | 'stopped'): Promise<void> => {
    const workerRow = await db.worker.findById(current.id)
    if (!workerRow || workerRow.status === 'ended')
      return
    const asks = (await db.inbox.listByTicket(workerRow.ticketId)).filter(message => message.kind === 'ask' && message.workerId === workerRow.id)
    if (!reason) {
      if (asks.some(isOpenAsk)) {
        await deferWhileWaiting(workerRow)
        return
      }
      const answered = asks.filter(message => message.answer)
      if (answered.length) {
        if (answered.some(message => !message.answerRelayedAt)) {
          await deferWhileWaiting(workerRow)
          return
        }
        const needsReceipt = answered.filter(message => !askWait.wasResolvedInProcess(message.id))
        if (needsReceipt.length) {
          const receipts = await session.receipts(workerRow.id)
          const missing = needsReceipt.filter(message => !receipts.some(receipt => receipt.requestId === `supermesh:answer:${message.id}`))
          if (missing.length && !(await allAnsweredInSessionHistory(workerRow.id, missing))) {
            await deferWhileWaiting(workerRow)
            return
          }
        }
      }
    }
    if (stopped)
      return
    const activity = await session.activity(workerRow.id).catch(() => null)
    if (stopped || !activity || activity.running || activity.queued)
      return
    const now = new Date().toISOString()
    await db.worker.setBackgroundUntil(workerRow.id, null)
    const ticket = await db.ticket.findById(workerRow.ticketId)
    const settledByPullRequests = Boolean(ticket && !closed(ticket) && await allPullRequestsSettled(ticket.id))
    const endReason = reason ?? (
      workerRow.reportState === 'failed'
        ? 'failed'
        : workerRow.reportState === 'ready' || workerRow.reportState === 'dropped' || settledByPullRequests || Boolean(ticket && closed(ticket))
          ? 'completed'
          : 'idle'
    )
    await db.worker.end(workerRow.id, endReason, now)
    if (ticket && !closed(ticket)) {
      if (settledByPullRequests) {
        await finishTicket(ticket.id, 'done', now, now)
      }
      else if (!reason && workerRow.reportState === 'dropped') {
        await finishTicket(ticket.id, 'cancelled', now, now, workerRow.report ?? 'worker_dropped')
      }
      else if (!reason && workerRow.reportState === 'ready') {
        await settleReady(ticket, workerRow, now)
      }
      else {
        await db.ticket.setOpenStatus(ticket.id, 'running', now)
        if (reason === 'failed' || workerRow.reportState === 'failed')
          void finalizeFeishuProgressCard(ticket.id, 'failed', workerRow.report ?? undefined).catch(() => undefined)
      }
    }
    await archiveEndedWorkers(workerRow.ticketId)
    await notifyRouter(workerRow, reason)
  },
)

function logWorkerFailure(workerRow: Selectable<DB['worker']>, failure: TransientFailure, outcome: string): void {
  try {
    getServerContext<Context>(server).logger.warn(
      'supermesh: worker %s (ticket=%s) LLM failure (%s): %s',
      workerRow.id,
      workerRow.ticketId,
      outcome,
      formatFailureDiagnostic(failure),
    )
  }
  catch {}
}

async function retryOrFail(current: Selectable<DB['worker']>, failure: TransientFailure): Promise<void> {
  const worker = await db.worker.findById(current.id)
  if (!worker || worker.status !== 'running')
    return
  const activity = await session.activity(worker.id).catch(() => null)
  if (activity && (activity.running || activity.queued))
    return
  const ticket = await db.ticket.findById(worker.ticketId)
  if (!ticket || closed(ticket) || ticket.paused || await allPullRequestsSettled(ticket.id)) {
    logWorkerFailure(worker, failure, 'fail')
    await finish(worker, 'failed')
    return
  }
  const asks = (await db.inbox.listByTicket(ticket.id)).filter(message => message.kind === 'ask' && message.workerId === worker.id && isOpenAsk(message))
  const decision = asks.length > 0
    ? { kind: 'fail' as const }
    : decideTransientRetry({ attempts: worker.retryAttempts, failure, now: Date.now() })
  if (decision.kind === 'fail') {
    logWorkerFailure(worker, failure, 'fail')
    await finish(worker, 'failed')
    return
  }
  logWorkerFailure(worker, failure, `retry#${decision.attempt}`)
  await db.worker.scheduleRetry(worker.id, decision.attempt, decision.retryAt)
}

async function dispatchRetry(worker: Selectable<DB['worker']>, ticket: Selectable<DB['ticket']>, project: Selectable<DB['project']>, now: string): Promise<void> {
  const retryAt = worker.retryAt
  if (!retryAt || !(await db.worker.claimRetry(worker.id, now)))
    return
  try {
    const agent = await session.activate(worker.id)
    const direct = worker.directCheckout === 1
    shell.markDirectCheckout(worker.id, direct)
    let attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
    if (!attached.length) {
      let projectRepos = await db.repository.listEnabledByProject(project.id)
      if (!projectRepos.length) {
        await repositoryService.ensureDefaultWorkspace(project.id)
        projectRepos = await db.repository.listEnabledByProject(project.id)
      }
      if (projectRepos.length === 1) {
        await db.ticketRepository.attachMany(ticket.id, [projectRepos[0]!.id])
        attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
      }
    }
    let targetDir = ticket.workspaceDir || worker.workspaceDir || null
    if (!direct && attached.length) {
      const preferredBranch = attached.find(repo => repo.branch)?.branch?.trim() || undefined
      const prepared = await worktree.prepareTicketWorkspace(
        ticket.id,
        attached.map(repo => ({
          repositoryId: repo.repositoryId,
          directory: repo.directory,
          slug: repo.repositorySlug,
          defaultBranch: repo.defaultBranch,
          branch: repo.branch,
          baseBranch: repo.baseBranch,
          worktreePath: repo.worktreePath,
        })),
        { ...(preferredBranch ? { branch: preferredBranch } : {}), title: ticket.title, agent },
      )
      targetDir = prepared.workspaceDir
      for (const entry of prepared.entries) {
        await db.ticketRepository.setWorktree(ticket.id, entry.repositoryId, {
          worktreePath: entry.worktreePath,
          branch: entry.branch,
          baseBranch: entry.baseBranch,
        }, now)
      }
      await db.ticket.setWorkspaceDir(ticket.id, prepared.workspaceDir, now)
      await db.worker.setWorkspaceDir(worker.id, prepared.workspaceDir)
    }
    else if (direct && attached[0]) {
      targetDir = attached[0].directory
    }
    const wd = getServerContext<Context>(server).workingDirectory
    if (wd && targetDir && !samePath(wd.get(agent.session), targetDir))
      await wd.set(agent, targetDir)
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
    if (!latestWorker || latestWorker.status !== 'running' || !latestTicket || latestTicket.paused || closed(latestTicket) || await allPullRequestsSettled(latestTicket.id)) {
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
    recoveryRetryAt = 0
    archiveSweepAt = 0
    recoveryContentionLogAt.clear()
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
    const workerRow = await db.worker.findById(id)
    if (!workerRow)
      return { allowed: false, notice: owner ? `工单 ${ticket.id} 的 Worker 记录不存在；请让项目编排重新派工。` : undefined }
    if (workerRow.status !== 'ended') {
      if (owner)
        await db.worker.clearRetry(id, true)
      return { allowed: true }
    }
    if (!owner)
      return { allowed: false }
    const current = await db.worker.findDirectExecution(id)
    if (!current || await allPullRequestsSettled(ticket.id))
      return { allowed: false, notice: await directInputNotice(ticket, workerRow, identity.projectId) }
    const project = await db.project.findById(identity.projectId)
    if (!project?.enabled)
      return { allowed: false, notice: await directInputNotice(ticket, workerRow, identity.projectId) }
    const ctx = getServerContext<Context>(server)
    const direct = current.directCheckout === 1
    const attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
    const expectedDir = direct
      ? (current.workspaceDir || ticket.workspaceDir || attached[0]?.directory || '')
      : (ticket.workspaceDir || current.workspaceDir || attached.find(repo => repo.worktreePath)?.worktreePath || attached[0]?.directory || '')
    const activeDir = ctx.workingDirectory.get(agent.session)
    if (stopped || signal.aborted || session.isArchived(id) || ctx.agents.get(id) !== agent || !samePath(activeDir, expectedDir))
      return { allowed: false, notice: owner ? `工单 ${ticket.id} 的执行会话状态已变化，不能继续执行；请让项目编排重新派工后再试。` : undefined }
    if (!direct) {
      for (const repo of attached) {
        if (repo.worktreePath && repo.branch) {
          try {
            await worktree.verify(repo.directory, repo.worktreePath, repo.branch)
          }
          catch {
            return { allowed: false, notice: `工单 ${ticket.id} 的仓库 ${repo.repositorySlug} 工作树或分支已变化，不能继续执行；请让项目编排重新派工。` }
          }
        }
      }
    }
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
      return { allowed: false, notice: await directInputNotice(ticket, workerRow, identity.projectId) }
    }
    return { allowed: true }
  },
  async notifyDispatch(ticketId: string, input: { origin?: 'orchestrator', message?: string } = {}): Promise<InboxRow> {
    const ticket = await db.ticket.requireOpen(ticketId)
    return queueDispatchNotice(ticket, { origin: input.origin ?? 'orchestrator', message: input.message })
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
  async retryTicket(ticketId: string): Promise<{ ticketId: string, workerId: string, status: string, retried: boolean, already: boolean }> {
    return withSlotLock(async () => {
      const ticket = await db.ticket.findById(ticketId)
      if (!ticket)
        throw new Error('ticket_not_found')
      if (closed(ticket))
        throw new Error('ticket_closed')
      if (ticket.paused)
        throw new Error('ticket_paused')
      if (await processing.isPaused())
        throw new Error('processing_paused')
      const workers = await db.worker.listByTicket(ticket.id)
      const old = [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
      if (old && (old.status === 'running' || old.status === 'queued'))
        return { ticketId: ticket.id, workerId: old.id, status: old.status, retried: false, already: true }
      const pendingAsk = old ? (await db.inbox.listByTicket(ticket.id)).some(message => message.kind === 'ask' && message.workerId === old.id && isOpenAsk(message)) : false
      const failed = Boolean(old && (old.reportState === 'failed' || old.endedReason === 'failed'))
      const awaitingReport = Boolean(old && workerAwaitingReport(old) && !pendingAsk)
      if (!failed && !awaitingReport && !ticket.prepareError)
        throw new Error('ticket_not_retryable')
      const decision = await authorization.recheck(ticket.id)
      if (!decision.allowed)
        throw new Error(`authorization_denied:${decision.reason ?? 'invalid'}`)
      if (old) {
        if (old.status === 'running')
          await session.cancel(old.id)
        await db.worker.end(old.id, 'restarted', new Date().toISOString())
      }
      const priority = await worker.queuePriority(ticket.id)
      const queued = await db.worker.queue(ticket.id, ticket.projectId, old?.directCheckout === 1, false, priority)
      const created = await db.worker.findById(queued.id)
      if (!created)
        throw new Error('worker_not_found')
      return { ticketId: ticket.id, workerId: created.id, status: created.status, retried: true, already: false }
    })
  },
  reconcile: singlet('worker:slots', async () => {
    return withSlotLock(async () => {
      const settings = await setting.load()
      for (const workerRow of await db.worker.listRunning()) {
        if (stopped)
          break
        const ticket = await db.ticket.findById(workerRow.ticketId)
        if (!ticket) {
          await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
          continue
        }
        if (closed(ticket)) {
          if (await session.lookup(workerRow.id))
            await session.send(workerRow.id, `票 ${ticket.id} 已${ticket.status === 'cancelled' ? '取消' : '完成'}，本次授权已收回：立即停手，不要再提交、推送或开 PR。`, 'interrupt').catch(() => undefined)
          await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
          await archiveEndedWorkers(ticket.id)
          continue
        }
        if (await allPullRequestsSettled(ticket.id)) {
          const now = new Date().toISOString()
          await db.worker.end(workerRow.id, 'stopped', now)
          await finishTicket(ticket.id, 'done', now, now)
          continue
        }
        if (ticket.paused)
          continue
        if (workerRow.retryAt)
          continue
        if (askWait.isSessionWaiting(workerRow.id))
          continue
        const activity = await session.activity(workerRow.id).catch(() => null)
        if (!activity || activity.running || activity.background || activity.queued)
          continue
        const started = workerRow.startedAt ? Date.parse(workerRow.startedAt) : Number.NaN
        if (Number.isFinite(started) && Date.now() - started < 120_000)
          continue
        const last = await session.lastActivity(workerRow.id)
        if (last && Date.now() - last < 120_000)
          continue
        const now = new Date().toISOString()
        await db.worker.end(workerRow.id, workerRow.reportState === 'ready' ? 'completed' : 'stopped', now)
        if (workerRow.reportState === 'ready')
          await settleReady(ticket, workerRow, now)
        else
          await db.ticket.setOpenStatus(ticket.id, 'running', now)
      }
      for (const queued of await db.ticket.listFiltered({ status: 'queued' })) {
        if (stopped)
          break
        if (await processing.isPaused())
          break
        await remindMissedDispatch(queued)
      }
      if (await processing.isPaused())
        return
      let counts = countWorkerSlots(await db.worker.listRunning())
      const queueable = new Map<string, Selectable<DB['worker']>>()
      for (const workerRow of await db.worker.listQueued())
        queueable.set(workerRow.id, workerRow)
      const rotated = new Set<string>()
      for (const workerRow of queueable.values()) {
        if (stopped)
          break
        const current = await db.worker.findById(workerRow.id)
        if (!current || current.status !== 'queued')
          continue
        const priority = normalizeWorkerPriority(current.priority)
        const ticket = await db.ticket.findById(workerRow.ticketId)
        if (!ticket || closed(ticket)) {
          await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
          continue
        }
        if (await allPullRequestsSettled(ticket.id)) {
          const now = new Date().toISOString()
          await db.worker.end(workerRow.id, 'stopped', now)
          await finishTicket(ticket.id, 'done', now, now)
          continue
        }
        if (ticket.paused)
          continue
        if (await blockedByDependency(ticket.id))
          continue
        if ((await db.inbox.listByTicket(ticket.id)).some(message => isOpenAsk(message) && message.workerId === workerRow.id))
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
        if (!project.enabled)
          continue
        if (!canStartWorker(priority, counts, settings)) {
          if (priority === 'human' && counts.backgroundRunning > 0 && await yieldBackgroundSlot())
            counts = countWorkerSlots(await db.worker.listRunning())
          if (!canStartWorker(priority, counts, settings))
            continue
        }
        const direct = workerRow.directCheckout === 1
        if (direct && await db.worker.projectCheckoutBusy(project.id, workerRow.id))
          continue
        const existingIdentity = await session.resolve(workerRow.id)
        if (existingIdentity) {
          const targetWorkspace = await session.resolveWorkerWorkspace(ticket.id, project.id)
          const headerCwd = (await session.history(workerRow.id)).session.cwd
          const canonicalHeader = headerCwd ? await realpath(headerCwd).catch(() => headerCwd) : ''
          if (!canonicalHeader || !samePath(canonicalHeader, targetWorkspace.path)) {
            const rotatedAt = new Date().toISOString()
            await db.worker.end(workerRow.id, 'stopped', rotatedAt)
            const replacement = await db.worker.queue(ticket.id, ticket.projectId, workerRow.directCheckout === 1, true, priority).catch(() => undefined)
            if (replacement && !rotated.has(ticket.id)) {
              rotated.add(ticket.id)
              queueable.set(replacement.id, replacement)
            }
            getServerContext<Context>(server).logger.info('supermesh: rotated worker %s with non-project cwd %s for ticket %s', workerRow.id, headerCwd ?? '', ticket.id)
            continue
          }
        }
        let started = false
        let createdSession = false
        try {
          let attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
          if (!attached.length) {
            let projectRepos = await db.repository.listEnabledByProject(project.id)
            if (!projectRepos.length) {
              await repositoryService.ensureDefaultWorkspace(project.id)
              projectRepos = await db.repository.listEnabledByProject(project.id)
            }
            if (projectRepos.length === 1) {
              await db.ticketRepository.attachMany(ticket.id, [projectRepos[0]!.id])
              attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
            }
            else if (projectRepos.length > 1) {
              throw new Error(`项目绑定了多个仓库（${projectRepos.map(repo => repo.slug).join(', ')}），请显式指定 repositoryIds 后再派工`)
            }
          }
          const prepAt = new Date().toISOString()
          await db.ticket.start(ticket.id, prepAt, prepAt)
          const repoInputs = attached.map(repo => ({
            repositoryId: repo.repositoryId,
            directory: repo.directory,
            slug: repo.repositorySlug,
            defaultBranch: repo.defaultBranch,
            branch: repo.branch,
            baseBranch: repo.baseBranch,
            worktreePath: repo.worktreePath,
          }))
          const preferredBranch = attached.find(repo => repo.branch)?.branch?.trim() || undefined
          const directDirectory = attached[0]?.directory ?? ''
          if (direct && !directDirectory)
            throw new Error('repository_required')
          let targetDir: string
          if (!direct)
            await worktree.assertPreparable(ticket.id, repoInputs, { ...(preferredBranch ? { branch: preferredBranch } : {}), title: ticket.title })
          const existing = await session.resolve(workerRow.id)
          if (!existing) {
            if (session.isArchived(workerRow.id))
              throw new Error('session_identity_conflict')
            await session.create('worker', {
              sessionId: workerRow.id,
              ticketId: ticket.id,
              projectId: project.id,
              ...(direct ? { directory: directDirectory } : {}),
              title: workerRow.title ?? ticket.title,
            })
            createdSession = true
            if (stopped)
              throw new Error('worker_stopped')
          }
          const agent = await session.activate(workerRow.id)
          shell.markDirectCheckout(workerRow.id, direct)
          if (direct) {
            targetDir = directDirectory
            await db.ticket.setWorkspaceDir(ticket.id, targetDir, prepAt)
            await db.worker.setWorkspaceDir(workerRow.id, targetDir)
          }
          else {
            const prepared = await worktree.prepareTicketWorkspace(ticket.id, repoInputs, { ...(preferredBranch ? { branch: preferredBranch } : {}), title: ticket.title, agent, enterReused: createdSession })
            targetDir = prepared.workspaceDir
            await db.ticket.setWorkspaceDir(ticket.id, prepared.workspaceDir, prepAt)
            await db.worker.setWorkspaceDir(workerRow.id, prepared.workspaceDir)
            for (const entry of prepared.entries) {
              await db.ticketRepository.setWorktree(ticket.id, entry.repositoryId, {
                worktreePath: entry.worktreePath,
                branch: entry.branch,
                baseBranch: entry.baseBranch,
              }, prepAt)
            }
          }
          const wd = getServerContext<Context>(server).workingDirectory
          if (wd && !samePath(wd.get(agent.session), targetDir))
            await wd.set(agent, targetDir)
          if (stopped)
            throw new Error('worker_stopped')

          const latestRepos = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
          await timeline.importForTicket(
            workerRow.id,
            ticket,
            latestRepos.map(repo => ({ id: repo.repositoryId, name: repo.repositoryName, slug: repo.repositorySlug })),
          )

          const [threads, inputMedia] = await Promise.all([
            db.ticketThread.listSubscriptionsByTicket(ticket.id),
            ticketMedia.list(ticket.id, 'input'),
          ])
          const sources = await Promise.all(threads.map(async (link) => {
            const [thread, latest] = await Promise.all([
              db.thread.findById(link.threadId),
              db.trigger.findLatestByThread(link.threadId),
            ])
            return { threadId: link.threadId, thread, latest }
          }))
          const dispatched = Boolean(existing) && await session.dispatched(workerRow.id)
          const uiVideoDemo = setting.resolveUiVideoDemo(project, settings)
          const prompt = formatWorkerDispatchPrompt({
            ticket: { ...ticket, workspaceDir: targetDir },
            worktree: !direct,
            plainDirectory: direct && (await Promise.all(latestRepos.map(repo => repositoryService.gitAvailable(repo.repositoryId)))).some(available => !available),
            settings: { ...settings, uiVideoDemo },
            sources,
            repositories: latestRepos.map(repo => ({
              name: repo.repositoryName,
              slug: repo.repositorySlug,
              branch: repo.branch,
              baseBranch: repo.baseBranch ?? repo.defaultBranch,
              remoteUrl: repo.remoteUrl,
              worktreePath: repo.worktreePath,
            })),
            inputMedia: inputMedia.map(item => ({
              name: item.name,
              path: item.path,
              caption: item.caption,
            })),
            dispatched,
            recoveryNote: workerRow.recoveryNote,
            resumeNote: RESUME_NOTE,
          }, await references.load())
          const now = new Date().toISOString()
          if (!(await db.worker.start(workerRow.id, now)))
            continue
          await db.ticket.start(ticket.id, now, now)
          void startFeishuProgressCard(ticket.id, workerRow.id).catch(() => undefined)
          counts = priority === 'human'
            ? { ...counts, humanRunning: counts.humanRunning + 1 }
            : { ...counts, backgroundRunning: counts.backgroundRunning + 1 }
          started = true
          await session.send(workerRow.id, prompt, 'queue', `supermesh:worker:${workerRow.id}:${randomUUID()}`)
        }
        catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          const now = new Date().toISOString()
          if (isSessionContentionError(error)) {
            if (started) {
              counts = priority === 'human'
                ? { ...counts, humanRunning: Math.max(0, counts.humanRunning - 1) }
                : { ...counts, backgroundRunning: Math.max(0, counts.backgroundRunning - 1) }
              recoveryRetryAt = Date.now() + RECOVERY_CONTENTION_DELAY_MS
            }
            else {
              const current = await db.worker.findById(workerRow.id)
              const latest = await db.ticket.findById(ticket.id)
              if (current?.status === 'queued' && latest && !closed(latest) && latest.status === 'running')
                await db.ticket.setOpenStatus(ticket.id, 'queued', now)
            }
            logWorkerContention(workerRow.id, 'dispatch', error)
            if (stopped)
              break
            continue
          }
          if (reason === 'unknown_session' || reason === 'session_identity_conflict') {
            if (started) {
              counts = priority === 'human'
                ? { ...counts, humanRunning: Math.max(0, counts.humanRunning - 1) }
                : { ...counts, backgroundRunning: Math.max(0, counts.backgroundRunning - 1) }
            }
            await db.worker.end(workerRow.id, 'stopped', now)
            const replacement = await db.worker.queue(ticket.id, ticket.projectId, workerRow.directCheckout === 1, true, priority).catch(() => undefined)
            if (replacement && !rotated.has(ticket.id)) {
              rotated.add(ticket.id)
              queueable.set(replacement.id, replacement)
            }
            if (stopped)
              break
            continue
          }
          if (started) {
            await session.stop(workerRow.id).catch(() => undefined)
            counts = priority === 'human'
              ? { ...counts, humanRunning: Math.max(0, counts.humanRunning - 1) }
              : { ...counts, backgroundRunning: Math.max(0, counts.backgroundRunning - 1) }
          }
          const neverDispatched = createdSession
            ? !(await session.dispatched(workerRow.id).catch(() => true))
            : !started && !(await session.dispatched(workerRow.id).catch(() => true))
          if (neverDispatched)
            await archive.session(workerRow.id, { force: true }).catch(() => undefined)
          await db.worker.end(workerRow.id, 'failed', now)
          const latest = await db.ticket.findById(ticket.id)
          if (latest && !closed(latest) && await allPullRequestsSettled(latest.id))
            await finishTicket(latest.id, 'done', now, now)
          else if (await db.ticket.setOpenStatus(ticket.id, 'queued', now))
            await db.ticket.setPrepareError(ticket.id, reason, now)
          await notifyDispatchFailure(ticket.id, reason, now)
          if (stopped)
            break
        }
      }
      await sweepClosedWorkers()
    })
  }),

  reconcileBackground: singlet('worker:background', async () => {
    const now = new Date().toISOString()
    const ctx = getServerContext<Context>(server)
    for (const workerRow of await db.worker.listRunning()) {
      if (stopped)
        break
      if (!workerRow.backgroundUntil)
        continue
      const ticket = await db.ticket.findById(workerRow.ticketId)
      if (!ticket || closed(ticket) || ticket.paused || session.isArchived(workerRow.id))
        continue
      const activity = await session.activity(workerRow.id)
      const expired = workerRow.backgroundUntil <= now
      if (!expired && (activity.running || activity.background || activity.queued))
        continue
      if (expired) {
        try {
          await session.stop(workerRow.id)
        }
        catch (error) {
          ctx.logger.warn('supermesh: stopping background worker %s failed: %s', workerRow.id, error instanceof Error ? error.message : String(error))
          continue
        }
      }
      await finish(workerRow, expired ? 'stopped' : undefined)
    }
  }),
  reconcileRetries: singlet('worker:retries', async () => {
    if (await processing.isPaused())
      return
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
        await db.ticket.setOpenStatus(ticket.id, 'running', now)
        continue
      }
      if (await allPullRequestsSettled(ticket.id)) {
        await db.worker.clearRetry(worker.id)
        await db.worker.end(worker.id, 'stopped', now)
        await finishTicket(ticket.id, 'done', now, now)
        continue
      }
      if (!worker.retryAt || worker.retryAt > now)
        continue
      if (worker.retryAttempts > MAX_TRANSIENT_RETRIES) {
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
        await db.ticket.setOpenStatus(ticket.id, 'running', now)
        continue
      }
      if (askWait.isSessionWaiting(worker.id))
        continue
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
        await db.ticket.setOpenStatus(ticket.id, 'running', now)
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
      await db.ticket.setOpenStatus(ticketId, 'running', now)
    }
  },
  archiveSessions: archiveEndedWorkers,
  async archiveWorker(workerId: string, projectId: string): Promise<{ worker: Selectable<DB['worker']>, alreadyArchived: boolean }> {
    const current = await db.worker.findById(workerId)
    if (!current)
      throw new Error('Worker 不存在')
    const ticket = await db.ticket.findById(current.ticketId)
    if (!ticket || ticket.projectId !== projectId)
      throw new Error('Worker 不属于当前项目')
    if (current.status !== 'ended')
      throw new Error(`Worker 当前状态为 ${current.status}，仅允许归档已结束（ended）的 Worker`)
    if (session.isArchived(current.id) || !(await session.resolve(current.id)))
      return { worker: current, alreadyArchived: true }
    const archived = await archive.session(current.id, { force: true })
    if (!archived && !session.isArchived(current.id))
      throw new Error('归档 Worker 会话失败')
    return { worker: current, alreadyArchived: false }
  },
  async closeTicketWithoutChanges(ticketId: string, projectId: string, summary: string): Promise<Selectable<DB['ticket']>> {
    return withSlotLock(async () => {
      const trimmed = summary.trim()
      if (!trimmed)
        throw new Error('结案摘要不能为空')
      const ticket = await db.ticket.requireOpen(ticketId, projectId)
      const workers = await db.worker.listByTicket(ticket.id)
      const active = workers.find(item => item.status === 'running' || item.status === 'queued')
      if (active)
        throw new Error(`存在状态为 ${active.status} 的 Worker，请先 cancel 或等待其结束后再结案`)
      const repos = await db.ticketRepository.listByTicket(ticket.id)
      const openPr = repos.find(repo => repo.prUrl && repo.prState !== 'merged' && repo.prState !== 'closed')
      if (openPr)
        throw new Error(`存在未关闭的 PR/MR（${openPr.prUrl}），不能无代码直接结案；请等待 PR 合并/关闭或由人工处理`)
      const now = new Date().toISOString()
      await db.ticket.setResultSummary(ticket.id, trimmed, now)
      for (const repo of repos) {
        if (repo.status !== 'merged' && repo.status !== 'closed')
          await db.ticketRepository.setStatus(ticket.id, repo.repositoryId, 'closed', now, { mergeMethod: 'task_done', mergedAt: now, mergeError: null })
      }
      await deliverable.ensureForTicket(ticket.id).catch(() => undefined)
      await db.ticket.finish(ticket.id, 'done', now, now)
      if (isChatChannelId(ticket.channelId) || isBotChannelId(ticket.channelId))
        await notifyTicketReady(ticket.id).catch(() => undefined)
      await archiveEndedWorkers(ticket.id)
      return (await db.ticket.findById(ticket.id))!
    })
  },
  async stopTicket(ticketId: string, reason: string): Promise<Selectable<DB['ticket']>> {
    return withSlotLock(async () => {
      const now = new Date().toISOString()
      const ticket = await db.ticket.findById(ticketId)
      if (!ticket)
        throw new Error('工单不存在')
      if (closed(ticket))
        throw new Error('工单已结束')
      await db.ticket.finish(ticket.id, 'cancelled', now, now, reason)
      for (const current of await db.worker.listByTicket(ticketId)) {
        if (current.status === 'ended')
          continue
        if (current.status === 'running')
          await session.cancel(current.id).catch(() => undefined)
        await db.worker.end(current.id, 'stopped', now)
      }
      return (await db.ticket.findById(ticket.id))!
    })
  },
  async withdraw(id: string): Promise<'withdrawn' | 'running' | 'ended' | 'missing'> {
    return withSlotLock(async () => {
      const current = await db.worker.findById(id)
      if (!current)
        return 'missing'
      if (current.status === 'ended')
        return 'ended'
      if (current.status === 'running')
        return 'running'
      await db.worker.end(current.id, 'stopped', new Date().toISOString())
      return 'withdrawn'
    })
  },
  rescue: singlet('worker:rescue', async () => {
    for (const ticket of await db.ticket.listOpen()) {
      if (stopped)
        break
      if (!(await allPullRequestsSettled(ticket.id)))
        continue
      const now = new Date().toISOString()
      await finishTicket(ticket.id, 'done', now, now)
    }
  }),
  recover: singlet('worker:recovery', async () => {
    recoveryRetryAt = 0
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
    for (const workerRow of await db.worker.listRunning()) {
      if (stopped)
        break
      const ticket = await db.ticket.findById(workerRow.ticketId)
      if (!ticket)
        continue
      if (closed(ticket)) {
        if (await session.lookup(workerRow.id))
          await session.stop(workerRow.id)
        await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
        await archiveEndedWorkers(ticket.id)
        continue
      }
      if (ticket.paused)
        continue
      try {
        const project = await db.project.findById(ticket.projectId)
        if (await allPullRequestsSettled(ticket.id)) {
          await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
          await finishTicket(ticket.id, 'done', new Date().toISOString(), new Date().toISOString())
          continue
        }
        if (session.isArchived(workerRow.id)) {
          await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
          continue
        }
        if (!project)
          throw new Error('project_not_found')
        if (!project.enabled)
          continue
        if (!(await session.resolve(workerRow.id)))
          throw new Error('worker_session_unavailable')
        const decision = await authorization.recheck(ticket.id, { dedupe: true })
        if (!decision.allowed) {
          const endedAt = new Date().toISOString()
          await db.worker.end(workerRow.id, 'stopped', endedAt)
          await db.ticket.setOpenStatus(ticket.id, 'running', endedAt)
          await authorization.notifyDenied(ticket.id, decision)
          continue
        }
        if (!(await session.dispatched(workerRow.id))) {
          await db.worker.requeue(workerRow.id)
          continue
        }
        const last = (await session.history(workerRow.id)).events.findLast(event => event.type === 'turn/end' || event.type === 'turn/start')
        if (last?.type === 'turn/end') {
          const reason = last.data.reason
          if (reason.kind === 'aborted' && reason.reason.kind !== 'disposed') {
            await db.worker.end(workerRow.id, 'stopped', new Date().toISOString())
            await db.ticket.setOpenStatus(ticket.id, 'running', new Date().toISOString())
            continue
          }
          if (reason.kind === 'error') {
            if (!workerRow.retryAt)
              await retryOrFail(workerRow, reason.error)
            continue
          }
          if (workerRow.retryAt || workerRow.retryAttempts > 0) {
            await db.worker.clearRetry(workerRow.id, true)
            workerRow.retryAt = null
            workerRow.retryAttempts = 0
          }
        }
        if (workerRow.retryAt)
          continue
        const asks = await db.inbox.listByTicket(ticket.id)
        if (asks.some(message => isOpenAsk(message) && message.workerId === workerRow.id))
          continue
        const agent = await session.activate(workerRow.id)
        const direct = workerRow.directCheckout === 1
        const attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
        let targetDir = ticket.workspaceDir || workerRow.workspaceDir || null
        if (!direct && attached.length) {
          const preferredBranch = attached.find(repo => repo.branch)?.branch?.trim() || undefined
          const prepared = await worktree.prepareTicketWorkspace(
            ticket.id,
            attached.map(repo => ({
              repositoryId: repo.repositoryId,
              directory: repo.directory,
              slug: repo.repositorySlug,
              defaultBranch: repo.defaultBranch,
              branch: repo.branch,
              baseBranch: repo.baseBranch,
              worktreePath: repo.worktreePath,
            })),
            { ...(preferredBranch ? { branch: preferredBranch } : {}), title: ticket.title, agent },
          )
          targetDir = prepared.workspaceDir
          await db.ticket.setWorkspaceDir(ticket.id, targetDir, new Date().toISOString())
          await db.worker.setWorkspaceDir(workerRow.id, targetDir)
          for (const entry of prepared.entries) {
            await db.ticketRepository.setWorktree(ticket.id, entry.repositoryId, {
              worktreePath: entry.worktreePath,
              branch: entry.branch,
              baseBranch: entry.baseBranch,
            })
          }
        }
        else if (direct && attached[0]) {
          targetDir = attached[0].directory
          await db.ticket.setWorkspaceDir(ticket.id, targetDir, new Date().toISOString())
          await db.worker.setWorkspaceDir(workerRow.id, targetDir)
        }
        const wd = getServerContext<Context>(server).workingDirectory
        if (wd && targetDir && !samePath(wd.get(agent.session), targetDir))
          await wd.set(agent, targetDir)
        const activity = await session.activity(workerRow.id)
        if (activity.background && !workerRow.backgroundUntil) {
          const settings = await setting.load()
          await db.worker.setBackgroundUntil(workerRow.id, new Date(Date.now() + Math.min(30, settings.backgroundLimitMinutes) * 60000).toISOString())
        }
        if (activity.background)
          continue
        if (workerRow.backgroundUntil)
          await db.worker.setBackgroundUntil(workerRow.id, null)
        if (activity.running || stopped)
          continue
        const latest = await db.ticket.findById(ticket.id)
        if (!latest || latest.paused || closed(latest) || await allPullRequestsSettled(latest.id) || (await db.worker.findById(workerRow.id))?.status !== 'running' || session.isArchived(workerRow.id))
          continue
        const note = '运行已恢复。先检查目录、git 历史与渠道的当前事实，再决定是否重做外部动作；不要重复开 PR 或发布评论。'
        await session.send(workerRow.id, note, 'recover', `supermesh:recovery:${workerRow.id}:${recoveryId}`)
        if (latest.prepareError)
          await db.ticket.setPrepareError(ticket.id, null, new Date().toISOString())
        await db.worker.setRecoveryNote(workerRow.id, note)
      }
      catch (error) {
        if (stopped)
          break
        const now = new Date().toISOString()
        const latest = await db.ticket.findById(ticket.id)
        if (latest && (closed(latest) || await allPullRequestsSettled(latest.id))) {
          if (!closed(latest))
            await finishTicket(latest.id, 'done', now, now)
          await db.worker.end(workerRow.id, 'stopped', now)
          continue
        }
        const current = await db.worker.findById(workerRow.id)
        if (!current || current.status !== 'running' || !latest || closed(latest))
          continue
        if (isSessionContentionError(error)) {
          if (latest.prepareError && isSessionContentionMessage(latest.prepareError))
            await db.ticket.setPrepareError(ticket.id, null, now)
          recoveryRetryAt = Date.now() + RECOVERY_CONTENTION_DELAY_MS
          logWorkerContention(workerRow.id, 'recover', error)
          continue
        }
        await db.ticket.setPrepareError(ticket.id, error instanceof Error ? error.message : String(error), now, { workerId: workerRow.id })
      }
    }
    const staleTickets = new Set<string>()
    for (const repoRow of await db.ticketRepository.listActiveWorktrees()) {
      if (stopped)
        break
      const ticket = await db.ticket.findById(repoRow.ticketId)
      if (ticket && closed(ticket))
        staleTickets.add(ticket.id)
    }
    await worktree.withReferenceCache(async () => {
      for (const ticketId of staleTickets)
        await archiveEndedWorkers(ticketId)
      for (const ticketId of await worktree.legacyTicketDirectories()) {
        if (stopped)
          break
        const ticket = await db.ticket.findById(ticketId).catch(() => undefined)
        if (ticket && closed(ticket))
          await archiveEndedWorkers(ticket.id).catch(() => undefined)
      }
      await sweepClosedWorkers()
    })
  }),
  async recoverDeferred(): Promise<void> {
    if (stopped || !recoveryRetryAt || Date.now() < recoveryRetryAt)
      return
    await worker.recover()
  },
  async observe(source: Session, event: SessionEvent): Promise<void> {
    if (!observing || stopped || event.type !== 'turn/end')
      return
    if (event.data.reason.kind === 'interrupted' || (event.data.reason.kind === 'aborted' && event.data.reason.reason.kind === 'disposed'))
      return
    const previous = eventQueues.get(source.id) ?? Promise.resolve()
    const action = (): Promise<void> => stopped
      ? Promise.resolve()
      : (async () => {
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
})

async function settleReady(ticket: Selectable<DB['ticket']>, workerRow: Selectable<DB['worker']>, now: string): Promise<void> {
  const summary = ticket.resultSummary?.trim() || workerRow.report?.trim() || null
  if (ticket.deliveryMode === 'task') {
    if (summary !== null)
      await db.ticket.setResultSummary(ticket.id, summary, now)
    const repos = await db.ticketRepository.listByTicket(ticket.id)
    for (const repo of repos) {
      if (repo.status !== 'merged' && repo.status !== 'closed')
        await db.ticketRepository.setStatus(ticket.id, repo.repositoryId, 'closed', now, { mergeMethod: 'task_done', mergedAt: now, mergeError: null })
    }
    await deliverable.ensureForTicket(ticket.id).catch(() => undefined)
    await db.ticket.finish(ticket.id, 'done', now, now)
    if (isChatChannelId(ticket.channelId) || isBotChannelId(ticket.channelId))
      await notifyTicketReady(ticket.id).catch(() => undefined)
    await archiveEndedWorkers(ticket.id)
    return
  }

  await db.ticketRepository.markAllReady(ticket.id, now)
  const repos = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
  if (repos.length > 1) {
    const inspected = await Promise.all(repos.map(async repo => ({
      repo,
      changed: Boolean(repo.prUrl) || await repoHasLocalChanges(repo),
    })))
    if (inspected.some(item => item.changed)) {
      for (const item of inspected) {
        if (!item.changed && item.repo.status === 'ready')
          await db.ticketRepository.markNoChanges(ticket.id, item.repo.repositoryId, now)
      }
    }
  }
  await db.ticket.markReady(ticket.id, summary, now)
  await deliverable.ensureForTicket(ticket.id).catch(() => undefined)
  if (isChatChannelId(ticket.channelId) || isBotChannelId(ticket.channelId))
    await notifyTicketReady(ticket.id).catch(() => undefined)
}

async function restoreInterruptedWorker(previous: Selectable<DB['worker']>): Promise<void> {
  const { id, ticketId, endedAt } = previous
  if (!endedAt || session.isArchived(id) || await blockedByDependency(ticketId))
    return
  const identity = await session.resolve(id)
  if (identity?.role !== 'worker' || identity.workerId !== id || identity.ticketId !== ticketId || !identity.projectId)
    return
  const project = await db.project.findById(identity.projectId)
  if (!project?.enabled)
    return
  if (!await session.dispatched(id))
    return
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

async function directInputNotice(ticket: Selectable<DB['ticket']>, workerRow: Selectable<DB['worker']>, projectId: string): Promise<string> {
  const project = await db.project.findById(projectId)
  if (!project?.enabled)
    return `项目未启用，Worker 不能继续执行工单 ${ticket.id}；请先启用项目再重新发送消息。`
  if (ticket.paused)
    return `工单 ${ticket.id} 已暂停，Worker 不能开始这一轮；请先在工单面板解除暂停，再重新发送消息。`
  if (await allPullRequestsSettled(ticket.id)) {
    const prSummary = summarizeTicketPullRequests(await db.ticketRepository.listByTicket(ticket.id))
    return `工单 ${ticket.id} 的变更请求已${prSummary.prState === 'merged' ? '合并' : '关闭'}，Worker 不能继续执行；请等待工单结单，或让项目编排新建工单。`
  }
  if (ticket.status !== 'running' && ticket.status !== 'ready')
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
  if (latest && latest.id !== workerRow.id)
    return `这个执行会话已被新的 Worker（${latest.id}）取代，不能继续执行；请使用最新执行会话或让项目编排重新派工。`
  if (workers.some(row => row.status !== 'ended' && row.id !== workerRow.id))
    return `工单 ${ticket.id} 已有其他 Worker 在执行或排队，不能重复开始这一轮；请等待当前执行结束。`
  return `工单 ${ticket.id} 当前执行状态不允许直接续跑；请让项目编排重新派工，或稍后重试。`
}

async function finishTicket(id: string, status: 'done' | 'cancelled', endedAt: string, updatedAt: string, reason?: string): Promise<void> {
  await db.ticket.finish(id, status, endedAt, updatedAt, reason)
  if (status === 'cancelled')
    void finalizeFeishuProgressCard(id, 'cancelled', reason).catch(() => undefined)
  await archiveEndedWorkers(id)
}

function isDispatchNotice(row: InboxRow): boolean {
  return row.type === 'manager'
    && row.kind === 'ticket'
    && row.ticketId !== null
    && row.threadId === null
    && row.workerId === null
    && (row.origin === 'orchestrator' || row.origin === 'system')
}

async function findDispatchNotice(ticketId: string): Promise<InboxRow | undefined> {
  const rows = (await db.inbox.listByTicket(ticketId)).filter(isDispatchNotice)
  return rows.find(row => row.status !== 'done') ?? rows[0]
}

async function queueDispatchNotice(ticket: Selectable<DB['ticket']>, input: { origin: 'orchestrator', message?: string }): Promise<InboxRow> {
  const payload = {
    origin: input.origin,
    projectId: ticket.projectId,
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
  if (ticket.paused || ticket.prepareError || await allPullRequestsSettled(ticket.id))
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

async function allAnsweredInSessionHistory(workerId: string, asks: readonly InboxRow[]): Promise<boolean> {
  const { events } = await session.history(workerId).catch(() => ({ events: [] }))
  if (!events.length)
    return false
  const refs = await references.load()
  const toolTexts: string[] = []
  for (const event of events) {
    if (event.type !== 'tool/result')
      continue
    for (const part of event.data.message.content) {
      if (part.type === 'text' && part.text.includes('answered '))
        toolTexts.push(part.text)
    }
  }
  if (!toolTexts.length)
    return false
  return asks.every((ask) => {
    const shortId = refs.short('i', ask.id)
    return toolTexts.some(text => text.includes(`answered ${shortId} ·`) || text.includes(`answered ${ask.id} ·`))
  })
}

async function deferWhileWaiting(current: Selectable<DB['worker']>): Promise<void> {
  const ticket = await db.ticket.findById(current.ticketId)
  if (!ticket || closed(ticket))
    return
  const now = new Date().toISOString()
  await db.worker.end(current.id, 'idle', now)
  if (await allPullRequestsSettled(ticket.id))
    await finishTicket(ticket.id, 'done', now, now)
  else
    await db.ticket.setOpenStatus(ticket.id, 'running', now)
  await notifyRouter(current, 'waiting')
}

type SettlementStopReason = 'completed' | 'idle' | 'aborted' | 'error' | 'waiting'

function settlementSummary(name: string, stopReason: SettlementStopReason): string {
  const subject = `Worker ${name}`
  if (stopReason === 'waiting')
    return `${subject} paused waiting for an answer. It will automatically resume once answered.`
  if (stopReason === 'idle')
    return `${subject} ended its turn without reporting. The ticket is still open and the worker can receive follow-up messages.`
  if (stopReason === 'completed')
    return `${subject} finished. It cannot receive follow-up messages.`
  if (stopReason === 'aborted')
    return `${subject} was stopped before it finished.`
  return `${subject} failed before it finished.`
}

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

async function notifyRouter(current: Selectable<DB['worker']>, reason?: 'failed' | 'stopped' | 'waiting'): Promise<void> {
  try {
    const ticket = await db.ticket.findById(current.ticketId)
    if (!ticket)
      return
    const project = await db.project.findById(ticket.projectId)
    if (!project?.enabled)
      return
    const settled = await db.worker.findById(current.id)
    const stopReason: SettlementStopReason = reason === 'waiting'
      ? 'waiting'
      : reason === 'failed' || settled?.reportState === 'failed' || settled?.endedReason === 'failed'
        ? 'error'
        : reason === 'stopped'
          ? 'aborted'
          : closed(ticket) || settled?.reportState === 'ready' || settled?.reportState === 'dropped'
            ? 'completed'
            : settled?.endedReason === 'idle' || settled?.endedReason === 'completed'
              ? 'idle'
              : 'completed'
    const summary = settlementSummary(ticket.id, stopReason)
    const closing = await closingText(current.id)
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
      message: [summary, ...closing.length === 0 ? ['It left no closing message.'] : ['Its closing message:', ...closing]].join('\n'),
    })
    const existing = project.orchestratorSessionId
    const id = existing && await session.resolve(existing).then(Boolean, () => false)
      ? existing
      : await session.create('manager', { projectId: project.id })
    await inbox.notify(await session.activate(id))
  }
  catch (error) {
    if (isSessionContentionError(error))
      logWorkerContention(current.id, 'settlement', error)
    else
      getServerContext<Context>(server).logger.warn('supermesh: worker %s settlement notice failed: %s', current.id, sessionErrorMessage(error))
  }
}

function logWorkerContention(workerId: string, phase: string, error: unknown): void {
  const key = `${phase}:${workerId}`
  const now = Date.now()
  const previous = recoveryContentionLogAt.get(key)
  if (previous !== undefined && now - previous < CONTENTION_LOG_INTERVAL_MS)
    return
  if (recoveryContentionLogAt.size >= 256) {
    const oldest = recoveryContentionLogAt.keys().next().value
    if (oldest !== undefined)
      recoveryContentionLogAt.delete(oldest)
  }
  recoveryContentionLogAt.set(key, now)
  getServerContext<Context>(server).logger.warn(
    'supermesh: worker %s %s deferred: session is busy (%s); will retry',
    workerId,
    phase,
    sessionErrorMessage(error),
  )
}
