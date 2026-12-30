import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session, SessionId } from '@deepseek-ai/dsh-session'
import type { SessionRecord } from '@deepseek-ai/dsh-session-query'
import type { WorktreeCloseReason } from '@/types/worktree-hooks'
import { AsyncLocalStorage } from 'node:async_hooks'
import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_TICKET_WORKSPACES_HOME, isForbiddenRepoPath, ticketRepoWorktreeDir, ticketWorkspaceDir } from '@/config/paths'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { git as gitService } from '@/service/git'
import { shell } from '@/service/shell'
import { worktreeHooks } from '@/service/worktree-hooks'
import { worktreeBranch } from '@/utils/branch'
import { detectMonorepo } from '@/utils/monorepo'
import { parseCloneRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'

interface CreatedWorktree {
  path: string
  branch: string
  baseCommit: string
  repositoryRoot: string
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    workingDirectory: {
      get: (session: Session) => string
      set: (agent: Agent, path: string, signal?: AbortSignal) => Promise<string>
    }
    worktrees: {
      create: (agent: Agent, request?: { name?: string, from?: string, fetch?: boolean }, signal?: AbortSignal) => Promise<CreatedWorktree>
      enter: (agent: Agent, request: { name: string }, signal?: AbortSignal) => Promise<{ path: string, branch?: string, repositoryRoot: string }>
      restore: (agent: Agent, request: { path: string, branch: string, baseCommit: string, repositoryRoot: string }, signal?: AbortSignal) => Promise<{ path: string, branchRecreated: boolean }>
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

export interface RepoDirectoryFacts extends RepoPeekResult {
  isGit: boolean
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
  reused?: boolean
}

export interface RepoChangeState {
  hasChanges: boolean
  changedFilesCount: number
  commitCount: number
  uncommittedChanges: boolean
  headSha: string | null
}

export interface WorktreeRemoveHookContext {
  ticketId?: string | null
  projectId?: string | null
  repositoryId?: string | null
  branch?: string | null
  baseBranch?: string | null
  closeReason?: WorktreeCloseReason | null
  mergeMethod?: string | null
  mergeCommit?: string | null
  prUrl?: string | null
}

const execute = promisify(execFile)
const repoQueues = new Map<string, Promise<void>>()
const activeRepoLocks = new AsyncLocalStorage<Set<string>>()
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
const OFFICIAL_POOL = ['.agents', 'worktrees']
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
    directory => peekGitFacts(directory),
  ),
  identify: singlet(
    directory => `worktree:identify:${process.platform === 'win32' ? resolve(directory).toLowerCase() : resolve(directory)}`,
    async (directory: string): Promise<RepoDirectoryFacts | null> => {
      let root: string
      try {
        root = await realpath(directory)
      }
      catch (error) {
        if (error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR'))
          return null
        throw error
      }
      const entry = await lstat(root).catch(() => undefined)
      if (!entry?.isDirectory())
        return null
      const facts = await peekGitFacts(root).catch((error: unknown) => {
        if (error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 128))
          return null
        throw error
      })
      return facts
        ? { ...facts, isGit: true }
        : { directory: root, remoteUrl: null, defaultBranch: null, isWorktree: false, isGit: false }
    },
  ),
  async isGitRepository(directory: string): Promise<boolean> {
    return Boolean(await peekGitFacts(directory).catch(() => null))
  },
  async detectDefaultBranch(directory: string): Promise<string> {
    return detectDefaultBranch(directory)
  },
  serializeRepoOperation<T>(repoDirectory: string, fn: () => Promise<T>): Promise<T> {
    return serializeRepo(repoDirectory, fn)
  },
  async inspectChangeState(repo: {
    directory: string
    worktreePath?: string | null
    branch?: string | null
    baseBranch?: string | null
    defaultBranch?: string | null
    mergeCommit?: string | null
  }): Promise<RepoChangeState> {
    const hasWorktree = Boolean(repo.worktreePath && await pathExists(repo.worktreePath))
    const cwd = hasWorktree ? repo.worktreePath! : repo.directory
    if (!(await pathExists(cwd))) {
      return {
        hasChanges: Boolean(repo.mergeCommit),
        changedFilesCount: 0,
        commitCount: repo.mergeCommit ? 1 : 0,
        uncommittedChanges: false,
        headSha: repo.mergeCommit ?? null,
      }
    }
    const headSha = await git(cwd, ['rev-parse', 'HEAD']).catch(() => null)
    const statusOut = await git(cwd, ['status', '--porcelain=v1', '-uall']).catch(() => '')
    const dirtyLines = statusOut ? statusOut.split('\n').map(line => line.trim()).filter(Boolean) : []
    const uncommittedChanges = dirtyLines.length > 0

    let commitCount = 0
    let committedFiles: string[] = []
    const baseBranch = repo.baseBranch?.trim() || repo.defaultBranch?.trim() || await detectDefaultBranch(cwd).catch(() => null)
    if (baseBranch) {
      const baseRef = await resolveBaseRef(cwd, baseBranch, { preferRemote: true }).catch(() => null)
      const compareTarget = hasWorktree ? 'HEAD' : (repo.branch?.trim() || 'HEAD')
      if (baseRef) {
        const aheadRaw = await git(cwd, ['rev-list', '--count', `${baseRef}..${compareTarget}`]).catch(() => null)
        if (aheadRaw !== null)
          commitCount = Number.parseInt(aheadRaw, 10) || 0
        const diffNames = await git(cwd, ['diff', '--name-only', `${baseRef}...${compareTarget}`]).catch(() => '')
        committedFiles = diffNames ? diffNames.split('\n').map(item => item.trim()).filter(Boolean) : []
      }
    }

    if (repo.mergeCommit) {
      const mergedNames = await git(repo.directory, ['diff-tree', '--no-commit-id', '--name-only', '-r', repo.mergeCommit]).catch(() => '')
      const mergeFiles = mergedNames ? mergedNames.split('\n').map(item => item.trim()).filter(Boolean) : []
      const uniqueFiles = new Set([...committedFiles, ...mergeFiles, ...dirtyLines])
      return {
        hasChanges: true,
        changedFilesCount: uniqueFiles.size,
        commitCount: Math.max(1, commitCount),
        uncommittedChanges,
        headSha: headSha || repo.mergeCommit,
      }
    }

    const dirtyPaths = dirtyLines.map(line => line.slice(3).trim()).filter(Boolean)
    const uniqueFiles = new Set([...committedFiles, ...dirtyPaths])
    const hasChanges = uncommittedChanges || commitCount > 0 || uniqueFiles.size > 0
    return {
      hasChanges,
      changedFilesCount: uniqueFiles.size,
      commitCount,
      uncommittedChanges,
      headSha,
    }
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
        await git(temporary, ['clone', '--', cloneSource, temporary], signal, 120_000, cloneSource)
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
        await removeTree(temporary).catch(() => undefined)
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
      const identity = await resolveCommitIdentityForRepo(root, null)
      await git(root, [
        '-c',
        `user.name=${identity.name}`,
        '-c',
        `user.email=${identity.email}`,
        'commit',
        '--allow-empty',
        '-m',
        'Initial commit',
      ], signal)
    }
    return { directory: root, defaultBranch: branch }
  },
  async assertPreparable(
    ticketId: string,
    repos: readonly PrepareRepoWorktreeInput[],
    options?: { branch?: string, title?: string },
  ): Promise<void> {
    for (const repo of repos) {
      const root = await realpath(repo.directory)
      await requireGitWorktreeRoot(root)
      const baseBranch = repo.baseBranch?.trim() || repo.defaultBranch?.trim() || await detectDefaultBranch(root)
      const desiredBranch = options?.branch?.trim() || repo.branch?.trim() || worktreeBranch(options?.title ?? '', ticketId)
      if (!isSafeWorktreeName(desiredBranch))
        throw new Error('invalid_worktree_name')
      const baseRef = await resolveBaseRef(root, baseBranch)
      await git(root, ['rev-parse', '--verify', `${baseRef}^{commit}`])
      const recorded = repo.worktreePath && isManagedWorktreePath(root, repo.worktreePath) ? resolve(repo.worktreePath) : undefined
      if (recorded)
        continue
      const pool = join(root, ...OFFICIAL_POOL)
      const ancestor = await existingAncestor(pool)
      if (ancestor) {
        const realRoot = await realpath(root)
        const realAncestor = await realpath(ancestor)
        if (!samePath(realRoot, realAncestor) && !isInside(realRoot, realAncestor))
          throw new Error('worktree_pool_conflict')
      }
    }
  },
  async prepareTicketWorkspace(
    ticketId: string,
    repos: readonly PrepareRepoWorktreeInput[],
    options?: { branch?: string, title?: string, agent?: Agent, enterReused?: boolean },
  ): Promise<{ workspaceDir: string, entries: PreparedRepoWorktree[] }> {
    if (!repos.length)
      throw new Error('no_repositories')
    const entries: PreparedRepoWorktree[] = []
    const createdForRollback: { directory: string, worktreePath: string, branch: string }[] = []
    try {
      for (const repo of repos) {
        controller.signal.throwIfAborted()
        const prepared = await prepareSingleRepoWorktree(ticketId, repo, options?.branch, options?.title ?? '', options?.agent, options?.enterReused === true)
        entries.push(prepared)
        if (!prepared.reused)
          createdForRollback.push({ directory: repo.directory, worktreePath: prepared.worktreePath, branch: prepared.branch })
      }
    }
    catch (error) {
      for (const item of createdForRollback.reverse()) {
        await worktree.removeRepoWorktree(item.directory, item.worktreePath, {
          deleteBranch: item.branch,
          force: true,
          skipEndHook: true,
        }).catch(() => undefined)
      }
      throw error
    }

    const ticket = await db.ticket.findById(ticketId).catch(() => undefined)
    const project = ticket ? await db.project.findById(ticket.projectId).catch(() => undefined) : undefined
    for (const entry of entries) {
      const repoRow = await db.repository.findById(entry.repositoryId).catch(() => undefined)
      const [headSha, monorepo] = await Promise.all([
        git(entry.worktreePath, ['rev-parse', 'HEAD']).catch(() => null),
        detectMonorepo(entry.worktreePath).catch(() => null),
      ])
      await worktreeHooks.runStart({
        ticketId,
        ticketTitle: ticket?.title ?? options?.title ?? null,
        ticketStatus: ticket?.status ?? null,
        projectId: ticket?.projectId ?? null,
        projectName: project?.name ?? null,
        repositoryId: entry.repositoryId,
        repositoryName: repoRow?.name ?? null,
        repositorySlug: repoRow?.slug ?? null,
        repoDir: repoRow?.directory ?? repos.find(item => item.repositoryId === entry.repositoryId)?.directory ?? entry.worktreePath,
        remoteUrl: repoRow?.remoteUrl ?? null,
        sourceKind: repoRow?.sourceKind ?? null,
        worktreePath: entry.worktreePath,
        branch: entry.branch,
        baseBranch: entry.baseBranch,
        headSha,
        reused: Boolean(entry.reused),
        isMonorepo: Boolean(monorepo),
        monorepoTool: monorepo ? monorepo.tools.join('+') : null,
        monorepoPackages: monorepo ? monorepo.packages.map(pkg => pkg.path) : [],
      }).catch(() => undefined)
    }

    const legacyRoot = await realpath(ticketWorkspaceDir(ticketId)).catch(() => undefined)
    const allLegacy = Boolean(legacyRoot) && entries.every(entry => isInside(legacyRoot!, entry.worktreePath))
    const workspaceDir = allLegacy ? legacyRoot! : entries[0]!.worktreePath
    if (options?.agent) {
      const ctx = getServerContext<Context>(server)
      const wd = ctx.workingDirectory
      if (wd && !samePath(wd.get(options.agent.session), workspaceDir))
        await wd.set(options.agent, workspaceDir, controller.signal)
    }
    return { workspaceDir, entries }
  },
  async removeRepoWorktree(
    repoDir: string,
    worktreePath: string,
    options?: {
      deleteBranch?: string | null
      force?: boolean
      skipEndHook?: boolean
      hookContext?: WorktreeRemoveHookContext
    },
  ): Promise<{ path: string | null, missing: boolean, hookBlocked?: boolean }> {
    const root = await worktreeRoot(repoDir)
    const actual = resolve(worktreePath)
    if (!(await pathExists(actual))) {
      if (root && options?.deleteBranch?.trim()) {
        await serializeRepo(root, async () => {
          await git(root, ['worktree', 'prune']).catch(() => undefined)
          const branch = options.deleteBranch!.trim()
          const current = await git(root, ['branch', '--show-current']).catch(() => '')
          if (current !== branch && await refExists(root, branch))
            await git(root, ['branch', '-D', branch]).catch(() => undefined)
        })
      }
      return { path: null, missing: true }
    }
    const entryStat = await lstat(actual).catch(() => undefined)
    if (!entryStat || entryStat.isSymbolicLink() || !entryStat.isDirectory())
      return { path: null, missing: false }
    const realActual = await realpath(actual).catch(() => undefined)
    if (!realActual || !(await isManagedExistingWorktree(root, realActual)))
      return { path: null, missing: false }
    return serializeRepo(root || realActual, async () => {
      const registration = root && !samePath(root, realActual) ? await worktreeEntry(root, realActual).catch(() => undefined) : undefined
      if (registration && registration.some(field => field === 'locked' || field.startsWith('locked '))) {
        console.warn(`[supermesh:worktree] skip removing locked worktree: ${realActual}`)
        return { path: null, missing: false }
      }

      if (!options?.skipEndHook) {
        const hookContext = options?.hookContext
        const ticket = hookContext?.ticketId ? await db.ticket.findById(hookContext.ticketId).catch(() => undefined) : undefined
        const projectId = hookContext?.projectId ?? ticket?.projectId ?? null
        const project = projectId ? await db.project.findById(projectId).catch(() => undefined) : undefined
        const repoRow = hookContext?.repositoryId ? await db.repository.findById(hookContext.repositoryId).catch(() => undefined) : undefined
        const branch = hookContext?.branch ?? options?.deleteBranch ?? await git(realActual, ['branch', '--show-current']).catch(() => null)
        const baseBranch = hookContext?.baseBranch ?? repoRow?.defaultBranch ?? null
        const [changes, monorepo] = await Promise.all([
          worktree.inspectChangeState({
            directory: root || repoDir,
            worktreePath: realActual,
            branch,
            baseBranch,
            defaultBranch: repoRow?.defaultBranch ?? null,
            mergeCommit: hookContext?.mergeCommit ?? null,
          }),
          detectMonorepo(realActual).catch(() => null),
        ])
        const endResult = await worktreeHooks.runEnd({
          ticketId: hookContext?.ticketId ?? null,
          ticketTitle: ticket?.title ?? null,
          ticketStatus: ticket?.status ?? null,
          projectId,
          projectName: project?.name ?? null,
          repositoryId: hookContext?.repositoryId ?? repoRow?.id ?? null,
          repositoryName: repoRow?.name ?? null,
          repositorySlug: repoRow?.slug ?? null,
          repoDir: root || repoDir,
          remoteUrl: repoRow?.remoteUrl ?? null,
          sourceKind: repoRow?.sourceKind ?? null,
          worktreePath: realActual,
          branch,
          baseBranch,
          headSha: changes.headSha,
          hasChanges: changes.hasChanges,
          changedFilesCount: changes.changedFilesCount,
          commitCount: changes.commitCount,
          uncommittedChanges: changes.uncommittedChanges,
          closeReason: hookContext?.closeReason ?? 'gc',
          mergeMethod: hookContext?.mergeMethod ?? null,
          mergeCommit: hookContext?.mergeCommit ?? null,
          prUrl: hookContext?.prUrl ?? null,
          isMonorepo: Boolean(monorepo),
          monorepoTool: monorepo ? monorepo.tools.join('+') : null,
          monorepoPackages: monorepo ? monorepo.packages.map(pkg => pkg.path) : [],
        })
        if (endResult.shouldKeepWorktree)
          return { path: null, missing: false, hookBlocked: true }
      }

      if (root) {
        let removed = false
        let removeError: unknown
        if (registration) {
          const removeArgs = options?.force
            ? ['worktree', 'remove', '--force', '--', realActual]
            : ['worktree', 'remove', '--', realActual]
          removed = await git(root, removeArgs).then(() => true, (err: unknown) => {
            removeError = err
            return false
          })
        }
        if (!removed && options?.force && !registration) {
          removed = await removeTree(realActual).then(() => true, (err: unknown) => {
            removeError = err
            return false
          })
        }
        if (!removed)
          removed = await removeEmptyDirectoryTree(realActual)
        if (!removed) {
          console.warn(
            `[supermesh:worktree] failed to remove worktree ${realActual}: ${removeError instanceof Error ? removeError.message : 'non_empty_or_dirty'}`,
          )
          return { path: null, missing: false }
        }
        await git(root, ['worktree', 'prune']).catch(() => undefined)
        if (options?.deleteBranch?.trim()) {
          const branch = options.deleteBranch.trim()
          const current = await git(root, ['branch', '--show-current']).catch(() => '')
          if (current !== branch && await refExists(root, branch))
            await git(root, ['branch', '-D', branch]).catch(() => undefined)
        }
        return { path: realActual, missing: !registration }
      }
      const removed = options?.force
        ? await removeTree(realActual).then(() => true, () => false)
        : await removeEmptyDirectoryTree(realActual)
      return { path: removed ? realActual : null, missing: false }
    })
  },
  async cleanupTicketWorkspace(
    ticketId: string,
    repos: readonly {
      repositoryId?: string
      directory: string
      worktreePath?: string | null
      branch?: string | null
      baseBranch?: string | null
      slug?: string | null
      repositorySlug?: string | null
      mergeMethod?: string | null
      prUrl?: string | null
    }[] = [],
    options?: { closeReason?: WorktreeCloseReason, forceDirty?: boolean },
  ): Promise<void> {
    const ctx = serverContext()
    const ticket = await db.ticket.findById(ticketId).catch(() => undefined)
    const closeReason: WorktreeCloseReason = options?.closeReason ?? (ticket?.status === 'cancelled' ? 'cancelled' : 'gc')
    const forceDirty = options?.forceDirty ?? (closeReason === 'dismissed')
    const candidates: {
      directory: string
      path: string
      repositoryId?: string
      branch?: string | null
      baseBranch?: string | null
      mergeMethod?: string | null
      prUrl?: string | null
    }[] = []
    const seen = new Set<string>()
    const addCandidate = (
      repo: {
        repositoryId?: string
        directory: string
        branch?: string | null
        baseBranch?: string | null
        mergeMethod?: string | null
        prUrl?: string | null
      },
      path: string | null | undefined,
    ) => {
      if (!path)
        return
      const resolved = resolve(path)
      const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved
      if (seen.has(key))
        return
      seen.add(key)
      candidates.push({
        directory: repo.directory,
        path: resolved,
        repositoryId: repo.repositoryId,
        branch: repo.branch,
        baseBranch: repo.baseBranch,
        mergeMethod: repo.mergeMethod,
        prUrl: repo.prUrl,
      })
    }
    for (const repo of repos) {
      addCandidate(repo, repo.worktreePath)
      const slug = repo.repositorySlug ?? repo.slug
      if (slug) {
        try {
          addCandidate(repo, ticketRepoWorktreeDir(ticketId, slug))
        }
        catch {}
      }
    }
    let retained = false
    if (ctx) {
      const archived = new Set(ctx.workspaceRegistry.archivedSessionIds)
      const workers = await db.worker.listByTicket(ticketId).catch(() => [])
      retained = workers.some(worker => worker.status === 'running' || worker.status === 'queued' || (Boolean(worker.startedAt) && !archived.has(worker.id as SessionId)))
      if (!retained) {
        for (const candidate of candidates) {
          if (!(await pathExists(candidate.path)))
            continue
          if (await isWorktreeReferenced(ctx, candidate.path))
            continue
          await worktree.removeRepoWorktree(candidate.directory, candidate.path, {
            force: forceDirty,
            hookContext: {
              ticketId,
              projectId: ticket?.projectId ?? null,
              repositoryId: candidate.repositoryId ?? null,
              branch: candidate.branch ?? null,
              baseBranch: candidate.baseBranch ?? null,
              closeReason,
              mergeMethod: candidate.mergeMethod ?? null,
              prUrl: candidate.prUrl ?? null,
            },
          }).catch((error: unknown) => {
            console.warn(`[supermesh:worktree] cleanup failed ticket=${ticketId} path=${candidate.path}: ${error instanceof Error ? error.message : String(error)}`)
          })
        }
      }
    }
    else {
      for (const candidate of candidates) {
        if (!(await pathExists(candidate.path)))
          continue
        await worktree.removeRepoWorktree(candidate.directory, candidate.path, {
          force: forceDirty,
          hookContext: {
            ticketId,
            projectId: ticket?.projectId ?? null,
            repositoryId: candidate.repositoryId ?? null,
            branch: candidate.branch ?? null,
            baseBranch: candidate.baseBranch ?? null,
            closeReason,
            mergeMethod: candidate.mergeMethod ?? null,
            prUrl: candidate.prUrl ?? null,
          },
        }).catch((error: unknown) => {
          console.warn(`[supermesh:worktree] cleanup failed ticket=${ticketId} path=${candidate.path}: ${error instanceof Error ? error.message : String(error)}`)
        })
      }
    }
    const legacyRoot = ticketWorkspaceDir(ticketId)
    const realLegacy = await realpath(legacyRoot).catch(() => undefined)
    const realLegacyHome = await realpath(DSH_TICKET_WORKSPACES_HOME).catch(() => undefined)
    if (!retained && realLegacy && realLegacyHome && isInside(realLegacyHome, realLegacy))
      await removeEmptyDirectoryTree(realLegacy)
  },
  async waitForCleanup(id: string): Promise<void> {
    const { worktrees } = getServerContext<Context>(server)
    if (!worktrees?.cleanupOf)
      return
    const cleanup = await worktrees.cleanupOf(id as SessionId, null).catch(() => null)
    if (cleanup?.status === 'scheduled')
      await worktrees.cleanupOf(id as SessionId, cleanup.revision).catch(() => undefined)
  },
  async legacyTicketDirectories(): Promise<string[]> {
    const entries = await readdir(DSH_TICKET_WORKSPACES_HOME, { withFileTypes: true }).catch(() => [])
    return entries.filter(entry => entry.isDirectory() && !entry.isSymbolicLink()).map(entry => entry.name)
  },
  verify: singlet(
    (_directory, target) => `worktree:verify:${resolve(target)}`,
    async (directory: string, target: string, branch: string): Promise<void> => {
      const root = await realpath(directory)
      const actual = await realpath(target)
      if (samePath(root, actual))
        throw new Error('worktree_path_conflict')
      if (!(await isManagedExistingWorktree(root, actual)))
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
  title = '',
  agent?: Agent,
  enterReused = false,
): Promise<PreparedRepoWorktree> {
  const root = await realpath(repo.directory)
  await requireGitWorktreeRoot(root)
  const baseBranch = repo.baseBranch?.trim() || repo.defaultBranch?.trim() || await detectDefaultBranch(root)
  const desiredBranch = preferredBranch?.trim() || repo.branch?.trim() || worktreeBranch(title, ticketId)
  if (!isSafeWorktreeName(desiredBranch))
    throw new Error('invalid_worktree_name')

  return serializeRepo(root, async () => {
    controller.signal.throwIfAborted()
    const recorded = repo.worktreePath && isManagedWorktreePath(root, repo.worktreePath) ? resolve(repo.worktreePath) : undefined
    if (recorded) {
      const reused = await reuseExistingWorktree(repo, root, recorded, desiredBranch, baseBranch, agent, enterReused)
      if (reused)
        return reused
    }
    await fetchBaseBranch(root, baseBranch, controller.signal)
    const baseRef = await resolveBaseRef(root, baseBranch, { preferRemote: true })
    const ctx = serverContext()
    const official = ctx?.worktrees as Partial<Context['worktrees']> | undefined
    if (agent && official && typeof official.create === 'function' && typeof official.restore === 'function' && typeof official.enter === 'function')
      return createOfficialWorktree(agent, root, repo, desiredBranch, baseBranch, baseRef)
    return createManualWorktree(root, repo, desiredBranch, baseBranch, baseRef)
  })
}

async function reuseExistingWorktree(
  repo: PrepareRepoWorktreeInput,
  root: string,
  targetPath: string,
  desiredBranch: string,
  baseBranch: string,
  agent?: Agent,
  enterReused = false,
): Promise<PreparedRepoWorktree | null> {
  const actual = await realpath(resolve(targetPath)).catch(() => undefined)
  if (!actual || !(await isManagedExistingWorktree(root, actual)))
    return null
  const entry = await worktreeEntry(root, actual).catch(() => undefined)
  if (!entry)
    return null
  if (entry.some(field => field === 'detached' || field.startsWith('prunable')))
    return null
  let branch = await git(actual, ['branch', '--show-current']).catch(() => '')
  if (!branch)
    return null
  if (branch !== desiredBranch && desiredBranch) {
    if (await refExists(root, desiredBranch)) {
      if (!(await isBranchCheckedOutElsewhere(root, desiredBranch, actual))) {
        controller.signal.throwIfAborted()
        await git(actual, ['switch', desiredBranch], controller.signal).catch(() => undefined)
        const switched = await git(actual, ['branch', '--show-current']).catch(() => '')
        if (switched === desiredBranch)
          branch = desiredBranch
      }
    }
    else {
      controller.signal.throwIfAborted()
      await git(actual, ['switch', '-c', desiredBranch], controller.signal).catch(() => undefined)
      const switched = await git(actual, ['branch', '--show-current']).catch(() => '')
      if (switched === desiredBranch)
        branch = desiredBranch
    }
  }
  if (enterReused)
    await enterExistingWorktree(agent, root, actual)
  return { repositoryId: repo.repositoryId, worktreePath: actual, branch, baseBranch, reused: true }
}

async function enterExistingWorktree(agent: Agent | undefined, root: string, target: string): Promise<void> {
  if (!agent)
    return
  const ctx = getServerContext<Context>(server)
  const wd = ctx.workingDirectory
  if (!wd)
    return
  const current = wd.get(agent.session)
  if (samePath(current, target))
    return
  const pool = await realpath(join(root, ...OFFICIAL_POOL)).catch(() => undefined)
  if (pool && isInside(pool, target) && ctx.worktrees.enter) {
    if (!samePath(current, root))
      await wd.set(agent, root, controller.signal)
    const name = relative(pool, target).split('\\').join('/')
    try {
      await ctx.worktrees.enter(agent, { name }, controller.signal)
      return
    }
    catch (error) {
      if (controller.signal.aborted)
        throw error
    }
  }
  if (!samePath(wd.get(agent.session), target))
    await wd.set(agent, target, controller.signal)
}

async function createOfficialWorktree(
  agent: Agent,
  root: string,
  repo: PrepareRepoWorktreeInput,
  desiredBranch: string,
  baseBranch: string,
  baseRef: string,
): Promise<PreparedRepoWorktree> {
  const ctx = getServerContext<Context>(server)
  const wd = ctx.workingDirectory
  if (wd && !samePath(wd.get(agent.session), root))
    await wd.set(agent, root, controller.signal)
  let lastError: unknown
  for (let suffix = 1; suffix <= 5; suffix++) {
    controller.signal.throwIfAborted()
    const branchName = suffix === 1 ? desiredBranch : `${desiredBranch}-${suffix}`
    if (!isSafeWorktreeName(branchName))
      break
    const poolPath = officialWorktreePath(root, branchName)
    if (await pathExists(poolPath)) {
      lastError = new Error(`worktree_path_conflict:${poolPath}`)
      continue
    }
    const branchExists = await refExists(root, branchName)
    if (branchExists && await isBranchCheckedOutElsewhere(root, branchName, poolPath)) {
      lastError = new Error(`branch_checked_out_elsewhere:${branchName}`)
      continue
    }
    try {
      if (branchExists) {
        const tip = await git(root, ['rev-parse', '--verify', `${branchName}^{commit}`], controller.signal)
        await ctx.worktrees.restore(agent, {
          path: poolPath,
          branch: branchName,
          baseCommit: tip,
          repositoryRoot: root,
        }, controller.signal)
        return {
          repositoryId: repo.repositoryId,
          worktreePath: await realpath(poolPath),
          branch: branchName,
          baseBranch,
        }
      }
      const created = await ctx.worktrees.create(agent, { name: branchName, from: baseRef }, controller.signal)
      return {
        repositoryId: repo.repositoryId,
        worktreePath: created.path,
        branch: created.branch,
        baseBranch,
      }
    }
    catch (error) {
      lastError = error
      if (controller.signal.aborted)
        throw error
      if (isAlreadyExistsError(error))
        continue
      throw worktreeCreateFailure(branchName, baseRef, root, poolPath, ['worktrees.create', branchName], error, 1)
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`worktree_create_failed:${desiredBranch}`)
}

async function createManualWorktree(
  root: string,
  repo: PrepareRepoWorktreeInput,
  desiredBranch: string,
  baseBranch: string,
  baseRef: string,
): Promise<PreparedRepoWorktree> {
  const gitCommonDir = resolve(root, await git(root, ['rev-parse', '--git-common-dir']).catch(() => '.git'))
  await ensureManualPool(root)
  let lastError: unknown
  for (let suffix = 1; suffix <= 5; suffix++) {
    const branchName = suffix === 1 ? desiredBranch : `${desiredBranch}-${suffix}`
    if (!isSafeWorktreeName(branchName))
      break
    const targetPath = officialWorktreePath(root, branchName)
    if (await pathExists(targetPath)) {
      if (!(await removeEmptyDirectoryTree(targetPath))) {
        lastError = new Error(`worktree_path_conflict:${targetPath}`)
        continue
      }
    }
    const branchExists = await refExists(root, branchName)
    if (branchExists && await isBranchCheckedOutElsewhere(root, branchName, targetPath)) {
      lastError = new Error(`branch_checked_out_elsewhere:${branchName}`)
      continue
    }
    await git(root, ['worktree', 'prune']).catch(() => undefined)
    const args = branchExists
      ? ['worktree', 'add', targetPath, branchName]
      : ['worktree', 'add', '--no-track', '-b', branchName, targetPath, baseRef]
    for (let attempt = 1; attempt <= TRANSIENT_MAX_ATTEMPTS; attempt++) {
      controller.signal.throwIfAborted()
      try {
        await git(root, args, controller.signal)
        return {
          repositoryId: repo.repositoryId,
          worktreePath: await realpath(targetPath),
          branch: branchName,
          baseBranch,
        }
      }
      catch (error) {
        lastError = error
        if (controller.signal.aborted)
          throw error
        if (isTransientError(error)) {
          const lockPath = `${join(gitCommonDir, 'refs', 'heads', ...branchName.split('/'))}.lock`
          await rm(lockPath, { force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined)
          await removeEmptyDirectoryTree(targetPath)
          await git(root, ['worktree', 'prune']).catch(() => undefined)
          if (attempt < TRANSIENT_MAX_ATTEMPTS) {
            await delay(TRANSIENT_BACKOFF_MS[attempt - 1] ?? 400, controller.signal)
            continue
          }
          throw worktreeCreateFailure(branchName, baseRef, root, targetPath, ['git', ...args], error, attempt)
        }
        if (isAlreadyExistsError(error))
          break
        await removeEmptyDirectoryTree(targetPath)
        await git(root, ['worktree', 'prune']).catch(() => undefined)
        throw worktreeCreateFailure(branchName, baseRef, root, targetPath, ['git', ...args], error, attempt)
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`worktree_create_failed:${desiredBranch}`)
}

async function ensureManualPool(root: string): Promise<void> {
  const pool = join(root, ...OFFICIAL_POOL)
  const existing = await lstat(pool).catch(() => undefined)
  if (existing) {
    if (existing.isSymbolicLink() || !existing.isDirectory())
      throw new Error('worktree_pool_conflict')
    const realRoot = await realpath(root)
    const realPool = await realpath(pool)
    if (!isInside(realRoot, realPool))
      throw new Error('worktree_pool_conflict')
    return
  }
  await mkdir(pool, { recursive: true })
  const realRoot = await realpath(root)
  const realPool = await realpath(pool)
  if (!isInside(realRoot, realPool))
    throw new Error('worktree_pool_conflict')
  await writeFile(join(pool, '.gitignore'), '*\n', { flag: 'wx' }).catch(() => undefined)
}

function worktreePoolDir(root: string): string {
  return join(root, ...OFFICIAL_POOL)
}

function officialWorktreePath(root: string, name: string): string {
  if (!isSafeWorktreeName(name))
    throw new Error('invalid_worktree_name')
  return join(worktreePoolDir(root), ...name.split('/'))
}

function isSafeWorktreeName(name: string): boolean {
  if (!name || name.startsWith('-') || name.includes('\\') || name.includes(':'))
    return false
  return name.split('/').every(part => part.length > 0 && part !== '.' && part !== '..')
}

function isManagedWorktreePath(repoRoot: string, candidate: string): boolean {
  if (isInside(DSH_TICKET_WORKSPACES_HOME, candidate))
    return true
  if (repoRoot && isInside(worktreePoolDir(repoRoot), candidate))
    return true
  return false
}

async function isManagedExistingWorktree(repoRoot: string, candidate: string): Promise<boolean> {
  if (!repoRoot || samePath(repoRoot, candidate))
    return false
  const realRoot = await realpath(repoRoot).catch(() => undefined)
  if (realRoot && isInside(worktreePoolDir(realRoot), candidate))
    return true
  const realLegacyHome = await realpath(DSH_TICKET_WORKSPACES_HOME).catch(() => undefined)
  return Boolean(realLegacyHome && isInside(realLegacyHome, candidate))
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
  return new Error(`worktree.create(${branch}, from ${baseRef}) failed${suffix}: ${parts.join(' | ')}`, { cause: error })
}

async function isWorktreeReferenced(ctx: Context, candidate: string): Promise<boolean> {
  const realTarget = await realpath(candidate).catch(() => undefined)
  if (!realTarget)
    return false
  const archived = new Set(ctx.workspaceRegistry.archivedSessionIds)
  const contains = (cwd: string | null | undefined): boolean => {
    if (!cwd)
      return false
    const resolved = resolve(cwd)
    return samePath(resolved, realTarget) || isInside(realTarget, resolved)
  }
  for (const agent of ctx.agents.list()) {
    if (archived.has(agent.session.id))
      continue
    if (contains(ctx.workingDirectory?.get?.(agent.session) ?? agent.session.header.cwd))
      return true
  }
  if (ctx.sessionQuery?.listSessions) {
    let records: SessionRecord[] = []
    try {
      records = await ctx.sessionQuery.listSessions(controller.signal)
    }
    catch {
      records = []
    }
    for (const record of records) {
      const id = record.header.id
      if (archived.has(id) || record.header.origin === 'subagent' || record.header.parentSession)
        continue
      let observation
      try {
        observation = await ctx.sessionQuery.observeSession(id, { signal: controller.signal, projectionMode: 'all' })
      }
      catch {
        continue
      }
      try {
        const values = (observation.projections?.values ?? {}) as Record<string, unknown>
        if (contains(typeof values.workingDirectory === 'string' ? values.workingDirectory : undefined))
          return true
        const creationState = values.worktree as {
          created?: { worktree?: { path?: string } }[]
          entered?: { path?: string }[]
        } | undefined
        if (creationState?.created?.some(item => item.worktree?.path && samePath(resolve(item.worktree.path), realTarget)))
          return true
        if (creationState?.entered?.some(item => item.path && samePath(resolve(item.path), realTarget)))
          return true
      }
      finally {
        try {
          (observation as unknown as { [Symbol.dispose]?: () => void })[Symbol.dispose]?.()
        }
        catch {}
      }
    }
  }
  return false
}

function serverContext(): Context | undefined {
  try {
    return getServerContext<Context>(server)
  }
  catch {
    return undefined
  }
}

async function removeEmptyDirectoryTree(target: string): Promise<boolean> {
  const entry = await lstat(target).catch(() => undefined)
  if (!entry)
    return true
  if (entry.isSymbolicLink())
    return false
  if (!entry.isDirectory())
    return false
  let entries: string[]
  try {
    entries = await readdir(target)
  }
  catch {
    return false
  }
  for (const child of entries) {
    if (!(await removeEmptyDirectoryTree(join(target, child))))
      return false
  }
  try {
    await rmdir(target)
    return true
  }
  catch {
    return false
  }
}

async function existingAncestor(candidate: string): Promise<string | undefined> {
  let current = resolve(candidate)
  while (true) {
    if (await pathExists(current))
      return current
    const parent = dirname(current)
    if (parent === current)
      return undefined
    current = parent
  }
}

async function resolveCommitIdentityForRepo(cwd: string, remoteUrl: string | null): Promise<{ name: string, email: string }> {
  const fromChannel = await gitService.resolveCommitIdentity(remoteUrl).catch(() => null)
  if (fromChannel)
    return fromChannel
  const [localName, localEmail] = await Promise.all([
    git(cwd, ['config', '--get', 'user.name']).catch(() => ''),
    git(cwd, ['config', '--get', 'user.email']).catch(() => ''),
  ])
  if (localName.trim() && localEmail.trim())
    return { name: localName.trim(), email: localEmail.trim() }
  return { name: 'SuperMesh', email: 'supermesh@local' }
}

async function fetchBaseBranch(root: string, baseBranch: string, signal?: AbortSignal): Promise<void> {
  const originUrl = await git(root, ['config', '--get', 'remote.origin.url'], signal).catch(() => '')
  if (!originUrl.trim())
    return
  await git(root, ['fetch', '--no-tags', 'origin', `+refs/heads/${baseBranch}:refs/remotes/origin/${baseBranch}`], signal, 20_000, originUrl.trim()).catch(() => undefined)
}

async function resolveBaseRef(root: string, baseBranch: string, options?: { preferRemote?: boolean }): Promise<string> {
  const hasLocal = await refExists(root, baseBranch)
  const remoteRef = `refs/remotes/origin/${baseBranch}`
  const hasRemote = await git(root, ['show-ref', '--verify', '--quiet', remoteRef]).then(() => true, () => false)
  if (options?.preferRemote !== false && hasRemote) {
    if (!hasLocal)
      return `origin/${baseBranch}`
    // Prefer origin/<base> when local <base> is equal to or behind origin, avoiding stale worktrees.
    const localBehindOrEqual = await git(root, ['merge-base', '--is-ancestor', `refs/heads/${baseBranch}`, remoteRef]).then(() => true, () => false)
    if (localBehindOrEqual)
      return `origin/${baseBranch}`
  }
  if (hasLocal)
    return baseBranch
  if (hasRemote)
    return `origin/${baseBranch}`
  const hasHead = await git(root, ['rev-parse', '--verify', 'HEAD']).then(() => true, () => false)
  if (!hasHead)
    throw new Error('repository_has_no_commits')
  return 'HEAD'
}

async function peekGitFacts(directory: string): Promise<RepoPeekResult | null> {
  const root = await realpath(directory)
  let gitEntry
  try {
    gitEntry = await lstat(join(root, '.git'))
  }
  catch (error) {
    if (error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR'))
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
}

async function requireGitWorktreeRoot(root: string): Promise<void> {
  if (await peekGitFacts(root).then(Boolean, () => false))
    return
  throw new Error(`git_required: 目录 ${root} 不是 Git 仓库，不能创建 Git worktree；普通目录项目请改用原目录直接执行（worktree: false），或在目录中自行执行 git init 后再使用独立工作树。`)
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
  const held = activeRepoLocks.getStore()
  if (held?.has(normalizedKey))
    return fn()
  const previous = repoQueues.get(normalizedKey) ?? Promise.resolve()
  const run = previous.then(
    () => {
      const nextHeld = new Set(held)
      nextHeld.add(normalizedKey)
      return activeRepoLocks.run(nextHeld, fn)
    },
    () => {
      const nextHeld = new Set(held)
      nextHeld.add(normalizedKey)
      return activeRepoLocks.run(nextHeld, fn)
    },
  )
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

async function git(cwd: string, args: string[], signal?: AbortSignal, timeout = 15000, remoteUrl?: string | null): Promise<string> {
  const operationSignal = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal
  operationSignal.throwIfAborted()
  const env = await shell.internalGitEnvironment(remoteUrl)
  return (await execute('git', args, {
    cwd,
    signal: operationSignal,
    timeout,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    env,
  })).stdout.trim()
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right)
}

async function removeTree(target: string): Promise<void> {
  await rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })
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
