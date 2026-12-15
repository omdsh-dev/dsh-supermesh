import type { Context } from '@deepseek-ai/cordis'
import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { basename, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { getServerContext } from 'dsh-h3/utils'
import { meshWorkspaceDirectories } from '@/channel/ds-bot/driver'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { db } from '@/database'
import { server } from '@/server'
import { worktree } from '@/service/worktree'
import { parseGitRemote } from '@/utils/repository'
import { defineService } from '@/utils/service'

let syncing: Promise<Selectable<DB['project']>[]> | undefined
let controller = new AbortController()
let stopped = false
const repositories = new Map<string, Promise<{ project: Selectable<DB['project']>, workspaceId: string }>>()
const factsCache = new Map<string, { value: { directory: string, remoteUrl: string | null } | null, expiresAt: number }>()
const FACTS_TTL_MS = 30_000
const COLLECTION_STATE = 'collection_status'

export interface CollectionStatus {
  ok: boolean
  reasons: string[]
  collectedAt: string
}

export const project = defineService({
  start(): () => Promise<void> {
    if (repositories.size || syncing)
      throw new Error('project_busy')
    controller = new AbortController()
    stopped = false
    factsCache.clear()
    return async () => {
      stopped = true
      factsCache.clear()
      controller.abort(new Error('project_stopped'))
      await Promise.allSettled([...repositories.values(), ...(syncing ? [syncing] : [])])
    }
  },
  async list(): Promise<(Selectable<DB['project']> & { available?: boolean, collection: CollectionStatus | null })[]> {
    const [rows, gitlabHost, statuses] = await Promise.all([db.project.listAll(), gitlabChannelHost(), db.sourceState.listBySuffix(COLLECTION_STATE)])
    const collection = new Map(statuses.map(row => [row.name.slice(0, row.name.length - COLLECTION_STATE.length - 1), collectionStatus(row.value)]))
    const workspaces = getServerContext<Context>(server).workspaceRegistry.list()
    return Promise.all(rows.map(async (current) => {
      const workspace = workspaces.find(workspace => workspace.id === current.workspaceId)
      const facts = workspace && await workspace.status() === 'ok' ? await repositoryFacts(workspace.path, gitlabHost) : null
      // 本地 origin 可能还停在改名前的旧地址，项目本身仍然可用：可用只看工作区还在不在。
      return { ...current, available: Boolean(facts?.remoteUrl && samePath(facts.directory, current.directory)), collection: collection.get(current.id) ?? null }
    }))
  },
  addRepository(remoteUrl: string, name?: string, signal?: AbortSignal): Promise<{ project: Selectable<DB['project']>, workspaceId: string }> {
    return addRepository(remoteUrl, name, signal)
  },
  sync(): Promise<Selectable<DB['project']>[]> {
    if (stopped)
      return Promise.reject(new Error('project_stopped'))
    return queueSync()
  },
})

async function addRepository(remoteUrl: string, name?: string, requestSignal?: AbortSignal): Promise<{ project: Selectable<DB['project']>, workspaceId: string }> {
  if (stopped)
    throw new Error('project_stopped')
  const signal = requestSignal ? AbortSignal.any([controller.signal, requestSignal]) : controller.signal
  const gitlabHost = await gitlabChannelHost()
  const remote = parseGitRemote(remoteUrl, gitlabHost)
  const platform = remote.host === 'github.com' ? 'github' : remote.host
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 200 || [...name].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)))
    throw new Error('invalid_workspace_name')
  const active = repositories.get(remote.webUrl)
  if (active)
    return active
  const task = (async () => {
    signal?.throwIfAborted()
    const registry = getServerContext<Context>(server).workspaceRegistry
    let directory: string | undefined
    for (const workspace of registry.list()) {
      if (await workspace.status() !== 'ok')
        continue
      const facts = await repositoryFacts(workspace.path, gitlabHost)
      if (facts?.remoteUrl === remote.webUrl) {
        directory = facts.directory
        break
      }
    }
    if (!directory) {
      const target = join(DSH_PLUGIN_HOME, 'repositories', platform, remote.host.replace(':', '_'), remote.owner, remote.name)
      try {
        directory = (await worktree.clone(remote.remoteUrl, resolve(target), gitlabHost, signal)).directory
      }
      catch (error) {
        if (signal?.aborted || (error instanceof Error && error.name === 'AbortError'))
          throw new Error('repository_clone_cancelled')
        if (error instanceof Error && ['repository_path_conflict', 'repository_remote_mismatch', 'worktree_stopped'].includes(error.message))
          throw error
        if (error instanceof Error && 'killed' in error && error.killed)
          throw new Error('repository_clone_timeout')
        throw new Error('repository_clone_failed')
      }
    }
    signal.throwIfAborted()
    if (parseGitRemote(remoteUrl, gitlabHost).webUrl !== remote.webUrl || (await repositoryFacts(directory, gitlabHost))?.remoteUrl !== remote.webUrl)
      throw new Error('repository_remote_mismatch')
    signal.throwIfAborted()
    const workspace = await registry.create(directory, name?.trim() ?? `${platform}/${remote.name}`)
    await queueSync()
    const current = await db.project.findByWorkspace(workspace.id)
    if (!current)
      throw new Error('repository_registration_failed')
    return { project: current, workspaceId: workspace.id }
  })().finally(() => repositories.delete(remote.webUrl))
  repositories.set(remote.webUrl, task)
  return task
}

function queueSync(): Promise<Selectable<DB['project']>[]> {
  const task = (syncing ? syncing.then(synchronize, synchronize) : synchronize()).finally(() => {
    if (syncing === task)
      syncing = undefined
  })
  syncing = task
  return task
}

async function synchronize(): Promise<Selectable<DB['project']>[]> {
  factsCache.clear()
  const registry = getServerContext<Context>(server).workspaceRegistry
  const gitlabHost = await gitlabChannelHost()
  await registerMeshWorkspaces(meshWorkspaceDirectories(), registry, gitlabHost)
  // 同步会给每个宿主工作区（含派工 worktree）upsert 一行项目；保留谁必须先看同步前的启用状态，之后才不会被新行盖掉。
  const previouslyEnabled = (await db.project.listAll()).filter(row => row.enabled).map(row => row.id)
  const available: string[] = []
  const now = new Date().toISOString()
  for (const workspace of registry.list()) {
    if (await workspace.status() !== 'ok')
      continue
    const facts = await repositoryFacts(workspace.path, gitlabHost)
    if (!facts)
      continue
    const current = await db.project.findByWorkspace(workspace.id)
    if (!current && !facts.remoteUrl)
      continue
    if (facts.remoteUrl)
      available.push(workspace.id)
    await db.project.upsertWorkspace({
      id: current?.id ?? workspace.id,
      workspaceId: workspace.id,
      name: workspace.title,
      directory: facts.directory,
      remoteUrl: facts.remoteUrl,
    }, now)
  }
  await db.project.disableUnavailable(available, now)
  await db.project.keepSingleEnabledPerRemote(previouslyEnabled, now)
  await db.project.rebindMovedThreads(available, gitlabHost)
  return db.project.listAll()
}

export async function registerMeshWorkspaces(
  directories: Iterable<string>,
  registry: Context['workspaceRegistry'],
  gitlabHost?: string,
) {
  const registered = registry.list()
  for (const directory of directories) {
    if (!isAbsolute(directory) || registered.some(item => samePath(item.path, directory)))
      continue
    try {
      const facts = await repositoryFacts(directory, gitlabHost)
      if (facts?.remoteUrl && samePath(facts.directory, directory) && !stopped)
        await registry.create(facts.directory, basename(facts.directory))
    }
    catch (error) {
      console.warn('[supermesh:ds-bot] 群工作区同步失败', error instanceof Error && 'code' in error ? error.code : 'workspace_unavailable')
    }
  }
}

async function repositoryFacts(directory: string, gitlabHost?: string): Promise<{ directory: string, remoteUrl: string | null } | null> {
  const key = `${resolve(directory)}\0${gitlabHost ?? ''}`
  const cached = factsCache.get(key)
  if (cached && cached.expiresAt > Date.now())
    return cached.value
  let facts: Awaited<ReturnType<typeof worktree.peek>>
  try {
    facts = await worktree.peek(directory)
  }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return null
    throw error
  }
  let resolved: { directory: string, remoteUrl: string | null } | null
  if (!facts?.remoteUrl) {
    resolved = facts
  }
  else {
    try {
      resolved = { ...facts, remoteUrl: parseGitRemote(facts.remoteUrl, gitlabHost).webUrl }
    }
    catch {
      resolved = { ...facts, remoteUrl: null }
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
