import type { Insertable, Kysely, Selectable, Updateable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export class Project extends Model<DB, 'project'> {
  constructor(db: Kysely<DB>) {
    super(db, 'project', 'id')
  }

  async findById(id: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db.selectFrom('project').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async listAll(): Promise<Selectable<DB['project']>[]> {
    return this.db.selectFrom('project').selectAll().orderBy('createdAt').orderBy('id').execute()
  }

  async listEnabled(): Promise<Selectable<DB['project']>[]> {
    return this.db.selectFrom('project').selectAll().where('isDefault', '=', 0).where('enabled', '=', 1).orderBy('createdAt').orderBy('id').execute()
  }

  // Historical tickets and sessions still resolve retired built-ins and dormant projects by ID.
  async listVisible(enabledOnly = false): Promise<Selectable<DB['project']>[]> {
    let query = this.db.selectFrom('project').selectAll().where('isDefault', '=', 0).where(eb => eb.or([
      eb('isGroup', '=', 1),
      eb.exists(eb.selectFrom('project_repository').select('repositoryId').whereRef('project_repository.projectId', '=', 'project.id')),
    ]))
    if (enabledOnly)
      query = query.where('enabled', '=', 1)
    return query.orderBy('createdAt').orderBy('id').execute()
  }

  async listVisibleForMainAgent(mainAgentId: string, enabledOnly = false): Promise<Selectable<DB['project']>[]> {
    let query = this.db
      .selectFrom('project')
      .selectAll('project')
      .where('project.isDefault', '=', 0)
      .where(eb => eb.exists(
        eb.selectFrom('main_agent_project')
          .select('main_agent_project.projectId')
          .where('main_agent_project.mainAgentId', '=', mainAgentId)
          .whereRef('main_agent_project.projectId', '=', 'project.id'),
      ))
      .where(eb => eb.or([
        eb('project.isGroup', '=', 1),
        eb.exists(eb.selectFrom('project_repository').select('repositoryId').whereRef('project_repository.projectId', '=', 'project.id')),
      ]))
    if (enabledOnly)
      query = query.where('project.enabled', '=', 1)
    return query.orderBy('project.createdAt').orderBy('project.id').execute()
  }

  async hasActiveTickets(projectId: string): Promise<boolean> {
    const active = await this.db
      .selectFrom('ticket')
      .select('id')
      .where('projectId', '=', projectId)
      .where('status', 'in', ['queued', 'running', 'ready'])
      .limit(1)
      .executeTakeFirst()
    return Boolean(active)
  }

  async findBySession(sessionId: string): Promise<Selectable<DB['project']> | undefined> {
    const rows = await this.db.selectFrom('project').selectAll().where('orchestratorSessionId', '=', sessionId).limit(2).execute()
    if (rows.length > 1)
      throw new Error('session_binding_conflict')
    return rows[0]
  }

  async findByRepositoryWorkspace(workspaceId: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db
      .selectFrom('project')
      .innerJoin('repository', 'repository.projectId', 'project.id')
      .selectAll('project')
      .where('repository.workspaceId', '=', workspaceId)
      .executeTakeFirst()
  }

  async findByRepositoryRemote(remoteUrl: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db
      .selectFrom('project')
      .innerJoin('repository', 'repository.projectId', 'project.id')
      .selectAll('project')
      .where('repository.remoteUrl', '=', remoteUrl)
      .orderBy('repository.enabled', 'desc')
      .orderBy('repository.createdAt')
      .executeTakeFirst()
  }

  async createProject(value: Pick<Insertable<DB['project']>, 'id' | 'name'> & Partial<Insertable<DB['project']>>): Promise<Selectable<DB['project']>> {
    const now = new Date().toISOString()
    await this.db
      .insertInto('project')
      .values({
        enabled: 1,
        monitorEnabled: 1,
        monitorAccountId: null,
        worktreeHooks: null,
        isDefault: 0,
        isGroup: 0,
        uiVideoDemo: null,
        orchestratorSessionId: null,
        defaultMainAgentId: null,
        createdAt: now,
        updatedAt: now,
        ...value,
      })
      .execute()
    return (await this.findById(value.id))!
  }

  async save(id: string, patch: Updateable<DB['project']>): Promise<Selectable<DB['project']> | undefined> {
    return this.db
      .updateTable('project')
      .set({ ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
  }

  async setManager(id: string, managerSessionId: string | null, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('project')
      .set({ orchestratorSessionId: managerSessionId, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async setEnabled(id: string, enabled: boolean, updatedAt = new Date().toISOString()): Promise<Selectable<DB['project']> | undefined> {
    return this.db
      .updateTable('project')
      .set({ enabled: enabled ? 1 : 0, updatedAt })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
  }

  async setDefaultMainAgent(id: string, defaultMainAgentId: string | null, updatedAt = new Date().toISOString()): Promise<Selectable<DB['project']> | undefined> {
    return this.db
      .updateTable('project')
      .set({ defaultMainAgentId, updatedAt })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
  }

  async remove(id: string): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const current = await trx.selectFrom('project').selectAll().where('id', '=', id).executeTakeFirst()
      if (!current || !current.isGroup || current.isDefault)
        return false
      const active = await trx
        .selectFrom('ticket')
        .select('id')
        .where('projectId', '=', id)
        .where('status', 'in', ['queued', 'running', 'ready'])
        .limit(1)
        .executeTakeFirst()
      if (active)
        return false

      const memberships = await trx
        .selectFrom('project_repository')
        .select('repositoryId')
        .where('projectId', '=', id)
        .execute()

      for (const { repositoryId } of memberships) {
        const repo = await trx.selectFrom('repository').selectAll().where('id', '=', repositoryId).executeTakeFirst()
        if (!repo)
          continue
        if (repo.projectId !== id) {
          await trx.deleteFrom('project_repository').where('repositoryId', '=', repositoryId).where('projectId', '=', id).execute()
          continue
        }
        const otherGroups = await trx
          .selectFrom('project_repository as membership')
          .innerJoin('project', 'project.id', 'membership.projectId')
          .select(['membership.projectId', 'membership.slug'])
          .where('membership.repositoryId', '=', repositoryId)
          .where('membership.projectId', '!=', id)
          .where('project.isGroup', '=', 1)
          .orderBy('membership.createdAt')
          .orderBy('membership.projectId')
          .execute()
        const successor = otherGroups[0]
        const now = new Date().toISOString()
        if (successor) {
          await trx
            .updateTable('repository')
            .set({ projectId: successor.projectId, slug: successor.slug, updatedAt: now })
            .where('id', '=', repositoryId)
            .execute()
        }
        else {
          const standaloneId = repo.standaloneProjectId ?? `proj_${id.replace(/^proj_/, '').slice(0, 4)}_${repositoryId.slice(-8)}`
          const existingStandalone = await trx.selectFrom('project').select('id').where('id', '=', standaloneId).executeTakeFirst()
          if (!existingStandalone) {
            await trx
              .insertInto('project')
              .values({
                id: standaloneId,
                name: repo.name,
                enabled: 1,
                monitorEnabled: 1,
                monitorAccountId: null,
                worktreeHooks: null,
                isDefault: 0,
                isGroup: 0,
                uiVideoDemo: null,
                orchestratorSessionId: null,
                defaultMainAgentId: current.defaultMainAgentId,
                createdAt: now,
                updatedAt: now,
              })
              .execute()
          }
          await trx
            .updateTable('repository')
            .set({ projectId: standaloneId, standaloneProjectId: null, updatedAt: now })
            .where('id', '=', repositoryId)
            .execute()
          const agentLinks = await trx
            .selectFrom('main_agent_project')
            .select('mainAgentId')
            .where('projectId', '=', id)
            .execute()
          for (const { mainAgentId } of agentLinks) {
            await trx
              .insertInto('main_agent_project')
              .values({ mainAgentId, projectId: standaloneId, createdAt: now })
              .onConflict(oc => oc.columns(['mainAgentId', 'projectId']).doNothing())
              .execute()
          }
        }
      }

      const result = await trx
        .deleteFrom('project')
        .where('id', '=', id)
        .where('isGroup', '=', 1)
        .where('isDefault', '=', 0)
        .executeTakeFirst()
      return Number(result.numDeletedRows ?? 0) > 0
    })
  }

  async removeStandalone(id: string): Promise<boolean> {
    const result = await this.db
      .deleteFrom('project')
      .where('id', '=', id)
      .where('isGroup', '=', 0)
      .where('isDefault', '=', 0)
      .where(eb => eb.not(eb.exists(eb.selectFrom('project_repository').select('repositoryId').whereRef('project_repository.projectId', '=', 'project.id'))))
      .where(eb => eb.not(eb.exists(eb.selectFrom('repository').select('id').whereRef('repository.projectId', '=', 'project.id'))))
      .where(eb => eb.not(eb.exists(
        eb.selectFrom('ticket')
          .select('id')
          .whereRef('ticket.projectId', '=', 'project.id')
          .where('ticket.status', 'in', ['queued', 'running', 'ready']),
      )))
      .executeTakeFirst()
    return Number(result.numDeletedRows ?? 0) > 0
  }
}
