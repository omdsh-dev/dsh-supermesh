import type { ChannelRow } from '@/channel/_shared/types'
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
import { gitlabMentioned, gitlabMentionTargets } from '@/channel/_shared/mention'
import { cursorAt, identity, number, record, text, timestamp } from '@/channel/_shared/primitives'
import { bindThreads } from '@/channel/_shared/thread'
import { collectBranchesCi } from '@/channel/git/ci'
import { gitlabCi, gitlabMergeRequest } from '@/channel/git/gitlab/ci'
import { gitlabHosts } from '@/channel/git/gitlab/hosts'
import { gitlabReply } from '@/channel/git/gitlab/reply'
import { gitlabResource } from '@/channel/git/gitlab/resource'
import { FetchGitLabRunner, GITLAB_DEFAULT_SITE, gitlabSite } from '@/channel/git/gitlab/runner'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { courier } from '@/service/courier'

const INITIAL_CURSOR: Cursor = { since: '1970-01-01T00:00:00.000Z' }

const CAPABILITIES: ReadonlySet<GitCapability> = new Set([
  'custom_host',
  'allow_http',
  'token_auth',
  'host_aliases',
  'mr_source_branches',
])

function quoteShell(value: string): string {
  return `'${value.replaceAll('\'', '\'\\\'\'')}'`
}

export const gitlabProvider: GitProvider = {
  id: 'gitlab',
  category: 'git',
  name: 'GitLab',
  defaultHost: GITLAB_DEFAULT_SITE,
  capabilities: CAPABILITIES,
  authMethods: ['token'],
  uiCapabilities: {
    customHost: true,
    allowHttp: true,
    deviceAuth: false,
    tokenAuth: true,
    pollInterval: false,
  },
  credentialRef: 'SUPERMESH_GITLAB_TOKEN',
  legacyCredentialRef: 'NEXUS_GITLAB_TOKEN',
  cliName: 'glab',
  cliConfigFile: 'config.yml',
  cliEnv: {
    configEnv: 'GLAB_CONFIG_DIR',
    hostEnv: 'GITLAB_HOST',
    keyringEnv: { GLAB_USE_KEYRING: 'false' },
  },
  authDevicePaths: ['/oauth/device', '/-/oauth/device'],
  authAllowedPaths: ['/oauth/device', '/-/oauth/device', '/oauth/device/code', '/oauth/token'],
  detailErrors: true,
  skipReasons: ['project_unavailable'],
  changeRequestLabel: 'MR',
  changeRequestSymbol: '!',
  requiresAvailableProject: true,
  conditionalFirstPageOnly: true,
  supportsUpdatedAfter: path => /(?:^|\/)projects\/[^/]+\/(?:issues|merge_requests)(?:\?|$)/.test(path),
  normalizeSite(host?: string | null): string {
    let url: URL
    try {
      url = new URL(host ?? GITLAB_DEFAULT_SITE)
    }
    catch {
      throw new TypeError('invalid_channel_host')
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/')
      throw new TypeError('invalid_channel_host')
    return url.origin
  },
  noreplyEmail(login: string, _providerId = '', host?: string | null): string {
    const name = login.trim()
    if (!name)
      return ''
    try {
      return `${name}@users.noreply.${new URL(host ?? GITLAB_DEFAULT_SITE).host}`
    }
    catch {
      return ''
    }
  },
  verificationRequest(site: URL, token: string) {
    return {
      endpoint: new URL('/api/v4/user', site),
      // GitLab 11.3.5 rejects Bearer for PATs; always send PRIVATE-TOKEN.
      headers: {
        'private-token': token,
        'accept': 'application/json',
      },
    }
  },
  parseIdentity(account: ChannelRow): GitVerifiedAccount {
    return {
      providerId: identity(account.id),
      login: text(account.username ?? account.name),
      avatar: null,
    }
  },
  verifyAccountActive: account => account.state === undefined || account.state === 'active',
  hostsConfig(site: string, token: string, login: string): string {
    const url = new URL(site)
    // glab only accepts ssh|https for git_protocol; plain HTTP sites use gitconfig insteadOf.
    return JSON.stringify({
      git_protocol: 'https',
      hosts: token
        ? { [url.host]: { token, user: login, api_protocol: url.protocol.slice(0, -1), git_protocol: 'https' } }
        : {},
    })
  },
  gitCredentialHelper(site: string, cliPath = 'glab'): string {
    const host = new URL(site).host
    return `!f() { if test "$1" = get; then token=$( ${cliPath} config get token --host ${quoteShell(host)} ) || exit; test -n "$token" || exit; printf 'username=oauth2\\npassword=%s\\n' "$token"; fi; }; f`
  },
  gitInsteadOf(site: string): readonly [string, string][] {
    const host = new URL(site).host
    return [
      [`${site}/`, `git@${host}:`],
      [`${site}/`, `ssh://git@${host}/`],
    ]
  },
  createRunner: () => new FetchGitLabRunner(),
  async site(): Promise<string> {
    await gitlabHosts.ready()
    return gitlabSite((await db.channel.findById('gitlab'))?.host ?? null)
  },
  remote: (url, site) => gitlabResource.remote(url, site),
  parse: (value, site) => gitlabResource.parse(value, site),
  source: target => gitlabResource.source(target),
  url: target => gitlabResource.url(target),
  apiRoot: target => gitlabResource.apiRoot(target),
  commentsPath: target => gitlabResource.commentsPath(target),
  threadRefId: target => gitlabResource.threadRefId(target),
  postReply: (remote, target, body, reply, signal) => gitlabReply.reply(remote, target, body, reply, signal),
  validateTopic: (row, target) => gitlabResource.validateTopic(row, target),
  validateNote: (row, target) => gitlabResource.validateNote(row, target),
  item: (row, kind, target) => gitlabResource.item(row, kind, target),
  fetchRepository: async (remote, site, repository, signal) => record(await remote.request(site, `projects/${encodeURIComponent(repository)}`, signal)),
  async verifyRepository(_remote, site, target, repoRow) {
    const webUrl = text(repoRow.web_url)
    await gitlabHosts.learn(site, webUrl)
    if (text(repoRow.path_with_namespace) !== target.repository || gitlabResource.source(gitlabResource.remote(webUrl, site) ?? { site: '', repository: '' }) !== gitlabResource.source(target))
      throw new ChannelError('repository_mismatch')
    return {
      canonical: target.repository,
      repositoryId: identity(repoRow.id),
      defaultBranch: null,
    }
  },
  learnWebHost: (site, webUrl) => gitlabHosts.learn(site, webUrl),
  actor: row => text(record(row.author).username),
  authorId(row) {
    const author = record(row.author)
    return author.id != null ? identity(author.id) : null
  },
  human(row, bots) {
    const author = record(row.author)
    const login = text(author.username)
    return author.bot !== true && row.system !== true && !bots.some(bot => bot.name.toLowerCase() === login.toLowerCase())
  },
  async admin(row) {
    const author = record(row.author)
    const login = text(author.username)
    const accounts = await db.channelAccount.findByChannel('gitlab')
    if (author.bot === true || row.system === true || accounts.some(account => account.role === 'bot' && account.name.toLowerCase() === login.toLowerCase()))
      return false
    return administrator.isAdministrator('gitlab', login)
  },
  body: row => typeof row.body === 'string' ? row.body : typeof row.description === 'string' ? row.description : typeof row.state === 'string' ? row.state : '',
  deliveryBody: row => typeof row.body === 'string' ? row.body : '',
  commentUrl(row, target) {
    gitlabResource.validateNote(row, target)
    return `${gitlabResource.url(target)}#note_${identity(row.id)}`
  },
  topicUrl: row => text(row.web_url),
  topicNumber: row => number(row.iid),
  ingestUrl: (row, sourceKind, thread) => sourceKind === 'note' ? `${thread.url}#note_${identity(row.id)}` : text(row.web_url),
  ref: row => typeof row.source_branch === 'string' ? row.source_branch : null,
  at: (row, kind) => kind === 'close' ? timestamp(row.closed_at ?? row.updated_at ?? row.created_at) : timestamp(row.created_at),
  createdAt: row => timestamp(row.created_at),
  mentioned: gitlabMentioned,
  mentionedOthers: (body, bots) => gitlabMentionTargets(body, bots).mentionedOthers,
  initialCursor: () => INITIAL_CURSOR,
  advanceCursor: (_cursor, _rows, startedAt) => ({ since: cursorAt(startedAt) }),
  async collectProject(remote: GitRemotePort, context: CollectContext, ports: GitBindingPorts, signal?: AbortSignal): Promise<void> {
    const site = await remote.site()
    const scope = context.scope
    const { repos } = await remote.repositories(context.projectId)
    const target = repos
      .map(repo => gitlabResource.remote(repo.remoteUrl, site))
      .find((item): item is NonNullable<typeof item> => Boolean(item && gitlabResource.source(item) === scope))
    if (!target)
      throw new ChannelError('unknown_repository')
    const repository = target.repository
    const owner = await remote.bindingProject(site, repository)
    if (owner)
      await bindThreads({ channel: 'gitlab', refPrefix: `${gitlabResource.source(target)}:`, projectId: owner })
    for (const kind of ['issue', 'pull'] as const) {
      await context.attempt(kind, () => remote.stream({
        site,
        scope,
        name: kind,
        path: `projects/${encodeURIComponent(repository)}/${kind === 'issue' ? 'issues' : 'merge_requests'}?state=all&scope=all&order_by=updated_at&sort=asc`,
        baseline: context.baseline,
        accept: async (row) => {
          const resourceTarget: GitResource = { site, repository, kind, number: number(row.iid) }
          gitlabResource.validateTopic(row, resourceTarget)
          const thread = await remote.ensureThread(resourceTarget, row, owner)
          await courier.ingest(ports.ingestor, thread, row, row.state === 'closed' || row.state === 'merged' ? 'close' : 'open', context.baseline, kind)
          if (kind === 'pull')
            await gitlabMergeRequest.observe(remote, context.projectId, thread, row)
        },
        signal,
      }))
    }
    for (const thread of await db.thread.listByChannel('gitlab')) {
      const url = thread.url
      if (!url || !['issue', 'pull'].includes(thread.kind))
        continue
      const ticketIds = await db.ticketThread.listTicketIds(thread.id)
      if (!await courier.polled(ticketIds, thread.updatedAt))
        continue
      await context.attempt(thread.refId, async () => {
        const threadTarget = gitlabResource.parse(url, site)
        if (threadTarget.repository !== repository)
          return
        if (threadTarget.kind === 'pull' && ticketIds.length) {
          const current = record(await remote.request(site, gitlabResource.apiRoot(threadTarget), signal))
          await gitlabMergeRequest.observe(remote, context.projectId, thread, current)
        }
        await remote.stream({
          site,
          scope,
          name: `notes:${threadTarget.kind}:${threadTarget.number}`,
          path: `${gitlabResource.apiRoot(threadTarget)}/notes?sort=asc&order_by=updated_at`,
          baseline: context.baseline,
          accept: async (row) => {
            gitlabResource.validateNote(row, threadTarget)
            await courier.answers(ports.answerer, thread, row, context.environment, 'note')
            await courier.ingest(ports.ingestor, thread, row, 'comment', context.baseline, 'note')
          },
          signal,
        })
      })
    }
    const defaultBranch = await gitlabCi.defaultBranch(remote, site, repository, signal)
    const activeBranches = await gitlabCi.activeBranches(remote, site, repository, signal)
    const branches = defaultBranch ? [defaultBranch, ...activeBranches] : activeBranches
    await collectBranchesCi(context, remote, branches, signal)
  },
  collectBranchCi: (remote, projectId, branch, signal) => gitlabCi.branch(remote, projectId, branch, signal),
  async closeIssue(remote, target, signal) {
    await remote.request(target.site, gitlabResource.apiRoot(target), signal, 'PUT', { state_event: 'close' })
  },
  async openChangeRequestsByHead(remote: GitRemotePort, remoteUrl: string | null, branch: string, signal?: AbortSignal): Promise<string[]> {
    const site = await remote.site()
    const target = gitlabResource.remote(remoteUrl, site)
    if (!target)
      return []
    const scope = gitlabResource.source(target)
    const { rows } = await remote.pages(site, `projects/${encodeURIComponent(target.repository)}/merge_requests?state=opened&source_branch=${encodeURIComponent(branch)}`, signal)
    const urls: string[] = []
    for (const row of rows) {
      if (row.state !== 'opened' || row.source_branch !== branch || typeof row.web_url !== 'string')
        continue
      try {
        const parsed = gitlabResource.parse(row.web_url, site)
        if (parsed.kind === 'pull' && gitlabResource.source(parsed) === scope && !urls.includes(row.web_url))
          urls.push(row.web_url)
      }
      catch {}
    }
    return urls
  },
}
