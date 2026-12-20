import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session, SessionId } from '@deepseek-ai/dsh-session'
import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_TICKET_WORKSPACES_HOME, isForbiddenRepoPath, ticketRepoWorktreeDir, ticketWorkspaceDir } from '@/config/paths'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { ticketBranch } from '@/utils/branch'
import { parseCloneRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'

declare module '@deepseek-ai/cordis' {
  interface Context {
    workingDirectory: {
      get: (session: Session) => string
      set: (agent: Agent, path: string, signal?: AbortSignal) => Promise<string>
    }
    worktrees: {
      cleanupOf: (sessionId: SessionId, revision: number | null) => Promise<{ revision: number, status: 'scheduled' | 'retained' | 'removed' | 'failed' } | null>
    }
  }
}

export interface RepoPeekResult {
  directory: string
  remoteUrl: string | null
  defaultBranch: string | null
  isWorktree: boolean
}

export interface PrepareRepoWorktreeInput {
  repositoryId: string
  directory: string
  slug: string
  defaultBranch?: string | null
  branch?: string | null
  baseBranch?: string | null
  worktreePath?: string | null
}

export interface PreparedRepoWorktree {
  repositoryId: string
  worktreePath: string
  branch: string
  baseBranch: string
}

const execute = promisify(execFile)
const repoQueues = new Map<string, Promise<void>>()
const TRANSIENT_MAX_ATTEMPTS = 3
const TRANSIENT_BACKOFF_MS = [150, 400]
const TRANSIENT_ERROR_CODES = new Set(['EPERM', 'EBUSY', 'EACCES', 'EMFILE', 'ENFILE', 'EAGAIN'])
const TRANSIENT_ERROR_PATTERNS = [
  /permission denied/i,
  /cannot lock ref/i,
  /sharing violation/i,
  /used by another process/i,
  /access is denied/i,
  /resource temporarily unavailable/i,
  /unable to create .*\.lock/i,
  /\b(?:eperm|ebusy|eacces)\b/i,
]
let controller = new AbortController()

export const worktree = defineService({
  start(): () => Promise<void> {
    if (singlet.busy() || repoQueues.size)
      throw new Error('worktree_busy')
    controller = new AbortController()
    return async () => {
      controller.abort(new Error('worktree_stopped'))
      while (singlet.busy() || repoQueues.size)
        await Promise.allSettled([singlet.drain(), ...repoQueues.values()])
    }
  },
  peek: singlet(
    directory => `worktree:peek:${resolve(directory)}`,
    async (directory: string): Promise<RepoPeekResult | null> => {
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
      const isWorktree = gitEntry.isFile()
      if (gitEntry.isDirectory()) {
        const parsed = await readOriginFromConfig(join(root, '.git', 'config'))
        if (parsed !== undefined) {
          const defaultBranch = await detectBranchFast(root)
          return { directory: root, remoteUrl: parsed, defaultBranch, isWorktree: false }
        }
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
      const remotes = (await git(root, ['remote'])).split('\n').filter(Boolean)
      const remoteUrl = remotes.includes('origin')
        ? await git(root, ['config', '--get', 'remote.origin.url']).catch(() => null)
        : null
      const defaultBranch = await detectDefaultBranch(root)
      return { directory: root, remoteUrl, defaultBranch, isWorktree }
    },
  ),
  async detectDefaultBranch(directory: string): Promise<string> {
    return detectDefaultBranch(directory)
  },
  clone: singlet(
    (remoteUrl, target) => `worktree:clone:${process.platform === 'win32' ? resolve(target).toLowerCase() : resolve(target)}:${remoteUrl}`,
    async (remoteUrl: string, target: string, gitlabHost?: string, signal?: AbortSignal): Promise<{ directory: string, remoteUrl: string, defaultBranch: string }> => {
      signal?.throwIfAborted()
      const isFileUrl = /^file:\/\//i.test(remoteUrl) || isAbsolute(remoteUrl)
      const parsed = isFileUrl ? null : parseCloneRemote(remoteUrl, gitlabHost)
      const cloneSource = parsed ? parsed.remoteUrl : remoteUrl
      if (!isAbsolute(target) || isForbiddenRepoPath(target))
        throw new Error('invalid_repository_path')
      const existing = await existingClonedRepository(target, parsed?.webUrl ?? null, cloneSource)
      if (existing)
        return existing
      await mkdir(dirname(target), { recursive: true })
      const realParent = await realpath(dirname(target))
      const normalizedTarget = join(realParent, target.slice(dirname(target).length).replace(/^[/\\]+/, ''))
      const temporary = await mkdtemp(join(realParent, '.supermesh-clone-'))
      try {
        await git(temporary, ['clone', '--', cloneSource, temporary], signal, 120_000)
        const facts = await worktree.peek(temporary)
        if (!facts)
          throw new Error('repository_clone_failed')
        signal?.throwIfAborted()
        controller.signal.throwIfAborted()
        const raced = await existingClonedRepository(normalizedTarget, parsed?.webUrl ?? null, cloneSource)
        if (raced)
          return raced
        await rename(temporary, normalizedTarget)
        const finalDir = await realpath(normalizedTarget)
        const defaultBranch = facts.defaultBranch ?? await detectDefaultBranch(finalDir)
        return { directory: finalDir, remoteUrl: facts.remoteUrl ?? cloneSource, defaultBranch }
      }
      finally {
        await rm(temporary, { recursive: true, force: true }).catch(() => undefined)
      }
    },
  ),
  async init(target: string, defaultBranch = 'main', signal?: AbortSignal): Promise<{ directory: string, defaultBranch: string }> {
    signal?.throwIfAborted()
    if (!isAbsolute(target) || isForbiddenRepoPath(target))
      throw new Error('invalid_repository_path')
    const branch = defaultBranch.trim() || 'main'
    if (await pathExists(target)) {
      const facts = await worktree.peek(target).catch(() => null)
      if (facts)
        throw new Error('repository_path_conflict')
    }
    await mkdir(target, { recursive: true })
    const root = await realpath(target)
    try {
      await git(root, ['init', '-b', branch], signal)
    }
    catch {
      await git(root, ['init'], signal)
      await git(root, ['symbolic-ref', 'HEAD', `refs/heads/${branch}`], signal)
    }
    const hasCommit = await git(root, ['rev-parse', '--verify', 'HEAD'], signal).then(() => true, () => false)
    if (!hasCommit) {
      await git(root, [
        '-c',
        'user.name=SuperMesh',
        '-c',
        'user.email=supermesh@local',
        'commit',
        '--allow-empty',
        '-m',
        'Initial commit',
      ], signal)
    }
    return { directory: root, defaultBranch: branch }
  },
  async prepareTicketWorkspace(
    ticketId: string,
    repos: readonly PrepareRepoWorktreeInput[],
    options?: { branch?: string },
  ): Promise<{ workspaceDir: string, entries: PreparedRepoWorktree[] }> {
    const workspaceDir = ticketWorkspaceDir(ticketId)
    await mkdir(workspaceDir, { recursive: true })
    const entries: PreparedRepoWorktree[] = []
    for (const repo of repos) {
      controller.signal.throwIfAborted()
      const prepared = await prepareSingleRepoWorktree(ticketId, repo, options?.branch)
      entries.push(prepared)
    }
    return { workspaceDir, entries }
  },
  async removeRepoWorktree(repoDir: string, worktreePath: string, options?: { deleteBranch?: string | null }): Promise<{ path: string | null, missing: boolean }> {
    const root = await worktreeRoot(repoDir)
    const actual = resolve(worktreePath)
    if (!isManagedWorktreePath(root, actual))
      return { path: null, missing: !(await pathExists(actual)) }
    return serializeRepo(root || actual, async () => {
      const entry = root && !samePath(root, actual) ? await worktreeEntry(root, actual).catch(() => undefined) : undefined
      if (entry && entry.some(field => field === 'locked' || field.startsWith('locked ')))
        return { path: null, missing: false }
      if (root) {
        await git(root, ['worktree', 'remove', '--force', actual]).catch(async () => {
          await rm(actual, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
        })
        await git(root, ['worktree', 'prune']).catch(() => undefined)
        if (options?.deleteBranch?.trim()) {
          const branch = options.deleteBranch.trim()
          const current = await git(root, ['branch', '--show-current']).catch(() => '')
          if (current !== branch && await refExists(root, branch))
            await git(root, ['branch', '-D', branch]).catch(() => undefined)
        }
      }
      else {
        await rm(actual, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
      }
      return { path: await pathExists(actual) ? null : actual, missing: !entry }
    })
  },
  async cleanupTicketWorkspace(
    ticketId: string,
    repos: readonly { directory: string, worktreePath?: string | null, branch?: string | null }[] = [],
  ): Promise<void> {
    for (const repo of repos) {
      if (!repo.worktreePath)
        continue
      await worktree.removeRepoWorktree(repo.directory, repo.worktreePath).catch(() => undefined)
    }
    const workspaceDir = ticketWorkspaceDir(ticketId)
    if (isInside(DSH_TICKET_WORKSPACES_HOME, workspaceDir))
      await rm(workspaceDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
  },
  async waitForCleanup(id: SessionId): Promise<void> {
    const { worktrees } = getServerContext<Context>(server)
    if (!worktrees)
      return
    const cleanup = await worktrees.cleanupOf(id, null).catch(() => null)
    if (cleanup?.status === 'scheduled')
      await worktrees.cleanupOf(id, cleanup.revision).catch(() => undefined)
  },
  verify: singlet(
    (_directory, target) => `worktree:verify:${resolve(target)}`,
    async (directory: string, target: string, branch: string): Promise<void> => {
      const root = await realpath(directory)
      const actual = await realpath(target)
      if (samePath(root, actual))
        throw new Error('worktree_path_conflict')
      const registered = await worktreeEntry(root, actual)
      if (!registered || registered.some(field => field === 'locked' || field.startsWith('locked ')))
        throw new Error('worktree_registration_conflict')
      const rootCommon = resolve(root, await git(root, ['rev-parse', '--git-common-dir']))
      const actualCommon = resolve(actual, await git(actual, ['rev-parse', '--git-common-dir']))
      if (!samePath(rootCommon, actualCommon))
        throw new Error('worktree_registration_conflict')
      if (await git(actual, ['branch', '--show-current']) !== branch)
        throw new Error('worktree_branch_conflict')
    },
  ),
  reclaim: singlet(
    (_directory, target) => `worktree:reclaim:${resolve(target)}`,
    async (directory: string, target: string): Promise<{ path: string | null, missing: boolean }> => {
      return worktree.removeRepoWorktree(directory, target)
    },
  ),
})

async function prepareSingleRepoWorktree(
  ticketId: string,
  repo: PrepareRepoWorktreeInput,
  preferredBranch?: string,
): Promise<PreparedRepoWorktree> {
  const root = await realpath(repo.directory)
  const targetPath = repo.worktreePath && isManagedWorktreePath(root, repo.worktreePath)
    ? resolve(repo.worktreePath)
    : ticketRepoWorktreeDir(ticketId, repo.slug)
  const baseBranch = repo.baseBranch?.trim() || repo.defaultBranch?.trim() || await detectDefaultBranch(root)
  const desiredBranch = preferredBranch?.trim() || repo.branch?.trim() || ticketBranch(ticketId)

  return serializeRepo(root, async () => {
    controller.signal.throwIfAborted()
    await mkdir(dirname(targetPath), { recursive: true })
    const existing = await worktreeEntry(root, targetPath).catch(() => undefined)
    if (existing && await pathExists(targetPath)) {
      const currentBranch = await git(targetPath, ['branch', '--show-current']).catch(() => '')
      if (currentBranch === desiredBranch)
        return { repositoryId: repo.repositoryId, worktreePath: await realpath(targetPath), branch: desiredBranch, baseBranch }
      if (desiredBranch) {
        if (await refExists(root, desiredBranch)) {
          const checkedOutElsewhere = await isBranchCheckedOutElsewhere(root, desiredBranch, targetPath)
          if (!checkedOutElsewhere)
            await git(targetPath, ['switch', desiredBranch]).catch(() => undefined)
        }
        else {
          await git(targetPath, ['switch', '-c', desiredBranch]).catch(() => undefined)
        }
        const switched = await git(targetPath, ['branch', '--show-current']).catch(() => '')
        if (switched === desiredBranch)
          return { repositoryId: repo.repositoryId, worktreePath: await realpath(targetPath), branch: desiredBranch, baseBranch }
      }
      if (currentBranch)
        return { repositoryId: repo.repositoryId, worktreePath: await realpath(targetPath), branch: currentBranch, baseBranch }
    }

    if (await pathExists(targetPath)) {
      await git(root, ['worktree', 'remove', '--force', targetPath]).catch(() => undefined)
      await rm(targetPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
    }
    await git(root, ['worktree', 'prune']).catch(() => undefined)

    const gitCommonDir = resolve(root, await git(root, ['rev-parse', '--git-common-dir']).catch(() => '.git'))
    const baseRef = await resolveBaseRef(root, baseBranch)
    let lastError: unknown
    for (let suffix = 1; suffix <= 5; suffix++) {
      const branchName = suffix === 1 ? desiredBranch : `${desiredBranch}-${suffix}`
      const branchExists = await refExists(root, branchName)
      if (branchExists && await isBranchCheckedOutElsewhere(root, branchName, targetPath)) {
        lastError = new Error(`branch_checked_out_elsewhere:${branchName}`)
        continue
      }
      const args = branchExists
        ? ['worktree', 'add', targetPath, branchName]
        : ['worktree', 'add', '-b', branchName, targetPath, baseRef]
      for (let attempt = 1; attempt <= TRANSIENT_MAX_ATTEMPTS; attempt++) {
        controller.signal.throwIfAborted()
        try {
          await git(root, args)
          return {
            repositoryId: repo.repositoryId,
            worktreePath: await realpath(targetPath),
            branch: branchName,
            baseBranch: baseRef === 'HEAD' ? baseBranch : baseRef,
          }
        }
        catch (error) {
          lastError = error
          if (controller.signal.aborted)
            throw error
          if (isTransientError(error)) {
            const lockPath = `${join(gitCommonDir, 'refs', 'heads', ...branchName.split('/'))}.lock`
            await rm(lockPath, { force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
            await rm(targetPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
            await git(root, ['worktree', 'prune']).catch(() => undefined)
            if (attempt < TRANSIENT_MAX_ATTEMPTS) {
              await delay(TRANSIENT_BACKOFF_MS[attempt - 1] ?? 400, controller.signal)
              continue
            }
            throw worktreeCreateFailure(branchName, baseRef, root, targetPath, ['git', ...args], error, attempt)
          }
          if (isAlreadyExistsError(error))
            break
          await rm(targetPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
          await git(root, ['worktree', 'prune']).catch(() => undefined)
          throw worktreeCreateFailure(branchName, baseRef, root, targetPath, ['git', ...args], error, attempt)
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error(`worktree_create_failed:${desiredBranch}`)
  })
}

function worktreeCreateFailure(
  branch: string,
  baseRef: string,
  repoRoot: string,
  targetPath: string,
  argv: readonly string[],
  error: unknown,
  attempts: number,
): Error {
  const message = error instanceof Error ? error.message.trim() : String(error)
  const stderr = error instanceof Error && 'stderr' in error && typeof error.stderr === 'string' ? error.stderr.trim() : ''
  const suffix = attempts > 1 ? ` (after ${attempts} attempts)` : ''
  const parts = [
    message,
    `argv=${argv.join(' ')}`,
    `request=${JSON.stringify({ name: branch, from: baseRef, cwd: repoRoot, path: targetPath })}`,
    ...(stderr && !message.includes(stderr) ? [`stderr=${stderr}`] : []),
  ]
  return new Error(`worktree.prepareTicketWorkspace(${branch}, from ${baseRef}) failed${suffix}: ${parts.join(' | ')}`, { cause: error })
}

async function resolveBaseRef(root: string, baseBranch: string): Promise<string> {
  if (await refExists(root, baseBranch))
    return baseBranch
  const remoteRef = `refs/remotes/origin/${baseBranch}`
  if (await git(root, ['show-ref', '--verify', '--quiet', remoteRef]).then(() => true, () => false))
    return `origin/${baseBranch}`
  const hasHead = await git(root, ['rev-parse', '--verify', 'HEAD']).then(() => true, () => false)
  if (!hasHead)
    throw new Error('repository_has_no_commits')
  return 'HEAD'
}

async function detectBranchFast(root: string): Promise<string | null> {
  const headText = await readFile(join(root, '.git', 'HEAD'), 'utf8').catch(() => '')
  const match = /^ref:\s*refs\/heads\/(.+)$/.exec(headText.trim())
  return match?.[1]?.trim() || null
}

async function detectDefaultBranch(root: string): Promise<string> {
  const originHead = await git(root, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).catch(() => '')
  if (originHead.startsWith('origin/'))
    return originHead.slice('origin/'.length)
  const current = await git(root, ['symbolic-ref', '--short', 'HEAD']).catch(() => '')
  if (current)
    return current
  for (const candidate of ['main', 'master']) {
    if (await refExists(root, candidate))
      return candidate
  }
  return 'main'
}

async function isBranchCheckedOutElsewhere(root: string, branch: string, allowedPath: string): Promise<boolean> {
  const raw = await git(root, ['worktree', 'list', '--porcelain', '-z']).catch(() => '')
  if (!raw)
    return false
  for (const block of raw.split('\0\0')) {
    const fields = block.split('\0')
    const wt = fields.find(field => field.startsWith('worktree '))?.slice(9)
    const br = fields.find(field => field.startsWith('branch '))?.slice(7)
    if (br === `refs/heads/${branch}` && wt && !samePath(wt, allowedPath))
      return true
  }
  return false
}

function isManagedWorktreePath(repoRoot: string, candidate: string): boolean {
  if (isInside(DSH_TICKET_WORKSPACES_HOME, candidate))
    return true
  if (repoRoot && isInside(join(repoRoot, '.agents', 'worktrees'), candidate))
    return true
  return false
}

async function worktreeRoot(directory: string): Promise<string> {
  return git(directory, ['rev-parse', '--show-toplevel']).then(value => realpath(value)).catch(() => '')
}

async function worktreeEntry(root: string, target: string): Promise<string[] | undefined> {
  const entries = (await git(root, ['worktree', 'list', '--porcelain', '-z'])).split('\0\0').map(entry => entry.split('\0'))
  return entries.find(fields => fields.some(field => field.startsWith('worktree ') && samePath(field.slice(9), target)))
}

function isAlreadyExistsError(error: unknown): boolean {
  if (!(error instanceof Error))
    return false
  const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr : ''
  return `${error.message}\n${stderr}`.includes('already exists')
}

function isTransientError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError')
    return false
  const code = error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : ''
  if (TRANSIENT_ERROR_CODES.has(code))
    return true
  const stderr = error instanceof Error && 'stderr' in error && typeof error.stderr === 'string' ? error.stderr : ''
  const text = `${error instanceof Error ? error.message : String(error)}\n${stderr}`
  return TRANSIENT_ERROR_PATTERNS.some(pattern => pattern.test(text))
}

function serializeRepo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const normalizedKey = process.platform === 'win32' ? resolve(key).toLowerCase() : resolve(key)
  const previous = repoQueues.get(normalizedKey) ?? Promise.resolve()
  const run = previous.then(fn, fn)
  const tail = run.then(() => undefined, () => undefined)
  repoQueues.set(normalizedKey, tail)
  tail.finally(() => {
    if (repoQueues.get(normalizedKey) === tail)
      repoQueues.delete(normalizedKey)
  })
  return run
}

async function refExists(repoRoot: string, branch: string): Promise<boolean> {
  return git(repoRoot, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).then(() => true, () => false)
}

async function pathExists(target: string): Promise<boolean> {
  return lstat(target).then(() => true, () => false)
}

function isInside(root: string, candidate: string): boolean {
  const base = process.platform === 'win32' ? resolve(root).toLowerCase() : resolve(root)
  const target = process.platform === 'win32' ? resolve(candidate).toLowerCase() : resolve(candidate)
  const rel = relative(base, target)
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel)
}

async function delay(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  await new Promise<void>((resolveDelay, rejectDelay) => {
    let timer: ReturnType<typeof setTimeout>
    const onAbort = (): void => {
      clearTimeout(timer)
      rejectDelay(signal.reason instanceof Error ? signal.reason : new Error('aborted'))
    }
    timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolveDelay()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function existingClonedRepository(
  target: string,
  expectedWebUrl: string | null,
  expectedRemoteUrl: string,
): Promise<{ directory: string, remoteUrl: string, defaultBranch: string } | null> {
  try {
    const entry = await lstat(target)
    if (!entry.isDirectory() || entry.isSymbolicLink())
      throw new Error('repository_path_conflict')
  }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return null
    throw error
  }
  const facts = await worktree.peek(target)
  if (!facts)
    throw new Error('repository_path_conflict')
  if (expectedWebUrl && facts.remoteUrl) {
    try {
      const parsed = parseCloneRemote(facts.remoteUrl)
      if (parsed.webUrl && parsed.webUrl !== expectedWebUrl)
        throw new Error('repository_path_conflict')
    }
    catch (error) {
      if (error instanceof Error && error.message === 'repository_path_conflict')
        throw error
    }
  }
  else if (!facts.remoteUrl && expectedRemoteUrl) {
    throw new Error('repository_path_conflict')
  }
  return {
    directory: facts.directory,
    remoteUrl: facts.remoteUrl ?? expectedRemoteUrl,
    defaultBranch: facts.defaultBranch ?? await detectDefaultBranch(facts.directory),
  }
}

async function git(cwd: string, args: string[], signal?: AbortSignal, timeout = 15000): Promise<string> {
  const operationSignal = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal
  operationSignal.throwIfAborted()
  return (await execute('git', args, {
    cwd,
    signal: operationSignal,
    timeout,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    env: {
      ...process.env,
      LC_ALL: 'C',
      GIT_TERMINAL_PROMPT: '0',
      GCM_INTERACTIVE: 'never',
      GIT_SSH_COMMAND: 'ssh -oBatchMode=yes -oStrictHostKeyChecking=yes -oConnectTimeout=15',
    },
  })).stdout.trim()
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right)
}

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
