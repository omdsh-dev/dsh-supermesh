import type { Insertable, Kysely, Selectable, Updateable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export const DEFAULT_MAIN_AGENT_ID = 'default'
export const DEFAULT_MAIN_AGENT_NAME = '默认主代理'

export class MainAgent extends Model<DB, 'main_agent'> {
  constructor(db: Kysely<DB>) {
    super(db, 'main_agent', 'id')
  }

  async ensureDefault(): Promise<Selectable<DB['main_agent']>> {
    const existing = await this.findDefault()
    if (existing)
      return existing
    const now = new Date().toISOString()
    await this.db
      .insertInto('main_agent')
      .values({
        id: DEFAULT_MAIN_AGENT_ID,
        name: DEFAULT_MAIN_AGENT_NAME,
        description: '',
        isDefault: 1,
        enabled: 1,
        persona: '',
        orchestratorSessionId: null,
        receptionSessionId: null,
        modelOverrides: null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflict(oc => oc.column('id').doUpdateSet({ isDefault: 1, enabled: 1, updatedAt: now }))
      .execute()
    return (await this.findById(DEFAULT_MAIN_AGENT_ID))!
  }

  async findDefault(): Promise<Selectable<DB['main_agent']> | undefined> {
    const flagged = await this.db
      .selectFrom('main_agent')
      .selectAll()
      .where('isDefault', '=', 1)
      .orderBy('createdAt')
      .executeTakeFirst()
    if (flagged)
      return flagged
    return this.findById(DEFAULT_MAIN_AGENT_ID)
  }

  async findById(id: string): Promise<Selectable<DB['main_agent']> | undefined> {
    return this.db.selectFrom('main_agent').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async listAll(): Promise<Selectable<DB['main_agent']>[]> {
    return this.db
      .selectFrom('main_agent')
      .selectAll()
      .orderBy('isDefault', 'desc')
      .orderBy('createdAt', 'asc')
      .orderBy('id', 'asc')
      .execute()
  }

  async listEnabled(): Promise<Selectable<DB['main_agent']>[]> {
    return this.db
      .selectFrom('main_agent')
      .selectAll()
      .where('enabled', '=', 1)
      .orderBy('isDefault', 'desc')
      .orderBy('createdAt', 'asc')
      .orderBy('id', 'asc')
      .execute()
  }

  async findBySession(sessionId: string): Promise<{ agent: Selectable<DB['main_agent']>, role: 'orchestrator' | 'reception' } | undefined> {
    const rows = await this.db
      .selectFrom('main_agent')
      .selectAll()
      .where(eb => eb.or([
        eb('orchestratorSessionId', '=', sessionId),
        eb('receptionSessionId', '=', sessionId),
      ]))
      .limit(2)
      .execute()
    if (rows.length > 1)
      throw new Error('session_binding_conflict')
    const row = rows[0]
    if (!row)
      return undefined
    if (row.orchestratorSessionId === sessionId && row.receptionSessionId === sessionId)
      throw new Error('session_binding_conflict')
    return {
      agent: row,
      role: row.receptionSessionId === sessionId ? 'reception' : 'orchestrator',
    }
  }

  async createAgent(value: Pick<Insertable<DB['main_agent']>, 'id' | 'name'> & Partial<Insertable<DB['main_agent']>>): Promise<Selectable<DB['main_agent']>> {
    const now = new Date().toISOString()
    await this.db
      .insertInto('main_agent')
      .values({
        description: '',
        isDefault: 0,
        enabled: 1,
        persona: '',
        orchestratorSessionId: null,
        receptionSessionId: null,
        modelOverrides: null,
        createdAt: now,
        updatedAt: now,
        ...value,
      })
      .execute()
    return (await this.findById(value.id))!
  }

  async save(id: string, patch: Updateable<DB['main_agent']>): Promise<Selectable<DB['main_agent']> | undefined> {
    return this.db
      .updateTable('main_agent')
      .set({ ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
  }

  async setOrchestratorSession(id: string, orchestratorSessionId: string | null, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('main_agent')
      .set({ orchestratorSessionId, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async setReceptionSession(id: string, receptionSessionId: string | null, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('main_agent')
      .set({ receptionSessionId, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async removeAgent(id: string): Promise<boolean> {
    if (id === DEFAULT_MAIN_AGENT_ID)
      throw new Error('cannot_delete_default_main_agent')
    const row = await this.findById(id)
    if (!row)
      return false
    if (row.isDefault)
      throw new Error('cannot_delete_default_main_agent')
    const result = await this.db.deleteFrom('main_agent').where('id', '=', id).executeTakeFirst()
    return Number(result.numDeletedRows ?? 0) > 0
  }

  async listVisibleProjectIds(mainAgentId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('main_agent_project')
      .select('projectId')
      .where('mainAgentId', '=', mainAgentId)
      .orderBy('createdAt')
      .orderBy('projectId')
      .execute()
    return rows.map(row => row.projectId)
  }

  async listAllVisibleProjectBindings(): Promise<{ mainAgentId: string, projectId: string }[]> {
    return this.db
      .selectFrom('main_agent_project')
      .select(['mainAgentId', 'projectId'])
      .orderBy('mainAgentId')
      .orderBy('createdAt')
      .orderBy('projectId')
      .execute()
  }

  async listVisibleMainAgentIds(projectId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('main_agent_project')
      .select('mainAgentId')
      .where('projectId', '=', projectId)
      .orderBy('createdAt')
      .orderBy('mainAgentId')
      .execute()
    return rows.map(row => row.mainAgentId)
  }

  async isProjectVisible(mainAgentId: string, projectId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('main_agent_project')
      .select('projectId')
      .where('mainAgentId', '=', mainAgentId)
      .where('projectId', '=', projectId)
      .executeTakeFirst()
    return Boolean(row)
  }

  async grantProject(mainAgentId: string, projectId: string, createdAt = new Date().toISOString()): Promise<void> {
    await this.db
      .insertInto('main_agent_project')
      .values({ mainAgentId, projectId, createdAt })
      .onConflict(oc => oc.columns(['mainAgentId', 'projectId']).doNothing())
      .execute()
  }

  async revokeProject(mainAgentId: string, projectId: string): Promise<void> {
    await this.db
      .deleteFrom('main_agent_project')
      .where('mainAgentId', '=', mainAgentId)
      .where('projectId', '=', projectId)
      .execute()
  }

  async setVisibleProjects(mainAgentId: string, projectIds: readonly string[], now = new Date().toISOString()): Promise<string[]> {
    const unique = [...new Set(projectIds.map(id => id.trim()).filter(Boolean))]
    await this.db.transaction().execute(async (trx) => {
      await trx.deleteFrom('main_agent_project').where('mainAgentId', '=', mainAgentId).execute()
      for (const projectId of unique) {
        await trx
          .insertInto('main_agent_project')
          .values({ mainAgentId, projectId, createdAt: now })
          .onConflict(oc => oc.columns(['mainAgentId', 'projectId']).doNothing())
          .execute()
      }
    })
    return this.listVisibleProjectIds(mainAgentId)
  }

  async setProjectVisibleMainAgents(projectId: string, mainAgentIds: readonly string[], now = new Date().toISOString()): Promise<string[]> {
    const unique = [...new Set(mainAgentIds.map(id => id.trim()).filter(Boolean))]
    await this.db.transaction().execute(async (trx) => {
      await trx.deleteFrom('main_agent_project').where('projectId', '=', projectId).execute()
      for (const mainAgentId of unique) {
        await trx
          .insertInto('main_agent_project')
          .values({ mainAgentId, projectId, createdAt: now })
          .onConflict(oc => oc.columns(['mainAgentId', 'projectId']).doNothing())
          .execute()
      }
    })
    return this.listVisibleMainAgentIds(projectId)
  }
}
