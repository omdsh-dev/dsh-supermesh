import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterAll } from 'vitest'

const isolatedHome = mkdtempSync(join(tmpdir(), 'supermesh-unit-'))
process.env.DSH_HOME = isolatedHome
process.env.SUPERMESH_TEST_DB_FILE = join(isolatedHome, 'data.db')

afterAll(async () => {
  const closeKey = Symbol.for('supermesh.unit-database-close')
  const close = Reflect.get(globalThis, closeKey)
  Reflect.deleteProperty(globalThis, closeKey)
  if (typeof close === 'function')
    await close()
  rmSync(isolatedHome, { recursive: true, force: true, maxRetries: 3 })
})
