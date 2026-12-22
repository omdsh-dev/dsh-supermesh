import type { Insertable, Kysely, Selectable, Updateable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export const DEFAULT_PROJECT_ID = 'default_ops'
export const DEFAULT_PROJECT_NAME = '通用与运维'

export class Project extends Model<DB, 'project'> {
  constructor(db: Kysely<DB>) {
    super(db, 'project', 'id')
  }

  async findById(id: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db.selectFrom('project').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async findDefault(): Promise<Selectable<DB['project']> | undefined> {
    const flagged = await this.db.selectFrom('project').selectAll().where('isDefault', '=', 1).orderBy('createdAt').executeTakeFirst()
    if (flagged)
      return flagged
    return this.findById(DEFAULT_PROJECT_ID)
  }

  async ensureDefault(): Promise<Selectable<DB['project']>> {
    const existing = await this.findDefault()
    if (existing) {
      if (existing.isDefault !== 1 || existing.enabled !== 1) {
        const updated = await this.save(existing.id, { isDefault: 1, enabled: 1 })
        if (updated)
          return updated
      }
      return existing
    }
    const now = new Date().toISOString()
    await this.db
      .insertInto('project')
      .values({
        id: DEFAULT_PROJECT_ID,
        name: DEFAULT_PROJECT_NAME,
        enabled: 1,
        isDefault: 1,
        isGroup: 0,
        uiVideoDemo: null,
        orchestratorSessionId: null,
        defaultMainAgentId: null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflict(oc => oc.column('id').doUpdateSet({ isDefault: 1, enabled: 1, updatedAt: now }))
      .execute()
    return (await this.findById(DEFAULT_PROJECT_ID))!
  }

  async listAll(): Promise<Selectable<DB['project']>[]> {
    return this.db.selectFrom('project').selectAll().orderBy('createdAt').orderBy('id').execute()
  }

  async listEnabled(): Promise<Selectable<DB['project']>[]> {
    return this.db.selectFrom('project').selectAll().where('enabled', '=', 1).orderBy('createdAt').orderBy('id').execute()
  }

  // Keep dormant standalone projects addressable for historical tickets and sessions.
  async listVisible(enabledOnly = false): Promise<Selectable<DB['project']>[]> {
    let query = this.db.selectFrom('project').selectAll().where(eb => eb.or([
      eb('isGroup', '=', 1),
      eb('isDefault', '=', 1),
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
