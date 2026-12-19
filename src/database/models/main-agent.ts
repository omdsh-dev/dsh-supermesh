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
}
