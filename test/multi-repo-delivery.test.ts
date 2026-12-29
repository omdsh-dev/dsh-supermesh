import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const execute = promisify(execFile)
const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'multi-repo-delivery-'))
const previousDshHome = process.env.DSH_HOME
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const paths = await import('@/config/paths')
const { db } = await import('@/database')
const { repository } = await import('@/service/repository')
const { worktree } = await import('@/service/worktree')
const { result } = await import('@/service/result')
const { filterValidTimelineReports } = await import('@/service/timeline')

const createdProjectIds: string[] = []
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

async function createSeedRepo(dir: string, files: Record<string, string>): Promise<string> {
  await mkdir(dir, { recursive: true })
  try {
    await git(dir, ['init', '-b', 'main'])
  }
  catch {
    await git(dir, ['init'])
    await git(dir, ['symbolic-ref', 'HEAD', 'refs/heads/main'])
  }
  await git(dir, ['config', 'core.autocrlf', 'false'])
  await git(dir, ['config', 'core.eol', 'lf'])
  for (const [rel, content] of Object.entries(files))
    await writeFile(join(dir, rel), content, 'utf8')
  await git(dir, ['add', '.'])
  await git(dir, ['commit', '-m', 'Initial commit'])
  return dir
}

beforeAll(async () => {
  const existing = await db.channel.findById('feishu')
  if (!existing)
    await db.channel.saveConfiguration('feishu', 'Feishu', null, true, { commitName: '', commitEmail: '' })
})

afterAll(async () => {
  for (const ticketId of createdTicketIds)
    await db.deleteFrom('ticket').where('id', '=', ticketId).execute().catch(() => undefined)
  for (const projectId of createdProjectIds)
    await db.deleteFrom('project').where('id', '=', projectId).execute().catch(() => undefined)
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  await rm(sandboxRoot, { recursive: true, force: true })
})

describe('多仓库管理、共享工单工作区与双模合入', () => {
  it('isForbiddenRepoPath 拦截敏感根目录与受控内部目录，放行受控 repos 子目录与普通外部目录', () => {
    expect(paths.isForbiddenRepoPath('')).toBe(true)
    expect(paths.isForbiddenRepoPath('/')).toBe(true)
    expect(paths.isForbiddenRepoPath(homedir())).toBe(true)
    expect(paths.isForbiddenRepoPath(paths.DSH_HOME)).toBe(true)
    expect(paths.isForbiddenRepoPath(paths.DSH_PLUGIN_HOME)).toBe(true)
    expect(paths.isForbiddenRepoPath(paths.DSH_TICKET_WORKSPACES_HOME)).toBe(true)
    expect(paths.isForbiddenRepoPath(paths.DSH_MANAGED_REPOS_HOME)).toBe(true)
    expect(paths.isForbiddenRepoPath(paths.DSH_LEGACY_REPOS_HOME)).toBe(true)
    expect(paths.isForbiddenRepoPath(join(paths.DSH_HOME, 'profiles', 'default'))).toBe(true)
    expect(paths.isForbiddenRepoPath(paths.ticketWorkspaceDir('T-900'))).toBe(true)

    expect(paths.isForbiddenRepoPath(paths.managedRepoDir('proj-1', 'repo-a'))).toBe(false)
    expect(paths.isForbiddenRepoPath(join(paths.DSH_LEGACY_REPOS_HOME, 'github', 'github.com', 'org', 'repo'))).toBe(false)
    expect(paths.isForbiddenRepoPath(join(sandboxRoot, 'external-repo'))).toBe(false)
  })

  it('repository 支持 initLocal / addLocal / cloneRemote(file://) 且 remove 只解绑不删磁盘原仓', async () => {
    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'Multi Repo Lifecycle',
      isGroup: 1,
    })
    createdProjectIds.push(project.id)

    const initResult = await repository.initLocal({
      projectId: project.id,
      name: 'Init Repo',
      slug: 'init-repo',
    })
    expect(initResult.repository.sourceKind).toBe('init')
    expect(initResult.repository.remoteUrl).toBeNull()
    expect(initResult.repository.defaultBranch).toBe('main')
    expect(existsSync(join(initResult.repository.directory, '.git'))).toBe(true)

    const localDir = await createSeedRepo(join(sandboxRoot, 'existing-local'), { 'README.md': 'hello local\n' })
    const localResult = await repository.addLocal({
      projectId: project.id,
      directory: localDir,
      name: 'Existing Local',
      slug: 'existing-local',
    })
    expect(localResult.repository.sourceKind).toBe('local')
    expect(localResult.repository.remoteUrl).toBeNull()
    expect(localResult.repository.defaultBranch).toBe('main')

    const nonGitDir = join(sandboxRoot, 'not-a-repo')
    await mkdir(nonGitDir, { recursive: true })
    await writeFile(join(nonGitDir, 'notes.md'), 'plain directory\n')
    const plainResult = await repository.addLocal({ projectId: project.id, directory: nonGitDir, name: 'Plain Notes', slug: 'plain-notes' })
    expect(plainResult.repository).toMatchObject({ sourceKind: 'local', remoteUrl: null, defaultBranch: null })
    expect(existsSync(join(nonGitDir, '.git'))).toBe(false)
    expect(await readFile(join(nonGitDir, 'notes.md'), 'utf8')).toBe('plain directory\n')
    await expect(repository.addLocal({ projectId: project.id, directory: paths.DSH_HOME })).rejects.toThrow('forbidden_repository_path')

    const bareDir = join(sandboxRoot, 'remote-origin.git')
    await git(sandboxRoot, ['clone', '--bare', localDir, bareDir])
    const bareUrl = pathToFileURL(bareDir).href
    const cloneResult = await repository.cloneRemote({
      projectId: project.id,
      url: bareUrl,
      name: 'Cloned Repo',
      slug: 'cloned-repo',
    })
    expect(cloneResult.repository.sourceKind).toBe('clone')
    expect(cloneResult.repository.remoteUrl).toBe(bareUrl)
    expect(existsSync(join(cloneResult.repository.directory, 'README.md'))).toBe(true)

    const removed = await repository.remove(localResult.repository.id)
    expect(removed.deleted).toBe(true)
    expect(removed.directoryDeleted).toBe(false)
    expect(await repository.get(localResult.repository.id)).toBeUndefined()
    expect(existsSync(join(localDir, '.git'))).toBe(true)
    expect(await readFile(join(localDir, 'README.md'), 'utf8')).toBe('hello local\n')
  })

  it('双仓共享工作区 prepareTicketWorkspace、真实 diff 解析与 mergeAll 冲突回滚保护及 squash 收口自动置 done', async () => {
    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'Dual Repo Delivery',
      isGroup: 1,
    })
    createdProjectIds.push(project.id)

    const dirA = await createSeedRepo(join(sandboxRoot, 'repo-a'), {
      'app.ts': 'export const version = 1\n',
    })
    const dirB = await createSeedRepo(join(sandboxRoot, 'repo-b'), {
      'shared.txt': 'line-base\n',
    })

    const { repository: repoA } = await repository.addLocal({
      projectId: project.id,
      directory: dirA,
      name: 'Repo A',
      slug: 'repo-a',
    })
    const { repository: repoB } = await repository.addLocal({
      projectId: project.id,
      directory: dirB,
      name: 'Repo B',
      slug: 'repo-b',
    })

    const ticketId = `T-MR-${randomUUID().slice(0, 6)}`
    createdTicketIds.push(ticketId)
    const now = new Date().toISOString()
    await db.ticket.create({
      id: ticketId,
      projectId: project.id,
      channelId: 'feishu',
      mainAgentId: null,
      title: 'Dual repo delivery verification',
      description: '同时修改 repo-a 与 repo-b',
      status: 'running',
      createdAt: now,
      updatedAt: now,
      startedAt: now,
      endedAt: null,
      paused: 0,
      prepareError: null,
      resultSummary: null,
      workspaceDir: null,
    })
    await db.ticketRepository.attachMany(ticketId, [repoA.id, repoB.id], now)

    const prepared = await worktree.prepareTicketWorkspace(ticketId, [
      { repositoryId: repoA.id, directory: repoA.directory, slug: repoA.slug, defaultBranch: repoA.defaultBranch },
      { repositoryId: repoB.id, directory: repoB.directory, slug: repoB.slug, defaultBranch: repoB.defaultBranch },
    ], { title: 'Dual repo delivery verification' })
    expect(prepared.entries).toHaveLength(2)

    const entryA = prepared.entries.find(item => item.repositoryId === repoA.id)!
    const entryB = prepared.entries.find(item => item.repositoryId === repoB.id)!
    expect(prepared.workspaceDir).toBe(entryA.worktreePath)
    expect(entryA.worktreePath).toBe(join(dirA, '.agents', 'worktrees', 'dsh', 'dual-repo-delivery-verification'))
    expect(entryB.worktreePath).toBe(join(dirB, '.agents', 'worktrees', 'dsh', 'dual-repo-delivery-verification'))
    expect(entryA.branch).toBe('dsh/dual-repo-delivery-verification')
    expect(entryB.branch).toBe('dsh/dual-repo-delivery-verification')
    expect(existsSync(entryA.worktreePath)).toBe(true)
    expect(existsSync(entryB.worktreePath)).toBe(true)
    expect(existsSync(join(dirA, '.agents', 'worktrees', '.gitignore'))).toBe(true)
    expect(existsSync(paths.ticketWorkspaceDir(ticketId))).toBe(false)

    await db.ticket.setWorkspaceDir(ticketId, prepared.workspaceDir)
    await db.ticketRepository.setWorktree(ticketId, repoA.id, {
      worktreePath: entryA.worktreePath,
      branch: entryA.branch,
      baseBranch: entryA.baseBranch,
    })
    await db.ticketRepository.setWorktree(ticketId, repoB.id, {
      worktreePath: entryB.worktreePath,
      branch: entryB.branch,
      baseBranch: entryB.baseBranch,
    })

    await writeFile(join(entryA.worktreePath, 'app.ts'), 'export const version = 2\nexport const ready = true\n', 'utf8')
    await writeFile(join(entryA.worktreePath, 'feature-a.txt'), 'added in repo a\n', 'utf8')
    await git(entryA.worktreePath, ['add', '.'])
    await git(entryA.worktreePath, ['commit', '-m', 'feat(repo-a): update app and add feature'])

    await writeFile(join(entryB.worktreePath, 'shared.txt'), 'line-from-worker\n', 'utf8')
    await git(entryB.worktreePath, ['add', '.'])
    await git(entryB.worktreePath, ['commit', '-m', 'feat(repo-b): worker change'])

    await writeFile(join(dirB, 'shared.txt'), 'line-from-main\n', 'utf8')
    await git(dirB, ['add', '.'])
    await git(dirB, ['commit', '-m', 'chore(repo-b): main conflicting change'])

    await db.ticket.markReady(ticketId, '已完成 repo-a 与 repo-b 改动', new Date().toISOString())
    await db.ticketRepository.markAllReady(ticketId)

    const view = await result.getTicketResult(ticketId, 'http://127.0.0.1:4321')
    expect(view.status).toBe('ready')
    expect(view.resultSummary).toBe('已完成 repo-a 与 repo-b 改动')
    expect(view.resultUrl).toBe(`http://127.0.0.1:4321/#/result/${encodeURIComponent(ticketId)}`)
    expect(view.repositories).toHaveLength(2)

    const diffA = view.repositories.find(item => item.repositoryId === repoA.id)!.diff
    expect(diffA.aheadCommits).toBe(1)
    expect(diffA.filesChanged).toBe(2)
    expect(diffA.additions).toBe(3)
    expect(diffA.deletions).toBe(1)
    expect(diffA.files.map(file => file.path).sort()).toEqual(['app.ts', 'feature-a.txt'])
    expect(diffA.files.find(file => file.path === 'app.ts')?.patch).toContain('+export const ready = true')

    const diffB = view.repositories.find(item => item.repositoryId === repoB.id)!.diff
    expect(diffB.aheadCommits).toBe(1)
    expect(diffB.filesChanged).toBe(1)
    expect(diffB.files[0]?.path).toBe('shared.txt')
    expect(view.totals).toEqual({ filesChanged: 3, additions: 4, deletions: 2 })

    const firstMerge = await result.mergeAll(ticketId, { method: 'merge' })
    expect(firstMerge.ok).toBe(false)
    expect(firstMerge.ticketDone).toBe(false)

    const outcomeA = firstMerge.results.find(item => item.repositoryId === repoA.id)!
    const outcomeB = firstMerge.results.find(item => item.repositoryId === repoB.id)!
    expect(outcomeA.ok).toBe(true)
    expect(outcomeA.conflict).toBe(false)
    expect(existsSync(entryA.worktreePath)).toBe(false)
    expect(await readFile(join(dirA, 'feature-a.txt'), 'utf8')).toBe('added in repo a\n')

    expect(outcomeB.ok).toBe(false)
    expect(outcomeB.conflict).toBe(true)
    expect(outcomeB.conflictFiles).toEqual(['shared.txt'])
    expect(await git(dirB, ['status', '--porcelain'])).toBe('')
    expect(await readFile(join(dirB, 'shared.txt'), 'utf8')).toBe('line-from-main\n')
    expect((await db.ticketRepository.find(ticketId, repoB.id))?.mergeError).toContain('shared.txt')
    expect((await db.ticket.findById(ticketId))?.status).toBe('ready')

    await expect(git(entryB.worktreePath, ['merge', 'main'])).rejects.toThrow()
    await writeFile(join(entryB.worktreePath, 'shared.txt'), 'line-resolved-together\n', 'utf8')
    await git(entryB.worktreePath, ['add', 'shared.txt'])
    await git(entryB.worktreePath, ['commit', '-m', 'fix(repo-b): resolve conflict with main'])

    const secondMerge = await result.mergeAll(ticketId, { method: 'squash' })
    expect(secondMerge.ok).toBe(true)
    expect(secondMerge.ticketDone).toBe(true)
    expect(secondMerge.results).toHaveLength(1)
    expect(secondMerge.results[0]).toMatchObject({
      ok: true,
      repositoryId: repoB.id,
      method: 'squash',
      conflict: false,
      ticketDone: true,
    })

    expect(await readFile(join(dirB, 'shared.txt'), 'utf8')).toBe('line-resolved-together\n')
    expect((await db.ticket.findById(ticketId))?.status).toBe('done')
    expect((await db.ticketRepository.find(ticketId, repoA.id))?.status).toBe('merged')
    expect((await db.ticketRepository.find(ticketId, repoB.id))?.status).toBe('merged')
    expect((await db.ticketRepository.find(ticketId, repoB.id))?.mergeMethod).toBe('squash')
    expect(existsSync(entryB.worktreePath)).toBe(false)
    expect(existsSync(prepared.workspaceDir)).toBe(false)
  })

  it('clone 仓远端 push 失败时回滚本地合入、返回失败错误并保留工单待验收与工作树', async () => {
    const dir = await createSeedRepo(join(sandboxRoot, `clone-push-fail-${randomUUID().slice(0, 6)}`), { 'index.ts': 'export const v = 1\n' })
    const badRemote = join(sandboxRoot, 'missing-remote.git')
    await git(dir, ['remote', 'add', 'origin', badRemote])
    const preMergeHead = (await git(dir, ['rev-parse', 'HEAD'])).trim()

    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'Clone Push Fail Project',
    })
    createdProjectIds.push(project.id)

    const now = new Date().toISOString()
    const repoId = `repo_${randomUUID().slice(0, 8)}`
    await db.repository.create({
      id: repoId,
      projectId: project.id,
      name: 'clone-push-fail',
      slug: 'clone-push-fail',
      directory: dir,
      remoteUrl: badRemote,
      sourceKind: 'clone',
      defaultBranch: 'main',
      createdAt: now,
      updatedAt: now,
    })

    const ticketId = `T-PF-${randomUUID().slice(0, 6)}`
    createdTicketIds.push(ticketId)
    await db.ticket.create({
      id: ticketId,
      projectId: project.id,
      channelId: 'feishu',
      title: '测试远端推送失败回滚',
      status: 'running',
      createdAt: now,
      updatedAt: now,
    })
    await db.ticketRepository.attachMany(ticketId, [repoId], now)

    const prepared = await worktree.prepareTicketWorkspace(ticketId, [{
      repositoryId: repoId,
      slug: 'clone-push-fail',
      directory: dir,
      defaultBranch: 'main',
    }])
    const entry = prepared.entries[0]!
    await db.ticketRepository.setWorktree(ticketId, repoId, {
      worktreePath: entry.worktreePath,
      branch: entry.branch,
      baseBranch: entry.baseBranch,
    })

    await writeFile(join(entry.worktreePath, 'index.ts'), 'export const v = 2\n', 'utf8')
    await git(entry.worktreePath, ['add', '.'])
    await git(entry.worktreePath, ['commit', '-m', 'feat: bump version'])
    await db.ticket.markReady(ticketId, '版本已升级', new Date().toISOString())
    await db.ticketRepository.markAllReady(ticketId)

    const outcome = await result.mergeAll(ticketId, { method: 'squash' })
    expect(outcome.ok).toBe(false)
    expect(outcome.ticketDone).toBe(false)
    expect(outcome.results).toHaveLength(1)
    expect(outcome.results[0]!.ok).toBe(false)
    expect(outcome.results[0]!.error).toContain('远端推送 main 失败（已回滚本地合入')
    expect((await git(dir, ['rev-parse', 'HEAD'])).trim()).toBe(preMergeHead)
    expect(await readFile(join(dir, 'index.ts'), 'utf8')).toBe('export const v = 1\n')
    expect((await db.ticket.findById(ticketId))?.status).toBe('ready')
    expect((await db.ticketRepository.find(ticketId, repoId))?.status).toBe('ready')
    expect((await db.ticketRepository.find(ticketId, repoId))?.mergeError).toContain('远端推送 main 失败')
    expect(existsSync(entry.worktreePath)).toBe(true)

    await worktree.cleanupTicketWorkspace(ticketId, await db.ticketRepository.listWithRepositoryByTicket(ticketId)).catch(() => undefined)
  })

  it('db.ticket.start 保留首次 startedAt 且 filterValidTimelineReports 过滤异常草稿并去重', async () => {
    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'StartedAt Preserve Project',
    })
    createdProjectIds.push(project.id)

    const ticketId = `T-ST-${randomUUID().slice(0, 6)}`
    createdTicketIds.push(ticketId)
    const createdAt = '2026-12-19T10:00:00.000Z'
    const firstStart = '2026-12-19T10:01:00.000Z'
    const secondStart = '2026-12-19T10:30:00.000Z'
    await db.ticket.create({
      id: ticketId,
      projectId: project.id,
      channelId: 'feishu',
      title: 'Preserve startedAt',
      status: 'queued',
      createdAt,
      updatedAt: createdAt,
    })

    await db.ticket.start(ticketId, firstStart, firstStart)
    expect((await db.ticket.findById(ticketId))?.startedAt).toBe(firstStart)

    await db.ticket.start(ticketId, secondStart, secondStart)
    const afterResume = await db.ticket.findById(ticketId)
    expect(afterResume?.startedAt).toBe(firstStart)
    expect(afterResume?.updatedAt).toBe(secondStart)

    const filtered = filterValidTimelineReports([
      {
        id: 'r1',
        level: 0,
        start: 1,
        end: 2,
        source: 'model',
        toolCount: 1,
        summary: {
          progress: ['报告未生成：草稿内容是未解析的工具调用标记，不是有效的 JSON'],
          uncertainties: [],
          userActions: [],
        },
      },
      {
        id: 'r2',
        level: 0,
        start: 2,
        end: 3,
        source: 'model',
        toolCount: 2,
        summary: {
          progress: ['完成接口改造并通过 lint'],
          uncertainties: [],
          userActions: [],
        },
      },
      {
        id: 'r3',
        level: 0,
        start: 3,
        end: 4,
        source: 'model',
        toolCount: 2,
        summary: {
          progress: ['完成接口改造并通过 lint'],
          uncertainties: [],
          userActions: [],
        },
      },
      {
        id: 'r4',
        level: 0,
        start: 4,
        end: 5,
        source: 'model',
        toolCount: 3,
        summary: {
          progress: ['全部验证完成'],
          uncertainties: ['缺少 workflow 权限'],
          userActions: ['请补充 GitHub 授权'],
        },
      },
    ])
    expect(filtered.map(item => item.id)).toEqual(['r2', 'r4'])
  })

  it('官方 .agents/worktrees 布局只接受安全分支，受管目录才可复用和清理，旧用户目录工作树可复用后回收', async () => {
    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'Worktree Safety',
      isGroup: 1,
    })
    createdProjectIds.push(project.id)
    const dir = await createSeedRepo(join(sandboxRoot, 'safety-repo'), { 'README.md': 'safe\n' })
    const { repository: repo } = await repository.addLocal({
      projectId: project.id,
      directory: dir,
      name: 'Safety Repo',
      slug: 'safety-repo',
    })
    const ticketId = `T-SAFE-${randomUUID().slice(0, 6)}`
    createdTicketIds.push(ticketId)
    const input = { repositoryId: repo.id, directory: dir, slug: repo.slug, defaultBranch: 'main' }

    await expect(worktree.prepareTicketWorkspace(ticketId, [input], { branch: '../escape' })).rejects.toThrow('invalid_worktree_name')
    await expect(worktree.prepareTicketWorkspace(ticketId, [input], { branch: 'dsh/../../escape' })).rejects.toThrow('invalid_worktree_name')
    expect(existsSync(paths.ticketWorkspaceDir(ticketId))).toBe(false)

    const prepared = await worktree.prepareTicketWorkspace(ticketId, [input], { branch: 'dsh/safe-reuse' })
    const entry = prepared.entries[0]!
    expect(entry.worktreePath).toBe(join(dir, '.agents', 'worktrees', 'dsh', 'safe-reuse'))
    expect(prepared.workspaceDir).toBe(entry.worktreePath)
    expect(existsSync(join(dir, '.agents', 'worktrees', '.gitignore'))).toBe(true)
    const reused = await worktree.prepareTicketWorkspace(ticketId, [{ ...input, worktreePath: entry.worktreePath, branch: 'dsh/safe-reuse' }], { branch: 'dsh/safe-reuse' })
    expect(reused.entries[0]!.worktreePath).toBe(entry.worktreePath)
    expect((await git(dir, ['worktree', 'list', '--porcelain'])).split('worktree ').length - 1).toBe(2)

    const outside = join(sandboxRoot, 'outside-worktree')
    await mkdir(outside, { recursive: true })
    expect(await worktree.removeRepoWorktree(dir, outside)).toEqual({ path: null, missing: false })
    expect(await worktree.removeRepoWorktree(dir, dir)).toEqual({ path: null, missing: false })
    expect(existsSync(outside)).toBe(true)
    expect(existsSync(dir)).toBe(true)

    await writeFile(join(entry.worktreePath, 'evidence.txt'), 'keep me\n', 'utf8')
    await worktree.cleanupTicketWorkspace(ticketId, [{ directory: dir, worktreePath: entry.worktreePath, slug: repo.slug }])
    expect(existsSync(entry.worktreePath)).toBe(true)
    await rm(join(entry.worktreePath, 'evidence.txt'), { force: true })
    await worktree.cleanupTicketWorkspace(ticketId, [{ directory: dir, worktreePath: entry.worktreePath, slug: repo.slug }])
    expect(existsSync(entry.worktreePath)).toBe(false)

    const legacyTicket = `T-LEGACY-${randomUUID().slice(0, 6)}`
    createdTicketIds.push(legacyTicket)
    const legacyPath = paths.ticketRepoWorktreeDir(legacyTicket, 'safety-repo')
    await mkdir(paths.ticketWorkspaceDir(legacyTicket), { recursive: true })
    await git(dir, ['worktree', 'add', '-b', 'dsh/legacy-reuse', legacyPath])
    const legacyReused = await worktree.prepareTicketWorkspace(legacyTicket, [{ ...input, worktreePath: legacyPath, branch: 'dsh/legacy-reuse' }], { branch: 'dsh/legacy-reuse' })
    expect(legacyReused.entries[0]!.worktreePath).toBe(legacyPath)
    expect(legacyReused.workspaceDir).toBe(paths.ticketWorkspaceDir(legacyTicket))
    expect(existsSync(join(dir, '.agents', 'worktrees', 'dsh', 'legacy-reuse'))).toBe(false)
    await worktree.cleanupTicketWorkspace(legacyTicket, [{ directory: dir, worktreePath: legacyPath, slug: 'safety-repo' }])
    expect(existsSync(legacyPath)).toBe(false)
    expect(existsSync(paths.ticketWorkspaceDir(legacyTicket))).toBe(false)
  })
})
