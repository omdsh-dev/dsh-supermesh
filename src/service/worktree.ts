import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session, SessionId } from '@deepseek-ai/dsh-session'
import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { getServerContext } from 'dsh-h3/utils'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { parseRepositoryRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'

declare module '@deepseek-ai/cordis' {
  interface Context {
    workingDirectory: { get: (session: Session) => string }
    worktrees: {
      create: (agent: Agent, request?: { name?: string, from?: string }, signal?: AbortSignal) => Promise<{ path: string, branch: string, baseCommit: string, repositoryRoot: string }>
      restore: (agent: Agent, request: { path: string, branch: string, baseCommit: string, repositoryRoot: string }, signal?: AbortSignal) => Promise<{ path: string, branchRecreated: boolean }>
      enter: (agent: Agent, request: { name: string }, signal?: AbortSignal) => Promise<{ path: string, branch?: string, repositoryRoot: string }>
      cleanupOf: (sessionId: SessionId, revision: number | null) => Promise<{ revision: number, status: 'scheduled' | 'retained' | 'removed' | 'failed' } | null>
    }
  }
}

const execute = promisify(execFile)
const createQueues = new Map<string, Promise<void>>()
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
    if (singlet.busy() || createQueues.size)
      throw new Error('worktree_busy')
    controller = new AbortController()
    return async () => {
      controller.abort(new Error('worktree_stopped'))
      while (singlet.busy() || createQueues.size)
        await Promise.allSettled([singlet.drain(), ...createQueues.values()])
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
    const key = await repositoryKey(agent)
    return serializeCreate(key, async () => {
      controller.signal.throwIfAborted()
      const context = await repositoryContext(agent)
      let conflict: unknown
      // 同名分支会撞车：官方对已存在的分支直接报错，换个后缀再试。
      for (let suffix = 1; suffix <= 5; suffix++) {
        const name = suffix === 1 ? branch : `${branch}-${suffix}`
        const branchExistedBefore = context.repoRoot ? await refExists(context.repoRoot, name) : false
        const defaultPath = context.repoRoot ? join(context.repoRoot, '.agents', 'worktrees', ...name.split('/')) : undefined
        const defaultPathExistedBefore = defaultPath ? await pathExists(defaultPath) : false
        const worktreeEntriesBefore = context.gitCommonDir
          ? await snapshotWorktreeAdmins(join(context.gitCommonDir, 'worktrees'))
          : { known: false, entries: new Set<string>() }
        for (let attempt = 1; attempt <= TRANSIENT_MAX_ATTEMPTS; attempt++) {
          controller.signal.throwIfAborted()
          try {
            const created = await ctx.worktrees.create(agent, { name, from: 'HEAD' }, controller.signal)
            return { branch: created.branch, worktree: created.path, baseCommit: created.baseCommit, repositoryRoot: created.repositoryRoot }
          }
          catch (error) {
            if (controller.signal.aborted)
              throw createFailure(name, error, attempt, context.repoRoot)
            if (isTransientCreateError(error)) {
              if (attempt < TRANSIENT_MAX_ATTEMPTS)
                await delay(TRANSIENT_BACKOFF_MS[attempt - 1] ?? TRANSIENT_BACKOFF_MS.at(-1)!, controller.signal)
              await cleanupFailedAttempt({
                repoRoot: context.repoRoot,
                gitCommonDir: context.gitCommonDir,
                branch: name,
                error,
                branchExistedBefore,
                defaultPath,
                defaultPathExistedBefore,
                worktreeEntriesBefore,
              })
              if (attempt < TRANSIENT_MAX_ATTEMPTS)
                continue
              throw createFailure(name, error, attempt, context.repoRoot)
            }
            if (isAlreadyExistsError(error)) {
              conflict = error
              break
            }
            throw createFailure(name, error, attempt, context.repoRoot)
          }
        }
      }
      throw createFailure(branch, conflict ?? new Error('worktree_branch_conflict'), 1, context.repoRoot)
    })
  },
  async waitForCleanup(id: SessionId): Promise<void> {
    const { worktrees } = getServerContext<Context>(server)
    const cleanup = await worktrees.cleanupOf(id, null)
    if (cleanup?.status === 'scheduled')
      await worktrees.cleanupOf(id, cleanup.revision)
  },
  async resume(agent: Agent, directory: string, target: string, branch: string, switchBranch = false): Promise<void> {
    const ctx = getServerContext<Context>(server)
    const root = await realpath(directory)
    const pool = join(root, '.agents', 'worktrees')
    if (!isInside(pool, target))
      throw new Error('worktree_path_conflict')
    await serializeCreate(await repositoryKey(agent), async () => {
      if (!(await pathExists(target))) {
        const baseCommit = await git(root, ['rev-parse', '--verify', '--end-of-options', `refs/heads/${branch}^{commit}`])
        await ctx.worktrees.restore(agent, { path: target, branch, baseCommit, repositoryRoot: root }, controller.signal)
      }
      await worktree.verify(root, target, branch).catch(async (error) => {
        if (!switchBranch || error.message !== 'worktree_branch_conflict' || !(await worktree.adopt(root, target, branch)))
          throw error
        await worktree.verify(root, target, branch)
      })
      const current = ctx.workingDirectory.get(agent.session)
      if (samePath(current, target))
        return
      if (!samePath(current, root))
        throw new Error('worker_directory_conflict')
      const entered = await ctx.worktrees.enter(agent, { name: relative(pool, target).replaceAll('\\', '/') }, controller.signal)
      if (!samePath(entered.path, target) || entered.branch !== branch)
        throw new Error('worktree_entry_conflict')
    })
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
      if (!samePath(rootCommon, actualCommon))
        throw new Error('worktree_registration_conflict')
      if (await git(actual, ['branch', '--show-current']) !== branch)
        throw new Error('worktree_branch_conflict')
    },
  ),
  /**
   * 记录的工作树/分支对不上时，先在旧 checkout 上切到记录的分支。
   * 复用旧树比新建一棵更安全：既不丢已推/未推的提交，也不会让 .agents/worktrees 越积越多。
   */
  adopt: singlet(
    (_directory, target) => `worktree:adopt:${resolve(target)}`,
    async (directory: string, target: string, branch: string): Promise<boolean> => {
      const root = await worktreeRoot(directory)
      const actual = await realpath(target).catch(() => '')
      if (!root || !actual || samePath(root, actual) || !isInside(join(root, '.agents', 'worktrees'), actual) || !(await worktreeEntry(root, actual)))
        return false
      try {
        if (await git(actual, ['branch', '--show-current']) !== branch) {
          if (await refExists(root, branch))
            await git(actual, ['switch', branch])
          else
            await git(actual, ['switch', '-c', branch])
        }
        return await git(actual, ['branch', '--show-current']) === branch
      }
      catch {
        return false
      }
    },
  ),
  /**
   * 回收一张已结束票的工作树：只承认 .agents/worktrees/ 下、本仓库登记过的路径。
   * 结单即视为任务完成，删除时不再检查未提交改动或未推送提交；被锁定的工作树仍然不动。
   */
  reclaim: singlet(
    (_directory, target) => `worktree:reclaim:${resolve(target)}`,
    async (directory: string, target: string): Promise<{ path: string | null, missing: boolean }> => {
      const root = await worktreeRoot(directory)
      const actual = resolve(target)
      const entry = root && !samePath(root, actual) && isInside(join(root, '.agents', 'worktrees'), actual) ? await worktreeEntry(root, actual) : undefined
      if (!entry || entry.some(field => field === 'locked' || field.startsWith('locked ')))
        return { path: null, missing: !(await pathExists(actual)) }
      await git(root, ['worktree', 'remove', '--force', actual]).catch(async () => {
        await rm(actual, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
      })
      await git(root, ['worktree', 'prune']).catch(() => undefined)
      return { path: await pathExists(actual) ? null : actual, missing: false }
    },
  ),
})

async function worktreeRoot(directory: string): Promise<string> {
  return git(directory, ['rev-parse', '--show-toplevel']).then(value => realpath(value)).catch(() => '')
}

async function worktreeEntry(root: string, target: string): Promise<string[] | undefined> {
  const entries = (await git(root, ['worktree', 'list', '--porcelain', '-z'])).split('\0\0').map(entry => entry.split('\0'))
  return entries.find(fields => fields.some(field => field.startsWith('worktree ') && samePath(field.slice(9), target)))
}

function createFailure(branch: string, error: unknown, attempts = 1, repoRoot?: string): Error {
  const details = extractErrorDetails(error)
  const suffix = attempts > 1 ? ` (after ${attempts} attempts)` : ''
  const parts = [details.message]
  if (details.argv)
    parts.push(`argv=${details.argv}`)
  const reportedPath = extractFailedCheckoutPath(branch, error)
  parts.push(`request=${JSON.stringify({ name: branch, from: 'HEAD', cwd: repoRoot ?? null, path: reportedPath ?? null })}`)
  if (details.stderr && !details.message.includes(details.stderr))
    parts.push(`stderr=${details.stderr}`)
  return new Error(`worktree.create(${branch}, from HEAD) failed${suffix}: ${parts.join(' | ')}`, { cause: error })
}

function extractErrorDetails(error: unknown): { message: string, argv?: string, stderr?: string, codes: string[] } {
  const visited = new Set<unknown>()
  const messages: string[] = []
  const stderrs: string[] = []
  const codes: string[] = []
  let argv: string | undefined
  let current: unknown = error
  while (current !== undefined && current !== null && !visited.has(current)) {
    visited.add(current)
    if (current instanceof Error) {
      const errorMessage = current.message
      if (errorMessage && !messages.some(existing => existing.includes(errorMessage)))
        messages.push(errorMessage)
      const record = current as Error & { code?: unknown, stderr?: unknown, argv?: unknown, spawnargs?: unknown, cmd?: unknown }
      if (typeof record.code === 'string')
        codes.push(record.code)
      if (!argv) {
        if (Array.isArray(record.argv) && record.argv.every(item => typeof item === 'string'))
          argv = JSON.stringify(record.argv)
        else if (Array.isArray(record.spawnargs) && record.spawnargs.every(item => typeof item === 'string'))
          argv = JSON.stringify(record.spawnargs)
        else if (typeof record.cmd === 'string' && record.cmd.trim())
          argv = record.cmd.trim()
      }
      const stderr = typeof record.stderr === 'string'
        ? record.stderr.trim()
        : record.stderr instanceof Uint8Array
          ? new TextDecoder().decode(record.stderr).trim()
          : ''
      if (stderr && !stderrs.some(existing => existing.includes(stderr)))
        stderrs.push(stderr)
      current = current.cause
    }
    else {
      const text = String(current)
      if (text && !messages.some(existing => existing.includes(text)))
        messages.push(text)
      break
    }
  }
  return {
    message: messages.join('; ') || String(error),
    argv,
    stderr: stderrs.join('\n') || undefined,
    codes,
  }
}

function isAlreadyExistsError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('already exists')
}

function isTransientCreateError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError')
    return false
  const details = extractErrorDetails(error)
  if (details.codes.some(code => TRANSIENT_ERROR_CODES.has(code)))
    return true
  const combined = [details.message, details.stderr ?? ''].join('\n')
  return TRANSIENT_ERROR_PATTERNS.some(pattern => pattern.test(combined))
}

function serializeCreate<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = createQueues.get(key) ?? Promise.resolve()
  const run = previous.then(fn, fn)
  const tail = run.then(() => undefined, () => undefined)
  createQueues.set(key, tail)
  tail.finally(() => {
    if (createQueues.get(key) === tail)
      createQueues.delete(key)
  })
  return run
}

async function repositoryContext(agent: Agent): Promise<{ repoRoot?: string, gitCommonDir?: string }> {
  const cwd = agent.session.header.cwd
  if (!cwd)
    return {}
  const repoRoot = await git(cwd, ['rev-parse', '--show-toplevel'])
    .then(value => realpath(value).catch(() => resolve(value)))
    .catch(() => undefined)
  const gitCommonDir = await git(cwd, ['rev-parse', '--git-common-dir'])
    .then(value => resolve(cwd, value))
    .then(value => realpath(value).catch(() => value))
    .catch(() => undefined)
  return { repoRoot, gitCommonDir }
}

async function repositoryKey(agent: Agent): Promise<string> {
  const cwd = agent.session.header.cwd
  if (!cwd)
    return 'default'
  const common = await git(cwd, ['rev-parse', '--git-common-dir'])
    .then(value => resolve(cwd, value))
    .then(value => realpath(value).catch(() => value))
    .catch(() => realpath(cwd).catch(() => resolve(cwd)))
  return process.platform === 'win32' ? common.toLowerCase() : common
}

async function refExists(repoRoot: string, branch: string): Promise<boolean> {
  try {
    await git(repoRoot, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
    return true
  }
  catch {
    return false
  }
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await lstat(target)
    return true
  }
  catch {
    return false
  }
}

function isInside(root: string, candidate: string): boolean {
  const base = process.platform === 'win32' ? resolve(root).toLowerCase() : resolve(root)
  const target = process.platform === 'win32' ? resolve(candidate).toLowerCase() : resolve(candidate)
  const rel = relative(base, target)
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel)
}

function extractFailedCheckoutPath(branch: string, error: unknown): string | undefined {
  if (!(error instanceof Error))
    return undefined
  const prefix = `Could not finish worktree ${branch} at `
  const start = error.message.indexOf(prefix)
  if (start < 0)
    return undefined
  const rest = error.message.slice(start + prefix.length)
  const marker = '. Any created checkout and branch are retained.'
  const end = rest.indexOf(marker)
  if (end <= 0)
    return undefined
  return rest.slice(0, end)
}

async function snapshotWorktreeAdmins(directory: string): Promise<{ known: boolean, entries: Set<string> }> {
  try {
    return { known: true, entries: new Set(await readdir(directory)) }
  }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return { known: true, entries: new Set() }
    return { known: false, entries: new Set() }
  }
}

async function cleanupFailedAttempt(options: {
  repoRoot?: string
  gitCommonDir?: string
  branch: string
  error: unknown
  branchExistedBefore: boolean
  defaultPath?: string
  defaultPathExistedBefore: boolean
  worktreeEntriesBefore: { known: boolean, entries: Set<string> }
}): Promise<void> {
  const { repoRoot, gitCommonDir, branch, error, branchExistedBefore, defaultPath, defaultPathExistedBefore, worktreeEntriesBefore } = options
  if (gitCommonDir) {
    const lockPath = `${join(gitCommonDir, 'refs', 'heads', ...branch.split('/'))}.lock`
    await rm(lockPath, { force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
  }
  const reportedPath = extractFailedCheckoutPath(branch, error)
  const checkoutPath = reportedPath ?? (!defaultPathExistedBefore ? defaultPath : undefined)
  if (repoRoot && checkoutPath && isInside(repoRoot, checkoutPath) && !samePath(repoRoot, checkoutPath))
    await rm(checkoutPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
  if (gitCommonDir) {
    const worktreesDir = join(gitCommonDir, 'worktrees')
    // 本次预期新建的 admin 目录名就是 checkout 的末段；只有它才可能属于这次失败。
    const expectedAdmin = checkoutPath ? basename(checkoutPath) : undefined
    const entries = await snapshotWorktreeAdmins(worktreesDir)
    for (const entry of entries.entries) {
      const entryDir = join(worktreesDir, entry)
      const gitdirRaw = await readFile(join(entryDir, 'gitdir'), 'utf8').then(text => text.trim()).catch(() => '')
      const gitdirTarget = gitdirRaw ? resolve(entryDir, gitdirRaw) : undefined
      const matchesCheckout = Boolean(
        checkoutPath
        && gitdirTarget
        && (samePath(gitdirTarget, join(checkoutPath, '.git')) || samePath(dirname(gitdirTarget), checkoutPath)),
      )
      const headRaw = !branchExistedBefore
        ? await readFile(join(entryDir, 'HEAD'), 'utf8').then(text => text.trim()).catch(() => '')
        : ''
      const matchesOrphanBranch = !branchExistedBefore
        && headRaw === `ref: refs/heads/${branch}`
        && (!gitdirTarget || !(await pathExists(gitdirTarget)))
      // 本次失败前就存在的 admin 目录一律不动：快照读失败时无法区分「空」与「读失败」，只靠内容匹配。
      const createdByThisAttempt = worktreeEntriesBefore.known
        && !worktreeEntriesBefore.entries.has(entry)
        && entry === expectedAdmin
      if (matchesCheckout || matchesOrphanBranch || createdByThisAttempt)
        await rm(entryDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
    }
  }
  if (repoRoot && !branchExistedBefore && await refExists(repoRoot, branch))
    await git(repoRoot, ['update-ref', '-d', `refs/heads/${branch}`]).catch(() => undefined)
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
