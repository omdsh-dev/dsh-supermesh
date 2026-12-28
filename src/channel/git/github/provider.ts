import type { ChannelItem, ChannelRow } from '@/channel/_shared/types'
import type {
  GitBindingPorts,
  GitCapability,
  GitProvider,
  GitRemotePort,
  GitResource,
  GitVerifiedAccount,
} from '@/channel/git/types'
import type { CollectContext, Cursor } from '@/service/courier.types'
import { ChannelError } from '@/channel/_shared/error'
import { githubMentioned, githubMentionTargets } from '@/channel/_shared/mention'
import { identity, now, number, record, text, timestamp } from '@/channel/_shared/primitives'
import { bindThreads } from '@/channel/_shared/thread'
import { isSettledChangeRequest } from '@/channel/git/change-request'
import { githubCi, githubPull } from '@/channel/git/github/ci'
import { githubReply } from '@/channel/git/github/reply'
import { GITHUB_SITE, githubResource } from '@/channel/git/github/resource'
import { ExecFileGhRunner } from '@/channel/git/github/runner'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { authorization } from '@/service/authorization'
import { courier } from '@/service/courier'

const CAPABILITIES: ReadonlySet<GitCapability> = new Set([
  'device_auth',
  'token_auth',
  'poll_interval',
  'repo_rename',
  'official_forge_session',
  'branch_ci_gate',
  'auto_merge_default_cli',
  'review_stream',
])

async function collectPullRequest(remote: GitRemotePort, projectId: string, threadId: string, prNumber: number, signal?: AbortSignal): Promise<void> {
  try {
    const result = await githubPull.collect(remote, projectId, threadId, signal)
    if (!result.ok)
      throw new ChannelError(result.reason!, undefined, result.location ?? `pull:${prNumber}`)
  }
  catch (error) {
    if (error instanceof ChannelError && !error.location)
      error.location = `pull:${prNumber}`
    throw error
  }
}

export const githubProvider: GitProvider = {
  id: 'github',
  category: 'git',
  name: 'GitHub',
  defaultHost: GITHUB_SITE,
  capabilities: CAPABILITIES,
  authMethods: ['device', 'token'],
  uiCapabilities: {
    customHost: false,
    allowHttp: false,
    deviceAuth: true,
    tokenAuth: true,
    pollInterval: true,
  },
  credentialRef: 'SUPERMESH_GITHUB_TOKEN',
  legacyCredentialRef: 'NEXUS_GITHUB_TOKEN',
  cliName: 'gh',
  cliConfigFile: 'hosts.yml',
  cliEnv: {
    configEnv: 'GH_CONFIG_DIR',
    hostEnv: 'GH_HOST',
  },
  authDevicePaths: ['/login/device'],
  authAllowedPaths: ['/login/device', '/login/device/code', '/login/oauth/access_token'],
  detailErrors: false,
  skipReasons: [],
  changeRequestLabel: 'PR',
  changeRequestSymbol: '#',
  probeTtlMs: 10 * 60_000,
  normalizeSite(host?: string | null): string {
    let url: URL
    try {
      url = new URL(host ?? GITHUB_SITE)
    }
    catch {
      throw new TypeError('invalid_channel_host')
    }
    if (url.protocol !== 'https:' || url.origin !== GITHUB_SITE || url.username || url.password || url.search || url.hash || url.pathname !== '/')
      throw new TypeError('invalid_channel_host')
    return url.origin
  },
  noreplyEmail(login: string, providerId = ''): string {
    const name = login.trim()
    const id = providerId.trim()
    if (!name || !/^\d+$/.test(id))
      return ''
    return `${id}+${name}@users.noreply.github.com`
  },
  verificationRequest(_site: URL, token: string) {
    return {
      endpoint: new URL('https://api.github.com/user'),
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
      },
    }
  },
  parseIdentity(account: ChannelRow): GitVerifiedAccount {
    return {
      providerId: identity(account.id),
      login: text(account.login),
      avatar: null,
    }
  },
  hostsConfig(_site: string, token: string, login: string): string {
    return JSON.stringify(token ? { 'github.com': { oauth_token: token, user: login, git_protocol: 'https' } } : {})
  },
  gitCredentialHelper(_site: string, cliPath = 'gh'): string {
    return `!${cliPath} auth git-credential`
  },
  gitInsteadOf(): readonly [string, string][] {
    return [
      [`${GITHUB_SITE}/`, 'git@github.com:'],
      [`${GITHUB_SITE}/`, 'ssh://git@github.com/'],
    ]
  },
  createRunner: () => new ExecFileGhRunner(),
  site: async () => GITHUB_SITE,
  remote: url => githubResource.remote(url),
  parse: value => githubResource.parse(value),
  source: target => githubResource.source(target),
  url: target => githubResource.url(target),
  apiRoot: target => githubResource.apiRoot(target),
  commentsPath: target => githubResource.commentsPath(target),
  threadRefId: target => githubResource.threadRefId(target),
  deliveryComments: (remote, target, signal) => githubReply.comments(remote, target, signal),
  postReply: (remote, target, body, reply, signal) => githubReply.reply(remote, target, body, reply, signal),
  validateTopic: (row, target) => githubResource.validate(row, target),
  item: (row, kind) => githubResource.item(row, kind),
  fetchRepository: async (remote, site, repository, signal) => record(await remote.request(site, `repos/${repository}`, signal)),
  async verifyRepository(_remote, _site, target, repoRow, repository) {
    const canonical = githubResource.renamed(target.repository, text(repoRow.full_name)) ?? target.repository
    if (canonical !== target.repository) {
      // Follow GitHub repo rename/transfer so probe and scope resolution stay aligned.
      await db.repository.setRemoteUrl(repository.id, `${GITHUB_SITE}/${canonical}`, now())
      await db.sourceState.renameScope('github', target.repository, canonical, now())
      await courier.record('github', canonical, 'repository_renamed', { from: target.repository, to: canonical })
    }
    return {
      canonical,
      repositoryId: identity(repoRow.id),
      defaultBranch: typeof repoRow.default_branch === 'string' ? repoRow.default_branch : null,
    }
  },
  async canonicalRepository(remote, site, repository, signal) {
    try {
      const repoRow = record(await remote.request(site, `repos/${repository}`, signal))
      return githubResource.renamed(repository, text(repoRow.full_name))
    }
    catch {
      return null
    }
  },
  async fetchPollInterval(remote, signal) {
    const value = await remote.requestMetadata(GITHUB_SITE, 'notifications?per_page=1', signal)
    return value.pollInterval ?? null
  },
  async readExtraStreams(remote, target, signal) {
    if (target.kind !== 'pull')
      return []
    const root = `repos/${target.repository}`
    const items: ChannelItem[] = []
    for (const row of (await remote.pages(target.site, `${root}/pulls/${target.number}/reviews`, signal)).rows)
      items.push(githubResource.item(row, 'review'))
    for (const row of (await remote.pages(target.site, `${root}/pulls/${target.number}/comments`, signal)).rows)
      items.push(githubResource.item(row, 'review_comment'))
    return items
  },
  actor: row => text(record(row.user).login),
  authorId: row => record(row.user).id != null ? identity(record(row.user).id) : null,
  human(row, bots) {
    const author = record(row.user)
    const name = text(author.login)
    return author.type !== 'Bot' && !name.endsWith('[bot]') && !bots.some(bot => bot.name.toLowerCase() === name.toLowerCase())
  },
  async admin(row) {
    const author = record(row.user)
    const login = text(author.login)
    const accounts = await db.channelAccount.findByChannel('github')
    if (author.type !== 'User' || login.endsWith('[bot]') || accounts.some(account => account.role === 'bot' && account.name.toLowerCase() === login.toLowerCase()))
      return false
    return administrator.isAdministrator('github', login)
  },
  body: row => typeof row.body === 'string' ? row.body : typeof row.state === 'string' ? row.state : '',
  deliveryBody: row => typeof row.body === 'string' ? row.body : '',
  commentUrl(row, target) {
    const url = text(row.html_url)
    const remote = githubResource.parse(url)
    if (remote.repository !== target.repository || remote.number !== target.number)
      throw new ChannelError('managed_comment_mismatch')
    return url
  },
  topicUrl: row => text(row.html_url),
  topicNumber: row => number(row.number),
  ingestUrl: row => text(row.html_url),
  ref: row => row.head ? text(record(row.head).ref) : null,
  at: (row, kind) => kind === 'close' ? timestamp(row.closed_at ?? row.updated_at ?? row.created_at) : timestamp(row.created_at ?? row.submitted_at),
  createdAt: row => timestamp(row.created_at ?? row.submitted_at),
  mentioned: githubMentioned,
  mentionedOthers: (body, bots) => githubMentionTargets(body, bots).mentionedOthers,
  async onSubscribedTicket(ticket) {
    if (ticket.status !== 'ready' || ticket.paused)
      return
    const decision = await authorization.recheck(ticket.id)
    if (!decision.allowed) {
      await authorization.notifyDenied(ticket.id, decision)
      return
    }
    await db.worker.queue(ticket.id, ticket.projectId, undefined, false, 'human').catch(() => undefined)
  },
  initialCursor: (baseline: string): Cursor => ({ since: baseline }),
  advanceCursor(cursor: Cursor, rows: ChannelRow[]): Cursor {
    // Reviews only carry `submitted_at`; never advance on empty to avoid skipping mid-window items.
    const newest = Math.max(...rows.map(row => Date.parse(timestamp(row.updated_at ?? row.submitted_at ?? row.created_at))).filter(Number.isFinite))
    const moved = Number.isFinite(newest) ? new Date(newest - 5_000).toISOString() : cursor.since
    const since = moved > cursor.since ? moved : cursor.since
    return { since, etagSince: cursor.since }
  },
  async collectProject(remote: GitRemotePort, context: CollectContext, ports: GitBindingPorts, signal?: AbortSignal): Promise<void> {
    const repo = context.scope
    const { attempt, fail, baseline, environment } = context
    const owner = await remote.bindingProject(GITHUB_SITE, repo)
    if (owner)
      await bindThreads({ channel: 'github', refPrefix: `${repo}:`, projectId: owner })
    await attempt('topics', () => remote.stream({
      site: GITHUB_SITE,
      scope: repo,
      name: 'topics',
      path: `repos/${repo}/issues?state=all&sort=updated&direction=asc`,
      baseline,
      accept: async (row) => {
        const target: GitResource = { site: GITHUB_SITE, repository: repo, number: number(row.number), kind: row.pull_request ? 'pull' : 'issue' }
        githubResource.validate(row, target)
        const thread = await remote.ensureThread(target, row, owner)
        const kind = target.kind === 'issue' && row.state === 'closed' ? 'close' : 'open'
        await courier.ingest(ports.ingestor, thread, row, kind, baseline, kind)
        if (target.kind === 'pull')
          await collectPullRequest(remote, context.projectId, thread.id, target.number, signal)
      },
      signal,
    }))
    await attempt('comments', () => remote.stream({
      site: GITHUB_SITE,
      scope: repo,
      name: 'comments',
      path: `repos/${repo}/issues/comments?sort=updated&direction=asc`,
      baseline,
      accept: async (row) => {
        const match = /^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/.exec(text(row.issue_url))
        if (!match || match[1]!.toLowerCase() !== repo)
          throw new ChannelError('source_repository_mismatch')
        const thread = await db.thread.findByRef('github', `${repo}:${match[2]}`)
        if (thread) {
          await courier.answers(ports.answerer, thread, row, environment, 'comment')
          await courier.ingest(ports.ingestor, thread, row, 'comment', baseline, 'comment')
        }
      },
      signal,
    }))
    for (const thread of await db.thread.listByChannel('github')) {
      if (thread.kind !== 'pull' || !thread.url)
        continue
      const ticketIds = await db.ticketThread.listTicketIds(thread.id)
      if (!ticketIds.length)
        continue
      if (!(await courier.polled(ticketIds, thread.updatedAt)))
        continue
      if (await isSettledChangeRequest(ticketIds))
        continue
      let target: GitResource
      try {
        target = githubResource.parse(thread.url)
      }
      catch (error) {
        fail(error, 'pull')
        continue
      }
      if (target.repository !== repo)
        continue
      await attempt(`pull:${target.number}`, async () => {
        const root = `repos/${repo}/pulls/${target.number}`
        for (const [path, kind] of [['reviews', 'review'], ['comments', 'review_comment']] as const) {
          await attempt(`pull:${target.number}:${path}`, () => remote.stream({
            site: GITHUB_SITE,
            scope: repo,
            name: `pull:${target.number}:${path}`,
            path: `${root}/${path}?sort=updated&direction=asc`,
            baseline,
            accept: async (row) => {
              await courier.answers(ports.answerer, thread, row, environment, kind)
              await courier.ingest(ports.ingestor, thread, row, 'comment', baseline, kind)
            },
            signal,
          }))
        }
        await collectPullRequest(remote, context.projectId, thread.id, target.number, signal)
      })
    }
    if (environment.defaultBranch)
      await attempt('ci', () => githubCi.branch(remote, context.projectId, environment.defaultBranch!, signal, repo))
  },
  collectBranchCi: (remote, projectId, branch, signal) => githubCi.branch(remote, projectId, branch, signal),
  async closeIssue(remote, target, signal) {
    await remote.request(target.site, `repos/${target.repository}/issues/${target.number}`, signal, 'PATCH', { state: 'closed' })
  },
  async openChangeRequestsByHead(remote: GitRemotePort, remoteUrl: string | null, branch: string, signal?: AbortSignal, owner?: string): Promise<string[]> {
    const repository = githubResource.of(remoteUrl)
    if (!repository)
      return []
    const query = owner ? `state=open&head=${encodeURIComponent(`${owner}:${branch}`)}` : 'state=open'
    const { rows } = await remote.pages(GITHUB_SITE, `repos/${repository}/pulls?${query}`, signal)
    const urls: string[] = []
    for (const row of rows) {
      if (text(row.state) !== 'open' || text(record(row.head).ref) !== branch)
        continue
      const url = text(row.html_url)
      try {
        const parsed = githubResource.parse(url)
        if (parsed.kind === 'pull' && parsed.repository === repository && !urls.includes(url))
          urls.push(url)
      }
      catch {}
    }
    return urls
  },
}
