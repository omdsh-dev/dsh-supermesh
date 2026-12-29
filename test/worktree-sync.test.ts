import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { worktree } from '@/service/worktree'

const execute = promisify(execFile)
const root = resolve('.temp')
let directory: string
let stop: () => Promise<void>

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execute('git', ['-c', 'core.autocrlf=false', ...args], {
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

beforeEach(async () => {
  await mkdir(root, { recursive: true })
  directory = await mkdtemp(join(root, 'worktree-sync-'))
  stop = worktree.start()
})

afterEach(async () => {
  await stop()
  if (!directory.startsWith(`${root}\\`) && !directory.startsWith(`${root}/`))
    throw new Error('Refusing cleanup outside owned test directory')
  await rm(directory, { force: true, recursive: true })
})

describe('worktree 建树自动基线同步', () => {
  it('本地 main 落后于 origin/main 时，建树自动 fetch 并基于最新 origin/main 创建 worktree', async () => {
    const bare = join(directory, 'origin.git')
    const peer = join(directory, 'peer')
    const local = join(directory, 'local')

    await mkdir(bare)
    await runGit(bare, ['init', '--bare', '-b', 'main'])

    await runGit(directory, ['clone', bare, peer])
    await runGit(peer, ['checkout', '-B', 'main'])
    await writeFile(join(peer, 'version.txt'), 'v1\n')
    await runGit(peer, ['add', 'version.txt'])
    await runGit(peer, ['commit', '-m', 'chore: v1'])
    await runGit(peer, ['push', '-u', 'origin', 'main'])

    await runGit(directory, ['clone', bare, local])
    expect((await readFile(join(local, 'version.txt'), 'utf8')).trim()).toBe('v1')

    await writeFile(join(peer, 'version.txt'), 'v2-from-origin\n')
    await runGit(peer, ['add', 'version.txt'])
    await runGit(peer, ['commit', '-m', 'feat: v2'])
    await runGit(peer, ['push', 'origin', 'main'])

    const prepared = await worktree.prepareTicketWorkspace('T-SYNC-1', [{
      repositoryId: 'repo-1',
      directory: local,
      slug: 'local',
      defaultBranch: 'main',
    }], { branch: 'dsh/auto-fetch-test', title: 'auto fetch test' })

    const entry = prepared.entries[0]!
    expect(entry.baseBranch).toBe('main')
    expect(entry.branch).toBe('dsh/auto-fetch-test')
    expect((await readFile(join(entry.worktreePath, 'version.txt'), 'utf8')).trim()).toBe('v2-from-origin')
    const trackedUpstream = await runGit(entry.worktreePath, ['config', '--get', `branch.${entry.branch}.merge`]).catch(() => '')
    expect(trackedUpstream).toBe('')
  }, 30_000)

  it('本地 main 严格领先 origin/main 时保留本地提交，不回退到旧远端', async () => {
    const bare = join(directory, 'origin-ahead.git')
    const local = join(directory, 'local-ahead')

    await mkdir(bare)
    await runGit(bare, ['init', '--bare', '-b', 'main'])

    await runGit(directory, ['clone', bare, local])
    await runGit(local, ['checkout', '-B', 'main'])
    await writeFile(join(local, 'note.txt'), 'base\n')
    await runGit(local, ['add', 'note.txt'])
    await runGit(local, ['commit', '-m', 'chore: base'])
    await runGit(local, ['push', '-u', 'origin', 'main'])

    await writeFile(join(local, 'note.txt'), 'local-ahead-commit\n')
    await runGit(local, ['add', 'note.txt'])
    await runGit(local, ['commit', '-m', 'feat: local ahead'])

    const prepared = await worktree.prepareTicketWorkspace('T-SYNC-2', [{
      repositoryId: 'repo-2',
      directory: local,
      slug: 'local-ahead',
      defaultBranch: 'main',
    }], { branch: 'dsh/keep-local-ahead', title: 'keep local ahead' })

    expect((await readFile(join(prepared.entries[0]!.worktreePath, 'note.txt'), 'utf8')).trim()).toBe('local-ahead-commit')
  }, 30_000)
})
