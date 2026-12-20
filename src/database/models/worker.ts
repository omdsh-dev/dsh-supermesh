import type { Kysely, Selectable } from 'kysely'
import type { DB, ReportState, WorkerEndReason, WorkerPriority } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { Model } from 'kysely-model'
import { Inbox } from '@/database/models/inbox'
import { Ticket } from '@/database/models/ticket'
import { PROJECT_CHECKOUT } from '@/utils/branch'

const missingWorkingDirectory = 'cannot get property "workingDirectory" without inject'

function endedExecutions(db: Kysely<DB>) {
  return db.selectFrom('worker')
    .innerJoin('ticket', 'ticket.id', 'worker.ticketId')
    .innerJoin('project', 'project.id', 'ticket.projectId')
    .selectAll('worker')
    .where('ticket.endedAt', 'is', null)
    .where('ticket.paused', '=', 0)
    .where(eb => eb.or([eb('ticket.prState', 'is', null), eb('ticket.prState', 'not in', ['merged', 'closed'])]))
    .where('project.enabled', '=', 1)
    .where('worker.status', '=', 'ended')
    .whereRef('worker.startedAt', '<=', 'worker.endedAt')
    .where('worker.id', '=', eb => eb.selectFrom('worker as latest').select('latest.id').whereRef('latest.ticketId', '=', 'ticket.id').orderBy('latest.createdAt', 'desc').orderBy('latest.id', 'desc').limit(1))
    .where(eb => eb.not(eb.exists(eb.selectFrom('worker as active').select('active.id')
      .where('active.status', '!=', 'ended')
      .where(inner => inner.or([inner('active.ticketId', '=', inner.ref('ticket.id')), inner('active.worktree', '=', inner.ref('worker.worktree'))])))))
}

function idleExecutions(db: Kysely<DB>) {
  return endedExecutions(db)
    .where('ticket.status', '=', 'idle')
    .where(eb => eb.or([eb('worker.reportState', 'is', null), eb('worker.reportState', '=', 'progress')]))
}

// 旧版恢复异常会同时写 idle、failed 和同一时间戳；派工失败则写 queued。
function failedRestores(db: Kysely<DB>) {
  return idleExecutions(db)
    .where('ticket.prepareError', '=', missingWorkingDirectory)
    .where('worker.endedReason', '=', 'failed')
    .whereRef('worker.endedAt', '=', 'ticket.updatedAt')
    .where('worker.worktree', 'is not', null)
    .where('worker.branch', '!=', PROJECT_CHECKOUT)
    .where(eb => eb.not(eb.exists(eb.selectFrom('inbox').select('inbox.id')
      .whereRef('inbox.workerId', '=', 'worker.id').where('inbox.kind', '=', 'ask').where('inbox.status', '=', 'pending'))))
}

function directExecution(db: Kysely<DB>, id: string) {
  return endedExecutions(db)
    .where('worker.id', '=', id)
    .where('ticket.status', 'in', ['idle', 'review'])
    .where('ticket.prepareError', 'is', null)
    .where(eb => eb.not(eb.exists(eb.selectFrom('ticket_link').innerJoin('ticket as upstream', 'upstream.id', 'ticket_link.relatedId')
      .select('upstream.id').whereRef('ticket_link.ticketId', '=', 'ticket.id').where('ticket_link.kind', '=', 'depends')
      .where('upstream.status', 'not in', ['done', 'completed', 'cancelled']))))
}

export class Worker extends Model<DB, 'worker'> {
  constructor(db: Kysely<DB>) {
    super(db, 'worker', 'id')
  }

  async listByTicket(ticketId: string): Promise<Selectable<DB['worker']>[]> {
    return this.db
      .selectFrom('worker')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .orderBy('createdAt')
      .execute()
  }

  async listRunning(): Promise<Selectable<DB['worker']>[]> {
    return this.db
      .selectFrom('worker')
      .selectAll()
      .where('status', '=', 'running')
      .orderBy('startedAt')
      .execute()
  }

  async listFailedRestores() {
    return failedRestores(this.db).execute()
  }

  async findDirectExecution(id: string) {
    return directExecution(this.db, id).executeTakeFirst()
  }

  async claimFailedRestore(previous: Selectable<DB['worker']>, projectId: string): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const row = await failedRestores(trx).where('worker.id', '=', previous.id).where('ticket.projectId', '=', projectId).executeTakeFirst()
      if (!row || row.ticketId !== previous.ticketId || row.endedAt !== previous.endedAt || row.worktree !== previous.worktree || row.branch !== previous.branch)
        return false
      await trx.updateTable('worker').set({ status: 'running', endedAt: null, endedReason: null, backgroundUntil: null, retryAttempts: 0, retryAt: null }).where('id', '=', row.id).execute()
      await trx.updateTable('ticket').set({ status: 'running', prepareError: null, updatedAt: new Date().toISOString() }).where('id', '=', row.ticketId).execute()
      return true
    })
  }

  async findRunningByBranch(branch: string): Promise<Selectable<DB['worker']> | undefined> {
    return this.db
      .selectFrom('worker')
      .selectAll()
      .where('branch', '=', branch)
      .where('status', '=', 'running')
      .executeTakeFirst()
  }

  async start(id: string, startedAt: string): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const worker = await trx.selectFrom('worker').innerJoin('ticket', 'ticket.id', 'worker.ticketId').select(['worker.branch', 'ticket.projectId']).where('worker.id', '=', id).executeTakeFirstOrThrow()
      if (worker.branch === PROJECT_CHECKOUT && await new Worker(trx).projectCheckoutBusy(worker.projectId, id))
        return false
      await trx.updateTable('worker')
        .set(eb => ({ status: 'running' as const, startedAt: eb.fn.coalesce('startedAt', eb.val(startedAt)) }))
        .where('id', '=', id)
        .execute()
      return true
    })
  }

  async projectCheckoutBusy(projectId: string, exceptId: string): Promise<boolean> {
    const running = await this.db.selectFrom('worker')
      .innerJoin('ticket', 'ticket.id', 'worker.ticketId')
      .select('worker.id')
      .where('ticket.projectId', '=', projectId)
      .where('worker.id', '!=', exceptId)
      .where('worker.branch', '=', PROJECT_CHECKOUT)
      .where('worker.status', '=', 'running')
      .executeTakeFirst()
    return Boolean(running)
  }

  /**
   * 已结束但会话还在：把记录拉回 running，让续发的一轮有人收尾。
   * 票还在等答案或 review 意见时同样回到 running；票已终态就不再拉起。
   */
  async resume(id: string, at: string, direct?: { current: Selectable<DB['worker']>, project: Selectable<DB['project']> }): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const worker = direct
        ? await directExecution(trx, id)
            .where('project.id', '=', direct.project.id)
            .where('project.workspaceId', '=', direct.project.workspaceId)
            .where('project.directory', '=', direct.project.directory)
            .executeTakeFirst()
        : await new Worker(trx).findById(id)
      if (!worker || worker.status !== 'ended')
        return false
      if (direct) {
        const { current } = direct
        if (worker.ticketId !== current.ticketId || worker.endedAt !== current.endedAt || worker.branch !== current.branch || worker.worktree !== current.worktree)
          return false
      }
      const ticket = await trx.selectFrom('ticket').selectAll().where('id', '=', worker.ticketId).executeTakeFirst()
      if (worker.branch === PROJECT_CHECKOUT && ticket && await new Worker(trx).projectCheckoutBusy(ticket.projectId, id))
        throw new Error('项目目录已有 Worker 在执行，请稍后再试')
      await trx
        .updateTable('worker')
        .set({ status: 'running', endedAt: null, endedReason: null, backgroundUntil: null, retryAttempts: 0, retryAt: null })
        .where('id', '=', id)
        .where('status', '=', 'ended')
        .execute()
      if (ticket && !['done', 'completed', 'cancelled'].includes(ticket.status))
        await new Ticket(trx).start(ticket.id, at, at)
      return true
    })
  }

  async end(id: string, endedReason: WorkerEndReason, endedAt: string): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ status: 'ended', endedReason, endedAt, retryAt: null, ...(endedReason === 'completed' ? { retryAttempts: 0 } : {}) })
      .where('id', '=', id)
      .execute()
  }

  async setReport(id: string, reportState: ReportState, report: string, reportAt: string): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ reportState, report, reportAt })
      .where('id', '=', id)
      .execute()
  }

  async setBackgroundUntil(id: string, backgroundUntil: string | null): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ backgroundUntil })
      .where('id', '=', id)
      .execute()
  }

  async listPendingRetries(): Promise<Selectable<DB['worker']>[]> {
    return this.db
      .selectFrom('worker')
      .selectAll()
      .where('status', '=', 'running')
      .where('retryAt', 'is not', null)
      .orderBy('retryAt')
      .orderBy('id')
      .execute()
  }

  async scheduleRetry(id: string, retryAttempts: number, retryAt: string): Promise<boolean> {
    const result = await this.db
      .updateTable('worker')
      .set({ retryAttempts, retryAt })
      .where('id', '=', id)
      .where('status', '=', 'running')
      .executeTakeFirst()
    return Number(result.numUpdatedRows ?? 0) > 0
  }

  async clearRetry(id: string, resetAttempts = false): Promise<void> {
    await this.db
      .updateTable('worker')
      .set(resetAttempts ? { retryAttempts: 0, retryAt: null } : { retryAt: null })
      .where('id', '=', id)
      .execute()
  }

  async restoreRetry(id: string, retryAt: string): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ retryAt })
      .where('id', '=', id)
      .where('status', '=', 'running')
      .where('retryAt', 'is', null)
      .execute()
  }

  async claimRetry(id: string, at: string): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const row = await trx
        .selectFrom('worker')
        .innerJoin('ticket', 'ticket.id', 'worker.ticketId')
        .select([
          'worker.status as workerStatus',
          'worker.retryAt as retryAt',
          'ticket.status as ticketStatus',
          'ticket.paused as paused',
          'ticket.prState as prState',
        ])
        .where('worker.id', '=', id)
        .executeTakeFirst()
      if (!row || row.workerStatus !== 'running' || !row.retryAt || row.retryAt > at)
        return false
      if (row.paused || row.ticketStatus === 'done' || row.ticketStatus === 'completed' || row.ticketStatus === 'cancelled')
        return false
      if (row.prState === 'merged' || row.prState === 'closed')
        return false
      const result = await trx
        .updateTable('worker')
        .set({ retryAt: null })
        .where('id', '=', id)
        .where('status', '=', 'running')
        .where('retryAt', '=', row.retryAt)
        .executeTakeFirst()
      return Number(result.numUpdatedRows ?? 0) > 0
    })
  }

  async setRecoveryNote(id: string, recoveryNote: string | null): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ recoveryNote })
      .where('id', '=', id)
      .execute()
  }

  async findById(id: string): Promise<Selectable<DB['worker']> | undefined> {
    return this.db.selectFrom('worker').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async listSessionIds(): Promise<string[]> {
    const rows = await this.db.selectFrom('worker').select('id').execute()
    return rows.map(row => row.id)
  }

  /** 每张票只有最新一条 worker 记录是当前执行会话；更早的轮次折叠，不再作为 Worker 展示。 */
  async listCurrentSessionIds(): Promise<string[]> {
    const rows = await this.db.selectFrom('worker').select(['id', 'ticketId']).orderBy('createdAt').orderBy('id').execute()
    const current = new Map<string, string>()
    for (const row of rows)
      current.set(row.ticketId, row.id)
    return [...current.values()]
  }

  /** 已结束但还记着工作树路径的记录：启动回收只扫这些票，避免每次启动遍历全部历史票。 */
  async listEndedWorktrees(): Promise<Selectable<DB['worker']>[]> {
    return this.db
      .selectFrom('worker')
      .selectAll()
      .where('status', '=', 'ended')
      .where('worktree', 'is not', null)
      .execute()
  }

  /** 同一工作树可能被后来的轮次复用：回收前确认没有仍在跑的记录指着它。 */
  async hasActiveWorktree(path: string, exceptId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('worker')
      .select('id')
      .where('worktree', '=', path)
      .where('id', '!=', exceptId)
      .where('status', '!=', 'ended')
      .executeTakeFirst()
    return Boolean(row)
  }

  async listQueued(): Promise<Selectable<DB['worker']>[]> {
    return this.db.selectFrom('worker').selectAll().where('status', '=', 'queued').orderBy('priority', 'desc').orderBy('createdAt').orderBy('id').execute()
  }

  /**
   * 把票放进派工队列。`fresh` 为真时新建一个 worker 记录（沿用原分支与 worktree），
   * 用于旧会话已被归档、无法再激活的情形 —— 那时复用同一个 id 只会一直失败。
   */
  async queue(ticketId: string, projectId: string, branch?: string, fresh = false, priority: WorkerPriority = 'background'): Promise<Selectable<DB['worker']>> {
    if (branch && !/^[\w./-]+$/.test(branch))
      throw new Error('分支名只能是 ASCII')
    return this.db.transaction().execute(async (trx) => {
      const ticket = await trx.selectFrom('ticket').selectAll().where('id', '=', ticketId).where('projectId', '=', projectId).executeTakeFirst()
      if (!ticket || ['done', 'completed', 'cancelled'].includes(ticket.status))
        throw new Error('工单不存在、已结束或不属于当前项目')
      if (ticket.paused)
        throw new Error('工单已暂停')
      const project = await trx.selectFrom('project').selectAll().where('id', '=', projectId).executeTakeFirst()
      if (!project?.enabled)
        throw new Error('项目未启用')
      // 依赖约束在排队这一层统一拦：dispatch_worker、派工循环、rescue 都走这里，
      // 只在派工循环里检查会被其它入口绕过（前置还没做完，后继就开工了）。
      const depends = await trx.selectFrom('ticket_link').select('relatedId').where('ticketId', '=', ticketId).where('kind', '=', 'depends').execute()
      for (const link of depends) {
        const related = await trx.selectFrom('ticket').select(['id', 'status']).where('id', '=', link.relatedId).executeTakeFirst()
        if (related && !['done', 'completed', 'cancelled'].includes(related.status))
          throw new Error(`依赖的 ${related.id} 还没完成`)
      }
      const existing = await trx.selectFrom('worker').selectAll().where('ticketId', '=', ticketId).where('status', '!=', 'ended').executeTakeFirst()
      if (existing && branch !== undefined && (existing.branch === PROJECT_CHECKOUT) !== (branch === PROJECT_CHECKOUT))
        throw new Error('Worker 已排队或运行，不能切换工作目录模式')
      if (existing) {
        if (priority === 'human' && existing.priority !== 'human') {
          await trx.updateTable('worker').set({ priority: 'human' }).where('id', '=', existing.id).execute()
          return (await new Worker(trx).findById(existing.id))!
        }
        return existing
      }
      const previous = await trx.selectFrom('worker').selectAll().where('ticketId', '=', ticketId).orderBy('createdAt', 'desc').orderBy('id', 'desc').executeTakeFirst()
      const now = new Date(Math.max(Date.now(), previous ? Date.parse(previous.createdAt) + 1 : 0)).toISOString()
      // 分支与工作树必须来自同一轮：换了分支还沿用旧 checkout，派工核对不过就会再建一棵树。
      // 新的渠道触发没有直接操作项目目录的授权；重试和轮换则显式传回原模式。
      const nextBranch = branch ?? (previous?.branch || null)
      const nextWorktree = nextBranch !== PROJECT_CHECKOUT && previous?.branch === nextBranch ? previous?.worktree ?? null : null
      const changedMode = (previous?.branch === PROJECT_CHECKOUT) !== (nextBranch === PROJECT_CHECKOUT)
      // 票状态是派工的前置条件，而结单可能正好插在上面那次读之后：写入必须带终态守卫，
      // 写不成就整笔回滚，绝不留下一个把已结单的票重新拉起的 worker 行。
      const queued = await trx
        .updateTable('ticket')
        .set({ status: 'queued', prepareError: null, updatedAt: now })
        .where('id', '=', ticketId)
        .where('status', 'not in', ['done', 'completed', 'cancelled'])
        .executeTakeFirst()
      if (!Number(queued.numUpdatedRows ?? 0))
        throw new Error('工单已结束')
      // 排队就是一次显式重派：上一次准备阶段的失败原因到此为止，失败本身已经另行通知过编排。
      // 起跑前就失败的 worker（如建树失败）其会话已被强制归档，必须新建记录而不是复用已归档的 id。
      if (previous && !fresh && !changedMode && !(previous.endedReason === 'failed' && !previous.startedAt)) {
        // 复用同一会话时保留原工作树：派工会先在旧 checkout 上切到新分支，不再另建一棵。
        await trx.updateTable('worker').set({ status: 'queued', priority, startedAt: null, endedAt: null, endedReason: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null, retryAttempts: 0, retryAt: null, branch: nextBranch }).where('id', '=', previous.id).execute()
        return (await new Worker(trx).findById(previous.id))!
      }
      const id = randomUUID()
      await trx.insertInto('worker').values({ id, ticketId, status: 'queued', priority, createdAt: now, startedAt: null, endedAt: null, title: ticket.title, endedReason: null, branch: nextBranch, worktree: nextWorktree, reportState: null, report: null, reportAt: null, backgroundUntil: null, recoveryNote: null, retryAttempts: 0, retryAt: null }).execute()
      return (await new Worker(trx).findById(id))!
    })
  }

  async setPriority(id: string, priority: WorkerPriority): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ priority })
      .where('id', '=', id)
      .execute()
  }

  async requeue(id: string): Promise<void> {
    await this.db
      .updateTable('worker')
      .set({ status: 'queued', startedAt: null, endedAt: null, endedReason: null, reportState: null, report: null, reportAt: null, backgroundUntil: null, retryAt: null })
      .where('id', '=', id)
      .execute()
  }

  async reportProgress(id: string, reportState: ReportState, report: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const worker = await new Worker(trx).findById(id)
      if (!worker || worker.status === 'ended')
        throw new Error('Worker 已结束或不存在')
      const ticket = await trx.selectFrom('ticket').selectAll().where('id', '=', worker.ticketId).executeTakeFirst()
      if (!ticket || ['done', 'completed', 'cancelled'].includes(ticket.status))
        throw new Error('工单已结束或不存在')
      const now = new Date().toISOString()
      await new Worker(trx).setReport(id, reportState, report, now)
      if (reportState === 'progress' && worker.status === 'running') {
        await new Inbox(trx).enqueue({
          type: 'manager',
          projectId: ticket.projectId,
          origin: 'worker',
          kind: 'notice',
          ticketId: ticket.id,
          workerId: id,
          title: `${ticket.id} 执行中：${report.split('\n', 1)[0]}`,
          message: ticket.prUrl && !report.includes(ticket.prUrl) ? `${report}\n${ticket.prUrl}` : report,
        })
      }
      if (reportState === 'ready')
        await new Ticket(trx).endOnReport(ticket.id, now)
    })
  }
}
