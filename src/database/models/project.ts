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
    const result = await this.db.deleteFrom('project')
      .where('id', '=', id)
      .where('isGroup', '=', 1)
      .where('isDefault', '=', 0)
      .where('orchestratorSessionId', 'is', null)
      .where(eb => eb.not(eb.exists(eb.selectFrom('project_repository').select('repositoryId').whereRef('project_repository.projectId', '=', 'project.id'))))
      .where(eb => eb.not(eb.exists(eb.selectFrom('ticket').select('id').whereRef('ticket.projectId', '=', 'project.id'))))
      .where(eb => eb.not(eb.exists(eb.selectFrom('thread').select('id').whereRef('thread.projectId', '=', 'project.id'))))
      .where(eb => eb.not(eb.exists(eb.selectFrom('inbox').select('id').whereRef('inbox.projectId', '=', 'project.id'))))
      .executeTakeFirst()
    return Number(result.numDeletedRows ?? 0) > 0
  }
}
