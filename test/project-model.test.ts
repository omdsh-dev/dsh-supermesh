import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Project } from '@/database/models/project'
import { Repository } from '@/database/models/repository'
import { SourceState } from '@/database/models/source-state'

let native: DatabaseSync
let connection: Kysely<DB>
let model: Project
let repositories: Repository
beforeEach(() => {
  native = new DatabaseSync(':memory:')
  for (const sql of Object.values(migrations))
    native.exec(sql)
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  model = new Project(connection)
  repositories = new Repository(connection)
})
afterEach(async () => connection.destroy())

describe('仓库分组', () => {
  const now = '2026-12-21'
  const workspace = { id: 'r', projectId: 'solo', workspaceId: 'w', name: 'API', directory: '/api', remoteUrl: null }

  it('旧内置项目退出可选列表，保留历史会话及仓库，不隐藏同名自建项目', async () => {
    await model.createProject({ id: 'default_ops', name: '通用与运维', isDefault: 1, orchestratorSessionId: 'legacy-session' })
    await repositories.upsertWorkspace({ ...workspace, projectId: 'default_ops' }, now)
    await model.createProject({ id: 'custom', name: '通用与运维', isGroup: 1 })
    expect((await model.listVisible()).map(row => row.id)).toEqual(['custom'])
    expect((await model.listVisible(true)).map(row => row.id)).toEqual(['custom'])
    expect((await model.listEnabled()).map(row => row.id)).toEqual(['custom'])
    expect(await model.findBySession('legacy-session')).toMatchObject({ id: 'default_ops' })
    expect(await repositories.listByProject('default_ops')).toMatchObject([{ id: 'r' }])
  })

  it('追加分组、同步、逐组移出，保留工单、会话和原独立项目', async () => {
    await model.createProject({ id: 'solo', name: 'Renamed', orchestratorSessionId: 'session' })
    await model.createProject({ id: 'a', name: 'A', isGroup: 1 })
    await model.createProject({ id: 'b', name: 'B', isGroup: 1, enabled: 0 })
    await repositories.upsertWorkspace(workspace, now)
    await repositories.upsertWorkspace({ ...workspace, id: 'r2', workspaceId: 'w2', directory: '/api2', projectId: 'a' }, now)
    native.exec(`
      INSERT INTO channel (id, name, createdAt) VALUES ('github', 'GitHub', '2026-12-21');
      INSERT INTO ticket (id, projectId, channelId, title, status, createdAt, updatedAt)
        VALUES ('T', 'solo', 'github', 'History', 'done', '2026-12-21', '2026-12-21');
      INSERT INTO ticket_repository (ticketId, repositoryId, createdAt, updatedAt) VALUES ('T', 'r', '2026-12-21', '2026-12-21');
    `)
    expect(await repositories.move('r', 'a')).toMatchObject({ slug: 'api-2', projectId: 'a' })
    expect(await model.remove('a')).toBe(false)
    expect((await model.listVisible(true)).map(p => p.id)).toEqual(['a'])
    expect((await repositories.listByProject('a')).map(r => r.id)).toEqual(['r', 'r2'])
    expect(await model.findByRepositoryWorkspace('w')).toMatchObject({ id: 'a' })
    expect(await repositories.move('r', 'b')).toMatchObject({ projectId: 'a' })
    expect(await repositories.move('r', 'b')).toMatchObject({ projectId: 'a' })
    expect(await repositories.listGroupIds('r')).toEqual(['a', 'b'])
    expect(await model.remove('b')).toBe(false)
    expect(await repositories.upsertWorkspace(workspace, now)).toMatchObject({ projectId: 'a' })
    expect(await repositories.listByProject('solo')).toEqual([])
    expect(await repositories.move('r', null, {}, 'a')).toMatchObject({ projectId: 'b' })
    expect(await repositories.listGroupIds('r')).toEqual(['b'])
    expect(await repositories.upsertWorkspace(workspace, now)).toMatchObject({ projectId: 'b' })
    expect(await repositories.move('r', null)).toMatchObject({ projectId: 'solo', directory: '/api' })
    expect(await repositories.listGroupIds('r')).toEqual([])
    expect(await model.findBySession('session')).toMatchObject({ id: 'solo', name: 'Renamed', isGroup: 0 })
    expect(native.prepare('SELECT projectId, repositoryId FROM ticket JOIN ticket_repository ON ticket.id = ticketId').all()).toEqual([{ projectId: 'solo', repositoryId: 'r' }])
    expect(native.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    expect(await model.remove('b')).toBe(true)
  })

  it('组内 slug 独立分配，次组可单独移除，主组退出后沿用次组 slug', async () => {
    await model.createProject({ id: 'z', name: 'Z', isGroup: 1 })
    await model.createProject({ id: 'a', name: 'A', isGroup: 1 })
    await repositories.upsertWorkspace({ ...workspace, projectId: 'z' }, now)
    await repositories.upsertWorkspace({ ...workspace, id: 'r2', workspaceId: 'w2', directory: '/api2', projectId: 'a' }, now)
    await repositories.move('r', 'a')
    expect(await repositories.listGroupIds('r')).toEqual(['z', 'a'])
    expect(await repositories.listGroupMemberships()).toEqual([
      { repositoryId: 'r', projectId: 'z' },
      { repositoryId: 'r', projectId: 'a' },
      { repositoryId: 'r2', projectId: 'a' },
    ])
    expect(await repositories.findByProjectSlug('a', 'api-2')).toMatchObject({ id: 'r', projectId: 'a', slug: 'api-2' })
    expect(await repositories.findByProjectSlug('z', 'api')).toMatchObject({ id: 'r' })
    expect((await repositories.listByProjectIds(['a', 'z'])).map(row => [row.id, row.projectId, row.slug])).toEqual([
      ['r', 'a', 'api-2'],
      ['r', 'z', 'api'],
      ['r2', 'a', 'api'],
    ])
    await expect(repositories.save('r2', { slug: 'api-2' })).rejects.toThrow('UNIQUE')
    expect(await repositories.findById('r2')).toMatchObject({ slug: 'api' })
    await repositories.move('r', null, { enabled: 0 }, 'a')
    expect(await repositories.listGroupIds('r')).toEqual(['z'])
    await expect(repositories.move('r', null, { name: 'bad' }, 'a')).rejects.toThrow('repository_not_in_group')
    await repositories.move('r', 'a')
    expect((await repositories.listEnabledByProject('a')).map(row => row.id)).toEqual(['r2'])
    expect(await repositories.move('r', null)).toMatchObject({ projectId: 'a', slug: 'api-2', name: 'API' })
    expect(await model.remove('z')).toBe(true)
    await repositories.remove('r')
    expect(await repositories.listGroupMemberships()).toEqual([{ repositoryId: 'r2', projectId: 'a' }])
    expect(native.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('组内新仓移出后只创建一个独立项目，拒绝把其他仓库当成组', async () => {
    await model.createProject({ id: 'a', name: 'A', isGroup: 1 })
    await model.createProject({ id: 'solo', name: 'Solo' })
    await repositories.upsertWorkspace({ ...workspace, projectId: 'a' }, now)
    await expect(repositories.move('r', 'solo', { name: 'bad' })).rejects.toThrow('project_not_group')
    await expect(repositories.move('r', 'missing')).rejects.toThrow('project_not_found')
    const detached = await repositories.move('r', null)
    expect(detached).toMatchObject({ name: 'API' })
    expect(await repositories.move('r', null)).toMatchObject({ projectId: detached!.projectId })
    expect(await model.listVisible()).toHaveLength(2)
    expect(await model.listVisible()).toContainEqual(expect.objectContaining({ id: 'a', isGroup: 1 }))
    expect(await model.listAll()).toHaveLength(3)
  })
})

describe('项目远端地址', () => {
  it('改名后写回新远端并保留其余字段', async () => {
    await model.createProject({ id: 'p1', name: 'Repo', createdAt: '2025-01-01T00:00:00.000Z', updatedAt: '2025-01-01T00:00:00.000Z' })
    await repositories.upsertWorkspace({ id: 'r1', projectId: 'p1', workspaceId: 'w1', name: 'Repo', directory: '/repo', remoteUrl: 'https://github.com/owner/old' }, '2025-01-01T00:00:00.000Z')
    await repositories.setRemoteUrl('r1', 'https://github.com/owner/new', '2025-02-01T00:00:00.000Z')
    expect(await repositories.findById('r1')).toMatchObject({ remoteUrl: 'https://github.com/owner/new', name: 'Repo', directory: '/repo', enabled: 1, updatedAt: '2025-02-01T00:00:00.000Z' })
  })
})

describe('采集状态按项目归属', () => {
  it('按后缀取到每个项目最近一次采集结果，不混入游标', async () => {
    const states = new SourceState(connection)
    await connection.insertInto('channel').values({ id: 'gitlab', name: 'GitLab', enabled: 1, host: 'http://10.0.0.5', createdAt: '2025-01-01T00:00:00.000Z' }).execute()
    await states.set('gitlab', 'p1:collection_status', JSON.stringify({ ok: false, reasons: ['repository_mismatch'], collectedAt: '2025-01-02T00:00:00.000Z' }), '2025-01-02T00:00:00.000Z')
    await states.set('gitlab', 'group/project:baseline', JSON.stringify('2025-01-01T00:00:00.000Z'), '2025-01-01T00:00:00.000Z')
    await states.set('gitlab', 'group/project:collection_status', JSON.stringify({ ok: true, reasons: [], collectedAt: '2025-01-03T00:00:00.000Z' }), '2025-01-03T00:00:00.000Z')
    const rows = await states.listBySuffix('collection_status')
    expect(rows.map(row => row.name).sort()).toEqual(['group/project:collection_status', 'p1:collection_status'])
    expect(JSON.parse(rows.find(row => row.name === 'p1:collection_status')!.value)).toMatchObject({ ok: false, reasons: ['repository_mismatch'] })
  })
})
