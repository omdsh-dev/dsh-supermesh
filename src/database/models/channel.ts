import type { Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export class Channel extends Model<DB, 'channel'> {
  constructor(db: Kysely<DB>) {
    super(db, 'channel', 'id')
  }

  async saveConfiguration(id: string, name: string, host: string | null, enabled: boolean, metadata: { commitName: string, commitEmail: string, providerId?: string, meshBot?: true }, account?: { name: string, avatar: string | null, providerId?: string }, hostChanged = false, extra?: { kind?: string | null, mainAgentId?: string | null }): Promise<void> {
    const now = new Date().toISOString()
    await this.db.transaction().execute(async (trx) => {
      const previous = await trx.selectFrom('channel').selectAll().where('id', '=', id).executeTakeFirst()
      const activation = await trx.selectFrom('source_state').select('name').where('channelId', '=', id).where('name', '=', 'activation').executeTakeFirst()
      const resolvedKind = extra?.kind ?? previous?.kind ?? (id.includes(':') ? id.slice(0, id.indexOf(':')) : id)
      const resolvedMainAgentId = extra && 'mainAgentId' in extra ? (extra.mainAgentId ?? null) : (previous?.mainAgentId ?? null)
      await trx.insertInto('channel').values({ id, kind: resolvedKind, name, host, enabled: enabled ? 1 : 0, mainAgentId: resolvedMainAgentId, createdAt: now }).onConflict(oc => oc.column('id').doUpdateSet({ kind: resolvedKind, name, host, enabled: enabled ? 1 : 0, ...(extra && 'mainAgentId' in extra ? { mainAgentId: resolvedMainAgentId } : {}) })).execute()
      if (enabled && (!previous?.enabled || hostChanged || !activation)) {
        const observedAt = previous?.enabled && !hostChanged ? previous.createdAt : now
        await trx.insertInto('source_state').values({ channelId: id, name: 'activation', value: JSON.stringify(observedAt), updatedAt: now }).onConflict(oc => oc.columns(['channelId', 'name']).doUpdateSet({ value: JSON.stringify(observedAt), updatedAt: now })).execute()
      }
      await trx.insertInto('source_state').values({ channelId: id, name: 'configuration', value: JSON.stringify(metadata), updatedAt: now }).onConflict(oc => oc.columns(['channelId', 'name']).doUpdateSet({ value: JSON.stringify(metadata), updatedAt: now })).execute()
      if (account) {
        await trx.deleteFrom('channel_account').where('channelId', '=', id).where('role', '=', 'bot').execute()
        await trx.insertInto('channel_account').values({ id: `${id}:bot`, channelId: id, role: 'bot', name: account.name, avatar: account.avatar, status: 'online', createdAt: now }).execute()
      }
    })
  }

  async removeMeshBinding(): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx.updateTable('channel').set({ enabled: 0 }).where('id', '=', 'ds-bot').execute()
      await trx.deleteFrom('source_state').where('channelId', '=', 'ds-bot').where('name', '=', 'configuration').execute()
      await trx.deleteFrom('channel_account').where('channelId', '=', 'ds-bot').where('role', '=', 'bot').execute()
    })
  }

  async removeCredentials(id: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx.updateTable('channel').set({ enabled: 0 }).where('id', '=', id).execute()
      if (id === 'ds-bot') {
        await trx.updateTable('channel_account').set({ status: 'offline' }).where('channelId', '=', id).execute()
        return
      }
      await trx.deleteFrom('channel_account').where('channelId', '=', id).where('role', '=', 'bot').execute()
      await trx.updateTable('channel_account').set({ status: 'offline' }).where('channelId', '=', id).where('role', '=', 'admin').execute()
    })
  }

  async findEnabled(): Promise<Selectable<DB['channel']>[]> {
    return this.db
      .selectFrom('channel')
      .selectAll()
      .where('enabled', '=', 1)
      .orderBy('id')
      .execute()
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    await this.db
      .updateTable('channel')
      .set({ enabled: enabled ? 1 : 0 })
      .where('id', '=', id)
      .execute()
  }

  async findById(id: string): Promise<Selectable<DB['channel']> | undefined> {
    return this.db.selectFrom('channel').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async listAll(): Promise<Selectable<DB['channel']>[]> {
    return this.db.selectFrom('channel').selectAll().orderBy('id').execute()
  }

  async listByMainAgent(mainAgentId: string): Promise<Selectable<DB['channel']>[]> {
    return this.db
      .selectFrom('channel')
      .selectAll()
      .where('mainAgentId', '=', mainAgentId)
      .orderBy('id')
      .execute()
  }

  async createInstance(value: { id: string, kind: string, name: string, mainAgentId: string, host?: string | null, enabled?: boolean }): Promise<Selectable<DB['channel']>> {
    const now = new Date().toISOString()
    await this.db
      .insertInto('channel')
      .values({
        id: value.id,
        kind: value.kind,
        name: value.name,
        host: value.host ?? null,
        enabled: value.enabled ? 1 : 0,
        mainAgentId: value.mainAgentId,
        createdAt: now,
      })
      .execute()
    return (await this.findById(value.id))!
  }

  async removeInstance(id: string): Promise<boolean> {
    const result = await this.db.deleteFrom('channel').where('id', '=', id).executeTakeFirst()
    return Number(result.numDeletedRows ?? 0) > 0
  }

  async setMainAgent(id: string, mainAgentId: string | null): Promise<void> {
    await this.db.updateTable('channel').set({ mainAgentId }).where('id', '=', id).execute()
  }
}
