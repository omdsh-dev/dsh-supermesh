import type { Context } from '@deepseek-ai/cordis'
import type { RepositorySourceKind } from '@/database/types'
import type {
  AddLocalRepositoryInput,
  CloneRemoteRepositoryInput,
  InitLocalRepositoryInput,
  ProjectRow,
  RepoActionPayload,
  RepositoryMutationResult,
  RepositoryRow,
  UpdateRepositoryInput,
} from '@/service/repository.types'
import { randomUUID } from 'node:crypto'
import { basename, isAbsolute, relative, resolve } from 'node:path'
import process from 'node:process'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_TICKET_WORKSPACES_HOME, isForbiddenRepoPath, managedRepoDir } from '@/config/paths'
import { db } from '@/database'
import { normalizeRepositorySlug } from '@/database/models/repository'
import { server } from '@/server'
import { worktree } from '@/service/worktree'
import { parseCloneRemote, tryParseGitRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'
import { workspaceDirectory } from '@/utils/workspace'

const ensuringDefaultWorkspace = new Map<string, Promise<RepositoryRow>>()

function validateDisplayName(value: string | undefined, fallback: string): string {
  const name = (value ?? fallback).trim()
  if (!name || name.length > 200 || [...name].some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127))
    throw new Error('invalid_repository_name')
  return name
}

function isInside(root: string, candidate: string): boolean {
  const base = process.platform === 'win32' ? resolve(root).toLowerCase() : resolve(root)
  const target = process.platform === 'win32' ? resolve(candidate).toLowerCase() : resolve(candidate)
  const rel = relative(base, target)
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel)
}

async function gitlabChannelHost(): Promise<string | undefined> {
  return (await db.channel.findById('gitlab'))?.host ?? undefined
}

async function resolveOrCreateProject(input: { projectId?: string, projectName?: string }, fallbackName: string): Promise<ProjectRow> {
  const explicitId = input.projectId?.trim()
  if (explicitId) {
    const existing = await db.project.findById(explicitId)
    if (!existing)
      throw new Error('project_not_found')
    if (!existing.isGroup)
      throw new Error('project_not_group')
    return existing
  }
  const name = validateDisplayName(input.projectName, fallbackName)
  const id = `proj_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  return db.project.createProject({ id, name })
}

async function allocateSlug(projectId: string, desired: string): Promise<string> {
  const base = normalizeRepositorySlug(desired, 'repo')
  let candidate = base
  let suffix = 2
  while (true) {
    const existing = await db.repository.findByProjectSlug(projectId, candidate)
    if (!existing)
      return candidate
    candidate = `${base}-${suffix}`
    suffix++
  }
}

async function registerWorkspaceIfAvailable(directory: string, title: string): Promise<string | null> {
  try {
    const ctx = getServerContext<Context>(server)
    const registry = ctx.workspaceRegistry
    if (!registry)
      return null
    const existing = registry.list().find((item) => {
      const itemDir = workspaceDirectory(registry, item)
      return itemDir !== undefined && samePath(itemDir, directory)
    })
    if (existing)
      return existing.id
    const created = await registry.create(directory, title)
    return created.id
  }
  catch {
    return null
  }
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right)
}

function normalizeRemoteUrl(raw: string | null | undefined, gitlabHost?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed)
    return null
  return tryParseGitRemote(trimmed, gitlabHost)?.webUrl ?? trimmed
}

async function findRepositoryByNormalizedRemote(remoteUrl: string, gitlabHost?: string): Promise<RepositoryRow | undefined> {
  const target = remoteUrl.toLowerCase()
  const all = await db.repository.listAll()
  return all.find((repo) => {
    const normalized = normalizeRemoteUrl(repo.remoteUrl, gitlabHost)
    return Boolean(normalized && normalized.toLowerCase() === target)
  })
}

async function persistCreatedRepository(input: {
  projectId: string
  name: string
  slug: string
  directory: string
  remoteUrl: string | null
  defaultBranch: string | null
  sourceKind: RepositorySourceKind
  registerWorkspace?: boolean
}): Promise<RepositoryRow> {
  const now = new Date().toISOString()
  const shouldRegister = input.registerWorkspace !== false
  const existingByDir = await db.repository.findByDirectory(input.directory)
  if (existingByDir) {
    if (existingByDir.projectId !== input.projectId)
      throw new Error('repository_already_registered')
    const workspaceId = existingByDir.workspaceId ?? (shouldRegister ? await registerWorkspaceIfAvailable(input.directory, input.name) : null)
    const updated = await db.repository.save(existingByDir.id, {
      name: input.name,
      remoteUrl: input.remoteUrl ?? existingByDir.remoteUrl,
      defaultBranch: input.defaultBranch ?? existingByDir.defaultBranch,
      workspaceId,
      enabled: 1,
      updatedAt: now,
    })
    return updated ?? existingByDir
  }

  let created: RepositoryRow
  try {
    created = await db.repository.createRepository({
      id: `repo_${randomUUID().replaceAll('-', '').slice(0, 12)}`,
      projectId: input.projectId,
      name: input.name,
      slug: input.slug,
      workspaceId: null,
      directory: input.directory,
      remoteUrl: input.remoteUrl,
      defaultBranch: input.defaultBranch,
      sourceKind: input.sourceKind,
      enabled: 1,
      createdAt: now,
      updatedAt: now,
    })
  }
  catch (error) {
    const raced = await db.repository.findByDirectory(input.directory)
      ?? await db.repository.findByProjectSlug(input.projectId, input.slug)
    if (!raced)
      throw error
    if (samePath(raced.directory, input.directory)) {
      if (raced.projectId !== input.projectId)
        throw new Error('repository_already_registered')
      const reconciled = await db.repository.save(raced.id, {
        name: input.name,
        remoteUrl: input.remoteUrl ?? raced.remoteUrl,
        defaultBranch: input.defaultBranch ?? raced.defaultBranch,
        enabled: 1,
        updatedAt: now,
      })
      created = reconciled ?? raced
    }
    else {
      const nextSlug = await allocateSlug(input.projectId, `${input.slug}-${randomUUID().slice(0, 4)}`)
      created = await db.repository.createRepository({
        id: `repo_${randomUUID().replaceAll('-', '').slice(0, 12)}`,
        projectId: input.projectId,
        name: input.name,
        slug: nextSlug,
        workspaceId: null,
        directory: input.directory,
        remoteUrl: input.remoteUrl,
        defaultBranch: input.defaultBranch,
        sourceKind: input.sourceKind,
        enabled: 1,
        createdAt: now,
        updatedAt: now,
      })
    }
  }

  if (shouldRegister && !created.workspaceId) {
    const workspaceId = await registerWorkspaceIfAvailable(input.directory, input.name)
    if (workspaceId) {
      const withWorkspace = await db.repository.save(created.id, { workspaceId, updatedAt: new Date().toISOString() })
      if (withWorkspace)
        return withWorkspace
    }
  }
  return created
}

export const repository = defineService({
  async list(projectId?: string): Promise<RepositoryRow[]> {
    return projectId ? db.repository.listByProject(projectId) : db.repository.listAll()
  },
  async get(id: string): Promise<RepositoryRow | undefined> {
    return db.repository.findById(id)
  },
  async gitAvailable(id: string): Promise<boolean> {
    const row = await db.repository.findById(id)
    return row ? worktree.isGitRepository(row.directory) : false
  },
  async addLocal(input: AddLocalRepositoryInput): Promise<RepositoryMutationResult> {
    const rawDir = input.directory?.trim()
    if (!rawDir || !isAbsolute(rawDir) || isForbiddenRepoPath(rawDir))
      throw new Error('forbidden_repository_path')
    if (isInside(DSH_TICKET_WORKSPACES_HOME, rawDir))
      throw new Error('forbidden_repository_path')
    const facts = await worktree.identify(rawDir)
    if (!facts)
      throw new Error('invalid_repository_directory')
    if (facts.isWorktree && isInside(DSH_TICKET_WORKSPACES_HOME, facts.directory))
      throw new Error('forbidden_repository_path')
    const gitlabHost = await gitlabChannelHost()

    const existing = await db.repository.findByDirectory(facts.directory)
    if (existing) {
      if (input.projectId && existing.projectId !== input.projectId)
        throw new Error('repository_already_registered')
      const owner = await db.project.findById(existing.projectId)
      if (!owner)
        throw new Error('project_not_found')
      if (!facts.isGit)
        return { project: owner, repository: existing }
      const remoteUrl = existing.remoteUrl?.trim() || normalizeRemoteUrl(facts.remoteUrl, gitlabHost)
      const defaultBranch = existing.defaultBranch?.trim() || facts.defaultBranch || await worktree.detectDefaultBranch(facts.directory)
      if (remoteUrl === existing.remoteUrl && defaultBranch === existing.defaultBranch)
        return { project: owner, repository: existing }
      const refreshed = await db.repository.save(existing.id, {
        ...(remoteUrl !== existing.remoteUrl ? { remoteUrl } : {}),
        ...(defaultBranch !== existing.defaultBranch ? { defaultBranch } : {}),
        updatedAt: new Date().toISOString(),
      })
      return { project: owner, repository: refreshed ?? existing }
    }

    const remoteUrl = facts.isGit ? normalizeRemoteUrl(facts.remoteUrl, gitlabHost) : null
    if (!input.projectId?.trim() && remoteUrl) {
      const duplicate = await findRepositoryByNormalizedRemote(remoteUrl, gitlabHost)
      if (duplicate)
        throw new Error('repository_remote_already_registered')
    }
    const repoName = validateDisplayName(input.name, basename(facts.directory))
    const project = await resolveOrCreateProject(input, repoName)
    const slug = await allocateSlug(project.id, input.slug || repoName)
    const defaultBranch = facts.isGit
      ? input.defaultBranch?.trim() || facts.defaultBranch || await worktree.detectDefaultBranch(facts.directory)
      : null
    const created = await persistCreatedRepository({
      projectId: project.id,
      name: repoName,
      slug,
      directory: facts.directory,
      remoteUrl,
      defaultBranch,
      sourceKind: 'local',
    })
    return { project, repository: created }
  },
  async cloneRemote(input: CloneRemoteRepositoryInput, signal?: AbortSignal): Promise<RepositoryMutationResult> {
    const rawUrl = input.url?.trim()
    if (!rawUrl)
      throw new Error('invalid_repository_remote')
    const gitlabHost = await gitlabChannelHost()
    const isFileUrl = /^file:\/\//i.test(rawUrl)
    const normalizedInputRemote = isFileUrl ? null : normalizeRemoteUrl(rawUrl, gitlabHost)
    if (normalizedInputRemote) {
      const duplicate = await findRepositoryByNormalizedRemote(normalizedInputRemote, gitlabHost)
      if (duplicate)
        throw new Error('repository_remote_already_registered')
    }
    const parsed = isFileUrl ? null : parseCloneRemote(rawUrl, gitlabHost)
    const fallbackName = parsed?.name ?? basename(rawUrl.replace(/\.git$/i, ''))
    const repoName = validateDisplayName(input.name, fallbackName)
    const project = await resolveOrCreateProject(input, repoName)
    const slug = await allocateSlug(project.id, input.slug || repoName)

    let targetDir: string
    if (input.directory?.trim()) {
      const candidate = resolve(input.directory.trim())
      if (!isAbsolute(candidate) || isForbiddenRepoPath(candidate))
        throw new Error('forbidden_repository_path')
      targetDir = candidate
    }
    else {
      targetDir = managedRepoDir(project.id, slug)
    }

    const cloned = await worktree.clone(rawUrl, targetDir, gitlabHost, signal)
    const existing = await db.repository.findByDirectory(cloned.directory)
    if (existing) {
      if (existing.projectId !== project.id)
        throw new Error('repository_already_registered')
      return { project, repository: existing }
    }

    const remoteUrl = normalizeRemoteUrl(cloned.remoteUrl || rawUrl, gitlabHost)
    const defaultBranch = input.defaultBranch?.trim() || cloned.defaultBranch || await worktree.detectDefaultBranch(cloned.directory)
    const created = await persistCreatedRepository({
      projectId: project.id,
      name: repoName,
      slug,
      directory: cloned.directory,
      remoteUrl,
      defaultBranch,
      sourceKind: 'clone',
    })
    return { project, repository: created }
  },
  async initLocal(input: InitLocalRepositoryInput, signal?: AbortSignal): Promise<RepositoryMutationResult> {
    const repoName = validateDisplayName(input.name, '')
    const project = await resolveOrCreateProject(input, repoName)
    const slug = await allocateSlug(project.id, input.slug || repoName)

    let targetDir: string
    if (input.directory?.trim()) {
      const candidate = resolve(input.directory.trim())
      if (!isAbsolute(candidate) || isForbiddenRepoPath(candidate))
        throw new Error('forbidden_repository_path')
      targetDir = candidate
    }
    else {
      targetDir = managedRepoDir(project.id, slug)
    }

    const initialized = await worktree.init(targetDir, input.defaultBranch?.trim() || 'main', signal)
    const created = await persistCreatedRepository({
      projectId: project.id,
      name: repoName,
      slug,
      directory: initialized.directory,
      remoteUrl: null,
      defaultBranch: initialized.defaultBranch,
      sourceKind: 'init',
    })
    return { project, repository: created }
  },
  async update(id: string, patch: UpdateRepositoryInput): Promise<RepositoryRow> {
    const current = await db.repository.findById(id)
    if (!current)
      throw new Error('repository_not_found')
    const changes = {
      ...(patch.name !== undefined ? { name: validateDisplayName(patch.name, current.name) } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled ? 1 : 0 } : {}),
      ...(patch.defaultBranch !== undefined ? { defaultBranch: patch.defaultBranch?.trim() || null } : {}),
    }
    const target = patch.addProjectId ?? patch.projectId
    const updated = target === undefined && patch.removeProjectId === undefined
      ? await db.repository.save(id, changes)
      : await db.repository.move(id, target?.trim() ?? null, changes, patch.removeProjectId?.trim())
    if (!updated)
      throw new Error('repository_not_found')
    return updated
  },
  async ensureDefaultWorkspace(projectId: string, signal?: AbortSignal): Promise<RepositoryRow> {
    const existingEnabled = await db.repository.listEnabledByProject(projectId)
    if (existingEnabled.length)
      return existingEnabled[0]!
    const inflight = ensuringDefaultWorkspace.get(projectId)
    if (inflight)
      return inflight
    const task = (async (): Promise<RepositoryRow> => {
      const enabledAgain = await db.repository.listEnabledByProject(projectId)
      if (enabledAgain.length)
        return enabledAgain[0]!
      const owner = await db.project.findById(projectId)
      if (!owner)
        throw new Error('project_not_found')
      const allRepos = await db.repository.listByProject(projectId)
      for (const repo of allRepos) {
        if (!(await worktree.isGitRepository(repo.directory)))
          throw new Error('no_enabled_repositories: 当前项目只有已停用的普通目录，系统不会自动初始化 Git；请先启用已有目录，或显式添加一个 Git 仓库。')
      }
      const existingWorkspace = allRepos.find(repo => repo.slug === 'workspace' && repo.sourceKind === 'init')
      if (existingWorkspace) {
        await worktree.init(existingWorkspace.directory, existingWorkspace.defaultBranch || 'main', signal)
        const restored = await db.repository.save(existingWorkspace.id, { enabled: 1 })
        return restored ?? existingWorkspace
      }
      const slug = await allocateSlug(projectId, 'workspace')
      const targetDir = managedRepoDir(projectId, slug)
      const initialized = await worktree.init(targetDir, 'main', signal)
      return persistCreatedRepository({
        projectId,
        name: 'workspace',
        slug,
        directory: initialized.directory,
        remoteUrl: null,
        defaultBranch: initialized.defaultBranch,
        sourceKind: 'init',
        registerWorkspace: false,
      })
    })().finally(() => {
      if (ensuringDefaultWorkspace.get(projectId) === task)
        ensuringDefaultWorkspace.delete(projectId)
    })
    ensuringDefaultWorkspace.set(projectId, task)
    return task
  },
  async remove(id: string): Promise<boolean> {
    return db.repository.remove(id)
  },
  async executeRepoAction(payload: RepoActionPayload): Promise<RepositoryMutationResult> {
    if (payload.sourceKind === 'local') {
      if (!payload.directory?.trim())
        throw new Error('repository_directory_required')
      return repository.addLocal({
        projectId: payload.projectId,
        projectName: payload.projectName,
        directory: payload.directory,
        name: payload.name,
        slug: payload.slug,
        defaultBranch: payload.defaultBranch,
      })
    }
    if (payload.sourceKind === 'clone') {
      if (!payload.url?.trim())
        throw new Error('repository_url_required')
      return repository.cloneRemote({
        projectId: payload.projectId,
        projectName: payload.projectName,
        url: payload.url,
        name: payload.name,
        slug: payload.slug,
        directory: payload.directory,
        defaultBranch: payload.defaultBranch,
      })
    }
    if (payload.sourceKind === 'init') {
      const name = payload.name?.trim() || payload.projectName?.trim()
      if (!name)
        throw new Error('repository_name_required')
      return repository.initLocal({
        projectId: payload.projectId,
        projectName: payload.projectName,
        name,
        slug: payload.slug,
        directory: payload.directory,
        defaultBranch: payload.defaultBranch,
      })
    }
    throw new Error('invalid_repository_source_kind')
  },
})
