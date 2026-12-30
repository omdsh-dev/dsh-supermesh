import type { Context } from '@deepseek-ai/cordis'
import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import type { ProjectMonitorAccountResolution } from '@/service/git'
import type { MonorepoInfo } from '@/utils/monorepo'
import { randomUUID } from 'node:crypto'
import { basename, isAbsolute, relative, resolve } from 'node:path'
import process from 'node:process'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_PLUGIN_HOME, DSH_TICKET_WORKSPACES_HOME, DSH_WORKSPACE_HOME, isForbiddenRepoPath } from '@/config/paths'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { normalizeRepositorySlug } from '@/database/models/repository'
import { server } from '@/server'
import { bot } from '@/service/bot'
import { git } from '@/service/git'
import { repository } from '@/service/repository'
import { worktree } from '@/service/worktree'
import { detectMonorepo } from '@/utils/monorepo'
import { tryParseGitRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'
import { isWorkspaceAvailable, workspaceDirectory } from '@/utils/workspace'

let syncing: Promise<Selectable<DB['project']>[]> | undefined
let controller = new AbortController()
let stopped = false
interface RepositoryFacts { directory: string, remoteUrl: string | null, defaultBranch: string | null, isWorktree: boolean, isGit: boolean }
const factsCache = new Map<string, { value: RepositoryFacts | null, expiresAt: number }>()
const FACTS_TTL_MS = 30_000
const COLLECTION_STATE = 'collection_status'

export interface CollectionStatus {
  ok: boolean
  reasons: string[]
  collectedAt: string
}

export interface ProjectRepositoryView extends Selectable<DB['repository']> {
  available: boolean
  gitAvailable: boolean
  monorepo: MonorepoInfo | null
}

export interface ProjectListItem extends Selectable<DB['project']> {
  available: boolean
  repositories: ProjectRepositoryView[]
  collection: CollectionStatus | null
  visibleMainAgentIds: string[]
  monitorEffective: ProjectMonitorAccountResolution & { enabled: boolean }
}

function encodeNullableBoolean(value: boolean | null): number | null {
  return value === null ? null : (value ? 1 : 0)
}

export const project = defineService({
  start(): () => Promise<void> {
    if (syncing)
      throw new Error('project_busy')
    controller = new AbortController()
    stopped = false
    factsCache.clear()
    return async () => {
      stopped = true
      factsCache.clear()
      controller.abort(new Error('project_stopped'))
      await Promise.allSettled(syncing ? [syncing] : [])
    }
  },
  async list(): Promise<ProjectListItem[]> {
    const [rows, gitlabHost, statuses, agentBindings] = await Promise.all([
      db.project.listVisible(),
      gitlabChannelHost(),
      db.sourceState.listBySuffix(COLLECTION_STATE),
      db.mainAgent.listAllVisibleProjectBindings(),
    ])
    const allRepos = await db.repository.listByProjectIds(rows.map(row => row.id))
    const collection = new Map(statuses.map(row => [row.name.slice(0, row.name.length - COLLECTION_STATE.length - 1), collectionStatus(row.value)]))
    const visibleAgentsByProject = new Map<string, string[]>()
    for (const binding of agentBindings) {
      const list = visibleAgentsByProject.get(binding.projectId) ?? []
      list.push(binding.mainAgentId)
      visibleAgentsByProject.set(binding.projectId, list)
    }
    const reposByProject = new Map<string, Selectable<DB['repository']>[]>()
    const availability = new Map<string, Promise<{ available: boolean, gitAvailable: boolean, monorepo: MonorepoInfo | null }>>()
    for (const repo of allRepos) {
      if (!availability.has(repo.id)) {
        availability.set(repo.id, repositoryFacts(repo.directory, gitlabHost, true)
          .then(async (facts) => {
            const available = Boolean(facts && samePath(facts.directory, repo.directory))
            const monorepo = available ? await detectMonorepo(repo.directory).catch(() => null) : null
            return { available, gitAvailable: Boolean(facts?.isGit), monorepo }
          })
          .catch(() => ({ available: false, gitAvailable: false, monorepo: null })))
      }
      const list = reposByProject.get(repo.projectId)
      if (list)
        list.push(repo)
      else
        reposByProject.set(repo.projectId, [repo])
    }
    return Promise.all(rows.map(async (current) => {
      const projectRepos = reposByProject.get(current.id) ?? []
      const repositories = await Promise.all(projectRepos.map(async (repo): Promise<ProjectRepositoryView> => {
        const state = await availability.get(repo.id)!
        return { ...repo, available: state.available, gitAvailable: state.gitAvailable, monorepo: state.monorepo }
      }))
      const available = repositories.length === 0 || repositories.some(repo => repo.available)
      const resolvedMonitor = await git.resolveProjectMonitorAccount(current.id)
      const monitorEffectiveEnabled = Boolean(current.enabled && current.monitorEnabled)
        && (repositories.length === 0 || repositories.some(repo => Boolean(repo.enabled && repo.monitorEnabled)))
      return {
        ...current,
        available,
        repositories,
        collection: collection.get(current.id) ?? null,
        visibleMainAgentIds: visibleAgentsByProject.get(current.id) ?? [],
        monitorEffective: {
          ...resolvedMonitor,
          enabled: monitorEffectiveEnabled,
        },
      }
    }))
  },
  async create(input: {
    name: string
    defaultMainAgentId?: string | null
    enabled?: boolean
    monitorEnabled?: boolean
    monitorAccountId?: string | null
    worktreeHooks?: string | null
    uiVideoDemo?: boolean | null
    visibleMainAgentIds?: string[]
  }): Promise<Selectable<DB['project']>> {
    const name = input.name.trim()
    if (!name || name.length > 200)
      throw new Error('invalid_project_name')
    const id = `proj_${randomUUID().replaceAll('-', '').slice(0, 12)}`
    const created = await db.project.createProject({
      id,
      name,
      isGroup: 1,
      enabled: input.enabled === false ? 0 : 1,
      monitorEnabled: input.monitorEnabled === false ? 0 : 1,
      monitorAccountId: input.monitorAccountId?.trim() || null,
      worktreeHooks: input.worktreeHooks ?? null,
      uiVideoDemo: encodeNullableBoolean(input.uiVideoDemo ?? null),
      defaultMainAgentId: input.defaultMainAgentId ?? null,
    })
    if (input.visibleMainAgentIds !== undefined) {
      await db.mainAgent.setProjectVisibleMainAgents(created.id, input.visibleMainAgentIds)
    }
    else {
      const targetAgent = input.defaultMainAgentId?.trim() || DEFAULT_MAIN_AGENT_ID
      if (targetAgent === DEFAULT_MAIN_AGENT_ID)
        await db.mainAgent.ensureDefault()
      if (await db.mainAgent.findById(targetAgent))
        await db.mainAgent.grantProject(targetAgent, created.id)
    }
    return created
  },
  async update(id: string, patch: {
    name?: string
    enabled?: boolean
    monitorEnabled?: boolean
    monitorAccountId?: string | null
    worktreeHooks?: string | null
    defaultMainAgentId?: string | null
    uiVideoDemo?: boolean | null
    visibleMainAgentIds?: string[]
  }): Promise<Selectable<DB['project']>> {
    const current = await db.project.findById(id)
    if (!current)
      throw new Error('project_not_found')
    const updated = await db.project.save(id, {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled ? 1 : 0 } : {}),
      ...(patch.monitorEnabled !== undefined ? { monitorEnabled: patch.monitorEnabled ? 1 : 0 } : {}),
      ...(patch.monitorAccountId !== undefined ? { monitorAccountId: patch.monitorAccountId?.trim() || null } : {}),
      ...(patch.worktreeHooks !== undefined ? { worktreeHooks: patch.worktreeHooks } : {}),
      ...(patch.uiVideoDemo !== undefined ? { uiVideoDemo: encodeNullableBoolean(patch.uiVideoDemo) } : {}),
      ...(patch.defaultMainAgentId !== undefined ? { defaultMainAgentId: patch.defaultMainAgentId } : {}),
    })
    if (!updated)
      throw new Error('project_not_found')
    if (patch.visibleMainAgentIds !== undefined)
      await db.mainAgent.setProjectVisibleMainAgents(id, patch.visibleMainAgentIds)
    return updated
  },
  async remove(id: string): Promise<boolean> {
    return db.project.remove(id)
  },
  async addRepository(remoteUrl: string, name?: string, signal?: AbortSignal): Promise<{ project: Selectable<DB['project']>, repository: Selectable<DB['repository']>, workspaceId: string | null }> {
    if (stopped)
      throw new Error('project_stopped')
    const combined = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal
    const result = await repository.cloneRemote({ url: remoteUrl, name }, combined)
    return { ...result, workspaceId: result.repository.workspaceId }
  },
  sync(): Promise<Selectable<DB['project']>[]> {
    if (stopped)
      return Promise.reject(new Error('project_stopped'))
    return queueSync()
  },
})

function queueSync(): Promise<Selectable<DB['project']>[]> {
  const task = (syncing ? syncing.then(synchronize, synchronize) : synchronize()).finally(() => {
    if (syncing === task)
      syncing = undefined
  })
  syncing = task
  return task
}

function isIgnoredWorkspacePath(candidate: string): boolean {
  const resolved = resolve(candidate)
  if (isForbiddenRepoPath(resolved))
    return true
  if (isInside(DSH_TICKET_WORKSPACES_HOME, resolved) || isInside(DSH_WORKSPACE_HOME, resolved))
    return true
  if (samePath(resolved, DSH_PLUGIN_HOME))
    return true
  const normalized = resolved.replaceAll('\\', '/')
  if (normalized.includes('/.agents/worktrees/'))
    return true
  return false
}

async function synchronize(): Promise<Selectable<DB['project']>[]> {
  factsCache.clear()
  const registry = getServerContext<Context>(server).workspaceRegistry
  const gitlabHost = await gitlabChannelHost()
  await registerMeshWorkspaces(bot.workspaceDirectories(), registry, gitlabHost)
  const previouslyEnabled = (await db.repository.listAll()).filter(row => row.enabled).map(row => row.id)
  const available: string[] = []
  const now = new Date().toISOString()

  for (const workspace of registry.list()) {
    if (!(await isWorkspaceAvailable(registry, workspace)))
      continue
    const directory = workspaceDirectory(registry, workspace)
    if (!directory || isIgnoredWorkspacePath(directory))
      continue
    const facts = await repositoryFacts(directory, gitlabHost)
    if (!facts || facts.isWorktree)
      continue
    available.push(workspace.id)
    const existingRepo = await db.repository.findByWorkspace(workspace.id) ?? await db.repository.findByDirectory(facts.directory)
    let projectId = existingRepo?.projectId
    if (!projectId) {
      const existingProject = await db.project.findById(workspace.id)
      if (existingProject) {
        projectId = existingProject.id
      }
      else {
        const created = await db.project.createProject({
          id: workspace.id,
          name: workspace.title || basename(facts.directory),
          createdAt: now,
          updatedAt: now,
        })
        projectId = created.id
        const defaultAgent = await db.mainAgent.ensureDefault()
        await db.mainAgent.grantProject(defaultAgent.id, created.id, now)
      }
    }
    const slugBase = existingRepo?.slug ?? normalizeRepositorySlug(workspace.title || basename(facts.directory), workspace.id)
    await db.repository.upsertWorkspace({
      id: existingRepo?.id ?? `repo_${workspace.id}`,
      projectId,
      workspaceId: workspace.id,
      name: workspace.title || basename(facts.directory),
      slug: slugBase,
      directory: facts.directory,
      remoteUrl: facts.remoteUrl,
      defaultBranch: facts.defaultBranch,
      sourceKind: existingRepo?.sourceKind ?? (facts.remoteUrl ? 'clone' : 'local'),
    }, now)
  }

  await db.repository.disableUnavailableWorkspaces(available, now)
  await db.repository.keepSingleEnabledPerRemote(previouslyEnabled, now)
  await db.repository.rebindMovedThreads(available, gitlabHost)
  return db.project.listVisible()
}

export async function registerMeshWorkspaces(
  directories: Iterable<string>,
  registry: Context['workspaceRegistry'],
  gitlabHost?: string,
) {
  const registered = registry.list()
  for (const directory of directories) {
    const alreadyRegistered = registered.some((item) => {
      const registeredDir = workspaceDirectory(registry, item)
      return registeredDir !== undefined && samePath(registeredDir, directory)
    })
    if (!isAbsolute(directory) || isIgnoredWorkspacePath(directory) || alreadyRegistered)
      continue
    try {
      const facts = await repositoryFacts(directory, gitlabHost)
      if (facts && !facts.isWorktree && samePath(facts.directory, directory) && !stopped)
        await registry.create(facts.directory, basename(facts.directory))
    }
    catch (error) {
      console.warn('[supermesh:ds-bot] 群工作区同步失败', error instanceof Error && 'code' in error ? error.code : 'workspace_unavailable')
    }
  }
}

async function repositoryFacts(directory: string, gitlabHost?: string, fresh = false): Promise<RepositoryFacts | null> {
  const key = `${resolve(directory)}\0${gitlabHost ?? ''}`
  if (!fresh) {
    const cached = factsCache.get(key)
    if (cached && cached.expiresAt > Date.now())
      return cached.value
  }
  const facts = await worktree.identify(directory)
  let resolved: RepositoryFacts | null
  if (!facts) {
    resolved = null
  }
  else {
    const normalizedRemote = facts.remoteUrl
      ? (tryParseGitRemote(facts.remoteUrl, gitlabHost)?.webUrl ?? facts.remoteUrl)
      : null
    resolved = {
      directory: facts.directory,
      remoteUrl: normalizedRemote,
      defaultBranch: facts.defaultBranch,
      isWorktree: facts.isWorktree,
      isGit: facts.isGit,
    }
  }
  factsCache.set(key, { value: resolved, expiresAt: Date.now() + FACTS_TTL_MS })
  return resolved
}

async function gitlabChannelHost(): Promise<string | undefined> {
  return (await db.channel.findById('gitlab'))?.host ?? undefined
}

function collectionStatus(value: string): CollectionStatus | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  }
  catch { return null }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !('ok' in parsed) || !('reasons' in parsed) || !('collectedAt' in parsed))
    return null
  const { ok, reasons, collectedAt } = parsed as { ok: unknown, reasons: unknown, collectedAt: unknown }
  if (typeof ok !== 'boolean' || !Array.isArray(reasons) || typeof collectedAt !== 'string')
    return null
  return { ok, reasons: reasons.filter((reason): reason is string => typeof reason === 'string'), collectedAt }
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right)
}

function isInside(root: string, candidate: string): boolean {
  const base = process.platform === 'win32' ? resolve(root).toLowerCase() : resolve(root)
  const target = process.platform === 'win32' ? resolve(candidate).toLowerCase() : resolve(candidate)
  const rel = relative(base, target)
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel)
}
