import type { Insertable, Kysely, Selectable, Updateable } from 'kysely'
import type { CiState, DB, PullRequestState, RepositorySourceKind, TicketRepositoryStatus } from '@/database/types'

export interface TicketRepositoryWithRepo extends Selectable<DB['ticket_repository']> {
  repositoryName: string
  repositorySlug: string
  directory: string
  remoteUrl: string | null
  defaultBranch: string | null
  sourceKind: RepositorySourceKind
}

const SETTLED_STATUS: readonly TicketRepositoryStatus[] = ['merged', 'closed']

export class TicketRepository {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async find(ticketId: string, repositoryId: string): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .executeTakeFirst()
  }

  async listByTicket(ticketId: string): Promise<Selectable<DB['ticket_repository']>[]> {
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .orderBy('createdAt')
      .orderBy('repositoryId')
      .execute()
  }

  async listByTickets(ticketIds: readonly string[]): Promise<Selectable<DB['ticket_repository']>[]> {
    if (!ticketIds.length)
      return []
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('ticketId', 'in', [...ticketIds])
      .orderBy('createdAt')
      .orderBy('repositoryId')
      .execute()
  }

  async listWithRepositoryByTicket(ticketId: string): Promise<TicketRepositoryWithRepo[]> {
    return this.db
      .selectFrom('ticket_repository')
      .innerJoin('repository', 'repository.id', 'ticket_repository.repositoryId')
      .selectAll('ticket_repository')
      .select([
        'repository.name as repositoryName',
        'repository.slug as repositorySlug',
        'repository.directory as directory',
        'repository.remoteUrl as remoteUrl',
        'repository.defaultBranch as defaultBranch',
        'repository.sourceKind as sourceKind',
      ])
      .where('ticket_repository.ticketId', '=', ticketId)
      .orderBy('ticket_repository.createdAt')
      .orderBy('repository.slug')
      .execute()
  }

  async listWithRepositoryByTickets(ticketIds: readonly string[]): Promise<TicketRepositoryWithRepo[]> {
    if (!ticketIds.length)
      return []
    return this.db
      .selectFrom('ticket_repository')
      .innerJoin('repository', 'repository.id', 'ticket_repository.repositoryId')
      .selectAll('ticket_repository')
      .select([
        'repository.name as repositoryName',
        'repository.slug as repositorySlug',
        'repository.directory as directory',
        'repository.remoteUrl as remoteUrl',
        'repository.defaultBranch as defaultBranch',
        'repository.sourceKind as sourceKind',
      ])
      .where('ticket_repository.ticketId', 'in', [...ticketIds])
      .orderBy('ticket_repository.createdAt')
      .orderBy('repository.slug')
      .execute()
  }

  async listByRepository(repositoryId: string): Promise<Selectable<DB['ticket_repository']>[]> {
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('repositoryId', '=', repositoryId)
      .orderBy('createdAt', 'desc')
      .execute()
  }

  async findByPullRequest(prUrl: string): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('prUrl', '=', prUrl)
      .executeTakeFirst()
  }

  async listByPullRequest(prUrl: string): Promise<Selectable<DB['ticket_repository']>[]> {
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('prUrl', '=', prUrl)
      .orderBy('createdAt')
      .execute()
  }

  async findByBranch(branch: string, repositoryId?: string): Promise<Selectable<DB['ticket_repository']> | undefined> {
    let query = this.db.selectFrom('ticket_repository').selectAll().where('branch', '=', branch)
    if (repositoryId)
      query = query.where('repositoryId', '=', repositoryId)
    return query.orderBy('updatedAt', 'desc').executeTakeFirst()
  }

  async listActiveWorktrees(): Promise<Selectable<DB['ticket_repository']>[]> {
    return this.db
      .selectFrom('ticket_repository')
      .selectAll()
      .where('worktreePath', 'is not', null)
      .execute()
  }

  async listClosedTicketWorktrees(): Promise<Selectable<DB['ticket_repository']>[]> {
    return this.db
      .selectFrom('ticket_repository')
      .innerJoin('ticket', 'ticket.id', 'ticket_repository.ticketId')
      .selectAll('ticket_repository')
      .where('ticket_repository.worktreePath', 'is not', null)
      .where('ticket.status', 'in', ['done', 'cancelled'])
      .execute()
  }

  async attach(value: Insertable<DB['ticket_repository']>): Promise<Selectable<DB['ticket_repository']>> {
    await this.db
      .insertInto('ticket_repository')
      .values(value)
      .onConflict(oc => oc.columns(['ticketId', 'repositoryId']).doUpdateSet({
        worktreePath: value.worktreePath ?? null,
        branch: value.branch ?? null,
        baseBranch: value.baseBranch ?? null,
        ...(value.status !== undefined ? { status: value.status } : {}),
        ...(value.prUrl !== undefined ? { prUrl: value.prUrl } : {}),
        ...(value.prState !== undefined ? { prState: value.prState } : {}),
        ...(value.ciState !== undefined ? { ciState: value.ciState } : {}),
        updatedAt: value.updatedAt,
      }))
      .execute()
    return (await this.find(value.ticketId, value.repositoryId))!
  }

  async attachMany(ticketId: string, repositoryIds: readonly string[], now = new Date().toISOString()): Promise<Selectable<DB['ticket_repository']>[]> {
    const ids = [...new Set(repositoryIds)]
    for (const repositoryId of ids) {
      await this.db
        .insertInto('ticket_repository')
        .values({
          ticketId,
          repositoryId,
          worktreePath: null,
          branch: null,
          baseBranch: null,
          status: 'pending',
          prUrl: null,
          prState: null,
          ciState: null,
          mergeMethod: null,
          mergedAt: null,
          mergeError: null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflict(oc => oc.columns(['ticketId', 'repositoryId']).doNothing())
        .execute()
    }
    return this.listByTicket(ticketId)
  }

  async save(ticketId: string, repositoryId: string, patch: Updateable<DB['ticket_repository']>): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.db
      .updateTable('ticket_repository')
      .set({ ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() })
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .returningAll()
      .executeTakeFirst()
  }

  async setWorktree(
    ticketId: string,
    repositoryId: string,
    value: { worktreePath: string | null, branch: string | null, baseBranch?: string | null },
    updatedAt = new Date().toISOString(),
  ): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.db
      .updateTable('ticket_repository')
      .set({
        worktreePath: value.worktreePath,
        branch: value.branch,
        ...(value.baseBranch !== undefined ? { baseBranch: value.baseBranch } : {}),
        updatedAt,
      })
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .returningAll()
      .executeTakeFirst()
  }

  async setStatus(
    ticketId: string,
    repositoryId: string,
    status: TicketRepositoryStatus,
    updatedAt = new Date().toISOString(),
    extra?: { mergeMethod?: string | null, mergedAt?: string | null, mergeError?: string | null },
  ): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.db
      .updateTable('ticket_repository')
      .set({
        status,
        ...(extra?.mergeMethod !== undefined ? { mergeMethod: extra.mergeMethod } : {}),
        ...(extra?.mergedAt !== undefined ? { mergedAt: extra.mergedAt } : {}),
        ...(extra?.mergeError !== undefined ? { mergeError: extra.mergeError } : {}),
        updatedAt,
      })
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .returningAll()
      .executeTakeFirst()
  }

  async setPullRequest(
    ticketId: string,
    repositoryId: string,
    prUrl: string | null,
    prState: PullRequestState | null,
    ciState: CiState | null,
    updatedAt = new Date().toISOString(),
  ): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.db
      .updateTable('ticket_repository')
      .set({ prUrl, prState, ciState, updatedAt })
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .returningAll()
      .executeTakeFirst()
  }

  async setMergeError(ticketId: string, repositoryId: string, mergeError: string | null, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('ticket_repository')
      .set({ mergeError, updatedAt })
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .execute()
  }

  async markAllReady(ticketId: string, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('ticket_repository')
      .set({ status: 'ready', mergeError: null, updatedAt })
      .where('ticketId', '=', ticketId)
      .where('status', 'in', ['pending', 'rejected'])
      .execute()
  }

  async markNoChanges(ticketId: string, repositoryId: string, updatedAt = new Date().toISOString()): Promise<Selectable<DB['ticket_repository']> | undefined> {
    return this.setStatus(ticketId, repositoryId, 'closed', updatedAt, {
      mergeMethod: 'no_changes',
      mergedAt: updatedAt,
      mergeError: null,
    })
  }

  async resetToPending(ticketId: string, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('ticket_repository')
      .set({ status: 'pending', mergeError: null, updatedAt })
      .where('ticketId', '=', ticketId)
      .execute()
  }

  async areAllSettled(ticketId: string): Promise<boolean> {
    const rows = await this.listByTicket(ticketId)
    return rows.length > 0 && rows.every(row => SETTLED_STATUS.includes(row.status))
  }

  async detach(ticketId: string, repositoryId: string): Promise<void> {
    await this.db
      .deleteFrom('ticket_repository')
      .where('ticketId', '=', ticketId)
      .where('repositoryId', '=', repositoryId)
      .execute()
  }
}
