import type { Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'

export class SourceAdmin {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async listByChannel(channelId: string): Promise<Selectable<DB['source_admin']>[]> {
    return this.db
      .selectFrom('source_admin')
      .selectAll()
      .where('channelId', '=', channelId)
      .orderBy('identity')
      .execute()
  }

  async listAll(): Promise<Selectable<DB['source_admin']>[]> {
    return this.db
      .selectFrom('source_admin')
      .selectAll()
      .orderBy('channelId')
      .orderBy('identity')
      .execute()
  }

  async listEnabledIdentities(channelId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('source_admin')
      .select('identity')
      .where('channelId', '=', channelId)
      .where('enabled', '=', 1)
      .orderBy('identity')
      .execute()
    return rows.map(row => row.identity)
  }

  async find(channelId: string, identity: string): Promise<Selectable<DB['source_admin']> | undefined> {
    return this.db
      .selectFrom('source_admin')
      .selectAll()
      .where('channelId', '=', channelId)
      .where('identity', '=', identity)
      .executeTakeFirst()
  }

  async replaceChannel(channelId: string, entries: { identity: string, name: string }[], at: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const existing = await trx.selectFrom('source_admin').selectAll().where('channelId', '=', channelId).execute()
      const existingBy = new Map(existing.map(row => [row.identity, row]))
      const desired = new Set(entries.map(entry => entry.identity))
      for (const row of existing) {
        if (!desired.has(row.identity))
          await trx.deleteFrom('source_admin').where('id', '=', row.id).execute()
      }
      for (const entry of entries) {
        const current = existingBy.get(entry.identity)
        if (current) {
          if (current.name !== entry.name || current.enabled !== 1)
            await trx.updateTable('source_admin').set({ name: entry.name, enabled: 1 }).where('id', '=', current.id).execute()
          continue
        }
        await trx.insertInto('source_admin').values({ id: `${channelId}:${entry.identity}`, channelId, identity: entry.identity, name: entry.name, enabled: 1, createdAt: at }).execute()
      }
    })
  }

  async importLegacy(channelId: string, names: string[], at: string): Promise<{ imported: string[], skipped: string[] }> {
    const imported: string[] = []
    const skipped: string[] = []
    await this.db.transaction().execute(async (trx) => {
      const existing = await trx.selectFrom('source_admin').select('identity').where('channelId', '=', channelId).execute()
      const seen = new Set(existing.map(row => row.identity))
      for (const raw of names) {
        const name = raw.trim()
        const identity = normalizeIdentity(name)
        if (!name || !identity || seen.has(identity)) {
          if (name)
            skipped.push(name)
          continue
        }
        seen.add(identity)
        await trx.insertInto('source_admin').values({ id: `${channelId}:${identity}`, channelId, identity, name, enabled: 1, createdAt: at }).execute()
        imported.push(name)
      }
    })
    return { imported, skipped }
  }
}

export function normalizeIdentity(value: string): string {
  return value.trim().toLowerCase()
}
