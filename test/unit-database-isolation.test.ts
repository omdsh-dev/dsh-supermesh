import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'
import { db } from '@/database'

describe('单测数据库隔离', () => {
  it('每个测试文件使用 DSH_HOME 下的独立数据库，不读取仓库根目录遗留的 worker 数据库', async () => {
    const file = process.env.SUPERMESH_TEST_DB_FILE
    expect(file).toBeDefined()
    expect(resolve(file!)).toBe(join(resolve(process.env.DSH_HOME!), 'data.db'))
    expect(existsSync(file!)).toBe(true)
    expect(await db.channel.listAll()).toEqual([])
  })
})
