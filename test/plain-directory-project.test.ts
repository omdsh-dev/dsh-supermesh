import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { afterAll, describe, expect, it } from 'vitest'

const execute = promisify(execFile)
const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'plain-directory-project-'))
const previousDshHome = process.env.DSH_HOME
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const { db } = await import('@/database')
const { project } = await import('@/service/project')
const { repository } = await import('@/service/repository')
const { result } = await import('@/service/result')
const { forge } = await import('@/service/forge')
const { worktree } = await import('@/service/worktree')

const createdTicketIds: string[] = []

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execute('git', args, {
    cwd,
    env: {
      ...process.env,
      LC_ALL: 'C',
      GIT_TERMINAL_PROMPT: '0',
      GIT_AUTHOR_NAME: 'SuperMesh Test',
      GIT_AUTHOR_EMAIL: 'test@supermesh.local',
      GIT_COMMITTER_NAME: 'SuperMesh Test',
      GIT_COMMITTER_EMAIL: 'test@supermesh.local',
    },
  })
  return stdout.trim()
}

async function createGitRepo(directory: string): Promise<string> {
  await mkdir(directory, { recursive: true })
  await git(directory, ['init', '-b', 'main'])
  await git(directory, ['config', 'core.autocrlf', 'false'])
  await writeFile(join(directory, 'README.md'), 'git repository\n')
  await git(directory, ['add', '.'])
  await git(directory, ['commit', '-m', 'Initial commit'])
  return realpath(directory)
}

async function createTicket(ticketId: string, projectId: string, title: string): Promise<void> {
  createdTicketIds.push(ticketId)
  const now = new Date().toISOString()
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('ticket').values({
    id: ticketId,
    projectId,
    channelId: 'github',
    mainAgentId: null,
    title,
    description: null,
    status: 'queued',
    resultSummary: null,
    workspaceDir: null,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    endedAt: null,
    prepareError: null,
  }).execute()
}

afterAll(async () => {
  for (const ticketId of createdTicketIds)
    await db.deleteFrom('ticket').where('id', '=', ticketId).execute().catch(() => undefined)
  for (const row of await db.repository.listAll())
    await db.deleteFrom('repository').where('id', '=', row.id).execute().catch(() => undefined)
  for (const row of await db.project.listVisible())
    await db.deleteFrom('project').where('id', '=', row.id).execute().catch(() => undefined)
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (!sandboxRoot.startsWith(`${tempRoot}\\`) && !sandboxRoot.startsWith(`${tempRoot}/`))
    throw new Error(`Refusing cleanup outside owned temp directory: ${sandboxRoot}`)
  await rm(sandboxRoot, { recursive: true, force: true })
})

describe('普通非 Git 目录作为 Supermesh 项目', () => {
  it('识别普通目录且绝不对其执行 git init 或 Git 工作树操作', async () => {
    const directory = join(sandboxRoot, 'plain notes')
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, 'notes.md'), '# keep me\n')
    const root = await realpath(directory)

    expect(await worktree.identify(directory)).toEqual({
      directory: root,
      remoteUrl: null,
      defaultBranch: null,
      isWorktree: false,
      isGit: false,
    })
    expect(await worktree.peek(directory)).toBeNull()
    expect(await worktree.isGitRepository(directory)).toBe(false)
    await expect(worktree.assertPreparable('T-plain-guard', [{ repositoryId: 'plain', slug: 'plain', directory }])).rejects.toThrow(/git_required/)
    await expect(worktree.prepareTicketWorkspace('T-plain-guard', [{ repositoryId: 'plain', slug: 'plain', directory }])).rejects.toThrow(/git_required/)
    await expect(worktree.prepareTicketWorkspace('T-plain-guard', [{ repositoryId: 'plain', slug: 'plain', directory }], { branch: 'dsh/plain-attempt' })).rejects.toThrow(/git_required/)
    expect(existsSync(join(root, '.git'))).toBe(false)
    expect(await readFile(join(root, 'notes.md'), 'utf8')).toBe('# keep me\n')
  })

  it('同一普通目录重开回到原项目并保留任务，不同普通目录各自独立持久化', async () => {
    const firstDir = join(sandboxRoot, 'bucket-a', 'notes')
    const secondDir = join(sandboxRoot, 'bucket-b', 'notes')
    await mkdir(firstDir, { recursive: true })
    await mkdir(secondDir, { recursive: true })
    await writeFile(join(firstDir, 'plan.md'), 'first directory\n')
    await writeFile(join(secondDir, 'plan.md'), 'second directory\n')

    const first = await repository.addLocal({ directory: firstDir, defaultBranch: 'main' })
    expect(first.project.id).toMatch(/^proj_/)
    expect(first.repository).toMatchObject({
      projectId: first.project.id,
      directory: await realpath(firstDir),
      name: 'notes',
      remoteUrl: null,
      defaultBranch: null,
      sourceKind: 'local',
    })
    expect(existsSync(join(firstDir, '.git'))).toBe(false)

    await createTicket('T-plain-keep', first.project.id, '普通目录任务')
    const reopened = await repository.addLocal({ directory: join(sandboxRoot, 'bucket-a', '.', 'notes') })
    expect(reopened.project.id).toBe(first.project.id)
    expect(reopened.repository.id).toBe(first.repository.id)
    expect(await db.repository.listByProject(first.project.id)).toHaveLength(1)
    expect((await db.ticket.listByProject(first.project.id)).map(row => row.id)).toEqual(['T-plain-keep'])
    expect(await db.ticket.findById('T-plain-keep')).toMatchObject({ projectId: first.project.id, title: '普通目录任务' })

    const second = await repository.addLocal({ directory: secondDir })
    expect(second.project.id).not.toBe(first.project.id)
    expect(second.repository.id).not.toBe(first.repository.id)
    expect(second.repository.directory).toBe(await realpath(secondDir))
    expect(await db.repository.findByDirectory(first.repository.directory)).toMatchObject({ id: first.repository.id, projectId: first.project.id })
    expect(await db.repository.findByDirectory(second.repository.directory)).toMatchObject({ id: second.repository.id, projectId: second.project.id })
    expect(await db.ticket.listByProject(second.project.id)).toEqual([])
    expect((await db.ticket.listByProject(first.project.id)).map(row => row.id)).toEqual(['T-plain-keep'])

    const listed = await project.list()
    const firstView = listed.find(row => row.id === first.project.id)
    const secondView = listed.find(row => row.id === second.project.id)
    expect(firstView?.available).toBe(true)
    expect(secondView?.available).toBe(true)
    expect(firstView?.repositories[0]).toMatchObject({ id: first.repository.id, available: true, gitAvailable: false, remoteUrl: null, defaultBranch: null })
    expect(secondView?.repositories[0]).toMatchObject({ id: second.repository.id, available: true, gitAvailable: false, remoteUrl: null, defaultBranch: null })
    await repository.update(first.repository.id, { enabled: false })
    await expect(repository.ensureDefaultWorkspace(first.project.id)).rejects.toThrow('no_enabled_repositories')
    expect(existsSync(join(firstDir, '.git'))).toBe(false)
    await repository.update(first.repository.id, { enabled: true })
    expect(existsSync(join(firstDir, '.git'))).toBe(false)
    expect(existsSync(join(secondDir, '.git'))).toBe(false)
    expect(await readFile(join(firstDir, 'plan.md'), 'utf8')).toBe('first directory\n')
    expect(await readFile(join(secondDir, 'plan.md'), 'utf8')).toBe('second directory\n')
  })

  it('普通目录项目可创建、分派直推、交付、拒绝 Git 合并并完成结单，重开仍保留任务且不会产生 .git', async () => {
    const directory = join(sandboxRoot, 'plain-delivery')
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, 'deliverable.md'), 'before\n')
    const { project: owner, repository: repo } = await repository.addLocal({ directory, projectName: 'Plain Delivery' })
    const ticketId = 'T-plain-delivery'
    await createTicket(ticketId, owner.id, '普通目录完整交付')
    await db.ticketRepository.attachMany(ticketId, [repo.id])

    const queued = await db.worker.queue(ticketId, owner.id, true, false, 'human')
    expect(queued).toMatchObject({ ticketId, status: 'queued', directCheckout: 1, workspaceDir: null })
    const startedAt = new Date().toISOString()
    await db.ticket.start(ticketId, startedAt, startedAt)
    await db.ticketRepository.markAllReady(ticketId, startedAt)
    await db.ticket.markReady(ticketId, '已直接更新 deliverable.md 并验证。', startedAt)

    const ready = await result.getTicketResult(ticketId)
    expect(ready).toMatchObject({ ticketId, projectId: owner.id, status: 'ready', resultSummary: '已直接更新 deliverable.md 并验证。' })
    expect(ready.repositories).toHaveLength(1)
    expect(ready.repositories[0]).toMatchObject({
      repositoryId: repo.id,
      directory: await realpath(directory),
      sourceKind: 'local',
      gitAvailable: false,
      branch: null,
      baseBranch: null,
      prUrl: null,
      status: 'ready',
      availableMergeMethods: [],
    })
    expect(ready.repositories[0]!.diff).toMatchObject({ filesChanged: 0, additions: 0, deletions: 0, files: [], error: null })

    const merge = await result.mergeRepository(ticketId, repo.id, { method: 'merge' })
    expect(merge).toMatchObject({ ok: false, repositoryId: repo.id, mergedAt: null, ticketDone: false })
    expect(merge.ok ? '' : merge.error).toMatch(/^git_required:.*普通目录/)
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'ready' })
    expect(existsSync(join(directory, '.git'))).toBe(false)

    await result.accept(ticketId)
    expect(await db.ticket.findById(ticketId)).toMatchObject({ id: ticketId, status: 'done', endedAt: expect.any(String) })
    expect(await db.ticketRepository.find(ticketId, repo.id)).toMatchObject({ status: 'closed' })
    expect(existsSync(join(directory, '.git'))).toBe(false)
    expect(await readFile(join(directory, 'deliverable.md'), 'utf8')).toBe('before\n')

    const reopened = await repository.addLocal({ directory })
    expect(reopened.project.id).toBe(owner.id)
    expect((await db.ticket.listByProject(owner.id)).map(row => [row.id, row.status])).toEqual([[ticketId, 'done']])
    const closed = await result.getTicketResult(ticketId)
    expect(closed.repositories[0]).toMatchObject({ gitAvailable: false, status: 'closed', availableMergeMethods: [] })
  })

  it('保留 Git 本地仓库的识别、默认分支、远端与项目视图', async () => {
    const directory = await createGitRepo(join(sandboxRoot, 'git-regression'))
    await git(directory, ['remote', 'add', 'origin', 'https://github.com/example/git-regression.git'])
    expect(await worktree.identify(directory)).toEqual({
      directory,
      remoteUrl: 'https://github.com/example/git-regression.git',
      defaultBranch: 'main',
      isWorktree: false,
      isGit: true,
    })
    expect(await worktree.peek(directory)).toMatchObject({ directory, remoteUrl: 'https://github.com/example/git-regression.git', defaultBranch: 'main' })
    expect(await worktree.isGitRepository(directory)).toBe(true)

    const added = await repository.addLocal({ directory })
    expect(added.repository).toMatchObject({
      directory,
      sourceKind: 'local',
      remoteUrl: 'https://github.com/example/git-regression',
      defaultBranch: 'main',
    })
    expect(await repository.gitAvailable(added.repository.id)).toBe(true)
    const listed = (await project.list()).find(row => row.id === added.project.id)
    expect(listed?.available).toBe(true)
    expect(listed?.repositories[0]).toMatchObject({ id: added.repository.id, available: true, gitAvailable: true, defaultBranch: 'main' })
  })

  it('普通目录被外部初始化为 Git 仓库后刷新为同一项目的 Git 能力并保留既有任务', async () => {
    const directory = join(sandboxRoot, 'promoted-plain')
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, 'notes.md'), 'plain before promotion\n')
    const added = await repository.addLocal({ directory, projectName: 'Promote Me' })
    const ticketId = 'T-plain-ready-promote'
    await createTicket(ticketId, added.project.id, '普通目录既有任务')
    await db.ticketRepository.attachMany(ticketId, [added.repository.id])
    const readyAt = new Date().toISOString()
    await db.ticketRepository.markAllReady(ticketId, readyAt)
    await db.ticket.markReady(ticketId, '普通目录阶段直接交付。', readyAt)

    const before = await result.getTicketResult(ticketId)
    expect(before.repositories[0]).toMatchObject({ gitAvailable: false, availableMergeMethods: [] })
    expect(before.repositories[0]!.diff.error).toBeNull()
    expect((await project.list()).find(row => row.id === added.project.id)?.repositories[0]).toMatchObject({ available: true, gitAvailable: false })
    expect(existsSync(join(directory, '.git'))).toBe(false)

    await git(directory, ['init', '-b', 'main'])
    await git(directory, ['config', 'core.autocrlf', 'false'])
    await writeFile(join(directory, 'notes.md'), 'committed by the external user\n')
    await git(directory, ['add', '.'])
    await git(directory, ['commit', '-m', 'External user initialized Git'])
    await git(directory, ['remote', 'add', 'origin', 'https://github.com/example/promoted-plain.git'])
    const externalHead = await git(directory, ['rev-parse', 'HEAD'])
    expect(await git(directory, ['status', '--porcelain'])).toBe('')

    expect(await worktree.identify(directory)).toEqual({
      directory: await realpath(directory),
      remoteUrl: 'https://github.com/example/promoted-plain.git',
      defaultBranch: 'main',
      isWorktree: false,
      isGit: true,
    })
    expect(await repository.gitAvailable(added.repository.id)).toBe(true)
    const listedFresh = (await project.list()).find(row => row.id === added.project.id)
    expect(listedFresh?.repositories[0]).toMatchObject({ id: added.repository.id, available: true, gitAvailable: true })

    const reopened = await repository.addLocal({ directory })
    expect(reopened.project.id).toBe(added.project.id)
    expect(reopened.repository.id).toBe(added.repository.id)
    expect(reopened.repository).toMatchObject({
      projectId: added.project.id,
      directory: await realpath(directory),
      remoteUrl: 'https://github.com/example/promoted-plain',
      defaultBranch: 'main',
      sourceKind: 'local',
    })
    expect((await db.project.listVisible()).filter(row => row.id === added.project.id)).toHaveLength(1)
    expect((await db.repository.listByProject(added.project.id)).map(row => row.id)).toEqual([added.repository.id])
    expect(await db.ticket.findById(ticketId)).toMatchObject({ projectId: added.project.id, title: '普通目录既有任务', status: 'ready', resultSummary: '普通目录阶段直接交付。' })

    const after = await result.getTicketResult(ticketId)
    expect(after.repositories[0]).toMatchObject({ gitAvailable: true, status: 'ready', availableMergeMethods: [] })
    expect(after.repositories[0]!.diff.error).toBe('branch_not_found')

    const prTicketId = 'T-plain-promoted-pr'
    await createTicket(prTicketId, added.project.id, '升级后走仓库级 PR')
    await db.ticketRepository.attachMany(prTicketId, [added.repository.id])
    const prUrl = 'https://github.com/example/promoted-plain/pull/17'
    expect(await forge.bind(prTicketId, prUrl)).toEqual({ ok: true })
    expect(await db.ticketRepository.find(prTicketId, added.repository.id)).toMatchObject({ prUrl, prState: 'open' })
    await expect(worktree.assertPreparable(prTicketId, [{
      repositoryId: added.repository.id,
      slug: added.repository.slug,
      directory,
      defaultBranch: 'main',
    }], { branch: 'dsh/promoted-plain-worktree' })).resolves.toBeUndefined()

    expect(await git(directory, ['rev-parse', 'HEAD'])).toBe(externalHead)
    expect(await git(directory, ['status', '--porcelain'])).toBe('')
  })
})
