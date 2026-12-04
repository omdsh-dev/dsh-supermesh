import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { getServerContext } from 'dsh-h3/utils'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { parseRepositoryRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'

declare module '@deepseek-ai/cordis' {
  interface Context {
    worktrees: {
      create: (agent: Agent, request?: { name?: string, from?: string }, signal?: AbortSignal) => Promise<{ path: string, branch: string, baseCommit: string, repositoryRoot: string }>
      restore: (agent: Agent, request: { path: string, branch: string, baseCommit: string, repositoryRoot: string }, signal?: AbortSignal) => Promise<{ path: string, branchRecreated: boolean }>
    }
  }
}

const execute = promisify(execFile)
let controller = new AbortController()

export const worktree = defineService({
  start(): () => Promise<void> {
    if (singlet.busy())
      throw new Error('worktree_busy')
    controller = new AbortController()
    return async () => {
      controller.abort(new Error('worktree_stopped'))
      await Promise.allSettled([singlet.drain()])
    }
  },
  peek: singlet(
    directory => `worktree:peek:${resolve(directory)}`,
    async (directory: string): Promise<{ directory: string, remoteUrl: string | null } | null> => {
      const root = await realpath(directory)
      let gitEntry
      try {
        gitEntry = await lstat(join(root, '.git'))
      }
      catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
          return null
        throw error
      }
      if (gitEntry.isDirectory()) {
        const parsed = await readOriginFromConfig(join(root, '.git', 'config'))
        if (parsed !== undefined)
          return { directory: root, remoteUrl: parsed }
      }
      let gitRoot: string
      try {
        gitRoot = await git(root, ['rev-parse', '--show-toplevel'])
      }
      catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 128 && 'stderr' in error && typeof error.stderr === 'string' && error.stderr.includes('not a git repository'))
          return null
        throw error
      }
      if (!samePath(gitRoot, root))
        return null
      const remotes = (await git(root, ['remote'])).split(String.fromCharCode(10))
      const remoteUrl = remotes.includes('origin') ? await git(root, ['config', '--get', 'remote.origin.url']) : null
      return { directory: root, remoteUrl }
    },
  ),
  clone: singlet(
    (remoteUrl, target) => `worktree:clone:${process.platform === 'win32' ? resolve(target).toLowerCase() : resolve(target)}:${remoteUrl}`,
    async (remoteUrl: string, target: string, gitlabHost?: string, signal?: AbortSignal): Promise<{ directory: string, remoteUrl: string }> => {
      signal?.throwIfAborted()
      const repository = parseRepositoryRemote(remoteUrl, gitlabHost)
      const result = await (async () => {
        if (!isAbsolute(target))
          throw new Error('invalid_repository_path')
        const existing = await existingRepository(target, repository.webUrl, gitlabHost)
        if (existing)
          return existing
        await mkdir(dirname(target), { recursive: true })
        if (!samePath(await realpath(dirname(target)), dirname(target)))
          throw new Error('repository_path_conflict')
        const temporary = await mkdtemp(join(dirname(target), '.supermesh-clone-'))
        try {
          await git(temporary, ['-c', 'http.followRedirects=false', '-c', 'protocol.file.allow=never', 'clone', '--', repository.remoteUrl, temporary], signal, 120000)
          const facts = await worktree.peek(temporary)
          if (!facts?.remoteUrl || parseRepositoryRemote(facts.remoteUrl, gitlabHost).webUrl !== repository.webUrl)
            throw new Error('repository_remote_mismatch')
          signal?.throwIfAborted()
          controller.signal.throwIfAborted()
          const raced = await existingRepository(target, repository.webUrl, gitlabHost)
          if (raced)
            return raced
          await rename(temporary, target)
          return { directory: await realpath(target), remoteUrl: repository.remoteUrl }
        }
        finally {
          await rm(temporary, { recursive: true, force: true })
        }
      })()
      if (parseRepositoryRemote(result.remoteUrl, gitlabHost).webUrl !== repository.webUrl)
        throw new Error('repository_path_conflict')
      return result
    },
  ),
  async create(agent: Agent, branch: string): Promise<{ branch: string, worktree: string, baseCommit: string, repositoryRoot: string }> {
    const ctx = getServerContext<Context>(server)
    if (!ctx.worktrees)
      throw new Error('worktrees_unavailable')
    let failure: unknown
    // 同名分支会撞车：官方对已存在的分支直接报错，换个后缀再试。
    for (let attempt = 1; attempt <= 5; attempt++) {
      const name = attempt === 1 ? branch : `${branch}-${attempt}`
      try {
        const created = await ctx.worktrees.create(agent, { name, from: 'HEAD' })
        return { branch: created.branch, worktree: created.path, baseCommit: created.baseCommit, repositoryRoot: created.repositoryRoot }
      }
      catch (error) {
        if (!(error instanceof Error) || !error.message.includes('already exists'))
          throw createFailure(name, error)
        failure = error
      }
    }
    throw createFailure(branch, failure ?? new Error('worktree_branch_conflict'))
  },
  verify: singlet(
    (_directory, target) => `worktree:verify:${resolve(target)}`,
    async (directory: string, target: string, branch: string): Promise<void> => {
      const root = await realpath(directory)
      const actual = await realpath(target)
      if (samePath(root, actual) || !samePath(target, actual))
        throw new Error('worktree_path_conflict')
      const registered = (await git(root, ['worktree', 'list', '--porcelain', '-z'])).split('\0\0').map(entry => entry.split('\0')).find(fields => fields.some(field => field.startsWith('worktree ') && samePath(field.slice(9), actual)))
      if (!registered || registered.some(field => field === 'locked' || field.startsWith('locked ')))
        throw new Error('worktree_registration_conflict')
      const rootCommon = resolve(root, await git(root, ['rev-parse', '--git-common-dir']))
      const actualCommon = resolve(actual, await git(actual, ['rev-parse', '--git-common-dir']))
      if (!samePath(rootCommon, actualCommon) || await git(actual, ['branch', '--show-current']) !== branch)
        throw new Error('worktree_branch_conflict')
    },
  ),
})

function createFailure(branch: string, error: unknown): Error {
  return new Error(`worktree.create(${branch}, from HEAD) failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
}

async function existingRepository(target: string, webUrl: string, gitlabHost?: string): Promise<{ directory: string, remoteUrl: string } | null> {
  try {
    const entry = await lstat(target)
    if (!entry.isDirectory() || entry.isSymbolicLink() || !samePath(target, await realpath(target)))
      throw new Error('repository_path_conflict')
  }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return null
    throw error
  }
  const facts = await worktree.peek(target)
  if (!facts?.remoteUrl)
    throw new Error('repository_path_conflict')
  let remote: ReturnType<typeof parseRepositoryRemote>
  try {
    remote = parseRepositoryRemote(facts.remoteUrl, gitlabHost)
  }
  catch { throw new Error('repository_path_conflict') }
  if (remote.webUrl !== webUrl)
    throw new Error('repository_path_conflict')
  return { directory: facts.directory, remoteUrl: remote.remoteUrl }
}

async function git(cwd: string, args: string[], signal?: AbortSignal, timeout = 15000): Promise<string> {
  const operationSignal = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal
  operationSignal.throwIfAborted()
  return (await execute('git', args, { cwd, signal: operationSignal, timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true, env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_SSH_COMMAND: 'ssh -oBatchMode=yes -oStrictHostKeyChecking=yes -oConnectTimeout=15' } })).stdout.trim()
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right)
}

// Fast-path reading [remote "origin"] url from .git/config to avoid spawning 3 git.exe processes per workspace on Windows.
// Falls back to undefined (which invokes git CLI) if include/includeIf/url.insteadOf directives or unreadable config are present.
async function readOriginFromConfig(configPath: string): Promise<string | null | undefined> {
  let text: string
  try {
    text = await readFile(configPath, 'utf8')
  }
  catch {
    return undefined
  }
  let inOrigin = false
  let originUrl: string | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith(';'))
      continue
    if (line.startsWith('[')) {
      const lower = line.toLowerCase()
      if (lower.startsWith('[include') || lower.startsWith('[url '))
        return undefined
      inOrigin = /^\[remote\s+"origin"\]$/i.test(line)
      continue
    }
    if (!inOrigin)
      continue
    const eq = line.indexOf('=')
    if (eq > 0 && line.slice(0, eq).trim().toLowerCase() === 'url') {
      const value = line.slice(eq + 1).trim()
      if (value)
        originUrl = value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value
    }
  }
  return originUrl
}
