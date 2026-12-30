import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import { setting } from '@/service/setting'
import { worktree } from '@/service/worktree'

const execute = promisify(execFile)
const root = resolve('.temp')
let tempDir: string
let stopWorktree: () => Promise<void>
let savedGlobalHooks: Awaited<ReturnType<typeof setting.load>>['worktreeHooks']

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

async function createRepo(name: string): Promise<string> {
  const dir = join(tempDir, name)
  await mkdir(dir, { recursive: true })
  await runGit(dir, ['init', '-b', 'main'])
  await writeFile(join(dir, 'index.txt'), 'v1\n')
  await runGit(dir, ['add', 'index.txt'])
  await runGit(dir, ['commit', '-m', 'chore: init'])
  return dir
}

beforeEach(async () => {
  await mkdir(root, { recursive: true })
  tempDir = await mkdtemp(join(root, 'worktree-hooks-'))
  savedGlobalHooks = (await setting.load()).worktreeHooks
  stopWorktree = worktree.start()
})

afterEach(async () => {
  await setting.save({ worktreeHooks: savedGlobalHooks }).catch(() => undefined)
  await stopWorktree()
  if (tempDir.startsWith(`${root}/`) || tempDir.startsWith(`${root}\\`))
    await rm(tempDir, { recursive: true, force: true })
})

describe('worktree GC 修复与开始/结束 Hook', () => {
  it('start/end Hook 在建树后与删 worktree 前执行，onlyWhenChanged=true 仅对有实际代码变动的仓库打 tag 备份', async () => {
    const suffix = randomUUID().slice(0, 6)
    const repoDir = await createRepo(`hook-repo-${suffix}`)
    const logFile = join(tempDir, 'hook.log')
    const startScript = join(tempDir, 'on-start.mjs')
    const endScript = join(tempDir, 'on-end.mjs')
    await writeFile(startScript, [
      'import { appendFileSync } from "node:fs"',
      `appendFileSync(${JSON.stringify(logFile)}, \`START:\${process.env.SUPERMESH_HOOK_TICKET_ID}:\${process.env.SUPERMESH_HOOK_BRANCH}\\n\`)`,
    ].join('\n'))
    await writeFile(endScript, [
      'import { execFileSync } from "node:child_process"',
      'import { appendFileSync, readFileSync } from "node:fs"',
      'const data = JSON.parse(readFileSync(0, "utf8"))',
      'execFileSync("git", ["tag", "backup/" + data.ticketId], { cwd: data.worktreePath })',
      `appendFileSync(${JSON.stringify(logFile)}, "END:" + data.ticketId + ":changes=" + data.hasChanges + "\\n")`,
    ].join('\n'))
    const projectId = `proj_hook_${suffix}`
    const repoId = `repo_hook_${suffix}`
    const ticketId = `T-HOOK-${suffix}`
    const now = new Date().toISOString()

    if (!(await db.channel.findById('github')))
      await db.channel.saveConfiguration('github', 'GitHub', null, false, { commitName: '', commitEmail: '' })

    await db.project.createProject({
      id: projectId,
      name: `Hook Project ${suffix}`,
      worktreeHooks: JSON.stringify({
        mode: 'override',
        start: {
          command: `node "${startScript.replaceAll('\\', '/')}"`,
          timeoutSeconds: 30,
        },
        end: {
          command: `node "${endScript.replaceAll('\\', '/')}"`,
          timeoutSeconds: 30,
          onlyWhenChanged: true,
          onFailure: 'keep',
        },
      }),
    })
    await db.repository.createRepository({
      id: repoId,
      projectId,
      name: 'hook-repo',
      slug: 'hook-repo',
      directory: repoDir,
      remoteUrl: null,
      defaultBranch: 'main',
      sourceKind: 'local',
      enabled: 1,
      createdAt: now,
      updatedAt: now,
    })
    await db.ticket.create({
      id: ticketId,
      projectId,
      channelId: 'github',
      title: '测试 Hook',
      description: null,
      status: 'running',
      createdAt: now,
      updatedAt: now,
    })

    // Case 1: clean worktree (no changes) -> start runs, end skipped due to onlyWhenChanged=true
    const cleanPrepared = await worktree.prepareTicketWorkspace(ticketId, [{
      repositoryId: repoId,
      directory: repoDir,
      slug: 'hook-repo',
      defaultBranch: 'main',
    }], { branch: 'dsh/clean-branch', title: 'clean' })

    const cleanEntry = cleanPrepared.entries[0]!
    const cleanRemoved = await worktree.removeRepoWorktree(repoDir, cleanEntry.worktreePath, {
      deleteBranch: cleanEntry.branch,
      hookContext: { ticketId, projectId, repositoryId: repoId, branch: cleanEntry.branch, baseBranch: 'main', closeReason: 'closed' },
    })
    expect(cleanRemoved.path).toBeTruthy()
    const logAfterClean = await readFile(logFile, 'utf8')
    expect(logAfterClean).toContain(`START:${ticketId}:dsh/clean-branch`)
    expect(logAfterClean).not.toContain(`END:${ticketId}`)

    // Case 2: worktree with actual code commit -> end hook runs BEFORE removal and creates backup tag
    const changedPrepared = await worktree.prepareTicketWorkspace(ticketId, [{
      repositoryId: repoId,
      directory: repoDir,
      slug: 'hook-repo',
      defaultBranch: 'main',
    }], { branch: 'dsh/changed-branch', title: 'changed' })

    const changedEntry = changedPrepared.entries[0]!
    await writeFile(join(changedEntry.worktreePath, 'feature.txt'), 'new code\n')
    await runGit(changedEntry.worktreePath, ['add', 'feature.txt'])
    await runGit(changedEntry.worktreePath, ['commit', '-m', 'feat: add feature'])

    const changedRemoved = await worktree.removeRepoWorktree(repoDir, changedEntry.worktreePath, {
      deleteBranch: changedEntry.branch,
      hookContext: { ticketId, projectId, repositoryId: repoId, branch: changedEntry.branch, baseBranch: 'main', closeReason: 'merged' },
    })
    expect(changedRemoved.path).toBeTruthy()
    expect(await access(changedEntry.worktreePath).then(() => true, () => false)).toBe(false)

    const tags = await runGit(repoDir, ['tag', '--list'])
    expect(tags.split(/\r?\n/)).toContain(`backup/${ticketId}`)
    const finalLog = await readFile(logFile, 'utf8')
    expect(finalLog).toContain(`END:${ticketId}:changes=true`)
  }, 30_000)

  it('end Hook 失败策略为 keep 时保留 worktree 防丢备份；策略为 continue 且允许 force 时清理脏 worktree', async () => {
    const suffix = randomUUID().slice(0, 6)
    const repoDir = await createRepo(`hook-fail-${suffix}`)
    const projectId = `proj_fail_${suffix}`
    const now = new Date().toISOString()

    await db.project.createProject({
      id: projectId,
      name: `Fail Keep ${suffix}`,
      worktreeHooks: JSON.stringify({
        mode: 'override',
        start: null,
        end: {
          command: 'node -e "process.exit(1)"',
          timeoutSeconds: 15,
          onlyWhenChanged: true,
          onFailure: 'keep',
        },
      }),
    })

    const prepared = await worktree.prepareTicketWorkspace(`T-FAIL-${suffix}`, [{
      repositoryId: `repo_fail_${suffix}`,
      directory: repoDir,
      slug: 'hook-fail',
      defaultBranch: 'main',
    }], { branch: 'dsh/dirty-keep', title: 'dirty keep' })
    const entry = prepared.entries[0]!
    await writeFile(join(entry.worktreePath, 'uncommitted.txt'), 'wip\n')

    const kept = await worktree.removeRepoWorktree(repoDir, entry.worktreePath, {
      deleteBranch: entry.branch,
      force: true,
      hookContext: { projectId, branch: entry.branch, baseBranch: 'main', closeReason: 'dismissed' },
    })
    expect(kept.hookBlocked).toBe(true)
    expect(await access(entry.worktreePath).then(() => true, () => false)).toBe(true)

    // Switch failure policy to continue -> force removes dirty worktree cleanly
    await db.project.save(projectId, {
      worktreeHooks: JSON.stringify({
        mode: 'override',
        start: null,
        end: {
          command: 'node -e "process.exit(1)"',
          timeoutSeconds: 15,
          onlyWhenChanged: true,
          onFailure: 'continue',
        },
      }),
      updatedAt: now,
    })

    const removed = await worktree.removeRepoWorktree(repoDir, entry.worktreePath, {
      deleteBranch: entry.branch,
      force: true,
      hookContext: { projectId, branch: entry.branch, baseBranch: 'main', closeReason: 'dismissed' },
    })
    expect(removed.path).toBeTruthy()
    expect(await access(entry.worktreePath).then(() => true, () => false)).toBe(false)
  }, 30_000)

  it('多仓建树中途失败时自动回滚前面已新建的 worktree，且目录已删时仍能清理残留分支', async () => {
    const suffix = randomUUID().slice(0, 6)
    const repo1 = await createRepo(`rollback-1-${suffix}`)
    const brokenDir = join(tempDir, `not-a-repo-${suffix}`)
    await mkdir(brokenDir, { recursive: true })

    await expect(worktree.prepareTicketWorkspace(`T-RB-${suffix}`, [
      { repositoryId: 'r1', directory: repo1, slug: 'r1', defaultBranch: 'main' },
      { repositoryId: 'r2', directory: brokenDir, slug: 'r2', defaultBranch: 'main' },
    ], { branch: 'dsh/rollback-test', title: 'rollback' })).rejects.toThrow()

    const listOut = await runGit(repo1, ['worktree', 'list', '--porcelain'])
    expect(listOut).not.toContain('rollback-test')

    // Missing directory still deletes target branch when deleteBranch is passed
    const prepared = await worktree.prepareTicketWorkspace(`T-MISS-${suffix}`, [
      { repositoryId: 'r1', directory: repo1, slug: 'r1', defaultBranch: 'main' },
    ], { branch: 'dsh/missing-dir-branch', title: 'missing' })
    const wtPath = prepared.entries[0]!.worktreePath
    await rm(wtPath, { recursive: true, force: true })
    const res = await worktree.removeRepoWorktree(repo1, wtPath, { deleteBranch: 'dsh/missing-dir-branch', skipEndHook: true })
    expect(res.missing).toBe(true)
    const branches = await runGit(repo1, ['branch', '--list'])
    expect(branches).not.toContain('dsh/missing-dir-branch')
  }, 30_000)
})
