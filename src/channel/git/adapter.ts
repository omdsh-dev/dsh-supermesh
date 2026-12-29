import type {
  ChannelIdentity,
  ChannelRow,
  CollectOutcome,
  DeliveryResult,
  ProjectRow,
  RepositoryRow,
  ResourceReaded,
  ThreadRow,
} from '@/channel/_shared/types'
import type {
  GitBindingPorts,
  GitChannelInstance,
  GitHttpMethod,
  GitMetadataResponse,
  GitPlatformId,
  GitProvider,
  GitResource,
  GitRunner,
  GitStreamOptions,
} from '@/channel/git/types'
import type { CollectContext, Cursor } from '@/service/courier.types'
import { ChannelError } from '@/channel/_shared/error'
import { POLL_INTERVAL_MIN } from '@/channel/_shared/poll'
import { array, record, text, timestamp } from '@/channel/_shared/primitives'
import { closeThread, recordThread } from '@/channel/_shared/thread'
import { createGitBinding } from '@/channel/git/binding'
import { runWithGitMonitorAccount } from '@/channel/git/github/runner'
import { db } from '@/database'
import { courier } from '@/service/courier'
import { git } from '@/service/git'
import { project as projects } from '@/service/project'

const SERVER_POLL_TTL_MS = 5 * 60_000

export class GitChannel implements GitChannelInstance {
  readonly id: GitPlatformId
  readonly category = 'git' as const
  readonly provider: GitProvider
  private readonly runner: GitRunner
  private readonly ports: GitBindingPorts
  private readonly probes = new Map<string, { at: number, identity: Promise<{ scope: string, environment: ChannelIdentity }> }>()
  private serverPoll: { at: number, seconds: number } | null = null

  constructor(provider: GitProvider, runner: GitRunner = provider.createRunner()) {
    this.id = provider.id
    this.provider = provider
    this.runner = runner
    this.ports = createGitBinding(provider, this)
  }

  site(): Promise<string> {
    return this.provider.site()
  }

  async request(
    site: string,
    path: string,
    signal?: AbortSignal,
    method: GitHttpMethod = 'GET',
    body?: Record<string, unknown>,
    headers?: Record<string, string>,
    authRole?: 'bot' | 'monitor',
  ): Promise<unknown> {
    signal?.throwIfAborted()
    return this.runner.request({ site, path, method, body, headers, ...(authRole ? { authRole } : {}), signal })
  }

  async requestMetadata(
    site: string,
    path: string,
    signal?: AbortSignal,
    headers?: Record<string, string>,
    authRole?: 'bot' | 'monitor',
  ): Promise<GitMetadataResponse> {
    signal?.throwIfAborted()
    const value = await this.runner.request({
      site,
      method: 'GET',
      path,
      withEtag: true,
      ...(headers ? { headers } : {}),
      ...(authRole ? { authRole } : {}),
      ...(signal ? { signal } : {}),
    })
    if (!value || typeof value !== 'object')
      throw new ChannelError('invalid_response')
    if (!('body' in value) || !('etag' in value || 'notModified' in value || 'pollInterval' in value || 'oauthScopes' in value)) {
      return {
        body: value,
        etag: null,
        pollInterval: null,
        oauthScopes: undefined,
        notModified: false,
      }
    }
    const meta = value as { body?: unknown, etag?: string | null, pollInterval?: number | null, oauthScopes?: string | null, notModified?: boolean }
    return {
      body: meta.body ?? null,
      etag: typeof meta.etag === 'string' ? meta.etag : null,
      pollInterval: typeof meta.pollInterval === 'number' ? meta.pollInterval : null,
      oauthScopes: typeof meta.oauthScopes === 'string' ? meta.oauthScopes : meta.oauthScopes === null ? null : undefined,
      notModified: meta.notModified === true,
    }
  }

  async pages(
    site: string,
    path: string,
    signal?: AbortSignal,
    options?: { since?: string, etag?: string },
  ): Promise<{ rows: ChannelRow[], etag: string | null, notModified: boolean }> {
    if (this.provider.conditionalFirstPageOnly) {
      const supports = Boolean(options?.since && this.provider.supportsUpdatedAfter?.(path))
      const stamp = supports ? `&updated_after=${encodeURIComponent(options!.since!)}` : ''
      return courier.pages(async (page) => {
        const url = `${path + (path.includes('?') ? '&' : '?')}per_page=100&page=${page}${stamp}`
        // Only send ETag on page 1; ETag applies to the collection representation, not subsequent pages.
        const headers = page === 1 && options?.etag ? { 'if-none-match': options.etag } : undefined
        const value = await this.requestMetadata(site, url, signal, headers)
        if (value.notModified)
          return { rows: [], notModified: true, etag: value.etag }
        return { rows: array(value.body).map(record), notModified: false, etag: value.etag }
      })
    }
    return courier.pages(async page => ({
      rows: array(await this.request(site, `${path + (path.includes('?') ? '&' : '?')}per_page=100&page=${page}`, signal)).map(record),
    }))
  }

  async repositories(projectId: string): Promise<{ project: ProjectRow, repos: RepositoryRow[] }> {
    const listItem = this.provider.requiresAvailableProject
      ? (await projects.list()).find(item => item.id === projectId)
      : undefined
    const row = this.provider.requiresAvailableProject
      ? listItem
      : await db.project.findById(projectId)
    if (!row)
      throw new ChannelError('unknown_repository')
    if (!row.enabled)
      throw new ChannelError('project_disabled')
    if (listItem && !listItem.available)
      throw new ChannelError('project_unavailable')
    const site = await this.site()
    const candidateRepos: readonly RepositoryRow[] = listItem
      ? listItem.repositories.filter(repo => repo.enabled && repo.available)
      : await db.repository.listEnabledByProject(projectId)
    const repos = candidateRepos.filter(repo => Boolean(this.provider.remote(repo.remoteUrl, site)))
    if (!repos.length)
      throw new ChannelError('unknown_repository')
    if (repos.length > 1) {
      const primary = await this.primaryIds(projectId)
      repos.sort((a, b) => Number(primary.has(b.id)) - Number(primary.has(a.id)))
    }
    return { project: row, repos }
  }

  private async primaryIds(projectId: string): Promise<Set<string>> {
    return new Set((await db.repository.listEnabled()).filter(repo => repo.projectId === projectId).map(repo => repo.id))
  }

  async project(projectId: string): Promise<ProjectRow> {
    const { project } = await this.repositories(projectId)
    return project
  }

  async bindingProject(site: string, repository: string): Promise<string | null> {
    const enabledProjects = new Set((await db.project.listEnabled()).map(project => project.id))
    const projectIds = new Set(
      (await db.repository.listEnabled())
        .filter(repo => enabledProjects.has(repo.projectId) && this.provider.remote(repo.remoteUrl, site)?.repository === repository)
        .map(repo => repo.projectId),
    )
    return projectIds.size === 1 ? [...projectIds][0]! : null
  }

  async projectForRepository(repository: string, site?: string, ticketProjectId?: string): Promise<ProjectRow> {
    const resolvedSite = site ?? await this.site()
    const match = async (name: string) => {
      const enabledProjects = await db.project.listEnabled()
      const byId = new Map(enabledProjects.map(project => [project.id, project]))
      const repos = (await db.repository.listEnabled()).filter((repo) => {
        if (!byId.has(repo.projectId))
          return false
        const remote = this.provider.remote(repo.remoteUrl, resolvedSite)
        return Boolean(remote && (this.provider.source(remote) === name || remote.repository === name))
      })
      const matchedIds = new Set(repos.map(repo => repo.projectId))
      if (ticketProjectId !== undefined && matchedIds.size === 1 && !matchedIds.has(ticketProjectId)) {
        const project = byId.get(ticketProjectId)
        const members = await db.repository.listEnabledByProject(ticketProjectId)
        if (!project || !repos.some(repo => members.some(member => member.id === repo.id)))
          throw new ChannelError('scope_denied')
        return [project]
      }
      return [...matchedIds].map(id => byId.get(id)!)
    }
    let matches = await match(repository)
    if (!matches.length && this.provider.canonicalRepository) {
      const canonical = await this.provider.canonicalRepository(this, resolvedSite, repository)
      if (canonical)
        matches = await match(canonical)
    }
    if (matches.length !== 1)
      throw new ChannelError(matches.length ? 'ambiguous_repository' : 'unknown_repository')
    return matches[0]!
  }

  async scopesOf(project: ProjectRow): Promise<string[]> {
    if (!project.monitorEnabled)
      return []
    const site = await this.site()
    let repos: readonly RepositoryRow[]
    if (this.provider.requiresAvailableProject) {
      const current = 'available' in project && 'repositories' in project
        ? project as Awaited<ReturnType<typeof projects.list>>[number]
        : (await projects.list()).find(row => row.id === project.id)
      if (!current || !current.available || !current.monitorEnabled)
        return []
      repos = current.repositories.filter(repo => repo.enabled && repo.monitorEnabled && repo.available)
    }
    else {
      repos = (await db.repository.listEnabledByProject(project.id)).filter(repo => repo.monitorEnabled)
    }
    const primary = await this.primaryIds(project.id)
    const scopes = new Set<string>()
    for (const repo of repos) {
      if (!primary.has(repo.id))
        continue
      const target = this.provider.remote(repo.remoteUrl, site)
      if (target)
        scopes.add(this.provider.source(target))
    }
    return [...scopes]
  }

  async probe(projectId: string, signal?: AbortSignal, scope?: string): Promise<ChannelIdentity> {
    return (await this.probeRepository(projectId, scope, signal)).environment
  }

  async probeRepository(projectId: string, scope?: string, signal?: AbortSignal) {
    const { repos } = await this.repositories(projectId)
    const site = await this.site()
    const repo = repos.find(row => !scope || this.provider.source(this.provider.remote(row.remoteUrl, site)!) === scope)
    if (!repo)
      throw new ChannelError('unknown_repository')
    const key = JSON.stringify([projectId, repo.id, site, repo.remoteUrl])
    const ttl = this.provider.probeTtlMs
    if (!ttl)
      return this.verify(repo, site, signal)
    const cached = this.probes.get(key)
    if (cached && Date.now() - cached.at < ttl)
      return cached.identity
    const pending = this.verify(repo, site, signal)
    const entry = { at: Date.now(), identity: pending }
    this.probes.set(key, entry)
    pending.catch(() => {
      // Evict rejected probe immediately so the next cycle retries instead of caching failures.
      if (this.probes.get(key) === entry)
        this.probes.delete(key)
    })
    return pending
  }

  private async verify(repo: RepositoryRow, site: string, signal?: AbortSignal) {
    const channel = await db.channel.findById(this.provider.id)
    if (!channel?.enabled)
      throw new ChannelError('channel_disabled')
    const target = this.provider.remote(repo.remoteUrl, site)!
    const bots = (await db.channelAccount.findByRole(this.provider.id, 'bot')).filter(account => account.status === 'online')
    let accountRow: ChannelRow
    if (this.provider.id === 'github') {
      const userMeta = await this.requestMetadata(site, 'user', signal, undefined, 'bot')
      accountRow = record(userMeta.body)
      if (userMeta.oauthScopes)
        await db.sourceState.set('github', 'token_scopes', userMeta.oauthScopes, new Date().toISOString()).catch(() => undefined)
      else if (userMeta.oauthScopes === null)
        await db.sourceState.remove('github', 'token_scopes').catch(() => undefined)
    }
    else {
      accountRow = record(await this.request(site, 'user', signal, 'GET', undefined, undefined, 'bot'))
    }
    const verified = this.provider.parseIdentity(accountRow)
    if (
      !bots.some(bot => bot.name.toLowerCase() === verified.login.toLowerCase())
      || (this.provider.verifyAccountActive && !this.provider.verifyAccountActive(accountRow))
    ) {
      throw new ChannelError('account_mismatch')
    }
    const repoRow = await this.provider.fetchRepository(this, site, target.repository, signal)
    const { canonical, repositoryId, defaultBranch } = await this.provider.verifyRepository(this, site, target, repoRow, repo)
    const scope = this.provider.source({ site, repository: canonical })
    const result: ChannelIdentity = {
      providerId: verified.providerId,
      login: verified.login,
      repositoryId,
      ...(defaultBranch !== null ? { defaultBranch } : this.provider.id === 'github' ? { defaultBranch: null } : {}),
    }
    const previous = await courier.state<ChannelIdentity>(this.provider.id, scope, 'verified_environment')
    if (previous && (previous.providerId !== result.providerId || previous.repositoryId !== result.repositoryId))
      throw new ChannelError('environment_identity_changed')
    await courier.record(this.provider.id, scope, 'verified_environment', result)
    return { scope, environment: result }
  }

  async stream(input: GitStreamOptions): Promise<void> {
    if (this.provider.conditionalFirstPageOnly) {
      await courier.stream({
        channel: this.provider.id,
        scope: input.scope,
        name: input.name,
        initial: this.provider.initialCursor(input.baseline),
        read: (cursor: Cursor) => this.pages(input.site, input.path, input.signal, { since: cursor.since, etag: cursor.etag ?? undefined }),
        advance: (cursor, rows, startedAt) => this.provider.advanceCursor(cursor, rows, startedAt),
        accept: input.accept,
        signal: input.signal,
      })
      return
    }
    await courier.stream({
      channel: this.provider.id,
      scope: input.scope,
      name: input.name,
      initial: this.provider.initialCursor(input.baseline),
      read: async (cursor: Cursor) => {
        const useSince = input.useSince !== false
        const separator = input.path.includes('?') ? '&' : '?'
        if (!useSince) {
          return courier.pages(async (page) => {
            const headers = page === 1 && cursor.etag ? { 'If-None-Match': cursor.etag } : undefined
            const value = await this.requestMetadata(input.site, `${input.path}${separator}per_page=100&page=${page}`, input.signal, headers)
            if (value.notModified)
              return { rows: [], notModified: true, etag: cursor.etag ?? value.etag }
            const rows = array(value.body).map(record)
            // Only keep ETag when the entire collection fits on page 1; multi-page streams must check page 2+.
            const etag = page === 1 && rows.length < 100 ? value.etag : null
            return { rows, notModified: false, etag }
          })
        }
        // Send If-None-Match only when cursor `since` has not moved since the ETag was captured.
        const conditional: Record<string, string> | undefined = cursor.etag && cursor.etagSince === cursor.since
          ? { 'If-None-Match': cursor.etag }
          : undefined
        const value = await this.requestMetadata(input.site, `${input.path}${separator}since=${encodeURIComponent(cursor.since)}&per_page=100`, input.signal, conditional)
        if (value.notModified)
          return { rows: [], notModified: true, etag: cursor.etag ?? value.etag }
        return { rows: array(value.body).map(record), notModified: false, etag: value.etag }
      },
      advance: (cursor, rows, startedAt) => this.provider.advanceCursor(cursor, rows, startedAt),
      accept: input.accept,
      signal: input.signal,
    })
  }

  async ensureThread(target: GitResource, row: ChannelRow, projectId: string | null): Promise<ThreadRow> {
    const url = this.provider.topicUrl ? this.provider.topicUrl(row) : text(row.html_url ?? row.web_url)
    return recordThread({
      channel: this.provider.id,
      refId: this.provider.threadRefId(target),
      kind: target.kind,
      title: text(row.title),
      url,
      createdAt: timestamp(row.created_at),
      updatedAt: timestamp(row.updated_at),
      projectId,
    })
  }

  async threadClosed(projectId: string, thread: ThreadRow, outcome: 'merged' | 'closed', at: string): Promise<void> {
    await closeThread({
      channel: this.provider.id,
      projectId,
      thread,
      outcome,
      at,
      closeIssue: async (url) => {
        const target = this.provider.parse(url, await this.site())
        if (target.kind !== 'issue')
          return
        await this.provider.closeIssue(this, target)
      },
    })
  }

  async read(value: string, offset = 0, limit = 50, signal?: AbortSignal): Promise<ResourceReaded> {
    const site = await this.site()
    const target = this.provider.parse(value, site)
    const project = await this.projectForRepository(this.provider.source(target), site)
    await this.probe(project.id, signal)
    const main = record(await this.request(target.site, this.provider.apiRoot(target), signal))
    this.provider.validateTopic(main, target)
    const items = [this.provider.item(main, target.kind, target)]
    const comments = (await this.pages(target.site, this.provider.commentsPath(target), signal)).rows
    for (const row of comments)
      items.push(this.provider.item(row, 'comment', target))
    if (this.provider.readExtraStreams) {
      const extra = await this.provider.readExtraStreams(this, target, signal)
      items.push(...extra)
    }
    items.splice(1, items.length - 1, ...items.slice(1).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)))
    return { ...courier.page(items, offset, limit), next_resource: null }
  }

  async normalize(value: string): Promise<string> {
    return this.provider.url(this.provider.parse(value, await this.site()))
  }

  async readable(value: string): Promise<boolean> {
    try {
      await this.normalize(value)
      return true
    }
    catch {
      return false
    }
  }

  harvest(signal?: AbortSignal): Promise<CollectOutcome[]> {
    return courier.harvest(this.ports.collector, signal)
  }

  async collect(projectId: string, branch?: string, signal?: AbortSignal): Promise<CollectOutcome> {
    if (this.id === 'github') {
      const resolved = await git.resolveProjectMonitorAccount(projectId)
      return runWithGitMonitorAccount(resolved.accountId, () => courier.collect(this.ports.collector, projectId, branch, signal))
    }
    return courier.collect(this.ports.collector, projectId, branch, signal)
  }

  async collectProject(context: CollectContext, signal?: AbortSignal): Promise<void> {
    if (this.id === 'github') {
      const resolved = await git.resolveProjectMonitorAccount(context.projectId)
      return runWithGitMonitorAccount(resolved.accountId, () => this.provider.collectProject(this, context, this.ports, signal))
    }
    return this.provider.collectProject(this, context, this.ports, signal)
  }

  publish(inboxId: string, signal?: AbortSignal): Promise<DeliveryResult> {
    return courier.publish(this.ports.delivery, inboxId, signal)
  }

  flush(signal?: AbortSignal): Promise<({ id: string } & DeliveryResult)[]> {
    return courier.flush(this.ports.delivery, signal)
  }

  async pollInterval(signal?: AbortSignal): Promise<number> {
    if (!this.provider.fetchPollInterval)
      return POLL_INTERVAL_MIN
    if (this.serverPoll && Date.now() - this.serverPoll.at < SERVER_POLL_TTL_MS)
      return this.serverPoll.seconds
    try {
      const seconds = await this.provider.fetchPollInterval(this, signal)
      this.serverPoll = { at: Date.now(), seconds: seconds ?? POLL_INTERVAL_MIN }
    }
    catch (error) {
      if (signal?.aborted)
        throw error
      this.serverPoll = { at: Date.now(), seconds: POLL_INTERVAL_MIN }
    }
    return this.serverPoll.seconds
  }

  pollIntervalSeconds(): number {
    return this.serverPoll?.seconds ?? POLL_INTERVAL_MIN
  }

  invalidateIdentity(): void {
    this.probes.clear()
  }
}

export function createGitChannel(provider: GitProvider, runner?: GitRunner): GitChannelInstance {
  return new GitChannel(provider, runner)
}
