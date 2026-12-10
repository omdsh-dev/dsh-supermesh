import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Project } from '@/database/models/project'

const now = '2026-11-17T00:00:00.000Z'
let connection: Kysely<DB>
let project: Project

beforeEach(() => {
  const sqlite = new DatabaseSync(':memory:')
  for (const [, migration] of Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b))) sqlite.exec(migration)
  sqlite.exec('PRAGMA foreign_keys = ON')
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: sqlite }) })
  project = new Project(connection)
})

afterEach(async () => {
  await connection.destroy()
})

function workspace(id: string, remoteUrl: string | null = 'https://github.com/org/repository.git') {
  return { id, workspaceId: `workspace-${id}`, name: 'Same display title', directory: `/isolated/${id}`, remoteUrl }
}

describe('workspace synchronization persistence', () => {
  it('removing an origin disables an existing project without losing its identity or session history binding', async () => {
    const original = await project.upsertWorkspace(workspace('first'), now)
    await project.setOrchestrator(original.id, 'historical-session', now)
    const updated = await project.upsertWorkspace(workspace('first', null), '2026-11-18T00:00:00.000Z')
    expect(updated).toMatchObject({ id: original.id, enabled: 0, remoteUrl: null, orchestratorSessionId: 'historical-session', createdAt: now })
    expect(await project.listAll()).toHaveLength(1)
  })

  it('a remote rename written by the channel probe survives the next workspace synchronization', async () => {
    const original = await project.upsertWorkspace(workspace('renamed'), now)
    await project.setRemoteUrl(original.id, 'https://github.com/new-owner/repository', '2026-11-18T00:00:00.000Z')
    const synced = await project.upsertWorkspace(workspace('renamed'), '2026-11-19T00:00:00.000Z')
    expect(synced).toMatchObject({ id: original.id, remoteUrl: 'https://github.com/new-owner/repository', enabled: 1 })
  })

  it('a project without a remote still picks up the address the workspace reports', async () => {
    const original = await project.upsertWorkspace(workspace('discovered', null), now)
    const synced = await project.upsertWorkspace(workspace('discovered'), '2026-11-19T00:00:00.000Z')
    expect(synced).toMatchObject({ id: original.id, remoteUrl: 'https://github.com/org/repository.git' })
  })

  it('a valid remote returning never silently re-enables a manually or automatically disabled project', async () => {
    await project.upsertWorkspace(workspace('manual'), now)
    await project.setEnabled('manual', false, now)
    await project.upsertWorkspace({ ...workspace('manual'), name: 'Renamed' }, now)
    expect(await project.findById('manual')).toMatchObject({ enabled: 0, name: 'Renamed' })
  })

  it('missing workspace identities are disabled while same-name active workspaces and every history row survive', async () => {
    await project.upsertWorkspace(workspace('removed'), now)
    await project.upsertWorkspace(workspace('present'), now)
    await project.setOrchestrator('removed', 'old-session', now)
    await project.disableUnavailable(['workspace-present'], now)
    expect(await project.findById('removed')).toMatchObject({ enabled: 0, orchestratorSessionId: 'old-session' })
    expect(await project.findById('present')).toMatchObject({ enabled: 1 })
    expect(await project.listAll()).toHaveLength(2)
    await project.disableUnavailable([], now)
    expect((await project.listAll()).map(row => row.enabled)).toEqual([0, 0])
  })
})

describe('repository remote security', () => {
  it('new projects without a usable remote start disabled', async () => {
    expect(await project.upsertWorkspace(workspace('empty', null), now)).toMatchObject({ enabled: 0 })
  })
})

describe('同一仓库只保留一行启用项目', () => {
  async function insert(id: string, remoteUrl: string, enabled: number, createdAt: string): Promise<void> {
    await connection.insertInto('project').values({ id, name: id, workspaceId: `workspace-${id}`, directory: `/isolated/${id}`, remoteUrl, enabled, orchestratorSessionId: null, createdAt, updatedAt: createdAt }).execute()
  }

  it('派工 worktree 带来的同仓库行被关闭，同步前已启用的正式项目保留', async () => {
    await insert('worktree-a', 'https://github.com/org/repository', 1, '2026-12-10T02:09:25.000Z')
    await insert('worktree-b', 'https://github.com/org/repository', 1, '2026-12-10T02:09:26.000Z')
    await insert('formal', 'https://github.com/org/repository', 1, '2026-12-11T00:00:00.000Z')
    await project.keepSingleEnabledPerRemote(['formal'], now)
    expect(await project.findById('formal')).toMatchObject({ enabled: 1 })
    expect(await project.findById('worktree-a')).toMatchObject({ enabled: 0 })
    expect(await project.findById('worktree-b')).toMatchObject({ enabled: 0 })
  })

  it('同步前没有任何启用行时按创建时间保留最早的一行，其余关闭', async () => {
    await insert('later', 'https://github.com/org/repository', 1, '2026-12-11T00:00:01.000Z')
    await insert('earlier', 'https://github.com/org/repository', 1, '2026-12-11T00:00:00.000Z')
    await project.keepSingleEnabledPerRemote([], now)
    expect(await project.findById('earlier')).toMatchObject({ enabled: 1 })
    expect(await project.findById('later')).toMatchObject({ enabled: 0 })
  })

  it('不同仓库各自保留一行，已禁用行不会被重新启用', async () => {
    await insert('one-a', 'https://github.com/org/one', 1, '2026-12-11T00:00:00.000Z')
    await insert('one-b', 'https://github.com/org/one', 1, '2026-12-11T00:00:01.000Z')
    await insert('two-a', 'https://github.com/org/two', 1, '2026-12-11T00:00:00.000Z')
    await insert('two-b', 'https://github.com/org/two', 1, '2026-12-11T00:00:01.000Z')
    await insert('three', 'https://github.com/org/three', 0, '2026-12-11T00:00:00.000Z')
    await project.keepSingleEnabledPerRemote([], now)
    expect((await project.listAll()).filter(row => row.enabled).map(row => row.id)).toEqual(['one-a', 'two-a'])
  })
})
