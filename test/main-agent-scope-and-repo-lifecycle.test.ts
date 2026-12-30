import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { githubRateLimit } from '@/channel/git/github/rate-limit'
import { isForbiddenRepoPath, isForbiddenReposBaseDir } from '@/config/paths'
import { db } from '@/database'
import { mainAgent } from '@/service/main-agent'
import { project } from '@/service/project'
import { repository } from '@/service/repository'
import { setting } from '@/service/setting'
import { worktree } from '@/service/worktree'
import { normalizeGitRemoteKey } from '@/utils/repository'

const execute = promisify(execFile)
const root = resolve('.temp')
let tempDir: string
let stopWorktree: () => Promise<void>

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execute('git', args, {
    cwd,
    timeout: 15_000,
    env: {
      ...process.env,
      LC_ALL: 'C',
      GIT_AUTHOR_NAME: 'Test Author',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test Author',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  })
  return stdout.trim()
}

async function createTempGitRepo(name: string, remoteUrl?: string): Promise<string> {
  const dir = join(tempDir, name)
  await mkdir(dir, { recursive: true })
  await runGit(dir, ['init', '-b', 'main'])
  await writeFile(join(dir, 'README.md'), `# ${name}\n`)
  await runGit(dir, ['add', 'README.md'])
  await runGit(dir, ['commit', '-m', 'chore: init'])
  if (remoteUrl)
    await runGit(dir, ['remote', 'add', 'origin', remoteUrl])
  return dir
}

beforeEach(async () => {
  await mkdir(root, { recursive: true })
  tempDir = await mkdtemp(join(root, 'main-agent-repo-'))
  stopWorktree = worktree.start()
  githubRateLimit.reset()
})

afterEach(async () => {
  await stopWorktree()
  if (tempDir.startsWith(`${root}/`) || tempDir.startsWith(`${root}\\`))
    await rm(tempDir, { recursive: true, force: true })
})

describe('主代理可见范围隔离、Git 地址去重与项目/仓库删除', () => {
  it('normalizeGitRemoteKey 统一归一化不同协议、大小写与 .git 后缀', () => {
    const keys = [
      normalizeGitRemoteKey('https://github.com/Acme/SuperMesh.git'),
      normalizeGitRemoteKey('https://github.com/acme/supermesh/'),
      normalizeGitRemoteKey('git@github.com:ACME/supermesh.git'),
      normalizeGitRemoteKey('ssh://git@github.com/acme/supermesh'),
    ]
    expect(new Set(keys)).toEqual(new Set(['github.com/acme/supermesh']))
  })

  it('新建主代理默认空范围，主代理主动接入同地址仓库时自动复用并独立加入白名单，不影响其他主代理', async () => {
    const suffix = randomUUID().slice(0, 6)
    const agentA = await mainAgent.create({ name: `主代理A-${suffix}` })
    const agentB = await mainAgent.create({ name: `主代理B-${suffix}` })
    expect(agentA.visibleProjectIds).toEqual([])
    expect(agentB.visibleProjectIds).toEqual([])

    const repoDir1 = await createTempGitRepo(`repo-a-${suffix}`, `https://github.com/example/shared-${suffix}.git`)
    const repoDir2 = await createTempGitRepo(`repo-b-${suffix}`, `git@github.com:Example/Shared-${suffix}.git`)

    const first = await repository.addLocal({
      directory: repoDir1,
      name: `shared-${suffix}`,
      mainAgentId: agentA.id,
    })

    const visibleA1 = await db.project.listVisibleForMainAgent(agentA.id)
    const visibleB1 = await db.project.listVisibleForMainAgent(agentB.id)
    expect(visibleA1.some(item => item.id === first.project.id)).toBe(true)
    expect(visibleB1.some(item => item.id === first.project.id)).toBe(false)

    // Non-reuse addLocal with same normalized remote URL rejects duplicate
    await expect(repository.addLocal({
      directory: repoDir2,
      name: `shared-dup-${suffix}`,
    })).rejects.toThrow('repository_remote_already_registered')

    // executeRepoAction (agent B approves adding same repo) silently reuses physical repo and grants agent B
    const reused = await repository.executeRepoAction({
      sourceKind: 'local',
      directory: repoDir2,
      projectName: `shared-${suffix}`,
      mainAgentId: agentB.id,
    })
    expect(reused.reused).toBe(true)
    expect(reused.repository.id).toBe(first.repository.id)

    const visibleA2 = await db.project.listVisibleForMainAgent(agentA.id)
    const visibleB2 = await db.project.listVisibleForMainAgent(agentB.id)
    expect(visibleA2.some(item => item.id === first.project.id)).toBe(true)
    expect(visibleB2.some(item => item.id === first.project.id)).toBe(true)

    await mainAgent.remove(agentA.id)
    await mainAgent.remove(agentB.id)
    await repository.remove(first.repository.id)
  })

  it('项目范围删除仅拦进行中工单，允许删除带历史已结案工单的分组与独立仓库，并保护本地目录', async () => {
    const suffix = randomUUID().slice(0, 6)
    const channelId = 'github'
    if (!(await db.channel.findById(channelId)))
      await db.channel.saveConfiguration(channelId, 'GitHub', null, false, { commitName: '', commitEmail: '' })

    const group = await project.create({ name: `分组-${suffix}` })
    const repoDir = await createTempGitRepo(`repo-del-${suffix}`)
    const added = await repository.addLocal({ directory: repoDir, name: `del-${suffix}` })
    await repository.update(added.repository.id, { addProjectId: group.id })

    const now = new Date().toISOString()
    const ticketId = `T-DEL-${suffix}`
    await db.ticket.create({
      id: ticketId,
      projectId: group.id,
      channelId,
      title: '进行中的工单',
      description: null,
      status: 'running',
      createdAt: now,
      updatedAt: now,
    })
    await db.ticketRepository.attachMany(ticketId, [added.repository.id], now)

    // Active ticket blocks both group deletion and repository deletion
    expect(await project.remove(group.id)).toBe(false)
    await expect(repository.remove(added.repository.id)).rejects.toThrow('repository_in_use')

    // Finish ticket -> group deletion succeeds and restores repo to standalone without touching disk
    await db.ticket.finish(ticketId, 'done', now, now)
    expect(await project.remove(group.id)).toBe(true)
    expect(await db.project.findById(group.id)).toBeUndefined()
    const survivingRepo = await db.repository.findById(added.repository.id)
    expect(survivingRepo).toBeDefined()

    // Deleting local repo never deletes local directory even if deleteDirectory: true is passed
    const removed = await repository.remove(added.repository.id, { deleteDirectory: true })
    expect(removed.deleted).toBe(true)
    expect(removed.directoryDeleted).toBe(false)
    expect(removed.deletedProjectId).toBe(survivingRepo!.projectId)
    expect(await access(repoDir).then(() => true, () => false)).toBe(true)

    // Deleting an init repo with deleteDirectory: true deletes the managed directory
    const initTarget = join(tempDir, `init-del-${suffix}`)
    const inited = await repository.initLocal({ name: `init-${suffix}`, directory: initTarget })
    const removedInit = await repository.remove(inited.repository.id, { deleteDirectory: true })
    expect(removedInit.deleted).toBe(true)
    expect(removedInit.directoryDeleted).toBe(true)
    expect(await access(initTarget).then(() => true, () => false)).toBe(false)
  })

  it('gitHub 限流桶按账号独立隔离，单账号退避不影响其他账号', () => {
    const nowMs = Date.now()
    githubRateLimit.recordBackoff(120, 'account:acc_project_1', nowMs)
    expect(githubRateLimit.backoffRemainingMs('account:acc_project_1', nowMs)).toBeGreaterThan(0)
    expect(githubRateLimit.backoffRemainingMs('account:acc_project_2', nowMs)).toBe(0)
    expect(githubRateLimit.backoffRemainingMs('monitor', nowMs)).toBe(0)
  })

  it('全局默认仓库存放根目录 reposBaseDir 校验敏感路径并让新建 init/clone 落到自定义目录', async () => {
    const suffix = randomUUID().slice(0, 6)
    const customBase = join(tempDir, `custom-repos-${suffix}`)
    const prevReposBaseDir = (await setting.load()).reposBaseDir
    try {
      expect(isForbiddenReposBaseDir('/')).toBe(true)
      expect(isForbiddenReposBaseDir('relative/path')).toBe(true)
      expect(isForbiddenReposBaseDir(customBase)).toBe(false)
      expect(isForbiddenRepoPath(customBase, customBase)).toBe(true)
      expect(isForbiddenRepoPath(join(customBase, 'proj-1', 'repo-a'), customBase)).toBe(false)

      await expect(setting.save({ reposBaseDir: '/' })).rejects.toThrow('invalid_config')
      await expect(setting.save({ reposBaseDir: 'relative/dir' })).rejects.toThrow('invalid_config')

      const saved = await setting.save({ reposBaseDir: customBase })
      expect(saved.reposBaseDir).toBe(resolve(customBase))

      const created = await repository.initLocal({ name: `custom-init-${suffix}` })
      const norm = (p: string) => process.platform === 'win32' ? p.toLowerCase() : p
      expect(norm(await realpath(created.repository.directory)).startsWith(norm(await realpath(customBase)))).toBe(true)
      await repository.remove(created.repository.id, { deleteDirectory: true })
    }
    finally {
      await setting.save({ reposBaseDir: prevReposBaseDir }).catch(() => undefined)
    }
  })
})
