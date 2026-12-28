import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterAll } from 'vitest'

const isolatedHome = mkdtempSync(join(tmpdir(), 'supermesh-unit-'))
process.env.DSH_HOME = isolatedHome
process.env.SUPERMESH_TEST_DB_FILE = join(isolatedHome, 'data.db')

afterAll(async () => {
  const { db } = await import('@/database')
  await db.destroy().catch(() => undefined)
  rmSync(isolatedHome, { recursive: true, force: true, maxRetries: 3 })
})
