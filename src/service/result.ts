import type { TicketRepositoryWithRepo } from '@/database/models/ticket-repository'
import type { TicketDeliveryMode } from '@/database/types'
import type {
  FileDiffEntry,
  MergeAllResult,
  MergeMethod,
  MergeOptions,
  MergeResult,
  RejectTicketInput,
  RepositoryDiffSummary,
  TicketMediaView,
  TicketRepositoryResultView,
  TicketResultView,
} from '@/service/result.types'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { channelProxyEnvironment } from '@/channel/_shared/proxy'
import { finalizeFeishuProgressCard, reopenFeishuProgressCard } from '@/channel/chat/progress-card'
import { refreshResultCard } from '@/channel/chat/result-card'
import { db } from '@/database'
import { deliverable } from '@/service/deliverable'
import { git as gitService } from '@/service/git'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { shell } from '@/service/shell'
import { timeline } from '@/service/timeline'
import { worker } from '@/service/worker'
import { worktree } from '@/service/worktree'
import { formatPullArtifactTitle, parseThreadTarget } from '@/utils/display'
import { formatMergeCommitMessage } from '@/utils/git-merge'
import { defineService } from '@/utils/service'
import { summarizeTicketPullRequests } from '@/utils/ticket-state'

const execute = promisify(execFile)
const mergeQueues = new Map<string, Promise<void>>()
const MAX_DIFF_FILES = 200
const MAX_FILE_PATCH_CHARS = 64 * 1024
const MAX_TOTAL_PATCH_CHARS = 512 * 1024

function serializeMerge<T>(repoDirectory: string, work: () => Promise<T>): Promise<T> {
  const key = process.platform === 'win32' ? resolve(repoDirectory).toLowerCase() : resolve(repoDirectory)
  const previous = mergeQueues.get(key) ?? Promise.resolve()
  const run = previous.then(work, work)
  const tail = run.then(() => undefined, () => undefined)
  mergeQueues.set(key, tail)
  tail.finally(() => {
    if (mergeQueues.get(key) === tail)
      mergeQueues.delete(key)
  })
  return run
}

async function git(cwd: string, args: string[], timeout = 30_000, remoteUrl?: string | null): Promise<string> {
  const env = await shell.internalGitEnvironment(remoteUrl)
  const { stdout } = await execute('git', args, {
    cwd,
    timeout,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
    env,
  })
  return stdout
}

async function gitTrim(cwd: string, args: string[], timeout = 30_000, remoteUrl?: string | null): Promise<string> {
  return (await git(cwd, args, timeout, remoteUrl)).trim()
}

async function resolveMergeCommitIdentity(cwd: string, remoteUrl: string | null): Promise<{ name: string, email: string }> {
  const fromChannel = await gitService.resolveCommitIdentity(remoteUrl).catch(() => null)
  if (fromChannel)
    return fromChannel
  const [localName, localEmail] = await Promise.all([
    gitTrim(cwd, ['config', '--get', 'user.name']).catch(() => ''),
    gitTrim(cwd, ['config', '--get', 'user.email']).catch(() => ''),
  ])
  if (localName && localEmail)
    return { name: localName, email: localEmail }
  return { name: 'SuperMesh', email: 'supermesh@local' }
}

async function syncLocalBaseFastForward(repoDirectory: string, baseBranch: string | null, remoteUrl: string | null): Promise<void> {
  await serializeMerge(repoDirectory, async () => {
    const targetBranch = baseBranch?.trim() || await worktree.detectDefaultBranch(repoDirectory).catch(() => '')
    if (!targetBranch)
      return
    const originUrl = remoteUrl?.trim() || await gitTrim(repoDirectory, ['config', '--get', 'remote.origin.url']).catch(() => '')
    if (!originUrl)
      return
    await git(repoDirectory, ['fetch', '--no-tags', 'origin', `+refs/heads/${targetBranch}:refs/remotes/origin/${targetBranch}`], 30_000, originUrl).catch(() => undefined)
    const dirty = await gitTrim(repoDirectory, ['status', '--porcelain', '--untracked-files=no']).catch(() => 'dirty')
    if (dirty)
      return
    const current = await gitTrim(repoDirectory, ['branch', '--show-current']).catch(() => '')
    if (current === targetBranch)
      await git(repoDirectory, ['merge', '--ff-only', `origin/${targetBranch}`], 30_000, originUrl).catch(() => undefined)
    else
      await git(repoDirectory, ['fetch', '--no-tags', 'origin', `${targetBranch}:${targetBranch}`], 30_000, originUrl).catch(() => undefined)
  })
}

async function exists(path: string | null | undefined): Promise<boolean> {
  if (!path)
    return false
  return access(path).then(() => true, () => false)
}

function normalizeOrigin(value: string | null | undefined): string | null {
  const trimmed = value?.trim().replace(/\/+$/, '')
  return trimmed || null
}

function emptyDiff(baseBranch: string | null, headBranch: string | null, error: string | null = null): RepositoryDiffSummary {
  return {
    baseBranch,
    headBranch,
    aheadCommits: 0,
    filesChanged: 0,
    additions: 0,
    deletions: 0,
    truncated: false,
    uncommittedChanges: false,
    files: [],
    error,
  }
}

function mapGitStatus(code: string): FileDiffEntry['status'] {
  const head = code.charAt(0).toUpperCase()
  if (head === 'A')
    return 'added'
  if (head === 'D')
    return 'deleted'
  if (head === 'R')
    return 'renamed'
  if (head === 'C')
    return 'copied'
  return 'modified'
}

function splitPatchByFile(rawPatch: string): Map<string, string> {
  const map = new Map<string, string>()
  if (!rawPatch)
    return map
  const chunks = rawPatch.split(/(?=^diff --git )/m)
  for (const chunk of chunks) {
    if (!chunk.startsWith('diff --git '))
      continue
    const firstLineEnd = chunk.indexOf('\n')
    const header = firstLineEnd >= 0 ? chunk.slice(0, firstLineEnd) : chunk
    const renameTo = /^rename to (.+)$/m.exec(chunk)?.[1]?.trim()
    const plusPath = /^\+\+\+ b\/(.+)$/m.exec(chunk)?.[1]?.trim()
    const minusPath = /^--- a\/(.+)$/m.exec(chunk)?.[1]?.trim()
    const headerMatch = /^diff --git a\/.+ b\/(.+)$/.exec(header.trim())
    const filePath = renameTo || (plusPath && plusPath !== '/dev/null' ? plusPath : undefined) || (minusPath && minusPath !== '/dev/null' ? minusPath : undefined) || headerMatch?.[1]?.trim()
    if (filePath)
      map.set(filePath, chunk)
  }
  return map
}

async function resolveBaseRef(cwd: string, baseBranch: string | null): Promise<string | null> {
  if (baseBranch) {
    const hasLocal = await gitTrim(cwd, ['rev-parse', '--verify', '--quiet', `refs/heads/${baseBranch}`]).then(() => true, () => false)
    const hasRemote = await gitTrim(cwd, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${baseBranch}`]).then(() => true, () => false)
    if (hasLocal && hasRemote) {
      const localBehindOrEqual = await git(cwd, ['merge-base', '--is-ancestor', `refs/heads/${baseBranch}`, `refs/remotes/origin/${baseBranch}`]).then(() => true, () => false)
      return localBehindOrEqual ? `origin/${baseBranch}` : baseBranch
    }
    if (hasRemote)
      return `origin/${baseBranch}`
    if (hasLocal)
      return baseBranch
    if (await gitTrim(cwd, ['rev-parse', '--verify', '--quiet', baseBranch]).then(() => true, () => false))
      return baseBranch
  }
  const detected = await worktree.detectDefaultBranch(cwd).catch(() => null)
  if (detected && await gitTrim(cwd, ['rev-parse', '--verify', '--quiet', detected]).then(() => true, () => false))
    return detected
  return null
}

async function inspectRepositoryDiff(repo: TicketRepositoryWithRepo): Promise<RepositoryDiffSummary> {
  const worktreeExists = await exists(repo.worktreePath)
  const repoDirExists = await exists(repo.directory)
  const cwd = worktreeExists ? repo.worktreePath! : repoDirExists ? repo.directory : null
  const headBranch = repo.branch
  if (!cwd)
    return emptyDiff(repo.baseBranch ?? repo.defaultBranch, headBranch, repo.status === 'merged' || repo.status === 'closed' ? null : 'repository_directory_missing')
  if (!(await worktree.isGitRepository(cwd)))
    return emptyDiff(repo.baseBranch ?? repo.defaultBranch, headBranch)

  const baseBranch = repo.baseBranch || repo.defaultBranch || await worktree.detectDefaultBranch(cwd).catch(() => null)
  const baseRef = await resolveBaseRef(cwd, baseBranch)
  if (!baseRef)
    return emptyDiff(baseBranch, headBranch, 'base_branch_not_found')

  const hasBranchRef = Boolean(headBranch) && await gitTrim(cwd, ['rev-parse', '--verify', '--quiet', `refs/heads/${headBranch}`]).then(() => true, () => false)
  if (!worktreeExists && !hasBranchRef)
    return emptyDiff(baseBranch, headBranch, repo.status === 'merged' || repo.status === 'closed' ? null : 'branch_not_found')

  try {
    const compareTarget = worktreeExists ? 'HEAD' : headBranch!
    const aheadRaw = await gitTrim(cwd, ['rev-list', '--count', `${baseRef}..${compareTarget}`]).catch(() => '0')
    const aheadCommits = Number.parseInt(aheadRaw, 10) || 0

    let uncommittedChanges = false
    let untrackedFiles: string[] = []
    if (worktreeExists) {
      const statusOut = await git(cwd, ['status', '--porcelain=v1', '-uall']).catch(() => '')
      const statusLines = statusOut.split('\n').filter(Boolean)
      uncommittedChanges = statusLines.length > 0
      untrackedFiles = statusLines
        .filter(line => line.startsWith('?? '))
        .map(line => line.slice(3).trim())
        .filter(Boolean)
    }

    const diffRange = uncommittedChanges && worktreeExists
      ? [baseRef]
      : [`${baseRef}...${compareTarget}`]

    const [numstatRaw, nameStatusRaw] = await Promise.all([
      git(cwd, ['diff', '--numstat', '--find-renames', ...diffRange]).catch(() => ''),
      git(cwd, ['diff', '--name-status', '--find-renames', ...diffRange]).catch(() => ''),
    ])

    const statusByPath = new Map<string, { status: FileDiffEntry['status'], previousPath?: string | null }>()
    for (const line of nameStatusRaw.split('\n').filter(Boolean)) {
      const parts = line.split('\t')
      const code = parts[0] ?? 'M'
      const status = mapGitStatus(code)
      if ((status === 'renamed' || status === 'copied') && parts.length >= 3)
        statusByPath.set(parts[2]!, { status, previousPath: parts[1] ?? null })
      else if (parts[1])
        statusByPath.set(parts[1], { status })
    }

    const parsedStats: Array<{ path: string, previousPath?: string | null, status: FileDiffEntry['status'], additions: number, deletions: number, binary: boolean }> = []
    for (const line of numstatRaw.split('\n').filter(Boolean)) {
      const parts = line.split('\t')
      if (parts.length < 3)
        continue
      const rawAdd = parts[0]!
      const rawDel = parts[1]!
      const binary = rawAdd === '-' && rawDel === '-'
      const additions = binary ? 0 : (Number.parseInt(rawAdd, 10) || 0)
      const deletions = binary ? 0 : (Number.parseInt(rawDel, 10) || 0)
      const rawPath = parts.length >= 4 ? parts[3]! : parts[2]!
      const normalizedPath = normalizeRenamePath(rawPath)
      const info = statusByPath.get(normalizedPath)
      parsedStats.push({
        path: normalizedPath,
        previousPath: info?.previousPath ?? null,
        status: info?.status ?? 'modified',
        additions,
        deletions,
        binary,
      })
    }

    for (const untracked of untrackedFiles) {
      if (!parsedStats.some(item => item.path === untracked)) {
        parsedStats.push({
          path: untracked,
          previousPath: null,
          status: 'untracked',
          additions: 0,
          deletions: 0,
          binary: false,
        })
      }
    }

    let totalAdditions = 0
    let totalDeletions = 0
    for (const item of parsedStats) {
      totalAdditions += item.additions
      totalDeletions += item.deletions
    }

    let truncated = parsedStats.length > MAX_DIFF_FILES
    const visibleStats = parsedStats.slice(0, MAX_DIFF_FILES)
    const rawPatch = visibleStats.length
      ? await git(cwd, ['diff', '--patch', '--unified=3', '--find-renames', ...diffRange], 30_000).catch(() => '')
      : ''
    const patches = splitPatchByFile(rawPatch)

    let usedBytes = 0
    const files: FileDiffEntry[] = visibleStats.map((item) => {
      let patch = patches.get(item.path) ?? ''
      let fileTruncated = false
      if (patch.length > MAX_FILE_PATCH_CHARS) {
        patch = `${patch.slice(0, MAX_FILE_PATCH_CHARS)}\n... [diff truncated]`
        fileTruncated = true
      }
      if (usedBytes + patch.length > MAX_TOTAL_PATCH_CHARS) {
        const remaining = Math.max(0, MAX_TOTAL_PATCH_CHARS - usedBytes)
        patch = remaining > 0 ? `${patch.slice(0, remaining)}\n... [total diff budget reached]` : ''
        fileTruncated = true
        truncated = true
      }
      usedBytes += patch.length
      return {
        path: item.path,
        previousPath: item.previousPath ?? null,
        status: item.status,
        additions: item.additions,
        deletions: item.deletions,
        binary: item.binary,
        truncated: fileTruncated,
        patch,
      }
    })

    return {
      baseBranch,
      headBranch,
      aheadCommits,
      filesChanged: parsedStats.length,
      additions: totalAdditions,
      deletions: totalDeletions,
      truncated,
      uncommittedChanges,
      files,
      error: null,
    }
  }
  catch (error) {
    return emptyDiff(baseBranch, headBranch, error instanceof Error ? error.message : String(error))
  }
}

function normalizeRenamePath(raw: string): string {
  const braceMatch = /^([^{]*)\{[^}]* => ([^}]*)\}(.*)$/.exec(raw)
  if (braceMatch)
    return `${braceMatch[1]}${braceMatch[2]}${braceMatch[3]}`.replace(/\/+/g, '/')
  const arrowIndex = raw.indexOf(' => ')
  if (arrowIndex >= 0)
    return raw.slice(arrowIndex + 4)
  return raw
}

function availableMergeMethodsOf(repo: TicketRepositoryWithRepo, deliveryMode: TicketDeliveryMode, diff: RepositoryDiffSummary, gitAvailable: boolean): MergeMethod[] {
  if (!gitAvailable || deliveryMode === 'task' || repo.status === 'merged' || repo.status === 'closed')
    return []
  if (repo.prUrl && repo.prState !== 'merged' && repo.prState !== 'closed')
    return ['pr', 'merge', 'squash']
  if (diff.aheadCommits === 0 && !diff.uncommittedChanges && diff.filesChanged === 0)
    return []
  return ['merge', 'squash']
}

function extractCommandError(error: unknown): string {
  if (error instanceof Error) {
    const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr.trim() : ''
    const stdout = 'stdout' in error && typeof error.stdout === 'string' ? error.stdout.trim() : ''
    return stderr || stdout || error.message
  }
  return String(error)
}

function looksLikeConflict(text: string): boolean {
  return /conflict|not mergeable|cannot be merged|mergeability/i.test(text)
}

async function mergePullRequest(repo: TicketRepositoryWithRepo, strategy: 'merge' | 'squash' = 'merge'): Promise<void> {
  if (!repo.prUrl)
    throw new Error('pull_request_url_missing')
  const isGithub = /github\.com/i.test(repo.prUrl)
  if (isGithub) {
    const gh = await shell.hostDefaultCli('gh')
    if (!gh)
      throw new Error('gh_cli_not_found')
    const [connection, mergeRole] = await Promise.all([
      gitService.connection('github').catch(() => ({ host: null, token: undefined, enabled: false })),
      gitService.resolveCredentialForRole('github', 'merge').catch(() => ({ mode: 'host_default' as const, token: undefined })),
    ])
    const hostEnv = await channelProxyEnvironment(new URL(repo.prUrl), shell.hostDefaultCommandEnvironment())
    let env: NodeJS.ProcessEnv = hostEnv
    if (mergeRole.mode !== 'host_default') {
      if (!connection.enabled || !mergeRole.token)
        throw new Error('github_merge_credential_unavailable')
      env = { ...hostEnv, GH_TOKEN: mergeRole.token }
    }
    else {
      const hostLoggedIn = await execute(gh, ['auth', 'token', '--hostname', 'github.com'], {
        cwd: repo.directory,
        timeout: 5_000,
        windowsHide: true,
        env: hostEnv,
      }).then(res => Boolean(res.stdout.trim()), () => false)
      if (!hostLoggedIn && connection.enabled) {
        const botToken = await gitService.resolveCredential('github').catch(() => undefined)
        if (botToken?.trim())
          env = { ...hostEnv, GH_TOKEN: botToken.trim() }
      }
    }
    const baseArgs = ['pr', 'merge', repo.prUrl, strategy === 'squash' ? '--squash' : '--merge']
    await execute(gh, baseArgs, {
      cwd: repo.directory,
      timeout: 60_000,
      windowsHide: true,
      env,
    })
    const baseBranch = repo.baseBranch ?? repo.defaultBranch
    const prRepoMatch = /github\.com\/([^/]+\/[^/]+)\/pull\/\d+/i.exec(repo.prUrl)?.[1]?.toLowerCase()
    const originRepoMatch = repo.remoteUrl ? /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/i.exec(repo.remoteUrl)?.[1]?.toLowerCase() : undefined
    if (prRepoMatch && originRepoMatch === prRepoMatch && repo.branch?.trim() && repo.branch.trim() !== baseBranch?.trim()) {
      const encodedBranch = repo.branch.trim().split('/').map(encodeURIComponent).join('/')
      await execute(gh, ['api', '-X', 'DELETE', `repos/${prRepoMatch}/git/refs/heads/${encodedBranch}`], {
        cwd: repo.directory,
        timeout: 15_000,
        windowsHide: true,
        env,
      }).catch(() => undefined)
    }
    await syncLocalBaseFastForward(repo.directory, baseBranch, repo.remoteUrl)
    return
  }
  const mrNumber = /\/merge_requests\/(\d+)/.exec(repo.prUrl)?.[1]
  if (!mrNumber)
    throw new Error('unsupported_pull_request_url')
  const args = ['mr', 'merge', mrNumber, '--yes', '--remove-source-branch']
  if (strategy === 'squash')
    args.push('--squash')
  await execute('glab', args, {
    cwd: repo.directory,
    timeout: 60_000,
    windowsHide: true,
    env: shell.botCommandEnvironment(),
  })
  await syncLocalBaseFastForward(repo.directory, repo.baseBranch ?? repo.defaultBranch, repo.remoteUrl)
}

async function finishTicketIfAllSettled(ticketId: string, now: string): Promise<boolean> {
  if (!(await db.ticketRepository.areAllSettled(ticketId)))
    return false
  await db.ticket.finish(ticketId, 'done', now, now)
  await cleanupClosedTicket(ticketId)
  return true
}

async function cleanupClosedTicket(ticketId: string): Promise<void> {
  await worker.archiveSessions(ticketId).catch(() => undefined)
  const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
  await worktree.cleanupTicketWorkspace(ticketId, repos)
  const now = new Date().toISOString()
  for (const repo of repos) {
    if (!repo.worktreePath)
      continue
    const stillExists = await access(repo.worktreePath).then(() => true, () => false)
    if (!stillExists)
      await db.ticketRepository.setWorktree(ticketId, repo.repositoryId, { worktreePath: null, branch: repo.branch, baseBranch: repo.baseBranch }, now)
  }
}

export const result = defineService({
  buildResultUrl(ticketId: string, origin?: string): string {
    const encoded = encodeURIComponent(ticketId)
    const base = normalizeOrigin(setting.publicBaseUrl()) ?? normalizeOrigin(origin)
    return base ? `${base}/#/result/${encoded}` : `/result/${encoded}`
  },
  buildTicketUrl(ticketId: string, origin?: string): string {
    const encoded = encodeURIComponent(ticketId)
    const base = normalizeOrigin(setting.publicBaseUrl()) ?? normalizeOrigin(origin)
    return base ? `${base}/#/ticket/${encoded}` : `/ticket/${encoded}`
  },
  async getTicketResult(ticketId: string, origin?: string): Promise<TicketResultView> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    const [projectRow, repoRows, workers, timelineSnapshot, deliverables, mediaRows] = await Promise.all([
      db.project.findById(ticket.projectId),
      db.ticketRepository.listWithRepositoryByTicket(ticket.id),
      db.worker.listByTicket(ticket.id),
      timeline.readForTicket(ticket.id),
      deliverable.load(ticket.id),
      db.ticketMedia.listByTicket(ticket.id),
      setting.load().catch(() => null),
    ])
    const latest = [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
    const pullArtifacts = deliverables?.artifacts.filter((item) => {
      if (item.kind !== 'url')
        return false
      const target = parseThreadTarget({ url: item.url })
      return target.type === 'forge' && target.kind === 'pull'
    })
    if (pullArtifacts?.length) {
      const titles = new Map((await db.ticketThread.listPullRequestTitles(ticket.id)).map(item => [item.url, item.title]))
      for (const item of pullArtifacts) {
        const url = item.url.split(/[?#]/, 1)[0]!.replace(/\/$/, '')
        item.title = formatPullArtifactTitle(item.url, item.title, titles.get(url) ?? undefined, ticket.title)
      }
    }
    const repositories: TicketRepositoryResultView[] = await Promise.all(repoRows.map(async (row) => {
      const [diff, gitAvailable] = await Promise.all([
        inspectRepositoryDiff(row),
        worktree.isGitRepository(row.directory),
      ])
      return {
        repositoryId: row.repositoryId,
        repositoryName: row.repositoryName,
        repositorySlug: row.repositorySlug,
        directory: row.directory,
        remoteUrl: row.remoteUrl,
        sourceKind: row.sourceKind,
        gitAvailable,
        worktreePath: row.worktreePath,
        branch: row.branch,
        baseBranch: row.baseBranch ?? diff.baseBranch,
        status: row.status,
        prUrl: row.prUrl,
        prState: row.prState,
        ciState: row.ciState,
        mergeMethod: row.mergeMethod,
        mergedAt: row.mergedAt,
        mergeError: row.mergeError,
        availableMergeMethods: availableMergeMethodsOf(row, ticket.deliveryMode, diff, gitAvailable),
        diff,
      }
    }))
    const prSummary = summarizeTicketPullRequests(repositories)
    const media: TicketMediaView[] = mediaRows.map(item => ({
      id: item.id,
      role: item.role,
      kind: item.kind,
      name: item.name,
      mimeType: item.mimeType,
      caption: item.caption,
      url: `/api/supermesh/ticket/${encodeURIComponent(ticket.id)}/media/${encodeURIComponent(item.id)}`,
      createdAt: item.createdAt,
    }))
    const totals = repositories.reduce(
      (acc, item) => ({
        filesChanged: acc.filesChanged + item.diff.filesChanged,
        additions: acc.additions + item.diff.additions,
        deletions: acc.deletions + item.diff.deletions,
      }),
      { filesChanged: 0, additions: 0, deletions: 0 },
    )
    return {
      ticketId: ticket.id,
      projectId: ticket.projectId,
      projectName: projectRow?.name ?? ticket.projectId,
      channelId: ticket.channelId,
      title: ticket.title,
      description: ticket.description,
      status: ticket.status,
      deliveryMode: ticket.deliveryMode,
      resultSummary: ticket.resultSummary,
      workspaceDir: ticket.workspaceDir,
      prUrl: prSummary.prUrl,
      prState: prSummary.prState,
      ciState: prSummary.ciState,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      startedAt: ticket.startedAt,
      endedAt: ticket.endedAt,
      resultUrl: result.buildResultUrl(ticket.id, origin),
      latestWorkerId: latest?.id ?? null,
      latestWorkerReport: latest?.report ?? null,
      repositories,
      totals,
      timeline: timelineSnapshot,
      deliverables,
      media,
    }
  },
  async mergeRepository(ticketId: string, repositoryId: string, options: MergeOptions = {}): Promise<MergeResult> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
    const repo = repos.find(item => item.repositoryId === repositoryId)
    if (!repo)
      throw new Error('ticket_repository_not_found')
    const method: MergeMethod = options.method ?? (repo.prUrl && repo.prState !== 'merged' && repo.prState !== 'closed' ? 'pr' : 'merge')
    if (!(await worktree.isGitRepository(repo.directory))) {
      return {
        ok: false,
        repositoryId: repo.repositoryId,
        repositoryName: repo.repositoryName,
        method,
        conflict: false,
        conflictFiles: [],
        error: 'git_required: 普通目录不是 Git 仓库，不支持 Git 合并；无需合入，请直接接受/结单完成验收。',
        mergedAt: null,
        ticketDone: false,
      }
    }
    if (repo.status === 'merged') {
      return {
        ok: true,
        repositoryId: repo.repositoryId,
        repositoryName: repo.repositoryName,
        method: (repo.mergeMethod as MergeMethod | null) ?? method,
        conflict: false,
        conflictFiles: [],
        error: null,
        mergedAt: repo.mergedAt,
        ticketDone: ticket.status === 'done',
      }
    }

    const hasOpenPr = Boolean(repo.prUrl && repo.prState !== 'merged' && repo.prState !== 'closed')
    const usePrMerge = method === 'pr' || (repo.sourceKind === 'clone' && hasOpenPr)

    if (usePrMerge) {
      const now = new Date().toISOString()
      const prStrategy: 'merge' | 'squash' = method === 'squash' ? 'squash' : 'merge'
      try {
        await mergePullRequest(repo, prStrategy)
        await db.ticketRepository.setPullRequest(ticketId, repositoryId, repo.prUrl, 'merged', repo.ciState, now)
        await db.ticketRepository.setStatus(ticketId, repositoryId, 'merged', now, { mergeMethod: method, mergedAt: now, mergeError: null })
        if (repo.worktreePath) {
          const cleanup = await worktree.removeRepoWorktree(repo.directory, repo.worktreePath, { deleteBranch: repo.branch }).catch(() => null)
          if (cleanup && (cleanup.path || cleanup.missing))
            await db.ticketRepository.setWorktree(ticketId, repositoryId, { worktreePath: null, branch: repo.branch, baseBranch: repo.baseBranch }, now)
        }
        const ticketDone = await finishTicketIfAllSettled(ticketId, now)
        await refreshResultCard(ticketId).catch(() => undefined)
        return {
          ok: true,
          repositoryId,
          repositoryName: repo.repositoryName,
          method,
          conflict: false,
          conflictFiles: [],
          error: null,
          mergedAt: now,
          ticketDone,
        }
      }
      catch (error) {
        const message = extractCommandError(error)
        await db.ticketRepository.setMergeError(ticketId, repositoryId, message, now)
        await refreshResultCard(ticketId, { note: `合入失败：${message.slice(0, 140)}` }).catch(() => undefined)
        return {
          ok: false,
          repositoryId,
          repositoryName: repo.repositoryName,
          method,
          conflict: looksLikeConflict(message),
          conflictFiles: [],
          error: message,
          mergedAt: null,
          ticketDone: false,
        }
      }
    }

    return serializeMerge(repo.directory, async (): Promise<MergeResult> => {
      const now = new Date().toISOString()
      const branch = repo.branch?.trim()
      if (!branch) {
        const error = 'repository_branch_missing'
        await db.ticketRepository.setMergeError(ticketId, repositoryId, error, now)
        return { ok: false, repositoryId, repositoryName: repo.repositoryName, method, conflict: false, conflictFiles: [], error, mergedAt: null, ticketDone: false }
      }
      if (repo.worktreePath && await exists(repo.worktreePath)) {
        const dirtyWorktree = await gitTrim(repo.worktreePath, ['status', '--porcelain']).catch(() => '')
        if (dirtyWorktree) {
          const error = 'worktree_has_uncommitted_changes'
          await db.ticketRepository.setMergeError(ticketId, repositoryId, error, now)
          return { ok: false, repositoryId, repositoryName: repo.repositoryName, method, conflict: false, conflictFiles: [], error, mergedAt: null, ticketDone: false }
        }
      }
      const mainDirty = await gitTrim(repo.directory, ['status', '--porcelain', '--untracked-files=no']).catch(() => '')
      if (mainDirty) {
        const error = 'target_repository_dirty'
        await db.ticketRepository.setMergeError(ticketId, repositoryId, error, now)
        return { ok: false, repositoryId, repositoryName: repo.repositoryName, method, conflict: false, conflictFiles: [], error, mergedAt: null, ticketDone: false }
      }
      const baseBranch = repo.baseBranch?.trim() || repo.defaultBranch?.trim() || await worktree.detectDefaultBranch(repo.directory)
      const currentMainBranch = await gitTrim(repo.directory, ['branch', '--show-current']).catch(() => '')
      const identity = await resolveMergeCommitIdentity(repo.directory, repo.remoteUrl)
      const commitMessage = formatMergeCommitMessage({
        ticketId: ticket.id,
        title: ticket.title,
        summary: ticket.resultSummary,
        branch,
        method: method === 'squash' ? 'squash' : 'merge',
      })
      let preMergeHead = ''
      try {
        if (currentMainBranch !== baseBranch)
          await git(repo.directory, ['checkout', baseBranch])
        if (repo.remoteUrl) {
          await git(repo.directory, ['fetch', '--no-tags', 'origin', `+refs/heads/${baseBranch}:refs/remotes/origin/${baseBranch}`], 30_000, repo.remoteUrl).catch(() => undefined)
          await git(repo.directory, ['merge', '--ff-only', `origin/${baseBranch}`], 30_000, repo.remoteUrl).catch(() => undefined)
        }
        preMergeHead = await gitTrim(repo.directory, ['rev-parse', 'HEAD']).catch(() => '')
        if (method === 'squash') {
          await git(repo.directory, ['merge', '--squash', branch])
          const hasStaged = await git(repo.directory, ['diff', '--cached', '--quiet']).then(() => false, () => true)
          if (hasStaged) {
            await git(repo.directory, [
              '-c',
              `user.name=${identity.name}`,
              '-c',
              `user.email=${identity.email}`,
              'commit',
              '-m',
              commitMessage,
            ])
          }
        }
        else {
          await git(repo.directory, [
            '-c',
            `user.name=${identity.name}`,
            '-c',
            `user.email=${identity.email}`,
            'merge',
            '--no-edit',
            '-m',
            commitMessage,
            branch,
          ])
        }
      }
      catch (error) {
        const conflictOut = await gitTrim(repo.directory, ['diff', '--name-only', '--diff-filter=U']).catch(() => '')
        const conflictFiles = conflictOut.split('\n').map(item => item.trim()).filter(Boolean)
        await git(repo.directory, ['merge', '--abort']).catch(async () => {
          await git(repo.directory, ['reset', '--merge']).catch(() => undefined)
        })
        const message = conflictFiles.length
          ? `合入冲突（${conflictFiles.join(', ')}）`
          : extractCommandError(error)
        const conflict = conflictFiles.length > 0 || looksLikeConflict(message)
        await db.ticketRepository.setMergeError(ticketId, repositoryId, message, now)
        await refreshResultCard(ticketId).catch(() => undefined)
        return {
          ok: false,
          repositoryId,
          repositoryName: repo.repositoryName,
          method,
          conflict,
          conflictFiles,
          error: message,
          mergedAt: null,
          ticketDone: false,
        }
      }

      if (repo.sourceKind === 'clone' && repo.remoteUrl) {
        try {
          const pushEnv = await shell.internalGitEnvironment(repo.remoteUrl)
          await execute('git', ['push', 'origin', baseBranch], {
            cwd: repo.directory,
            timeout: 60_000,
            windowsHide: true,
            env: pushEnv,
          })
        }
        catch (error) {
          if (preMergeHead)
            await git(repo.directory, ['reset', '--hard', preMergeHead]).catch(() => undefined)
          const pushError = `远端推送 ${baseBranch} 失败（已回滚本地合入，请检查推送权限）：${extractCommandError(error)}`
          await db.ticketRepository.setMergeError(ticketId, repositoryId, pushError, now)
          await refreshResultCard(ticketId, { note: pushError.slice(0, 160) }).catch(() => undefined)
          return {
            ok: false,
            repositoryId,
            repositoryName: repo.repositoryName,
            method,
            conflict: false,
            conflictFiles: [],
            error: pushError,
            mergedAt: null,
            ticketDone: false,
          }
        }
      }

      await db.ticketRepository.setStatus(ticketId, repositoryId, 'merged', now, { mergeMethod: method, mergedAt: now, mergeError: null })
      if (repo.worktreePath) {
        const cleanup = await worktree.removeRepoWorktree(repo.directory, repo.worktreePath, { deleteBranch: branch }).catch(() => null)
        if (cleanup && (cleanup.path || cleanup.missing))
          await db.ticketRepository.setWorktree(ticketId, repositoryId, { worktreePath: null, branch, baseBranch }, now)
      }
      const ticketDone = await finishTicketIfAllSettled(ticketId, now)
      await refreshResultCard(ticketId).catch(() => undefined)
      return {
        ok: true,
        repositoryId,
        repositoryName: repo.repositoryName,
        method,
        conflict: false,
        conflictFiles: [],
        error: null,
        mergedAt: now,
        ticketDone,
      }
    })
  },
  async mergeAll(ticketId: string, options: MergeOptions = {}): Promise<MergeAllResult> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
    const pending = repos.filter(repo => repo.status !== 'merged' && repo.status !== 'closed')
    if (!pending.length) {
      if (ticket.status !== 'done')
        await result.accept(ticketId)
      return { ok: true, results: [], ticketDone: true }
    }
    const results: MergeResult[] = []
    let ticketDone = false
    for (const repo of pending) {
      const outcome = await result.mergeRepository(ticketId, repo.repositoryId, options)
      results.push(outcome)
      if (outcome.ticketDone)
        ticketDone = true
    }
    const latest = await db.ticket.findById(ticketId)
    ticketDone = ticketDone || latest?.status === 'done'
    return {
      ok: results.every(item => item.ok),
      results,
      ticketDone,
    }
  },
  async reject(ticketId: string, input: RejectTicketInput): Promise<void> {
    const feedback = input.feedback?.trim()
    if (!feedback)
      throw new Error('reject_feedback_required')
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    if (ticket.status === 'cancelled')
      throw new Error('ticket_cancelled')

    const now = new Date().toISOString()
    const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
    const targetIds = input.repositoryIds?.length
      ? new Set(input.repositoryIds)
      : new Set(repos.filter(repo => repo.status !== 'merged').map(repo => repo.repositoryId))
    if (ticket.deliveryMode === 'task') {
      await db.ticketRepository.resetToPending(ticketId, now)
    }
    else {
      for (const repo of repos) {
        if (targetIds.has(repo.repositoryId) && repo.status !== 'merged')
          await db.ticketRepository.setStatus(ticketId, repo.repositoryId, 'rejected', now, { mergeError: null })
      }
    }
    if (ticket.status === 'done')
      await db.ticket.revive(ticketId, now)

    const targetRepos = repos.filter(repo => targetIds.has(repo.repositoryId))
    const repoHint = ticket.deliveryMode === 'code' && targetRepos.length
      ? `涉及仓库：${targetRepos.map(repo => `${repo.repositorySlug} (branch=${repo.branch ?? '-'}, base=${repo.baseBranch ?? repo.defaultBranch ?? 'main'})`).join('、')}`
      : ''
    const promptLines = ticket.deliveryMode === 'task'
      ? [
          `[继续处理/返工 · ${ticket.id}]`,
          `请根据以下人类补充反馈继续执行并验证结果，完成后再次调用 report(ready) 汇报交付：`,
          feedback,
        ]
      : input.resolveConflict
        ? [
            `[合并冲突需解决 · ${ticket.id}]`,
            repoHint,
            `请先在对应仓库目录中执行 \`git fetch origin <base>\`，再按仓库规范执行 \`git merge origin/<base>\`（或尚未评审时 \`git rebase origin/<base>\`）合入最新目标基础分支，避免直接使用 \`git pull\`；彻底解决合并冲突并验证通过、提交干净改动后再次调用 report(ready)。`,
            `人类补充说明：${feedback}`,
          ]
        : [
            `[验收打回需修改 · ${ticket.id}]`,
            repoHint,
            `请根据以下人类反馈继续修改，验证通过并提交改动后再次调用 report(ready) 交付：`,
            feedback,
          ]
    const prompt = promptLines.filter(Boolean).join('\n')

    const workers = await db.worker.listByTicket(ticketId)
    const latest = [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1)
    let resumed = false
    if (latest && !session.isArchived(latest.id) && await session.resolve(latest.id).catch(() => null)) {
      if (latest.status === 'running') {
        await db.ticket.setOpenStatus(ticketId, 'running', now)
        await session.activate(latest.id)
        await session.send(latest.id, prompt, 'reply', `supermesh:reject:${ticketId}:${randomUUID()}`)
        resumed = true
      }
      else if (latest.status === 'ended' && await worker.resume(latest.id, now, { priority: 'human', allowOverCap: true })) {
        await session.activate(latest.id)
        await session.send(latest.id, prompt, 'queue', `supermesh:reject:${ticketId}:${randomUUID()}`)
        resumed = true
      }
    }
    if (!resumed) {
      await db.ticket.setOpenStatus(ticketId, 'queued', now)
      await db.worker.queue(ticketId, ticket.projectId, undefined, false, 'human')
      await db.inbox.enqueue({
        id: `supermesh:reject:${ticketId}:${now}`,
        type: 'manager',
        projectId: ticket.projectId,
        origin: 'system',
        kind: 'ticket',
        ticketId: ticket.id,
        title: `验收打回：${ticket.title}`,
        message: prompt,
      }).catch(() => undefined)
    }
    const reopened = await reopenFeishuProgressCard(ticketId).catch(() => false)
    if (!reopened)
      await refreshResultCard(ticketId).catch(() => undefined)
  },
  async accept(ticketId: string): Promise<void> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    if (ticket.status === 'cancelled')
      throw new Error('ticket_cancelled')
    const now = new Date().toISOString()
    const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
    for (const repo of repos) {
      if (repo.status !== 'merged' && repo.status !== 'closed')
        await db.ticketRepository.setStatus(ticketId, repo.repositoryId, 'closed', now, { mergeError: null })
    }
    await db.ticket.finish(ticketId, 'done', now, now)
    await cleanupClosedTicket(ticketId)
    await refreshResultCard(ticketId).catch(() => undefined)
  },
  async dismiss(ticketId: string, reason?: string): Promise<void> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      throw new Error('ticket_not_found')
    const now = new Date().toISOString()
    await worker.stopTicket(ticketId, reason ?? 'cancelled_by_user')
    const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
    for (const repo of repos) {
      if (repo.status !== 'merged' && repo.status !== 'closed')
        await db.ticketRepository.setStatus(ticketId, repo.repositoryId, 'closed', now, { mergeError: null })
    }
    await cleanupClosedTicket(ticketId)
    await refreshResultCard(ticketId).catch(() => undefined)
    await finalizeFeishuProgressCard(ticketId, 'cancelled', reason).catch(() => undefined)
  },
})
