import type { Insertable, Kysely, Selectable, SelectQueryBuilder, Updateable } from 'kysely'
import type { CiState, DB, PullRequestState, TicketStatus } from '@/database/types'
import { sql } from 'kysely'
import { Model } from 'kysely-model'
import { storedRole } from '@/database/inbox-roles'
import { Inbox } from '@/database/models/inbox'
import { Project } from '@/database/models/project'
import { SourceState } from '@/database/models/source-state'
import { Thread } from '@/database/models/thread'
import { TicketThread } from '@/database/models/ticket-thread'
import { formatChannelName } from '@/utils/display'

const CLOSED_STATUS: readonly TicketStatus[] = ['done', 'completed', 'cancelled']
const IN_PROGRESS_STATUS: readonly TicketStatus[] = ['running', 'queued', 'review']
const COMPLETED_STATUS: readonly TicketStatus[] = ['done', 'completed']
const closedName = (threadId: string): string => `thread_closed:${threadId}`
let creation: Promise<unknown> = Promise.resolve()

export type TicketStatusFilter = 'all' | 'in_progress' | 'blocked' | 'queued' | 'running' | 'idle' | 'review' | 'completed' | 'cancelled'

export interface TicketListFilters {
  query?: string
  channel?: string
  projectId?: string
  status?: TicketStatusFilter
  hasPrOnly?: boolean
}

export interface TicketListItem extends Selectable<DB['ticket']> {
  channelName: string | null
  projectName: string | null
  activeSessionId: string | null
  activeSessionStatus: string | null
  latestTriggerRef: string | null
  latestTriggerKind: string | null
  latestTriggerActor: string | null
  latestTriggerUrl: string | null
  latestThreadRef: string | null
  latestThreadKind: string | null
}

/** 列表里这张票自己的触发事实：正文里的 QQ 消息 ID、群 openid 不向外暴露，只有公开 URL。 */
interface TicketTriggerSummary {
  ref: string | null
  kind: string
  actor: string | null
  url: string | null
  threadRef: string | null
  threadKind: string | null
}

/** 认领变更请求的结果：拒绝时带原因，占用者用于向发起方说清这条 PR 归谁。 */
export type PullRequestClaim
  = | { readonly ok: true }
    | { readonly ok: false, readonly reason: 'closed' | 'bound' | 'owned', readonly owner?: string }

export interface TicketCounts {
  all: number
  added: number
  inProgress: number
  completed: number
  blocked: number
}

export class Ticket extends Model<DB, 'ticket'> {
  constructor(db: Kysely<DB>) {
    super(db, 'ticket', 'id')
  }

  async listByProject(projectId: string, status?: TicketStatus): Promise<Selectable<DB['ticket']>[]> {
    const query = this.db
      .selectFrom('ticket')
      .selectAll()
      .where('projectId', '=', projectId)
    const scoped = status ? query.where('status', '=', status) : query
    return scoped.orderBy('updatedAt', 'desc').execute()
  }

  async listOpen(): Promise<Selectable<DB['ticket']>[]> {
    return this.db
      .selectFrom('ticket')
      .selectAll()
      .where('status', 'not in', [...CLOSED_STATUS])
      .orderBy('updatedAt', 'desc')
      .execute()
  }

  async countRunning(): Promise<number> {
    const row = await this.db
      .selectFrom('ticket')
      .select(this.db.fn.countAll<number>().as('count'))
      .where('status', '=', 'running')
      .executeTakeFirst()
    return Number(row?.count ?? 0)
  }

  async start(id: string, startedAt: string, updatedAt: string): Promise<void> {
    await this.db
      .updateTable('ticket')
      .set({ status: 'running', startedAt, updatedAt })
      .where('id', '=', id)
      .where('status', 'not in', [...CLOSED_STATUS])
      .where(eb => eb.or([eb('prState', 'is', null), eb('prState', 'not in', ['merged', 'closed'])]))
      .execute()
  }

  async finish(id: string, status: TicketStatus, endedAt: string, updatedAt: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('ticket')
        .set({ status, endedAt, updatedAt, prepareError: null })
        .where('id', '=', id)
        .execute()
      await trx
        .updateTable('inbox')
        .set({ status: 'done', doneAt: endedAt })
        .where('ticketId', '=', id)
        .where('kind', '=', 'ask')
        .where('status', 'in', ['pending', 'stalled'])
        .execute()
    })
  }

  /** 按已挂上的变更请求反查票：采集侧靠它把 PR 话题接回票，不再依赖分支名。 */
  async listByPullRequest(projectId: string, prUrl: string): Promise<Selectable<DB['ticket']>[]> {
    return this.db
      .selectFrom('ticket')
      .selectAll()
      .where('projectId', '=', projectId)
      .where('prUrl', '=', prUrl)
      .execute()
  }

  /** 票是否已经归属某个变更请求：prUrl 或来源话题里的 PR 都算。ready 时据此决定 review 还是 completed。 */
  async hasPullRequest(id: string): Promise<boolean> {
    const ticket = await this.findById(id)
    if (!ticket)
      return false
    return Boolean(ticket.prUrl) || (await this.ownPullThreads(ticket)).length > 0
  }

  async setPullRequest(id: string, prUrl: string | null, prState: PullRequestState | null, ciState: CiState | null): Promise<void> {
    await this.db
      .updateTable('ticket')
      .set({ prUrl, prState, ciState })
      .where('id', '=', id)
      .execute()
  }

  /**
   * 认领变更请求：一张票只认一条 PR，一条 PR 也只归一张票。
   *
   * 订阅决定消息投给谁，但「这条 PR 是这张票的活」只由票上的 prUrl 记录。
   * 没有这道唯一性校验，Worker 只是看过别人的 PR 也会把票挂上去，
   * 那条 PR 合并时两张票一起结单，没做的那张就成了静默的成功假象。
   * 写 prUrl 与建订阅在同一笔事务里，不留「只挂上订阅、归属没落」的中间态。
   */
  async claimPullRequest(ticketId: string, threadId: string, prUrl: string, at: string): Promise<PullRequestClaim> {
    const claim = async (trx: Kysely<DB>): Promise<PullRequestClaim> => {
      const ticket = await trx.selectFrom('ticket').selectAll().where('id', '=', ticketId).executeTakeFirst()
      if (!ticket || CLOSED_STATUS.includes(ticket.status))
        return { ok: false, reason: 'closed' }
      if (ticket.prUrl && ticket.prUrl !== prUrl)
        return { ok: false, reason: 'bound' }
      const owner = await trx
        .selectFrom('ticket')
        .select('id')
        .where('prUrl', '=', prUrl)
        .where('id', '!=', ticketId)
        .where('status', '!=', 'cancelled')
        .executeTakeFirst()
      if (owner)
        return { ok: false, reason: 'owned', owner: owner.id }
      await new TicketThread(trx).link(ticketId, threadId, at)
      if (!ticket.prUrl)
        await trx.updateTable('ticket').set({ prUrl }).where('id', '=', ticketId).execute()
      return { ok: true }
    }
    return this.db.isTransaction ? claim(this.db) : this.db.transaction().execute(claim)
  }

  async setPaused(id: string, paused: boolean, updatedAt: string): Promise<void> {
    await this.db
      .updateTable('ticket')
      .set({ paused: paused ? 1 : 0, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async setPrepareError(id: string, prepareError: string | null, updatedAt: string): Promise<void> {
    await this.db
      .updateTable('ticket')
      .set({ prepareError, updatedAt })
      .where('id', '=', id)
      .where('status', 'not in', [...CLOSED_STATUS])
      .execute()
  }

  /**
   * 内部调度推进票的状态。票进了终态就不能再被后台路径写回非终态：
   * 停止是人的决定，派工、回收、结算都不能把它重新拉起。
   *
   * @returns 是否真的写入了（票已结束时为 false）。
   */
  async setOpenStatus(id: string, status: TicketStatus, updatedAt: string): Promise<boolean> {
    const result = await this.db
      .updateTable('ticket')
      .set({ status, updatedAt })
      .where('id', '=', id)
      .where('status', 'not in', [...CLOSED_STATUS])
      .executeTakeFirst()
    return Number(result.numUpdatedRows ?? 0) > 0
  }

  async save(id: string, patch: Updateable<DB['ticket']>): Promise<void> {
    await this.db
      .updateTable('ticket')
      .set(patch)
      .where('id', '=', id)
      .execute()
  }

  async findById(id: string): Promise<Selectable<DB['ticket']> | undefined> {
    return this.db.selectFrom('ticket').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async listRecent(limit = 100): Promise<Selectable<DB['ticket']>[]> {
    return this.db.selectFrom('ticket').selectAll().orderBy('createdAt', 'desc').orderBy('id').limit(Math.max(1, Math.min(1000, limit))).execute()
  }

  findManyQuery(): SelectQueryBuilder<DB, 'ticket', Selectable<DB['ticket']>> {
    return this.db.selectFrom('ticket').selectAll().orderBy('createdAt', 'desc').orderBy('id')
  }

  private filteredQuery(filters: TicketListFilters = {}, includeStatus = true) {
    let query = this.db.selectFrom('ticket')
    if (filters.channel && filters.channel !== 'all')
      query = query.where('ticket.channelId', '=', filters.channel)
    if (filters.projectId && filters.projectId !== 'all')
      query = query.where('ticket.projectId', '=', filters.projectId)
    if (filters.hasPrOnly)
      query = query.where('ticket.prUrl', 'is not', null).where('ticket.prUrl', '!=', '')
    const search = (filters.query ?? '').trim().toLowerCase()
    if (search) {
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
      query = query.where(eb => eb.or([
        sql<boolean>`lower("ticket"."id") like ${pattern} escape '\\'`,
        sql<boolean>`lower("ticket"."title") like ${pattern} escape '\\'`,
        sql<boolean>`lower(coalesce("ticket"."description", '')) like ${pattern} escape '\\'`,
        sql<boolean>`lower(coalesce("ticket"."prUrl", '')) like ${pattern} escape '\\'`,
        eb.exists(
          eb.selectFrom('project')
            .select('project.id')
            .whereRef('project.id', '=', 'ticket.projectId')
            .where(sql<boolean>`lower("project"."name") like ${pattern} escape '\\'`),
        ),
      ]))
    }
    if (includeStatus && filters.status && filters.status !== 'all') {
      if (filters.status === 'in_progress') {
        query = query
          .where('ticket.status', 'in', [...IN_PROGRESS_STATUS])
          .where('ticket.paused', '=', 0)
          .where('ticket.prepareError', 'is', null)
      }
      else if (filters.status === 'blocked') {
        query = query
          .where('ticket.status', 'not in', [...CLOSED_STATUS])
          .where(eb => eb.or([eb('ticket.paused', '!=', 0), eb('ticket.prepareError', 'is not', null)]))
      }
      else if (filters.status === 'completed') {
        query = query.where('ticket.status', 'in', [...COMPLETED_STATUS])
      }
      else {
        query = query.where('ticket.status', '=', filters.status)
      }
    }
    return query
  }

  async findManyPage(page = 1, pageSize = 8, filters: TicketListFilters = {}): Promise<{ data: TicketListItem[], total: number }> {
    const size = Math.max(1, Math.min(100, pageSize))
    const offset = (Math.max(1, page) - 1) * size
    const base = this.filteredQuery(filters, true)
    const [counted, rows] = await Promise.all([
      base.select(this.db.fn.count('ticket.id').as('count')).executeTakeFirst(),
      base.selectAll('ticket').orderBy('ticket.createdAt', 'desc').orderBy('ticket.id').limit(size).offset(offset).execute(),
    ])
    if (!rows.length)
      return { data: [], total: Number(counted?.count ?? 0) }
    const ticketIds = rows.map(row => row.id)
    const projectIds = [...new Set(rows.map(row => row.projectId))]
    const channelIds = [...new Set(rows.map(row => row.channelId))]
    const [projects, channels, workers, directTriggers, linkedTriggers] = await Promise.all([
      this.db.selectFrom('project').select(['id', 'name']).where('id', 'in', projectIds).execute(),
      this.db.selectFrom('channel').select(['id', 'name']).where('id', 'in', channelIds).execute(),
      this.db.selectFrom('worker').select(['id', 'ticketId', 'status', 'createdAt']).where('ticketId', 'in', ticketIds).where('status', '=', 'running').orderBy('createdAt', 'desc').execute(),
      this.db
        .selectFrom('inbox')
        .innerJoin('trigger', 'trigger.id', 'inbox.triggerId')
        .innerJoin('thread', 'thread.id', 'trigger.threadId')
        .select([
          'inbox.ticketId',
          'trigger.ref',
          'trigger.kind',
          'trigger.actorName',
          'trigger.url as triggerUrl',
          'trigger.at',
          'trigger.id as triggerId',
          'thread.refId as threadRef',
          'thread.kind as threadKind',
          'thread.url as threadUrl',
        ])
        .where('inbox.ticketId', 'in', ticketIds)
        .where('inbox.triggerId', 'is not', null)
        .orderBy('trigger.at', 'desc')
        .orderBy('trigger.id', 'desc')
        .execute(),
      this.db
        .selectFrom('ticket_thread')
        .innerJoin('trigger', 'trigger.threadId', 'ticket_thread.threadId')
        .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
        .select([
          'ticket_thread.ticketId',
          'ticket_thread.createdAt as linkedAt',
          'trigger.ref',
          'trigger.kind',
          'trigger.actorName',
          'trigger.url as triggerUrl',
          'trigger.at',
          'trigger.id as triggerId',
          'thread.refId as threadRef',
          'thread.kind as threadKind',
          'thread.url as threadUrl',
        ])
        .where('ticket_thread.ticketId', 'in', ticketIds)
        .orderBy('trigger.at', 'desc')
        .orderBy('trigger.id', 'desc')
        .execute(),
    ])
    const projectById = new Map(projects.map(item => [item.id, item.name]))
    const channelById = new Map(channels.map(item => [item.id, item.name]))
    const workerByTicket = new Map<string, { id: string, status: string }>()
    for (const worker of workers) {
      if (!workerByTicket.has(worker.ticketId))
        workerByTicket.set(worker.ticketId, { id: worker.id, status: worker.status })
    }
    const publicHttpUrl = (value: string | null | undefined): string | null => value && /^https?:\/\//i.test(value) ? value : null
    const triggerByTicket = new Map<string, TicketTriggerSummary>()
    for (const item of directTriggers) {
      if (!item.ticketId || triggerByTicket.has(item.ticketId))
        continue
      triggerByTicket.set(item.ticketId, {
        ref: item.ref,
        kind: item.kind,
        actor: item.actorName ?? null,
        url: publicHttpUrl(item.triggerUrl) ?? publicHttpUrl(item.threadUrl),
        threadRef: item.threadRef ?? null,
        threadKind: item.threadKind ?? null,
      })
    }
    const linkedByTicket = new Map<string, typeof linkedTriggers>()
    for (const item of linkedTriggers) {
      if (triggerByTicket.has(item.ticketId))
        continue
      const list = linkedByTicket.get(item.ticketId)
      if (list)
        list.push(item)
      else
        linkedByTicket.set(item.ticketId, [item])
    }
    for (const row of rows) {
      if (triggerByTicket.has(row.id))
        continue
      const candidates = linkedByTicket.get(row.id)
      if (!candidates?.length)
        continue
      const picked = candidates.find(item => item.at <= item.linkedAt) ?? candidates.at(-1)!
      triggerByTicket.set(row.id, {
        ref: picked.ref,
        kind: picked.kind,
        actor: picked.actorName ?? null,
        url: publicHttpUrl(picked.triggerUrl) ?? publicHttpUrl(picked.threadUrl),
        threadRef: picked.threadRef ?? null,
        threadKind: picked.threadKind ?? null,
      })
    }
    const data: TicketListItem[] = rows.map((row) => {
      const active = workerByTicket.get(row.id)
      const latestTrigger = triggerByTicket.get(row.id)
      return {
        ...row,
        channelName: channelById.get(row.channelId) ?? formatChannelName(row.channelId),
        projectName: projectById.get(row.projectId) ?? null,
        activeSessionId: active?.id ?? null,
        activeSessionStatus: active?.status ?? null,
        latestTriggerRef: latestTrigger?.ref ?? null,
        latestTriggerKind: latestTrigger?.kind ?? null,
        latestTriggerActor: latestTrigger?.actor ?? null,
        latestTriggerUrl: latestTrigger?.url ?? null,
        latestThreadRef: latestTrigger?.threadRef ?? null,
        latestThreadKind: latestTrigger?.threadKind ?? null,
      }
    })
    return { data, total: Number(counted?.count ?? 0) }
  }

  async countFiltered(filters: TicketListFilters = {}): Promise<TicketCounts> {
    const since = new Date(Date.now() - 86_400_000).toISOString()
    const row = await this.filteredQuery(filters, false)
      .select([
        sql<number>`count(*)`.as('all'),
        sql<number>`coalesce(sum(case when "ticket"."createdAt" >= ${since} then 1 else 0 end), 0)`.as('added'),
        sql<number>`coalesce(sum(case when "ticket"."status" in ('running', 'queued', 'review') and "ticket"."paused" = 0 and "ticket"."prepareError" is null then 1 else 0 end), 0)`.as('inProgress'),
        sql<number>`coalesce(sum(case when "ticket"."status" in ('done', 'completed') then 1 else 0 end), 0)`.as('completed'),
        sql<number>`coalesce(sum(case when "ticket"."status" not in ('done', 'completed', 'cancelled') and ("ticket"."paused" != 0 or "ticket"."prepareError" is not null) then 1 else 0 end), 0)`.as('blocked'),
      ])
      .executeTakeFirst()
    return {
      all: Number(row?.all ?? 0),
      added: Number(row?.added ?? 0),
      inProgress: Number(row?.inProgress ?? 0),
      completed: Number(row?.completed ?? 0),
      blocked: Number(row?.blocked ?? 0),
    }
  }

  /** 全量票，供统计类接口使用；不受分页上限影响。 */
  async listAll(): Promise<Selectable<DB['ticket']>[]> {
    return this.findManyQuery().execute()
  }

  async listFiltered(filters: { projectId?: string, status?: TicketStatus, attentionOnly?: boolean, supervisorId?: string } = {}): Promise<(Selectable<DB['ticket']> & { attention: boolean | number })[]> {
    let query = this.db.selectFrom('ticket').selectAll('ticket').select(eb => eb.exists(eb.selectFrom('inbox').select('id').whereRef('inbox.ticketId', '=', 'ticket.id').where('kind', '=', 'ask').where('inbox.status', '=', 'pending')).as('attention'))
    if (filters.projectId)
      query = query.where('ticket.projectId', '=', filters.projectId)
    if (filters.status)
      query = query.where('ticket.status', '=', filters.status)
    else query = query.where('ticket.status', 'not in', [...CLOSED_STATUS])
    if (filters.attentionOnly)
      query = query.where(eb => eb.exists(eb.selectFrom('inbox').select('id').whereRef('inbox.ticketId', '=', 'ticket.id').where('kind', '=', 'ask').where('inbox.status', '=', 'pending')))
    if (filters.supervisorId)
      query = query.where(eb => eb.exists(eb.selectFrom('supervisor_ticket').select('ticketId').whereRef('supervisor_ticket.ticketId', '=', 'ticket.id').where('supervisorId', '=', filters.supervisorId!)))
    return query.orderBy('ticket.createdAt').orderBy('ticket.id').execute()
  }

  async withThreads<T>(write: (models: { project: Project, ticket: Ticket, thread: Thread, links: TicketThread, inbox: Inbox, state: SourceState }) => Promise<T>): Promise<T> {
    const operation = creation.then(() => this.db.transaction().execute(trx => write({
      project: new Project(trx),
      ticket: new Ticket(trx),
      thread: new Thread(trx),
      links: new TicketThread(trx),
      inbox: new Inbox(trx),
      state: new SourceState(trx),
    })))
    creation = operation.catch(() => undefined)
    return operation
  }

  async createWithThreads(projectId: string, title: string, threadIds: string[], description?: string): Promise<Selectable<DB['ticket']>> {
    if (!threadIds.length)
      throw new Error('至少需要一条来源话题')
    if (!this.db.isTransaction)
      return this.withThreads(({ ticket }) => ticket.createWithThreads(projectId, title, threadIds, description))
    const trx = this.db
    const project = await trx.selectFrom('project').selectAll().where('id', '=', projectId).executeTakeFirst()
    if (!project)
      throw new Error('项目不存在')
    const ids = [...new Set(threadIds)]
    const threads = await trx.selectFrom('thread').selectAll().where('id', 'in', ids).execute()
    if (threads.length !== ids.length)
      throw new Error('来源话题不存在')
      // 去重限同一项目内的活票：同一话题在同一项目里重复建票是噪音，
      // 但跨项目共用同一话题是正常协调（flow.md：一条话题可以同时被两个项目的票跟着）。
      // 终态的票不占话题：人叫停的是那张票，做完的也是那张票 ——
      // 那里的新活（调研结论获批后开工实施就是这样）本来就该另开一张票。
    const duplicate = await trx
      .selectFrom('ticket_thread')
      .innerJoin('ticket', 'ticket.id', 'ticket_thread.ticketId')
      .select(['ticket_thread.ticketId', 'ticket.status'])
      .where('ticket_thread.threadId', 'in', ids)
      .where('ticket.projectId', '=', projectId)
      .where('ticket.status', 'not in', [...CLOSED_STATUS])
      .executeTakeFirst()
    if (duplicate)
      throw new Error(`来源话题已关联工单：${duplicate.ticketId}（${duplicate.status}）`)
    const now = new Date().toISOString()
    const previous = await trx.selectFrom('ticket').select('id').execute()
    const highest = previous.reduce((max, row) => {
      const match = /^T-(\d+)$/.exec(row.id)
      return match ? Math.max(max, Number(match[1])) : max
    }, 0)
    let sequence = highest
    let id = `T-${String(sequence + 1).padStart(3, '0')}`
    while (await trx.selectFrom('ticket').select('id').where('id', '=', id).executeTakeFirst()) {
      sequence++
      id = `T-${String(sequence + 1).padStart(3, '0')}`
    }
    const row: Insertable<DB['ticket']> = { id, projectId, channelId: threads.find(row => row.id === ids[0])!.channelId, title, description: description ?? null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, prepareError: null }
    await trx.insertInto('ticket').values(row).execute()
    // 建票即确定归属：话题若还停在 pending，投递给项目编排时就绕过了主编排的 claim，
    // 界面会一直显示"未分诊"。这里补上归属，与 flow.md 的 triage=claimed 对齐。
    await trx.updateTable('thread').set({ projectId, triage: 'claimed', triagedAt: now }).where('id', 'in', ids).where('triage', '=', 'pending').execute()
    for (const [index, threadId] of ids.entries()) await trx.insertInto('ticket_thread').values({ ticketId: id, threadId, createdAt: new Date(Date.parse(now) + index).toISOString() }).execute()
    return (await new Ticket(trx).findById(id))!
  }

  async requireOpen(id: string, projectId?: string): Promise<Selectable<DB['ticket']>> {
    const row = await this.findById(id)
    if (!row || (projectId !== undefined && row.projectId !== projectId))
      throw new Error('工单不存在或不属于当前项目')
    if (CLOSED_STATUS.includes(row.status))
      throw new Error('工单已结束')
    return row
  }

  /**
   * 人在这条话题上又说话了，把做完的票唤醒。
   * 人叫停的票不在此列 —— 停止是人的决定，那里的新活要重新分诊，不能被一句 @ 唤醒。
   *
   * @returns 是否真的唤醒（票不是 done / completed 时为 false）。
   */
  async revive(id: string, updatedAt: string): Promise<boolean> {
    const result = await this.db
      .updateTable('ticket')
      .set({ status: 'queued', endedAt: null, updatedAt })
      .where('id', '=', id)
      .where('status', 'in', ['done', 'completed'])
      .executeTakeFirst()
    return Number(result.numUpdatedRows ?? 0) > 0
  }

  async closeThread(threadId: string, outcome: 'merged' | 'closed', at: string): Promise<string[]> {
    const thread = await this.db.selectFrom('thread').selectAll().where('id', '=', threadId).executeTakeFirst()
    if (!thread?.url || thread.kind !== 'pull')
      return []
    await this.threadClosed(thread, outcome, at)
    const ended: string[] = []
    for (const { ticketId } of await this.db.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', threadId).orderBy('createdAt').execute()) {
      const row = await this.findById(ticketId)
      if (!row || CLOSED_STATUS.includes(row.status))
        continue
      // 结单只认票自己的变更请求：订阅本身不构成归属，
      // 被误挂上别的票的 PR 时这张票既不记 prState 也不结单。
      if (!(await this.ownsPullRequest(row, thread)))
        continue
      if (row.prUrl === thread.url)
        await this.setPullRequest(ticketId, thread.url, outcome, row.ciState)
      const ticket = (await this.findById(ticketId))!
      const closed = await this.followsDone(ticket)
      if (!closed || await this.unfinished(ticketId, at))
        continue
      await this.end(ticket, closed.outcome, closed.at)
      ended.push(ticketId)
    }
    return ended
  }

  async endOnReport(ticketId: string, at: string): Promise<boolean> {
    const ticket = await this.findById(ticketId)
    if (!ticket || CLOSED_STATUS.includes(ticket.status))
      return false
    const closed = await this.followsDone(ticket)
    if (!closed)
      return false
    await this.end(ticket, closed.outcome, at)
    return true
  }

  private async end(ticket: Selectable<DB['ticket']>, outcome: 'merged' | 'closed', at: string): Promise<void> {
    await this.finish(ticket.id, 'done', at, new Date().toISOString())
    const message = `${ticket.id} 的变更请求已${outcome === 'merged' ? '合并' : '关闭'}：${ticket.prUrl ?? ticket.id}`
    for (const type of ['manager', 'orchestrator'] as const)
      await new Inbox(this.db).enqueue({ id: `supermesh:${outcome}:${ticket.id}:${storedRole[type]}`, type, origin: 'system', kind: 'notice', projectId: ticket.projectId, ticketId: ticket.id, title: outcome === 'merged' ? 'PR merged' : 'PR closed', message })
  }

  private async threadClosed(thread: Selectable<DB['thread']>, outcome: 'merged' | 'closed', at: string): Promise<void> {
    const updatedAt = new Date().toISOString()
    const value = JSON.stringify({ at, outcome })
    await this.db
      .insertInto('source_state')
      .values({ channelId: thread.channelId, name: closedName(thread.id), value, updatedAt })
      .onConflict(oc => oc.columns(['channelId', 'name']).doUpdateSet({ value, updatedAt }))
      .execute()
  }

  /** 这条 PR 是不是这张票自己的：记了 prUrl 只认它，没记时只认建票时的触发来源。 */
  private async ownsPullRequest(ticket: Selectable<DB['ticket']>, thread: Selectable<DB['thread']>): Promise<boolean> {
    if (ticket.prUrl)
      return ticket.prUrl === thread.url
    return (await this.sourceThread(ticket.id))?.id === thread.id
  }

  /** 建票时的触发来源：这条票最早的一条订阅。 */
  private async sourceThread(ticketId: string): Promise<Selectable<DB['thread']> | undefined> {
    return this.db
      .selectFrom('ticket_thread')
      .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
      .selectAll('thread')
      .where('ticket_thread.ticketId', '=', ticketId)
      .orderBy('ticket_thread.createdAt')
      .executeTakeFirst()
  }

  private async followsDone(ticket: Selectable<DB['ticket']>): Promise<{ at: string, outcome: 'merged' | 'closed' } | undefined> {
    const counted = await this.ownPullThreads(ticket)
    if (!counted.length)
      return undefined
    const closes: { at: string, outcome: 'merged' | 'closed' }[] = []
    for (const thread of counted) {
      const closed = await this.threadClosedAt(thread)
      if (!closed)
        return undefined
      closes.push(closed)
    }
    return closes.sort((left, right) => left.at.localeCompare(right.at)).at(-1)
  }

  /**
   * 算作这张票完成信号的话题：记了 prUrl 就只认它；
   * 没记 prUrl 时只看来源话题里的那条 PR —— 订阅到别的票的 PR 不能让它静默结单。
   */
  private async ownPullThreads(ticket: Selectable<DB['ticket']>): Promise<Selectable<DB['thread']>[]> {
    const threads = await this.pullThreads(ticket.id)
    if (ticket.prUrl)
      return threads.filter(thread => thread.url === ticket.prUrl)
    const source = await this.sourceThread(ticket.id)
    return source?.kind === 'pull' ? threads.filter(thread => thread.id === source.id) : []
  }

  private async threadClosedAt(thread: Selectable<DB['thread']>): Promise<{ at: string, outcome: 'merged' | 'closed' } | undefined> {
    const row = await this.db.selectFrom('source_state').select('value').where('channelId', '=', thread.channelId).where('name', '=', closedName(thread.id)).executeTakeFirst()
    return row ? JSON.parse(row.value) as { at: string, outcome: 'merged' | 'closed' } : undefined
  }

  private async pullThreads(ticketId: string): Promise<Selectable<DB['thread']>[]> {
    return this.db
      .selectFrom('ticket_thread')
      .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
      .selectAll('thread')
      .where('ticket_thread.ticketId', '=', ticketId)
      .where('thread.kind', '=', 'pull')
      .orderBy('ticket_thread.createdAt')
      .execute()
  }

  private async unfinished(ticketId: string, at: string): Promise<boolean> {
    const worker = await this.latestWorker(ticketId)
    if (!worker || !((worker.startedAt ?? worker.createdAt) > at))
      return false
    return !['ready', 'dropped'].includes(worker.reportState ?? '')
  }

  private async latestWorker(ticketId: string): Promise<Selectable<DB['worker']> | undefined> {
    return this.db.selectFrom('worker').selectAll().where('ticketId', '=', ticketId).orderBy('createdAt', 'desc').orderBy('id', 'desc').executeTakeFirst()
  }

  async setPausedIfOpen(id: string, paused: boolean, updatedAt: string): Promise<Selectable<DB['ticket']> | undefined> {
    return this.db.updateTable('ticket').set({ paused: paused ? 1 : 0, updatedAt }).where('id', '=', id).where('status', 'not in', [...CLOSED_STATUS]).returningAll().executeTakeFirst()
  }
}
