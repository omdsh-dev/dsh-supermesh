import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { createMigrator } from '@/database/utils/migration'

const retry = '20261220060000_worker_retry'
const groups = '20261221000000_repository_groups'

it.each(['groups-first', 'retry-first'])('upgrades %s without replaying migrations', async (history) => {
  const database = new DatabaseSync(':memory:')
  const db = new Kysely({ dialect: new NodeSqliteDialect({ database }) })
  try {
    const previous = Object.fromEntries(Object.entries(migrations).filter(([name]) => history === 'groups-first' ? name !== retry : name < groups))
    const initial = await createMigrator(db, database, previous).migrateToLatest()
    expect(initial.error).toBeUndefined()
    const upgrade = await createMigrator(db, database, migrations).migrateToLatest()
    expect(upgrade.error).toBeUndefined()
    expect(upgrade.results?.map(row => row.migrationName)).toEqual(Object.keys(migrations).filter(name => !(name in previous)))
    expect(database.prepare('PRAGMA table_info(worker)').all()).toContainEqual(expect.objectContaining({ name: 'retryAttempts' }))
    const restart = await createMigrator(db, database, migrations).migrateToLatest()
    expect(restart.error).toBeUndefined()
    expect(restart.results).toEqual([])
  }
  finally {
    await db.destroy()
  }
})
