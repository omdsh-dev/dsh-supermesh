import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-experimental-forge-session'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { Selectable } from 'kysely'
import type { GitProvider } from '@/channel/git'
import type { DB } from '@/database/types'
import { getServerContext } from 'dsh-h3/utils'
import { now } from '@/channel/_shared/primitives'
import { githubResource, hasGitCapability } from '@/channel/git'
import { db } from '@/database'
import { server } from '@/server'
import { githubEvidence, shellEvidence } from '@/service/forge.evidence'
import { git } from '@/service/git'
import { session } from '@/service/session'
import { defineService } from '@/utils/service'

type Ticket = Selectable<DB['ticket']>
type RepositoryRow = Selectable<DB['repository']>

const reconciled = new Set<string>()
const outsiders = new Set<string>()

export type BindResult
  = | { readonly ok: true }
    | { readonly ok: false, readonly reason: 'repository' | 'closed' | 'owned', readonly owner?: string }

export const forge = defineService({
  async observe(source: Session, event: SessionEvent): Promise<void> {
    if (event.type !== 'tool/result' && event.type !== 'turn/end')
      return
    if (outsiders.has(source.id))
      return
    try {
      const worker = await db.worker.findById(source.id)
      if (!worker) {
        outsiders.add(source.id)
        return
      }
      const ticket = await db.ticket.findById(worker.ticketId)
      if (!ticket || ['done', 'cancelled'].includes(ticket.status))
        return
      const project = await db.project.findById(ticket.projectId)
      if (!project?.enabled)
        return
      const repos = await ticketRepositories(ticket)
      const remoteRepos = repos.filter(repo => Boolean(repo.remoteUrl))
      if (!remoteRepos.length)
        return
      reconciled.add(ticket.id)
      const settled = event.type === 'turn/end'
      for (const item of remoteRepos) {
        const urls = await evidenceOf(source, item.repo, item.branch ?? worker.branch ?? null, settled, true)
        if (!urls.length)
          continue
        const bound = await attachToRepository(ticket, item.repo, urls)
        if (!bound.ok && bound.reason === 'owned')
          getServerContext<Context>(server).logger.warn('supermesh: forge binding for %s refused: change request already owned by %s', ticket.id, bound.owner)
      }
    }
    catch (error) {
      getServerContext<Context>(server).logger.warn('supermesh: forge binding failed for %s: %s', source.id, error instanceof Error ? error.message : String(error))
    }
  },
  async reconcile(): Promise<void> {
    for (const ticket of await db.ticket.listOpen()) {
      if (reconciled.has(ticket.id))
        continue
      if (ticket.status !== 'running' && ticket.status !== 'ready')
        continue
      reconciled.add(ticket.id)
      const worker = (await db.worker.listByTicket(ticket.id)).at(-1)
      const project = await db.project.findById(ticket.projectId)
      if (!worker || !project?.enabled)
        continue
      const repos = (await ticketRepositories(ticket)).filter(item => Boolean(item.repo.remoteUrl))
      if (!repos.length)
        continue
      const source = await session.instance(worker.id)
      if (!source)
        continue
      try {
        for (const item of repos) {
          const urls = await evidenceOf(source, item.repo, item.branch ?? worker.branch ?? null, true, false)
          if (urls.length)
            await attachToRepository(ticket, item.repo, urls)
        }
      }
      catch (error) {
        getServerContext<Context>(server).logger.warn('supermesh: forge backfill failed for %s: %s', ticket.id, error instanceof Error ? error.message : String(error))
      }
    }
  },
  async bind(ticketId: string, url: string, repositoryId?: string): Promise<BindResult> {
    const target = url.trim()
    if (!target)
      return { ok: false, reason: 'repository' }
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || ['done', 'cancelled'].includes(ticket.status))
      return { ok: false, reason: 'closed' }
    const project = await db.project.findById(ticket.projectId)
    if (!project?.enabled)
      return { ok: false, reason: 'repository' }
    const candidates = await candidateRepositories(ticket, repositoryId)
    for (const repo of candidates) {
      if (!(await changeRequestOf(repo, target)))
        continue
      return attachToRepository(ticket, repo, [target])
    }
    return { ok: false, reason: 'repository' }
  },
})

export function ownedChangeRequestUrls(entries: readonly { url: string, origin: string }[], repository: string | null): string[] {
  return entries
    .filter(entry => entry.origin === 'created' || entry.origin === 'discovered')
    .map(entry => entry.url)
    .filter(url => repository !== null && githubRepositoryOf(url) === repository)
}

async function ticketRepositories(ticket: Ticket): Promise<Array<{ repo: RepositoryRow, branch: string | null, prUrl: string | null, remoteUrl: string | null }>> {
  const attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
  if (attached.length) {
    const repos = await Promise.all(attached.map(async (row) => {
      const repo = await db.repository.findById(row.repositoryId)
      return repo ? { repo, branch: row.branch, prUrl: row.prUrl, remoteUrl: repo.remoteUrl } : undefined
    }))
    return repos.filter((item): item is NonNullable<typeof item> => item !== undefined)
  }
  const projectRepos = await db.repository.listEnabledByProject(ticket.projectId)
  return projectRepos.map(repo => ({ repo, branch: null, prUrl: ticket.prUrl, remoteUrl: repo.remoteUrl }))
}

async function candidateRepositories(ticket: Ticket, repositoryId?: string): Promise<RepositoryRow[]> {
  if (repositoryId) {
    const repo = await db.repository.findById(repositoryId)
    return repo && repo.projectId === ticket.projectId ? [repo] : []
  }
  const attached = await db.ticketRepository.listByTicket(ticket.id)
  const projectRepos = await db.repository.listByProject(ticket.projectId)
  const attachedIds = new Set(attached.map(item => item.repositoryId))
  return [
    ...projectRepos.filter(repo => attachedIds.has(repo.id)),
    ...projectRepos.filter(repo => !attachedIds.has(repo.id)),
  ]
}

async function evidenceOf(source: Session, repo: RepositoryRow, branch: string | null, settled: boolean, live: boolean): Promise<string[]> {
  const resolved = await git.resolveForRemote(repo.remoteUrl)
  if (!resolved)
    return []
  const { provider, channel: gitChannel, target } = resolved
  if (hasGitCapability(provider.capabilities, 'official_forge_session')) {
    const service = getServerContext<Context>(server).forgeSession
    const repository = target.repository
    const evidence = settled
      ? githubEvidence((await session.history(source.id)).events, repository)
      : { urls: [], branches: [], forks: [], pushed: false }
    if (live && service) {
      for (const entry of evidence.branches)
        await service.discoverBranch(source, entry.remote, entry.branch)
      if (evidence.pushed && branch && repo.remoteUrl)
        await service.discoverBranch(source, repo.remoteUrl, branch)
    }
    const official = service
      ? ownedChangeRequestUrls(service.changeRequests(source), repository)
      : []
    const urls = [...new Set([...official, ...evidence.urls])]
    if (urls.length)
      return urls
    if (provider.openChangeRequestsByHead) {
      for (const entry of [...evidence.branches, ...evidence.forks]) {
        const head = provider.remote(entry.remote, target.site)
        if (!head)
          continue
        const owner = head.repository.split('/')[0]!
        for (const url of await provider.openChangeRequestsByHead(gitChannel, repo.remoteUrl, entry.branch, undefined, owner).catch(() => [])) {
          if (!urls.includes(url))
            urls.push(url)
        }
      }
      if (evidence.pushed && branch) {
        for (const url of await provider.openChangeRequestsByHead(gitChannel, repo.remoteUrl, branch).catch(() => [])) {
          if (!urls.includes(url))
            urls.push(url)
        }
      }
    }
    return urls
  }
  if (!settled)
    return []
  const scope = provider.source(target)
  const { events } = await session.history(source.id)
  const evidence = shellEvidence(events)
  const urls = evidence.urls.filter(url => changeRequestScopeOf(provider, url, target.site) === scope)
  const branches = new Set(evidence.branches.map(entry => entry.branch))
  if (evidence.pushed && branch)
    branches.add(branch)
  if (provider.openChangeRequestsByHead) {
    for (const name of branches) {
      for (const url of await provider.openChangeRequestsByHead(gitChannel, repo.remoteUrl, name)) {
        if (!urls.includes(url))
          urls.push(url)
      }
    }
  }
  return urls
}

function githubRepositoryOf(url: string): string | null {
  try {
    const target = githubResource.parse(url)
    return target.kind === 'pull' ? target.repository : null
  }
  catch {
    return null
  }
}

function changeRequestScopeOf(provider: GitProvider, url: string, site: string): string | null {
  try {
    const target = provider.parse(url, site)
    return target.kind === 'pull' ? provider.source(target) : null
  }
  catch {
    return null
  }
}

async function changeRequestOf(repo: RepositoryRow, url: string): Promise<boolean> {
  const resolved = await git.resolveForRemote(repo.remoteUrl)
  if (!resolved)
    return false
  return changeRequestScopeOf(resolved.provider, url, resolved.target.site) === resolved.provider.source(resolved.target)
}

async function attachToRepository(ticket: Ticket, repo: RepositoryRow, urls: readonly string[]): Promise<BindResult> {
  if (!urls.length)
    return { ok: false, reason: 'repository' }
  const owned = new Set(await db.ticket.ownedPullRequestUrls(ticket.id))
  const pending = urls.filter(url => !owned.has(url))
  if (!pending.length)
    return { ok: true }
  let refusal: BindResult | undefined
  for (const url of pending) {
    const current = await db.ticket.findById(ticket.id)
    if (!current || ['done', 'cancelled'].includes(current.status))
      return { ok: false, reason: 'closed' }
    if (!(await changeRequestOf(repo, url))) {
      refusal = { ok: false, reason: 'repository' }
      continue
    }
    const existingOwners = await db.ticketRepository.listByPullRequest(url)
    let ownedByOther: string | undefined
    for (const ownerRow of existingOwners) {
      if (ownerRow.ticketId === current.id)
        continue
      const ownerTicket = await db.ticket.findById(ownerRow.ticketId)
      if (ownerTicket && ownerTicket.status !== 'cancelled') {
        ownedByOther = ownerTicket.id
        break
      }
    }
    if (ownedByOther) {
      refusal = { ok: false, reason: 'owned', owner: ownedByOther }
      continue
    }
    const threadId = await ensureThread(current, repo, url)
    if (!threadId) {
      refusal = { ok: false, reason: 'repository' }
      continue
    }
    const at = now()
    const claim = await db.ticket.claimPullRequest(current.id, threadId, url, at)
    if (!claim.ok) {
      refusal = claim
      continue
    }
    const existingRepoRow = await db.ticketRepository.find(current.id, repo.id)
    if (!existingRepoRow)
      await db.ticketRepository.attachMany(current.id, [repo.id], at)
    const nextPrState = existingRepoRow?.prState === 'merged' || existingRepoRow?.prState === 'closed'
      ? 'open'
      : (existingRepoRow?.prState ?? 'open')
    await db.ticketRepository.setPullRequest(current.id, repo.id, url, nextPrState, null, at)
  }
  return refusal ?? { ok: true }
}

async function ensureThread(ticket: Ticket, repo: RepositoryRow, url: string): Promise<string | null> {
  const resolved = await git.resolveForRemote(repo.remoteUrl)
  if (!resolved)
    return null
  const { provider, target: remoteTarget } = resolved
  const parsed = provider.parse(url, remoteTarget.site)
  if (parsed.kind !== 'pull' || provider.source(parsed) !== provider.source(remoteTarget))
    return null
  const refId = provider.threadRefId(parsed)
  const existing = await db.thread.findByRef(provider.id, refId)
  if (existing)
    return existing.id
  const at = now()
  return (await db.thread.record({
    id: `${provider.id}:${refId}`,
    channelId: provider.id,
    refId,
    kind: 'pull',
    title: `${provider.changeRequestLabel} ${provider.changeRequestSymbol}${parsed.number}`,
    url: provider.url(parsed),
    createdAt: at,
    updatedAt: at,
    projectId: ticket.projectId,
    triage: 'claimed',
    triagedAt: at,
  })).id
}
