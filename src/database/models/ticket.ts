import type { Insertable, Kysely, Selectable, SelectQueryBuilder, Updateable } from 'kysely'
import type { CiState, DB, PullRequestState, TicketStatus } from '@/database/types'
import type { TicketStage } from '@/utils/ticket-state'
import { sql } from 'kysely'
import { Model } from 'kysely-model'
import { storedRole } from '@/database/inbox-roles'
import { Inbox } from '@/database/models/inbox'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { Project } from '@/database/models/project'
import { SourceState } from '@/database/models/source-state'
import { Thread } from '@/database/models/thread'
import { TicketAuthorization } from '@/database/models/ticket-authorization'
import { TicketThread } from '@/database/models/ticket-thread'
import { TriggerRoute } from '@/database/models/trigger-route'
import { formatChannelName, formatForgeOutcomeTitle } from '@/utils/display'
import { deriveTicketState } from '@/utils/ticket-state'
import { queuedPositions } from '@/utils/worker-slots'

const CLOSED_STATUS: readonly TicketStatus[] = ['done', 'completed', 'cancelled']
const closedName = (threadId: string): string => `thread_closed:${threadId}`
let creation: Promise<unknown> = Promise.resolve()

export type TicketStatusFilter = 'all' | 'in_progress' | 'blocked' | 'queued' | 'running' | 'idle' | 'review' | 'completed' | 'cancelled'

export interface TicketListFilters {
  query?: string
  channel?: string
  projectId?: string
  mainAgentId?: string
  status?: TicketStatusFilter
  hasPrOnly?: boolean
}

export interface TicketListItem extends Selectable<DB['ticket']> {
  channelName: string | null
  projectName: string | null
  activeSessionId: string | null
  activeSessionStatus: string | null
  latestWorkerId: string | null
  latestWorkerEndedAt: string | null
  stage: TicketStage
  latestTriggerRef: string | null
  latestTriggerKind: string | null
  latestTriggerActor: string | null
  latestTriggerUrl: string | null
  latestThreadRef: string | null
  latestThreadKind: string | null
  queuePosition: number | null
  queuePriority: 'human' | 'background' | null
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
    | { readonly ok: false, readonly reason: 'closed' | 'owned', readonly owner?: string }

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
      .set({ status: 'running', startedAt, updatedAt, prepareError: null })
      .where('id', '=', id)
      .where('status', 'not in', [...CLOSED_STATUS])
      .where(eb => eb.or([eb('prState', 'is', null), eb('prState', 'not in', ['merged', 'closed'])]))
      .execute()
  }

  async finish(id: string, status: TicketStatus, endedAt: string, updatedAt: string, reason?: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('ticket')
        .set({ status, endedAt, updatedAt, prepareError: null })
        .where('id', '=', id)
        .execute()
      if (status === 'cancelled') {
        await new TriggerRoute(trx).releaseTicket(id, status, endedAt)
        await new Inbox(trx).returnPendingTicket(id, reason ?? 'ticket_cancelled', endedAt)
        return
      }
      await trx
        .updateTable('inbox')
        .set({ status: 'done', doneAt: endedAt })
        .where('ticketId', '=', id)
        .where('kind', '=', 'ask')
        .where('status', '=', 'pending')
        .execute()
      await new TriggerRoute(trx).releaseTicket(id, status, endedAt)
    })
  }

  /** 采集侧按已挂上的变更请求反查票。 */
  async listByPullRequest(projectId: string, prUrl: string): Promise<Selectable<DB['ticket']>[]> {
    return this.db
      .selectFrom('ticket')
      .selectAll()
      .where('ticket.projectId', '=', projectId)
      .where(eb => eb.or([
        eb('ticket.prUrl', '=', prUrl),
        eb.exists(
          eb.selectFrom('ticket_thread')
            .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
            .select('ticket_thread.threadId')
            .whereRef('ticket_thread.ticketId', '=', 'ticket.id')
            .where('ticket_thread.ownsPullRequest', '=', 1)
            .where('thread.kind', '=', 'pull')
            .where('thread.url', '=', prUrl),
        ),
      ]))
      .execute()
  }

  async ownedPullRequestUrls(ticketId: string): Promise<string[]> {
    const ticket = await this.findById(ticketId)
    if (!ticket)
      return []
    const rows = await this.db
      .selectFrom('ticket_thread')
      .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
      .select('thread.url')
      .where('ticket_thread.ticketId', '=', ticketId)
      .where('ticket_thread.ownsPullRequest', '=', 1)
      .where('thread.kind', '=', 'pull')
      .execute()
    const urls = new Set<string>()
    if (ticket.prUrl) {
      urls.add(ticket.prUrl)
      const source = await this.sourceThread(ticketId)
      if (source?.kind === 'pull' && source.url)
        urls.add(source.url)
    }
    for (const row of rows) {
      if (row.url)
        urls.add(row.url)
    }
    return [...urls]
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

  async claimPullRequest(ticketId: string, threadId: string, prUrl: string, at: string): Promise<PullRequestClaim> {
    const claim = async (trx: Kysely<DB>): Promise<PullRequestClaim> => {
      const ticket = await trx.selectFrom('ticket').selectAll().where('id', '=', ticketId).executeTakeFirst()
      if (!ticket || CLOSED_STATUS.includes(ticket.status))
        return { ok: false, reason: 'closed' }
      const owners = new Set<string>()
      const byUrl = await trx
        .selectFrom('ticket')
        .select('ticket.id')
        .where('ticket.id', '!=', ticketId)
        .where('ticket.status', '!=', 'cancelled')
        .where('ticket.prUrl', '=', prUrl)
        .execute()
      for (const row of byUrl)
        owners.add(row.id)
      const links = await trx
        .selectFrom('ticket_thread')
        .innerJoin('ticket', 'ticket.id', 'ticket_thread.ticketId')
        .select(['ticket_thread.ticketId', 'ticket_thread.ownsPullRequest', 'ticket_thread.createdAt'])
        .where('ticket_thread.threadId', '=', threadId)
        .where('ticket_thread.ticketId', '!=', ticketId)
        .where('ticket.status', '!=', 'cancelled')
        .execute()
      for (const link of links) {
        if (link.ownsPullRequest) {
          owners.add(link.ticketId)
          continue
        }
        const earlier = await trx
          .selectFrom('ticket_thread')
          .select('threadId')
          .where('ticketId', '=', link.ticketId)
          .where('createdAt', '<', link.createdAt)
          .executeTakeFirst()
        if (!earlier)
          owners.add(link.ticketId)
      }
      const owner = [...owners][0]
      if (owner)
        return { ok: false, reason: 'owned', owner }
      const existing = await trx
        .selectFrom('ticket_thread')
        .select('ownsPullRequest')
        .where('ticketId', '=', ticketId)
        .where('threadId', '=', threadId)
        .executeTakeFirst()
      const alreadyOwned = ticket.prUrl === prUrl || Boolean(existing?.ownsPullRequest)
      let ownsAsSource = false
      if (!alreadyOwned && ticket.prUrl) {
        const source = await trx
          .selectFrom('ticket_thread')
          .select('threadId')
          .where('ticketId', '=', ticketId)
          .orderBy('createdAt')
          .executeTakeFirst()
        ownsAsSource = source?.threadId === threadId
      }
      if (alreadyOwned || ownsAsSource) {
        await new TicketThread(trx).ownPullRequest(ticketId, threadId, at)
        return { ok: true }
      }
      if (ticket.prUrl) {
        const previous = await trx
          .selectFrom('thread')
          .select('id')
          .where('url', '=', ticket.prUrl)
          .where('kind', '=', 'pull')
          .executeTakeFirst()
        if (previous)
          await new TicketThread(trx).ownPullRequest(ticketId, previous.id, at)
      }
      await new TicketThread(trx).ownPullRequest(ticketId, threadId, at)
      const prState: PullRequestState | null = ticket.prState === 'merged' || ticket.prState === 'closed' ? 'open' : ticket.prState
      await trx.updateTable('ticket').set({ prUrl, prState, ciState: null }).where('id', '=', ticketId).execute()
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

  async setPrepareError(id: string, prepareError: string | null, updatedAt: string, options?: { workerId?: string }): Promise<boolean> {
    let query = this.db
      .updateTable('ticket')
      .set({ prepareError, updatedAt })
      .where('id', '=', id)
      .where('status', 'not in', [...CLOSED_STATUS])
    if (options?.workerId) {
      const workerId = options.workerId
      query = query.where(eb => eb.exists(
        eb.selectFrom('worker')
          .select('worker.id')
          .whereRef('worker.ticketId', '=', 'ticket.id')
          .where('worker.id', '=', workerId)
          .where('worker.status', '=', 'running'),
      ))
    }
    const result = await query.executeTakeFirst()
    return Number(result.numUpdatedRows ?? 0) > 0
  }

  /**
   * 内部调度推进票的状态。票进了终态就不能再被后台路径写回非终态：
   * 停止是人的决定，派工、回收、结算都不能把它重新拉起。
   *
   * @returns 是否真的写入了（票已结束时为 false）。
   */
  async setOpenStatus(id: string, status: TicketStatus, updatedAt: string, options?: { keepPrepareError?: boolean }): Promise<boolean> {
    const query = this.db
      .updateTable('ticket')
      .set(options?.keepPrepareError ? { status, updatedAt } : { status, updatedAt, prepareError: null })
      .where('id', '=', id)
      .where('status', 'not in', [...CLOSED_STATUS])
    const result = await query.executeTakeFirst()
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

  private async loadFacts(ticketIds: string[]) {
    if (!ticketIds.length)
      return { latestWorkers: new Map<string, Selectable<DB['worker']>>(), runningWorkers: new Map<string, Selectable<DB['worker']>>(), pendingAskTicketIds: new Set<string>() }
    const [workers, asks] = await Promise.all([
      this.db.selectFrom('worker').selectAll().where('ticketId', 'in', ticketIds).orderBy('createdAt').orderBy('id').execute(),
      this.db.selectFrom('inbox').select('ticketId').where('ticketId', 'in', ticketIds).where('kind', '=', 'ask').where('status', '=', 'pending').where(inner => inner.or([inner('inbox.deliveryState', '!=', 'failed'), inner('inbox.nextRetryAt', 'is not', null)])).execute(),
    ])
    const latestWorkers = new Map<string, Selectable<DB['worker']>>()
    const runningWorkers = new Map<string, Selectable<DB['worker']>>()
    for (const worker of workers) {
      latestWorkers.set(worker.ticketId, worker)
      if (worker.status === 'running')
        runningWorkers.set(worker.ticketId, worker)
    }
    return {
      latestWorkers,
      runningWorkers,
      pendingAskTicketIds: new Set(asks.map(row => row.ticketId).filter((id): id is string => Boolean(id))),
    }
  }

  private derivedState(row: Selectable<DB['ticket']>, facts: Awaited<ReturnType<Ticket['loadFacts']>>) {
    return deriveTicketState({
      ticket: row,
      latestWorker: facts.latestWorkers.get(row.id) ?? null,
      pendingAsk: facts.pendingAskTicketIds.has(row.id),
    })
  }

  private filteredQuery(filters: TicketListFilters = {}) {
    let query = this.db.selectFrom('ticket')
    if (filters.channel && filters.channel !== 'all')
      query = query.where('ticket.channelId', '=', filters.channel)
    if (filters.projectId && filters.projectId !== 'all')
      query = query.where('ticket.projectId', '=', filters.projectId)
    if (filters.mainAgentId && filters.mainAgentId !== 'all') {
      if (filters.mainAgentId === DEFAULT_MAIN_AGENT_ID)
        query = query.where(eb => eb.or([eb('ticket.mainAgentId', 'is', null), eb('ticket.mainAgentId', '=', DEFAULT_MAIN_AGENT_ID)]))
      else
        query = query.where('ticket.mainAgentId', '=', filters.mainAgentId)
    }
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
    return query
  }

  async findManyPage(page = 1, pageSize = 8, filters: TicketListFilters = {}): Promise<{ data: TicketListItem[], total: number }> {
    const size = Math.max(1, Math.min(100, pageSize))
    const offset = (Math.max(1, page) - 1) * size
    const candidates = await this.filteredQuery(filters).selectAll('ticket').orderBy('ticket.createdAt', 'desc').orderBy('ticket.id').execute()
    const candidateFacts = await this.loadFacts(candidates.map(row => row.id))
    const matching = candidates.filter((row) => {
      if (!filters.status || filters.status === 'all')
        return true
      const state = this.derivedState(row, candidateFacts)
      if (filters.status === 'in_progress')
        return !row.paused && ['running', 'queued', 'review'].includes(state.stage)
      if (filters.status === 'blocked')
        return !['ended', 'cancelled'].includes(state.stage) && (row.paused !== 0 || state.stage === 'needs_human')
      if (filters.status === 'completed')
        return state.stage === 'ended'
      if (filters.status === 'idle')
        return state.stage === 'idle'
      return state.stage === filters.status
    })
    const total = matching.length
    const rows = matching.slice(offset, offset + size)
    if (!rows.length)
      return { data: [], total }
    const ticketIds = rows.map(row => row.id)
    const projectIds = [...new Set(rows.map(row => row.projectId))]
    const channelIds = [...new Set(rows.map(row => row.channelId))]
    const [projects, channels, queuedWorkers, directTriggers, linkedTriggers] = await Promise.all([
      this.db.selectFrom('project').select(['id', 'name']).where('id', 'in', projectIds).execute(),
      this.db.selectFrom('channel').select(['id', 'name']).where('id', 'in', channelIds).execute(),
      this.db.selectFrom('worker').select(['id', 'ticketId', 'priority', 'createdAt']).where('status', '=', 'queued').execute(),
      this.db
        .selectFrom('inbox')
        .innerJoin('trigger', 'trigger.id', 'inbox.triggerId')
        .innerJoin('trigger_thread', join => join
          .onRef('trigger_thread.triggerId', '=', 'trigger.id')
          .on('trigger_thread.relation', '=', 'primary'))
        .innerJoin('thread', 'thread.id', 'trigger_thread.threadId')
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
        .innerJoin('trigger_thread', join => join
          .onRef('trigger_thread.threadId', '=', 'ticket_thread.threadId')
          .on('trigger_thread.relation', '=', 'primary'))
        .innerJoin('trigger', 'trigger.id', 'trigger_thread.triggerId')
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
    const facts = await this.loadFacts(ticketIds)
    const projectById = new Map(projects.map(item => [item.id, item.name]))
    const channelById = new Map(channels.map(item => [item.id, item.name]))
    const queueByTicket = queuedPositions(queuedWorkers)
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
      const active = facts.runningWorkers.get(row.id)
      const latest = facts.latestWorkers.get(row.id)
      const state = this.derivedState(row, facts)
      const latestTrigger = triggerByTicket.get(row.id)
      const queue = queueByTicket.get(row.id)
      return {
        ...row,
        prepareError: state.prepareError,
        stage: state.stage,
        channelName: channelById.get(row.channelId) ?? formatChannelName(row.channelId),
        projectName: projectById.get(row.projectId) ?? null,
        activeSessionId: active?.id ?? null,
        activeSessionStatus: active?.status ?? null,
        latestWorkerId: latest && (latest.status === 'running' || latest.startedAt) ? latest.id : null,
        latestWorkerEndedAt: latest?.endedAt ?? null,
        latestTriggerRef: latestTrigger?.ref ?? null,
        latestTriggerKind: latestTrigger?.kind ?? null,
        latestTriggerActor: latestTrigger?.actor ?? null,
        latestTriggerUrl: latestTrigger?.url ?? null,
        latestThreadRef: latestTrigger?.threadRef ?? null,
        latestThreadKind: latestTrigger?.threadKind ?? null,
        queuePosition: queue?.position ?? null,
        queuePriority: queue?.priority ?? null,
      }
    })
    return { data, total }
  }

  async countFiltered(filters: TicketListFilters = {}): Promise<TicketCounts> {
    const since = new Date(Date.now() - 86_400_000).toISOString()
    const rows = await this.filteredQuery(filters).selectAll('ticket').execute()
    const facts = await this.loadFacts(rows.map(row => row.id))
    let added = 0
    let inProgress = 0
    let completed = 0
    let blocked = 0
    for (const row of rows) {
      const state = this.derivedState(row, facts)
      if (row.createdAt >= since)
        added++
      if (!row.paused && ['running', 'queued', 'review'].includes(state.stage))
        inProgress++
      if (state.stage === 'ended')
        completed++
      if (!['ended', 'cancelled'].includes(state.stage) && (row.paused !== 0 || state.stage === 'needs_human'))
        blocked++
    }
    return {
      all: rows.length,
      added,
      inProgress,
      completed,
      blocked,
    }
  }

  /** 全量票，供统计类接口使用；不受分页上限影响。 */
  async listAll(): Promise<Selectable<DB['ticket']>[]> {
    return this.findManyQuery().execute()
  }

  async listFiltered(filters: { projectId?: string, mainAgentId?: string, status?: TicketStatus, attentionOnly?: boolean, supervisorId?: string } = {}): Promise<(Selectable<DB['ticket']> & { attention: boolean, stage: TicketStage })[]> {
    let query = this.db.selectFrom('ticket').selectAll('ticket').select(eb => eb.exists(eb.selectFrom('inbox').select('id').whereRef('inbox.ticketId', '=', 'ticket.id').where('kind', '=', 'ask').where('inbox.status', '=', 'pending').where(inner => inner.or([inner('inbox.deliveryState', '!=', 'failed'), inner('inbox.nextRetryAt', 'is not', null)]))).as('attention'))
    if (filters.projectId)
      query = query.where('ticket.projectId', '=', filters.projectId)
    if (filters.mainAgentId) {
      if (filters.mainAgentId === DEFAULT_MAIN_AGENT_ID)
        query = query.where(eb => eb.or([eb('ticket.mainAgentId', 'is', null), eb('ticket.mainAgentId', '=', DEFAULT_MAIN_AGENT_ID)]))
      else
        query = query.where('ticket.mainAgentId', '=', filters.mainAgentId)
    }
    if (filters.status)
      query = query.where('ticket.status', '=', filters.status)
    else query = query.where('ticket.status', 'not in', [...CLOSED_STATUS])
    if (filters.attentionOnly)
      query = query.where(eb => eb.exists(eb.selectFrom('inbox').select('id').whereRef('inbox.ticketId', '=', 'ticket.id').where('kind', '=', 'ask').where('inbox.status', '=', 'pending').where(inner => inner.or([inner('inbox.deliveryState', '!=', 'failed'), inner('inbox.nextRetryAt', 'is not', null)]))))
    if (filters.supervisorId)
      query = query.where(eb => eb.exists(eb.selectFrom('supervisor_ticket').select('ticketId').whereRef('supervisor_ticket.ticketId', '=', 'ticket.id').where('supervisorId', '=', filters.supervisorId!)))
    const rows = await query.orderBy('ticket.createdAt').orderBy('ticket.id').execute()
    const facts = await this.loadFacts(rows.map(row => row.id))
    return rows.map((row) => {
      const state = this.derivedState(row, facts)
      return { ...row, attention: state.pendingAsk, stage: state.stage, prepareError: state.prepareError }
    })
  }

  async withThreads<T>(write: (models: { project: Project, ticket: Ticket, thread: Thread, links: TicketThread, inbox: Inbox, state: SourceState, authorization: TicketAuthorization }) => Promise<T>): Promise<T> {
    const operation = creation.then(() => this.db.transaction().execute(trx => write({
      project: new Project(trx),
      ticket: new Ticket(trx),
      thread: new Thread(trx),
      links: new TicketThread(trx),
      inbox: new Inbox(trx),
      state: new SourceState(trx),
      authorization: new TicketAuthorization(trx),
    })))
    creation = operation.catch(() => undefined)
    return operation
  }

  async createWithThreads(projectId: string, title: string, threadIds: string[], description?: string, mainAgentId?: string | null): Promise<Selectable<DB['ticket']>> {
    if (!threadIds.length)
      throw new Error('至少需要一条来源话题')
    if (!this.db.isTransaction)
      return this.withThreads(({ ticket }) => ticket.createWithThreads(projectId, title, threadIds, description, mainAgentId))
    const trx = this.db
    const project = await trx.selectFrom('project').selectAll().where('id', '=', projectId).executeTakeFirst()
    if (!project)
      throw new Error('项目不存在')
    const ids = [...new Set(threadIds)]
    const threads = await trx.selectFrom('thread').selectAll().where('id', 'in', ids).execute()
    if (threads.length !== ids.length)
      throw new Error('来源话题不存在')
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
    const primaryThread = threads.find(row => row.id === ids[0])!
    const resolvedMainAgentId = mainAgentId ?? primaryThread.mainAgentId ?? project.defaultMainAgentId ?? null
    const row: Insertable<DB['ticket']> = { id, projectId, channelId: primaryThread.channelId, mainAgentId: resolvedMainAgentId, title, description: description ?? null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, prepareError: null }
    await trx.insertInto('ticket').values(row).execute()
    // 建票即确定归属：话题若还停在 pending，投递给项目编排时就绕过了主编排的 claim，
    // 界面会一直显示"未分诊"。这里补上归属，与 flow.md 的 triage=claimed 对齐。
    await trx.updateTable('thread').set({ projectId, triage: 'claimed', triagedAt: now, ...(resolvedMainAgentId ? { mainAgentId: resolvedMainAgentId } : {}) }).where('id', 'in', ids).where('triage', '=', 'pending').execute()
    for (const [index, threadId] of ids.entries())
      await trx.insertInto('ticket_thread').values({ ticketId: id, threadId, relation: index === 0 ? 'source' : 'followed', createdAt: new Date(Date.parse(now) + index).toISOString() }).execute()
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
      .set({ status: 'queued', endedAt: null, updatedAt, prepareError: null, prState: null, ciState: null })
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
    const ticketIds = new Set<string>()
    for (const { ticketId } of await this.db.selectFrom('ticket_thread').select('ticketId').where('threadId', '=', threadId).orderBy('createdAt').execute())
      ticketIds.add(ticketId)
    if (thread.projectId) {
      for (const { id } of await this.db.selectFrom('ticket').select('id').where('projectId', '=', thread.projectId).where('prUrl', '=', thread.url).execute())
        ticketIds.add(id)
    }
    for (const ticketId of ticketIds) {
      const row = await this.findById(ticketId)
      if (!row || CLOSED_STATUS.includes(row.status))
        continue
      if (!(await this.ownsPullRequest(row, thread)))
        continue
      const closed = await this.followsDone(row)
      if (row.prUrl) {
        const nextState = closed ? closed.outcome : 'open'
        if (row.prState !== nextState)
          await this.setPullRequest(ticketId, row.prUrl, nextState, row.ciState)
      }
      if (!closed || await this.unfinished(ticketId, at))
        continue
      const ticket = (await this.findById(ticketId))!
      await this.end(ticket, closed.outcome, closed.at, closed.url)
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
    await this.end(ticket, closed.outcome, at, closed.url)
    return true
  }

  private async end(ticket: Selectable<DB['ticket']>, outcome: 'merged' | 'closed', at: string, closedUrl?: string | null): Promise<void> {
    await this.finish(ticket.id, 'done', at, new Date().toISOString())
    const target = ticket.prUrl ? (closedUrl ?? ticket.prUrl) : ticket.id
    const message = `${ticket.id} 的变更请求已${outcome === 'merged' ? '合并' : '关闭'}：${target}`
    const title = formatForgeOutcomeTitle(ticket.id, outcome, ticket.prUrl ? target : null)
    for (const type of ['manager', 'orchestrator'] as const)
      await new Inbox(this.db).enqueue({ id: `supermesh:${outcome}:${ticket.id}:${storedRole[type]}`, type, origin: 'system', kind: 'notice', mainAgentId: ticket.mainAgentId, projectId: ticket.projectId, ticketId: ticket.id, title, message })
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

  private async ownsPullRequest(ticket: Selectable<DB['ticket']>, thread: Selectable<DB['thread']>): Promise<boolean> {
    if (!thread.url || thread.kind !== 'pull')
      return false
    if (ticket.prUrl === thread.url)
      return true
    const link = await this.db
      .selectFrom('ticket_thread')
      .select('ownsPullRequest')
      .where('ticketId', '=', ticket.id)
      .where('threadId', '=', thread.id)
      .executeTakeFirst()
    if (link?.ownsPullRequest)
      return true
    const source = await this.sourceThread(ticket.id)
    return source?.id === thread.id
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

  private async followsDone(ticket: Selectable<DB['ticket']>): Promise<{ at: string, outcome: 'merged' | 'closed', url: string | null } | undefined> {
    const counted = await this.ownPullThreads(ticket)
    if (!counted.length)
      return undefined
    const closes: { at: string, outcome: 'merged' | 'closed', url: string | null }[] = []
    for (const thread of counted) {
      const closed = await this.threadClosedAt(thread)
      if (!closed)
        return undefined
      closes.push({ ...closed, url: thread.url })
    }
    return closes.sort((left, right) => left.at.localeCompare(right.at)).at(-1)
  }

  private async ownPullThreads(ticket: Selectable<DB['ticket']>): Promise<Selectable<DB['thread']>[]> {
    const threads = await this.pullThreads(ticket.id)
    const source = await this.sourceThread(ticket.id)
    return threads.filter(thread =>
      Boolean(thread.ownsPullRequest)
      || thread.id === source?.id
      || Boolean(ticket.prUrl && thread.url === ticket.prUrl),
    )
  }

  private async threadClosedAt(thread: Selectable<DB['thread']>): Promise<{ at: string, outcome: 'merged' | 'closed' } | undefined> {
    const row = await this.db.selectFrom('source_state').select('value').where('channelId', '=', thread.channelId).where('name', '=', closedName(thread.id)).executeTakeFirst()
    return row ? JSON.parse(row.value) as { at: string, outcome: 'merged' | 'closed' } : undefined
  }

  private async pullThreads(ticketId: string) {
    return this.db
      .selectFrom('ticket_thread')
      .innerJoin('thread', 'thread.id', 'ticket_thread.threadId')
      .selectAll('thread')
      .select('ticket_thread.ownsPullRequest')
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
