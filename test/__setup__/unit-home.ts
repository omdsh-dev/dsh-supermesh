import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterAll } from 'vitest'

const isolatedHome = mkdtempSync(join(tmpdir(), 'supermesh-unit-'))
process.env.DSH_HOME = isolatedHome

afterAll(() => {
  rmSync(isolatedHome, { recursive: true, force: true, maxRetries: 3 })
})
