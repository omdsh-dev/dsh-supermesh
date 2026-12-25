import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { Project } from '@/database/models/project'
import { Repository } from '@/database/models/repository'
import { Thread } from '@/database/models/thread'
import { TicketThread } from '@/database/models/ticket-thread'
import { Trigger } from '@/database/models/trigger'

const now = '2026-11-17T00:00:00.000Z'
let connection: Kysely<DB>
let project: Project
let repository: Repository

beforeEach(() => {
  const sqlite = new DatabaseSync(':memory:')
  for (const [, migration] of Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b))) sqlite.exec(migration)
  sqlite.exec('PRAGMA foreign_keys = ON')
  connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: sqlite }) })
  project = new Project(connection)
  repository = new Repository(connection)
})

afterEach(async () => {
  await connection.destroy()
})

function workspace(id: string, remoteUrl: string | null = 'https://github.com/org/repository.git') {
  return { id, projectId: id, workspaceId: `workspace-${id}`, name: 'Same display title', directory: `/isolated/${id}`, remoteUrl }
}

async function seedWorkspace(id: string, remoteUrl: string | null = 'https://github.com/org/repository.git', at = now) {
  await project.createProject({ id, name: 'Same display title', createdAt: at, updatedAt: at })
  return repository.upsertWorkspace(workspace(id, remoteUrl), at)
}

describe('workspace synchronization persistence', () => {
  it('removing an origin clears remoteUrl without losing repository identity or project session history binding', async () => {
    const original = await seedWorkspace('first')
    await project.setManager(original.projectId, 'historical-session', now)
    const updated = await repository.upsertWorkspace(workspace('first', null), '2026-11-18T00:00:00.000Z')
    expect(updated).toMatchObject({ id: original.id, projectId: original.projectId, enabled: 1, remoteUrl: null, createdAt: now })
    expect(await project.findById(original.projectId)).toMatchObject({ id: original.projectId, orchestratorSessionId: 'historical-session' })
    expect(await repository.listAll()).toHaveLength(1)
  })

  it('a remote rename written by the channel probe survives the next workspace synchronization', async () => {
    const original = await seedWorkspace('renamed')
    await repository.setRemoteUrl(original.id, 'https://github.com/new-owner/repository', '2026-11-18T00:00:00.000Z')
    const synced = await repository.upsertWorkspace(workspace('renamed'), '2026-11-19T00:00:00.000Z')
    expect(synced).toMatchObject({ id: original.id, remoteUrl: 'https://github.com/new-owner/repository', enabled: 1 })
  })

  it('a repository without a remote still picks up the address the workspace reports', async () => {
    const original = await seedWorkspace('discovered', null)
    const synced = await repository.upsertWorkspace(workspace('discovered'), '2026-11-19T00:00:00.000Z')
    expect(synced).toMatchObject({ id: original.id, remoteUrl: 'https://github.com/org/repository.git' })
  })

  it('a valid remote returning never silently re-enables a manually or automatically disabled repository', async () => {
    await seedWorkspace('manual')
    await repository.setEnabled('manual', false, now)
    await repository.upsertWorkspace({ ...workspace('manual'), name: 'Renamed' }, now)
    expect(await repository.findById('manual')).toMatchObject({ enabled: 0, name: 'Same display title' })
  })

  it('manual default branch and display name survive later workspace synchronization without touching other repositories', async () => {
    const edited = await seedWorkspace('edited')
    const other = await seedWorkspace('other')
    await repository.save(other.id, { name: 'Other repository', defaultBranch: 'trunk', updatedAt: '2026-11-18T00:00:00.000Z' })
    await repository.save(edited.id, { name: 'My repository', defaultBranch: 'release/1.0', updatedAt: '2026-11-18T00:00:00.000Z' })
    const synced = await repository.upsertWorkspace({ ...workspace('edited'), name: 'Workspace title', defaultBranch: 'main' }, '2026-11-19T00:00:00.000Z')
    expect(synced).toMatchObject({ id: edited.id, name: 'My repository', defaultBranch: 'release/1.0', enabled: 1 })
    expect(await repository.findById(other.id)).toMatchObject({ id: other.id, name: 'Other repository', defaultBranch: 'trunk', enabled: 1, updatedAt: '2026-11-18T00:00:00.000Z' })
    const syncedAgain = await repository.upsertWorkspace({ ...workspace('edited'), name: 'Another workspace title', defaultBranch: 'develop' }, '2026-11-20T00:00:00.000Z')
    expect(syncedAgain).toMatchObject({ id: edited.id, name: 'My repository', defaultBranch: 'release/1.0' })
    expect(await repository.findById(other.id)).toMatchObject({ name: 'Other repository', defaultBranch: 'trunk', updatedAt: '2026-11-18T00:00:00.000Z' })
  })

  it('a custom default branch saved before any detection is not replaced by the detected branch', async () => {
    const original = await seedWorkspace('custom')
    expect(original.defaultBranch).toBeNull()
    await repository.save(original.id, { defaultBranch: 'develop', updatedAt: '2026-11-18T00:00:00.000Z' })
    const synced = await repository.upsertWorkspace({ ...workspace('custom'), defaultBranch: 'main' }, '2026-11-19T00:00:00.000Z')
    expect(synced).toMatchObject({ id: original.id, defaultBranch: 'develop' })
  })

  it('blank display name and default branch fall back to workspace facts until manually set', async () => {
    const original = await seedWorkspace('blank')
    await repository.save(original.id, { name: '   ', defaultBranch: '   ', updatedAt: '2026-11-18T00:00:00.000Z' })
    const filled = await repository.upsertWorkspace({ ...workspace('blank'), name: ' Detected name ', defaultBranch: ' main ' }, '2026-11-19T00:00:00.000Z')
    expect(filled).toMatchObject({ id: original.id, name: 'Detected name', defaultBranch: 'main' })
    await repository.save(original.id, { name: 'Manual name', defaultBranch: 'release', updatedAt: '2026-11-20T00:00:00.000Z' })
    const preserved = await repository.upsertWorkspace({ ...workspace('blank'), name: 'Other name', defaultBranch: 'trunk' }, '2026-11-21T00:00:00.000Z')
    expect(preserved).toMatchObject({ id: original.id, name: 'Manual name', defaultBranch: 'release' })
  })

  it('clearing a default branch leaves it unset until the next workspace sync fills the detected branch', async () => {
    const original = await seedWorkspace('cleared')
    const initialized = await repository.upsertWorkspace({ ...workspace('cleared'), defaultBranch: 'main' }, '2026-11-18T00:00:00.000Z')
    expect(initialized).toMatchObject({ id: original.id, defaultBranch: 'main' })
    const cleared = await repository.save(original.id, { defaultBranch: null, updatedAt: '2026-11-19T00:00:00.000Z' })
    expect(cleared).toMatchObject({ defaultBranch: null, name: 'Same display title' })
    const synced = await repository.upsertWorkspace({ ...workspace('cleared'), defaultBranch: 'main' }, '2026-11-20T00:00:00.000Z')
    expect(synced).toMatchObject({ id: original.id, defaultBranch: 'main' })
    const clearedAgain = await repository.save(original.id, { defaultBranch: '   ', updatedAt: '2026-11-21T00:00:00.000Z' })
    expect(clearedAgain).toMatchObject({ defaultBranch: null })
    const withoutDetection = await repository.upsertWorkspace({ ...workspace('cleared'), defaultBranch: null }, '2026-11-22T00:00:00.000Z')
    expect(withoutDetection).toMatchObject({ id: original.id, defaultBranch: null })
  })

  it('detected default branch fills only a newly discovered or still unset repository', async () => {
    const discovered = await seedWorkspace('detected')
    expect(discovered.defaultBranch).toBeNull()
    const filled = await repository.upsertWorkspace({ ...workspace('detected'), defaultBranch: 'main' }, '2026-11-18T00:00:00.000Z')
    expect(filled).toMatchObject({ id: discovered.id, defaultBranch: 'main' })
    const laterProbe = await repository.upsertWorkspace({ ...workspace('detected'), defaultBranch: 'trunk' }, '2026-11-19T00:00:00.000Z')
    expect(laterProbe).toMatchObject({ id: discovered.id, defaultBranch: 'main' })
    await project.createProject({ id: 'explicit', name: 'Explicit', createdAt: now, updatedAt: now })
    const explicit = await repository.upsertWorkspace({ ...workspace('explicit'), defaultBranch: 'develop' }, '2026-11-18T00:00:00.000Z')
    const refreshed = await repository.upsertWorkspace({ ...workspace('explicit'), defaultBranch: 'main' }, '2026-11-19T00:00:00.000Z')
    expect(refreshed).toMatchObject({ id: explicit.id, defaultBranch: 'develop' })
  })

  it('missing workspace identities are disabled while same-name active workspaces and every history row survive', async () => {
    await seedWorkspace('removed')
    await seedWorkspace('present')
    await project.setManager('removed', 'old-session', now)
    await repository.disableUnavailableWorkspaces(['workspace-present'], now)
    expect(await repository.findById('removed')).toMatchObject({ enabled: 0 })
    expect(await project.findById('removed')).toMatchObject({ orchestratorSessionId: 'old-session' })
    expect(await repository.findById('present')).toMatchObject({ enabled: 1 })
    expect(await repository.listAll()).toHaveLength(2)
    await repository.disableUnavailableWorkspaces([], now)
    expect((await repository.listAll()).map(row => row.enabled)).toEqual([0, 0])
  })
})

describe('工作区迁移后的渠道归属', () => {
  const available = ['workspace-new']
  const repo = 'https://github.com/org/repo_name'

  beforeEach(async () => {
    await connection.insertInto('channel').values(['github', 'gitlab'].map(id => ({ id, name: id, enabled: 1, host: null, createdAt: now }))).onConflict(oc => oc.column('id').doNothing()).execute()
    await seedWorkspace('old', 'git@github.com:Org/Repo_Name.git')
    await seedWorkspace('new', repo)
    await repository.disableUnavailableWorkspaces(available, now)
  })

  async function record(id: string, refId = `org/repo_name:${id}`, channelId = 'github') {
    return new Thread(connection).record({ id, channelId, projectId: 'old', refId, kind: 'issue', title: id, triage: 'claimed', triagedAt: now, createdAt: now, updatedAt: now })
  }

  it('启动同步原地转交未读触发，保留分诊与历史，重复同步和评论重放不重复投递', async () => {
    const thread = await record('1')
    const inbox = new Inbox(connection)
    const enqueue = async (triggerId: string, projectId: string) => {
      await new Trigger(connection).ingest({ id: triggerId, channelId: 'github', threadId: thread.id, kind: 'comment', text: '跟进', mentioned: 1, at: now })
      return inbox.enqueue({ id: `${triggerId}:inbox:${projectId}`, type: 'manager', projectId, origin: 'channel', kind: 'trigger', threadId: thread.id, triggerId, message: '跟进' })
    }
    const pending = await enqueue('pending', 'old')
    const done = await enqueue('done', 'old')
    const read = await enqueue('read', 'old')
    await inbox.markDone(done.id, now)
    await inbox.markRead([read.id], now)
    await repository.rebindMovedThreads(available)
    await repository.rebindMovedThreads(available)
    expect(await new Thread(connection).findById(thread.id)).toEqual({ ...thread, projectId: 'new' })
    expect(await inbox.listPending('manager', 'new')).toEqual([{ ...pending, projectId: 'new' }])
    expect(await enqueue('pending', 'new')).toEqual({ ...pending, projectId: 'new' })
    expect(await enqueue('done', 'new')).toMatchObject({ id: done.id, status: 'done', projectId: 'old' })
    expect(await inbox.findById(read.id)).toMatchObject({ projectId: 'old', readAt: now })
    expect(await inbox.listRecent()).toHaveLength(3)
  })

  it('不抢占仍可用但手动停用的项目，不猜测多个候选，不转移其他仓库或工单订阅', async () => {
    const thread = await record('1')
    const foreign = await record('2', 'org/repoXname:2')
    const subscribed = await record('3')
    await connection.insertInto('ticket').values({ id: 'ticket', projectId: 'old', channelId: 'github', title: '已分派', status: 'running', createdAt: now, updatedAt: now }).execute()
    await new TicketThread(connection).link('ticket', subscribed.id, now)
    const threads = new Thread(connection)
    await repository.rebindMovedThreads([...available, 'workspace-old'])
    expect(await threads.findById(thread.id)).toEqual(thread)
    await seedWorkspace('second', repo)
    await repository.rebindMovedThreads([...available, 'workspace-second'])
    expect(await threads.findById(thread.id)).toEqual(thread)
    await repository.disableUnavailableWorkspaces(available, now)
    await repository.rebindMovedThreads(available)
    expect(await threads.findById(thread.id)).toMatchObject({ projectId: 'new' })
    expect(await threads.findById(foreign.id)).toEqual(foreign)
    expect(await threads.findById(subscribed.id)).toEqual(subscribed)
  })

  it('自建 GitLab 按完整站点和仓库路径匹配', async () => {
    const site = 'https://forge.example:8443'
    const remote = `${site}/group/sub/repo`
    await repository.setRemoteUrl('old', remote, now)
    await repository.setRemoteUrl('new', remote, now)
    const thread = await record('1', `${remote}:issue:1`, 'gitlab')
    const foreign = await record('2', 'https://elsewhere.example/group/sub/repo:issue:2', 'gitlab')
    await repository.rebindMovedThreads(available, site)
    const threads = new Thread(connection)
    expect(await threads.findById(thread.id)).toMatchObject({ projectId: 'new' })
    expect(await threads.findById(foreign.id)).toEqual(foreign)
  })
})

describe('repository local initialization', () => {
  it('new local repositories without a remote start enabled', async () => {
    expect(await seedWorkspace('empty', null)).toMatchObject({ enabled: 1, remoteUrl: null, sourceKind: 'local' })
  })
})

describe('同一仓库只保留一行启用仓库', () => {
  async function insert(id: string, remoteUrl: string, enabled: number, createdAt: string): Promise<void> {
    await project.createProject({ id, name: id, enabled, createdAt, updatedAt: createdAt })
    await connection.insertInto('repository').values({ id, projectId: id, name: id, slug: id, workspaceId: `workspace-${id}`, directory: `/isolated/${id}`, remoteUrl, defaultBranch: 'main', sourceKind: 'clone', enabled, createdAt, updatedAt: createdAt }).execute()
  }

  it('派工 worktree 带来的同仓库行被关闭，同步前已启用的正式仓库保留', async () => {
    await insert('worktree-a', 'https://github.com/org/repository', 1, '2026-12-10T02:09:25.000Z')
    await insert('worktree-b', 'https://github.com/org/repository', 1, '2026-12-10T02:09:26.000Z')
    await insert('formal', 'https://github.com/org/repository', 1, '2026-12-11T00:00:00.000Z')
    await repository.keepSingleEnabledPerRemote(['formal'], now)
    expect(await repository.findById('formal')).toMatchObject({ enabled: 1 })
    expect(await repository.findById('worktree-a')).toMatchObject({ enabled: 0 })
    expect(await repository.findById('worktree-b')).toMatchObject({ enabled: 0 })
  })

  it('同步前没有任何启用行时按创建时间保留最早的一行，其余关闭', async () => {
    await insert('later', 'https://github.com/org/repository', 1, '2026-12-11T00:00:01.000Z')
    await insert('earlier', 'https://github.com/org/repository', 1, '2026-12-11T00:00:00.000Z')
    await repository.keepSingleEnabledPerRemote([], now)
    expect(await repository.findById('earlier')).toMatchObject({ enabled: 1 })
    expect(await repository.findById('later')).toMatchObject({ enabled: 0 })
  })

  it('不同仓库各自保留一行，已禁用行不会被重新启用', async () => {
    await insert('one-a', 'https://github.com/org/one', 1, '2026-12-11T00:00:00.000Z')
    await insert('one-b', 'https://github.com/org/one', 1, '2026-12-11T00:00:01.000Z')
    await insert('two-a', 'https://github.com/org/two', 1, '2026-12-11T00:00:00.000Z')
    await insert('two-b', 'https://github.com/org/two', 1, '2026-12-11T00:00:01.000Z')
    await insert('three', 'https://github.com/org/three', 0, '2026-12-11T00:00:00.000Z')
    await repository.keepSingleEnabledPerRemote([], now)
    expect((await repository.listAll()).filter(row => row.enabled).map(row => row.id)).toEqual(['one-a', 'two-a'])
  })
})
