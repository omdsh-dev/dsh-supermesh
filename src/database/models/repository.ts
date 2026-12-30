import type { Insertable, Kysely, Selectable, Updateable } from 'kysely'
import type { DB, RepositorySourceKind } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { Model } from 'kysely-model'
import { storedRole } from '@/database/inbox-roles'
import { Project } from '@/database/models/project'
import { normalizeGitRemoteKey, parseRepositoryRemote } from '@/utils/repository'

export function normalizeRepositorySlug(raw: string, fallback = 'repo'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[\s/\\:]+/g, '-')
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
  if (!cleaned || cleaned === '.' || cleaned === '..')
    return fallback.toLowerCase().replace(/[^a-z0-9._-]/g, '-') || 'repo'
  return cleaned
}

export class Repository extends Model<DB, 'repository'> {
  constructor(db: Kysely<DB>) {
    super(db, 'repository', 'id')
  }

  async findById(id: string): Promise<Selectable<DB['repository']> | undefined> {
    return this.db.selectFrom('repository').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async findByWorkspace(workspaceId: string): Promise<Selectable<DB['repository']> | undefined> {
    return this.db.selectFrom('repository').selectAll().where('workspaceId', '=', workspaceId).executeTakeFirst()
  }

  async findByDirectory(directory: string): Promise<Selectable<DB['repository']> | undefined> {
    return this.db.selectFrom('repository').selectAll().where('directory', '=', directory).executeTakeFirst()
  }

  async findByRemote(remoteUrl: string): Promise<Selectable<DB['repository']> | undefined> {
    return this.db.selectFrom('repository').selectAll().where('remoteUrl', '=', remoteUrl).executeTakeFirst()
  }

  async findByProjectSlug(projectId: string, slug: string): Promise<Selectable<DB['repository']> | undefined> {
    return this.projectRepositories()
      .where('membership.projectId', '=', projectId)
      .where('membership.slug', '=', slug)
      .executeTakeFirst()
  }

  private projectRepositories() {
    return this.db.selectFrom('repository')
      .innerJoin('project_repository as membership', 'membership.repositoryId', 'repository.id')
      .select([
        'repository.id',
        'membership.projectId',
        'repository.standaloneProjectId',
        'repository.name',
        'membership.slug',
        'repository.workspaceId',
        'repository.directory',
        'repository.remoteUrl',
        'repository.defaultBranch',
        'repository.sourceKind',
        'repository.enabled',
        'repository.monitorEnabled',
        'repository.createdAt',
        'repository.updatedAt',
      ])
      .orderBy('repository.createdAt')
      .orderBy('repository.id')
      .orderBy('membership.projectId')
  }

  private groupMemberships() {
    return this.db.selectFrom('project_repository as membership')
      .innerJoin('project', 'project.id', 'membership.projectId')
      .innerJoin('repository', 'repository.id', 'membership.repositoryId')
      .where('project.isGroup', '=', 1)
      .select(['membership.repositoryId', 'membership.projectId'])
      .orderBy('membership.repositoryId')
      .orderBy(eb => eb('membership.projectId', '=', eb.ref('repository.projectId')), 'desc')
      .orderBy('membership.createdAt')
      .orderBy('membership.projectId')
  }

  async listGroupMemberships() {
    return this.groupMemberships().execute()
  }

  async listGroupIds(id: string): Promise<string[]> {
    const rows = await this.groupMemberships().where('membership.repositoryId', '=', id).execute()
    return rows.map(row => row.projectId)
  }

  async listAll(): Promise<Selectable<DB['repository']>[]> {
    return this.db.selectFrom('repository').selectAll().orderBy('projectId').orderBy('slug').orderBy('id').execute()
  }

  async listEnabled(): Promise<Selectable<DB['repository']>[]> {
    return this.db
      .selectFrom('repository')
      .selectAll()
      .where('enabled', '=', 1)
      .orderBy('projectId')
      .orderBy('slug')
      .orderBy('id')
      .execute()
  }

  async listByProject(projectId: string): Promise<Selectable<DB['repository']>[]> {
    return this.listByProjectIds([projectId])
  }

  async listEnabledByProject(projectId: string): Promise<Selectable<DB['repository']>[]> {
    return this.projectRepositories()
      .where('membership.projectId', '=', projectId)
      .where('repository.enabled', '=', 1)
      .execute()
  }

  async listByProjectIds(projectIds: readonly string[]): Promise<Selectable<DB['repository']>[]> {
    if (!projectIds.length)
      return []
    return this.projectRepositories().where('membership.projectId', 'in', projectIds).execute()
  }

  async createRepository(value: Insertable<DB['repository']>): Promise<Selectable<DB['repository']>> {
    const slug = normalizeRepositorySlug(value.slug || value.name, value.id)
    const remoteUrl = value.remoteUrl?.trim() || null
    const workspaceId = value.workspaceId?.trim() || null
    await this.db
      .insertInto('repository')
      .values({
        monitorEnabled: 1,
        ...value,
        slug,
        workspaceId,
        remoteUrl,
        defaultBranch: value.defaultBranch?.trim() || null,
      })
      .execute()
    return (await this.findById(value.id))!
  }

  async save(id: string, patch: Updateable<DB['repository']>): Promise<Selectable<DB['repository']> | undefined> {
    const next: Updateable<DB['repository']> = {
      ...patch,
      updatedAt: patch.updatedAt ?? new Date().toISOString(),
    }
    if (patch.slug !== undefined)
      next.slug = normalizeRepositorySlug(patch.slug, id)
    if (patch.remoteUrl !== undefined)
      next.remoteUrl = patch.remoteUrl?.trim() || null
    if (patch.workspaceId !== undefined)
      next.workspaceId = patch.workspaceId?.trim() || null
    if (patch.defaultBranch !== undefined)
      next.defaultBranch = patch.defaultBranch?.trim() || null
    return this.db
      .updateTable('repository')
      .set(next)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
  }

  async move(id: string, groupId: string | null, patch: Pick<Updateable<DB['repository']>, 'name' | 'enabled' | 'defaultBranch'> = {}, removeGroupId?: string) {
    return this.db.transaction().execute(async (trx) => {
      const projects = new Project(trx)
      const repositories = new Repository(trx)
      const current = await repositories.findById(id)
      if (!current)
        throw new Error('repository_not_found')
      const owner = await projects.findById(current.projectId)
      if (!owner)
        throw new Error('project_not_found')

      const memberships = await repositories.groupMemberships().select('membership.slug').where('membership.repositoryId', '=', id).execute()
      if (groupId !== null) {
        if (memberships.some(row => row.projectId === groupId))
          return repositories.save(id, patch)
        const group = await projects.findById(groupId)
        if (!group)
          throw new Error('project_not_found')
        if (!group.isGroup)
          throw new Error('project_not_group')
        let slug = current.slug
        let suffix = 2
        while (await repositories.findByProjectSlug(groupId, slug))
          slug = `${current.slug}-${suffix++}`
        if (!owner.isGroup)
          return repositories.save(id, { ...patch, projectId: groupId, slug, standaloneProjectId: owner.id })
        await trx.insertInto('project_repository').values({ projectId: groupId, repositoryId: id, slug, createdAt: new Date().toISOString() }).execute()
        return repositories.save(id, patch)
      }

      if (removeGroupId !== undefined && !memberships.some(row => row.projectId === removeGroupId))
        throw new Error('repository_not_in_group')
      if (!owner.isGroup)
        return repositories.save(id, patch)
      if (removeGroupId !== undefined && removeGroupId !== owner.id) {
        await trx.deleteFrom('project_repository').where('repositoryId', '=', id).where('projectId', '=', removeGroupId).execute()
        return repositories.save(id, patch)
      }
      const successor = memberships.find(row => row.projectId !== owner.id)
      if (successor)
        return repositories.save(id, { ...patch, projectId: successor.projectId, slug: successor.slug })
      const projectId = current.standaloneProjectId ?? `proj_${randomUUID().replaceAll('-', '').slice(0, 12)}`
      if (!current.standaloneProjectId)
        await projects.createProject({ id: projectId, name: typeof patch.name === 'string' ? patch.name : current.name })
      return repositories.save(id, { ...patch, projectId, standaloneProjectId: null })
    })
  }

  async setEnabled(id: string, enabled: boolean, updatedAt = new Date().toISOString()): Promise<Selectable<DB['repository']> | undefined> {
    return this.db
      .updateTable('repository')
      .set({ enabled: enabled ? 1 : 0, updatedAt })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
  }

  async setRemoteUrl(id: string, remoteUrl: string | null, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('repository')
      .set({ remoteUrl: remoteUrl?.trim() || null, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async setDefaultBranch(id: string, defaultBranch: string | null, updatedAt = new Date().toISOString()): Promise<void> {
    await this.db
      .updateTable('repository')
      .set({ defaultBranch: defaultBranch?.trim() || null, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async hasActiveTickets(repositoryId: string): Promise<boolean> {
    const active = await this.db
      .selectFrom('ticket_repository')
      .innerJoin('ticket', 'ticket.id', 'ticket_repository.ticketId')
      .select('ticket.id')
      .where('ticket_repository.repositoryId', '=', repositoryId)
      .where('ticket.status', 'in', ['queued', 'running', 'ready'])
      .limit(1)
      .executeTakeFirst()
    return Boolean(active)
  }

  async remove(id: string): Promise<boolean> {
    const result = await this.db.deleteFrom('repository').where('id', '=', id).executeTakeFirst()
    return Number(result.numDeletedRows ?? 0) > 0
  }

  async removeWithStandaloneCleanup(id: string): Promise<{
    deleted: boolean
    deletedProjectId: string | null
    worktrees: { worktreePath: string, branch: string | null }[]
    repository: Selectable<DB['repository']> | null
  }> {
    return this.db.transaction().execute(async (trx) => {
      const repos = new Repository(trx)
      const current = await repos.findById(id)
      if (!current)
        return { deleted: false, deletedProjectId: null, worktrees: [], repository: null }
      if (await repos.hasActiveTickets(id))
        throw new Error('repository_in_use')

      const owner = await new Project(trx).findById(current.projectId)
      const standaloneId = owner && !owner.isGroup
        ? owner.id
        : current.standaloneProjectId

      const worktreeRows = await trx
        .selectFrom('ticket_repository')
        .select(['worktreePath', 'branch'])
        .where('repositoryId', '=', id)
        .where('worktreePath', 'is not', null)
        .execute()
      const worktrees = worktreeRows
        .filter((row): row is { worktreePath: string, branch: string | null } => Boolean(row.worktreePath))

      const deleted = await repos.remove(id)
      if (!deleted)
        return { deleted: false, deletedProjectId: null, worktrees: [], repository: null }

      let deletedProjectId: string | null = null
      if (standaloneId) {
        const cleaned = await new Project(trx).removeStandalone(standaloneId)
        if (cleaned)
          deletedProjectId = standaloneId
      }

      return { deleted: true, deletedProjectId, worktrees, repository: current }
    })
  }

  async disableUnavailableWorkspaces(workspaceIds: readonly string[], updatedAt: string): Promise<void> {
    let query = this.db
      .updateTable('repository')
      .set({ enabled: 0, updatedAt })
      .where('enabled', '=', 1)
      .where('workspaceId', 'is not', null)
    if (workspaceIds.length)
      query = query.where('workspaceId', 'not in', [...workspaceIds])
    await query.execute()
  }

  async keepSingleEnabledPerRemote(previouslyEnabledIds: readonly string[], updatedAt: string): Promise<void> {
    const enabled = await this.db
      .selectFrom('repository')
      .selectAll()
      .where('enabled', '=', 1)
      .orderBy('createdAt')
      .orderBy('id')
      .execute()
    const preferred = new Set(previouslyEnabledIds)
    const keep = new Map<string, Selectable<DB['repository']>>()
    for (const row of enabled) {
      const remote = normalizeGitRemoteKey(row.remoteUrl)
      if (!remote)
        continue
      const current = keep.get(remote)
      if (!current || (!preferred.has(current.id) && preferred.has(row.id)))
        keep.set(remote, row)
    }
    const disabled = enabled
      .filter((row) => {
        const remote = normalizeGitRemoteKey(row.remoteUrl)
        return Boolean(remote) && keep.get(remote!)!.id !== row.id
      })
      .map(row => row.id)
    if (!disabled.length)
      return
    await this.db.updateTable('repository').set({ enabled: 0, updatedAt }).where('id', 'in', disabled).execute()
  }

  async rebindMovedThreads(workspaceIds: readonly string[], gitlabHost?: string): Promise<void> {
    const available = new Set(workspaceIds)
    await this.db.transaction().execute(async (trx) => {
      const groups = new Map<string, { channel: 'github' | 'gitlab', owners: Set<string>, displaced: Set<string> }>()
      for (const row of await new Repository(trx).listAll()) {
        if (!row.remoteUrl)
          continue
        let remote
        try {
          remote = parseRepositoryRemote(row.remoteUrl, gitlabHost)
        }
        catch {
          continue
        }
        const scope = remote.platform === 'github' ? `${remote.owner}/${remote.name}`.toLowerCase() : remote.webUrl
        const group = groups.get(scope) ?? { channel: remote.platform, owners: new Set<string>(), displaced: new Set<string>() }
        const isAvailable = row.workspaceId ? available.has(row.workspaceId) : true
        if (row.enabled && isAvailable)
          group.owners.add(row.projectId)
        else if (!row.enabled && !isAvailable)
          group.displaced.add(row.projectId)
        groups.set(scope, group)
      }
      for (const [scope, { channel, owners, displaced }] of groups) {
        const ownerIds = [...owners]
        const displacedIds = [...displaced].filter(id => !owners.has(id))
        if (ownerIds.length !== 1 || !displacedIds.length)
          continue
        const projectId = ownerIds[0]!
        const threads = trx
          .selectFrom('thread')
          .select('thread.id')
          .where('channelId', '=', channel)
          .where('kind', 'in', ['issue', 'pull'])
          .where('projectId', 'in', displacedIds)
          .where(eb => eb(eb.fn<number>('instr', ['refId', eb.val(`${scope}:`)]), '=', 1))
          .where(eb => eb.not(eb.exists(eb.selectFrom('ticket_thread').select('threadId').whereRef('threadId', '=', 'thread.id'))))
        await trx
          .updateTable('inbox')
          .set({ projectId })
          .where('threadId', 'in', threads)
          .where('projectId', 'in', displacedIds)
          .where('type', 'in', [storedRole.manager, storedRole.orchestrator])
          .where('origin', '=', 'channel')
          .where('kind', '=', 'trigger')
          .where('ticketId', 'is', null)
          .where('status', '=', 'pending')
          .where('readAt', 'is', null)
          .execute()
        await trx.updateTable('thread').set({ projectId }).where('id', 'in', threads).execute()
      }
    })
  }

  async upsertWorkspace(
    value: {
      id: string
      projectId: string
      workspaceId: string
      name: string
      slug?: string
      directory: string
      remoteUrl: string | null
      defaultBranch?: string | null
      sourceKind?: RepositorySourceKind
    },
    updatedAt: string,
  ): Promise<Selectable<DB['repository']>> {
    const existing = await this.findByWorkspace(value.workspaceId) ?? await this.findByDirectory(value.directory)
    const incomingRemote = value.remoteUrl?.trim() || null
    const remoteUrl = !incomingRemote ? null : existing?.remoteUrl?.trim() ? existing.remoteUrl : incomingRemote
    const slug = normalizeRepositorySlug(value.slug || value.name, value.id)
    const sourceKind: RepositorySourceKind = value.sourceKind ?? existing?.sourceKind ?? (remoteUrl ? 'clone' : 'local')
    if (existing) {
      const existingName = existing.name.trim()
      const existingDefaultBranch = existing.defaultBranch?.trim()
      return this.db
        .updateTable('repository')
        .set({
          name: existingName ? existing.name : value.name.trim(),
          workspaceId: value.workspaceId,
          directory: value.directory,
          remoteUrl,
          defaultBranch: existingDefaultBranch || value.defaultBranch?.trim() || null,
          updatedAt,
        })
        .where('id', '=', existing.id)
        .returningAll()
        .executeTakeFirstOrThrow()
    }
    return this.db
      .insertInto('repository')
      .values({
        id: value.id,
        projectId: value.projectId,
        name: value.name,
        slug,
        workspaceId: value.workspaceId,
        directory: value.directory,
        remoteUrl,
        defaultBranch: value.defaultBranch?.trim() || null,
        sourceKind,
        enabled: 1,
        monitorEnabled: 1,
        createdAt: updatedAt,
        updatedAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow()
  }
}
