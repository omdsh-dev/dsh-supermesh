import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { removeTree } from '@/utils/remove-tree'

const roots: string[] = []

async function temporaryRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'dsh-supermesh-remove-tree-'))
  roots.push(root)
  return root
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

describe('removeTree', () => {
  it('递归删除包含 .asar 归档文件的目录', async () => {
    const root = await temporaryRoot()
    await mkdir(join(root, 'resources', 'nested'), { recursive: true })
    await mkdir(join(root, 'empty'))
    await writeFile(join(root, 'resources', 'default_app.asar'), 'archive')
    await writeFile(join(root, 'resources', 'nested', 'PACKAGE.ASAR'), 'archive')
    await writeFile(join(root, 'resources', 'ordinary.txt'), 'text')

    await removeTree(root)

    await expect(stat(root)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('删除单个 .asar 文件和普通文件', async () => {
    const root = await temporaryRoot()
    const archive = join(root, 'app.asar')
    const ordinary = join(root, 'notes.txt')
    await writeFile(archive, 'archive')
    await writeFile(ordinary, 'text')

    await removeTree(archive)
    await removeTree(ordinary)

    await expect(stat(archive)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(stat(ordinary)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('目标不存在时保持幂等', async () => {
    const missing = join(tmpdir(), `dsh-supermesh-remove-tree-${randomUUID()}`)
    await expect(removeTree(missing)).resolves.toBeUndefined()
  })
})
