import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-experimental-forge-session'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { Kysely, Selectable } from 'kysely'
import type { GitProvider } from '@/channel/git'
import type { CiState, DB, PullRequestState } from '@/database/types'
import { getServerContext } from 'dsh-h3/utils'
import { now } from '@/channel/_shared/primitives'
import { githubResource, hasGitCapability } from '@/channel/git'
import { db } from '@/database'
import { Thread } from '@/database/models/thread'
import { Ticket } from '@/database/models/ticket'
import { TicketRepository } from '@/database/models/ticket-repository'
import { server } from '@/server'
import { githubEvidence, shellEvidence } from '@/service/forge.evidence'
import { git } from '@/service/git'
import { session } from '@/service/session'
import { defineService } from '@/utils/service'

type TicketRow = Selectable<DB['ticket']>
type RepositoryRow = Selectable<DB['repository']>

const reconciled = new Set<string>()
const outsiders = new Set<string>()
const CLOSED_TICKET_STATUS = new Set(['done', 'cancelled'])

export type BindResult
  = | { readonly ok: true }
    | { readonly ok: false, readonly reason: 'repository' | 'closed' | 'owned', readonly owner?: string }

export interface BindEntry {
  url: string
  repositoryId?: string
}

interface ResolvedChangeRequest {
  url: string
  repo: RepositoryRow
  providerId: string
  refId: string
  threadTitle: string
  threadUrl: string
}

interface ChangeRequestFacts {
  state: PullRequestState | null
  ciState: CiState | null
  mergedAt: string | null
  mergeMethod: string | null
}

class BindAbort extends Error {
  constructor(readonly result: BindResult) {
    super('bind_aborted')
  }
}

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
        const urls = await evidenceOf(source, item.repo, item.branch ?? null, settled, true)
        if (!urls.length)
          continue
        const bound = await bindChangeRequests(ticket.id, urls.map(url => ({ url, repositoryId: item.repo.id })), { allowTakeover: false })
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
          const urls = await evidenceOf(source, item.repo, item.branch ?? null, true, false)
          if (urls.length)
            await bindChangeRequests(ticket.id, urls.map(url => ({ url, repositoryId: item.repo.id })), { allowTakeover: false })
        }
      }
      catch (error) {
        getServerContext<Context>(server).logger.warn('supermesh: forge backfill failed for %s: %s', ticket.id, error instanceof Error ? error.message : String(error))
      }
    }
  },
  async bind(ticketId: string, url: string, repositoryId?: string): Promise<BindResult> {
    return bindChangeRequests(ticketId, [{ url, repositoryId }], { allowTakeover: true })
  },
  async bindMany(ticketId: string, entries: readonly BindEntry[]): Promise<BindResult> {
    return bindChangeRequests(ticketId, entries, { allowTakeover: true })
  },
})

export function ownedChangeRequestUrls(entries: readonly { url: string, origin: string }[], repository: string | null): string[] {
  return entries
    .filter(entry => entry.origin === 'created' || entry.origin === 'discovered')
    .map(entry => entry.url)
    .filter(url => repository !== null && githubRepositoryOf(url) === repository)
}

async function ticketRepositories(ticket: TicketRow): Promise<Array<{ repo: RepositoryRow, branch: string | null, prUrl: string | null, remoteUrl: string | null }>> {
  const attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id)
  if (attached.length) {
    const repos = await Promise.all(attached.map(async (row) => {
      const repo = await db.repository.findById(row.repositoryId)
      return repo ? { repo, branch: row.branch, prUrl: row.prUrl, remoteUrl: repo.remoteUrl } : undefined
    }))
    return repos.filter((item): item is NonNullable<typeof item> => item !== undefined)
  }
  const projectRepos = await db.repository.listEnabledByProject(ticket.projectId)
  return projectRepos.map(repo => ({ repo, branch: null, prUrl: null, remoteUrl: repo.remoteUrl }))
}

async function candidateRepositories(ticket: TicketRow, repositoryId?: string): Promise<RepositoryRow[]> {
  const projectRepos = await db.repository.listByProject(ticket.projectId)
  if (repositoryId)
    return projectRepos.filter(repo => repo.id === repositoryId)
  const attached = await db.ticketRepository.listByTicket(ticket.id)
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

async function resolveChangeRequest(repo: RepositoryRow, url: string): Promise<ResolvedChangeRequest | null> {
  const resolved = await git.resolveForRemote(repo.remoteUrl)
  if (!resolved)
    return null
  const { provider, target: remoteTarget } = resolved
  let parsed
  try {
    parsed = provider.parse(url, remoteTarget.site)
  }
  catch {
    return null
  }
  if (parsed.kind !== 'pull' || provider.source(parsed) !== provider.source(remoteTarget))
    return null
  const refId = provider.threadRefId(parsed)
  return {
    url,
    repo,
    providerId: provider.id,
    refId,
    threadTitle: `${provider.changeRequestLabel} ${provider.changeRequestSymbol}${parsed.number}`,
    threadUrl: provider.url(parsed),
  }
}

async function bindChangeRequests(ticketId: string, entries: readonly BindEntry[], options: { allowTakeover: boolean }): Promise<BindResult> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket || CLOSED_TICKET_STATUS.has(ticket.status))
    return { ok: false, reason: 'closed' }
  const project = await db.project.findById(ticket.projectId)
  if (!project?.enabled)
    return { ok: false, reason: 'repository' }
  const resolvedEntries: ResolvedChangeRequest[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    const target = entry.url.trim()
    if (!target)
      return { ok: false, reason: 'repository' }
    const candidates = await candidateRepositories(ticket, entry.repositoryId)
    let resolved: ResolvedChangeRequest | null = null
    for (const repo of candidates) {
      resolved = await resolveChangeRequest(repo, target)
      if (resolved)
        break
    }
    if (!resolved)
      return { ok: false, reason: 'repository' }
    const key = `${resolved.repo.id}|${target}`
    if (seen.has(key))
      continue
    seen.add(key)
    resolvedEntries.push(resolved)
  }
  if (!resolvedEntries.length)
    return { ok: true }
  try {
    await db.transaction().execute(async (trx) => {
      const current = await new Ticket(trx).findById(ticketId)
      if (!current || CLOSED_TICKET_STATUS.has(current.status))
        throw new BindAbort({ ok: false, reason: 'closed' })
      const owned = new Set(await new Ticket(trx).ownedPullRequestUrls(ticketId))
      const at = now()
      for (const entry of resolvedEntries) {
        if (owned.has(entry.url))
          continue
        const ticketModel = new Ticket(trx)
        const repoModel = new TicketRepository(trx)
        const threadModel = new Thread(trx)
        const existingThread = await threadModel.findByRef(entry.providerId, entry.refId)
        const thread = existingThread ?? await threadModel.record({
          id: `${entry.providerId}:${entry.refId}`,
          channelId: entry.providerId,
          refId: entry.refId,
          kind: 'pull',
          title: entry.threadTitle,
          url: entry.threadUrl,
          createdAt: at,
          updatedAt: at,
          projectId: current.projectId,
          triage: 'claimed',
          triagedAt: at,
        })
        const claim = await ticketModel.claimPullRequest(ticketId, thread.id, entry.url, at, { allowEndedOwner: options.allowTakeover })
        if (!claim.ok)
          throw new BindAbort(claim)
        let repoRow = await repoModel.find(ticketId, entry.repo.id)
        if (!repoRow) {
          await repoModel.attachMany(ticketId, [entry.repo.id], at)
          repoRow = await repoModel.find(ticketId, entry.repo.id)
        }
        const facts = await changeRequestFacts(trx, thread, entry.url)
        const sameRequest = repoRow?.prUrl === entry.url
        const nextPrState: PullRequestState = facts.state ?? (sameRequest ? repoRow?.prState : null) ?? 'open'
        const nextCiState = facts.ciState ?? (sameRequest ? repoRow?.ciState : null) ?? null
        await repoModel.setPullRequest(ticketId, entry.repo.id, entry.url, nextPrState, nextCiState, at)
        if (facts.state === 'merged' || facts.state === 'closed') {
          await repoModel.setStatus(ticketId, entry.repo.id, facts.state, at, {
            mergeMethod: facts.mergeMethod ?? repoRow?.mergeMethod ?? null,
            mergedAt: facts.state === 'merged' ? (facts.mergedAt ?? at) : null,
            mergeError: null,
          })
        }
        owned.add(entry.url)
      }
    })
  }
  catch (error) {
    if (error instanceof BindAbort)
      return error.result
    throw error
  }
  return { ok: true }
}

async function changeRequestFacts(trx: Kysely<DB>, thread: Selectable<DB['thread']>, url: string): Promise<ChangeRequestFacts> {
  const [closedRow, links] = await Promise.all([
    trx.selectFrom('source_state').select('value').where('channelId', '=', thread.channelId).where('name', '=', `thread_closed:${thread.id}`).executeTakeFirst(),
    trx.selectFrom('ticket_repository').selectAll().where('prUrl', '=', url).orderBy('updatedAt', 'desc').execute(),
  ])
  const closed = parseClosedState(closedRow?.value)
  const settled = links.find(row => settledStateOf(row) !== null)
  const state = closed?.outcome ?? (settled ? settledStateOf(settled) : null) ?? links.find(row => row.prState)?.prState ?? null
  const ciState = links.find(row => row.ciState !== null)?.ciState ?? null
  const mergedAt = state === 'merged'
    ? (closed?.outcome === 'merged' ? closed.at : (settled?.mergedAt ?? links.find(row => row.mergedAt)?.mergedAt ?? null))
    : null
  const mergeMethod = settled?.mergeMethod ?? links.find(row => row.mergeMethod)?.mergeMethod ?? null
  return { state, ciState, mergedAt, mergeMethod }
}

function parseClosedState(value: string | undefined): { at: string, outcome: 'merged' | 'closed' } | undefined {
  if (!value)
    return undefined
  try {
    const parsed = JSON.parse(value) as { at?: unknown, outcome?: unknown }
    if ((parsed.outcome === 'merged' || parsed.outcome === 'closed') && typeof parsed.at === 'string')
      return { at: parsed.at, outcome: parsed.outcome }
  }
  catch {}
  return undefined
}

function settledStateOf(row: Selectable<DB['ticket_repository']>): 'merged' | 'closed' | null {
  if (row.prState === 'merged' || row.status === 'merged')
    return 'merged'
  if (row.prState === 'closed' || row.status === 'closed')
    return 'closed'
  return null
}
