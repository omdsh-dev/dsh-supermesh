import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-experimental-forge-session'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { getServerContext } from 'dsh-h3/utils'
import { now, record, text } from '@/channel/_shared/primitives'
import { github } from '@/channel/github/channel'
import { resource as githubResource } from '@/channel/github/service/resource'
import { gitlab } from '@/channel/gitlab/channel'
import { resource as gitlabResource } from '@/channel/gitlab/service/resource'
import { db } from '@/database'
import { server } from '@/server'
import { githubEvidence, shellEvidence } from '@/service/forge.evidence'
import { session } from '@/service/session'
import { defineService } from '@/utils/service'

type Ticket = Selectable<DB['ticket']>
type Project = Selectable<DB['project']>

/** 已经补挂过的票：同一个运行时里不重复读会话日志。 */
const reconciled = new Set<string>()
/** 确认过不是 Worker 的会话：主编排、项目编排的每条工具结果都查一次库没有意义。 */
const outsiders = new Set<string>()

/** 挂变更请求的结果：拒绝时带上原因，占用者用于向发起方说清这条 PR 归谁。 */
export type BindResult
  = | { readonly ok: true }
    | { readonly ok: false, readonly reason: 'repository' | 'closed' | 'bound' | 'owned', readonly owner?: string }

export const forge = defineService({
  /**
   * Worker 会话里出现开单证据时把变更请求挂到票上。
   * 分支名是模型的自由发挥，不能当唯一依据；这里读的是会话自己的 shell 结果。
   */
  async observe(source: Session, event: SessionEvent): Promise<void> {
    if (event.type !== 'tool/result' && event.type !== 'turn/end')
      return
    if (outsiders.has(source.id))
      return
    try {
      // Worker 会话 id 就是 worker 行 id，按主键认人即可；每次工具结果都读整份会话日志太重。
      const worker = await db.worker.findById(source.id)
      if (!worker) {
        outsiders.add(source.id)
        return
      }
      const ticket = await db.ticket.findById(worker.ticketId)
      if (!ticket || ticket.prUrl || ['done', 'completed', 'cancelled'].includes(ticket.status))
        return
      const project = await db.project.findById(ticket.projectId)
      if (!project?.enabled)
        return
      reconciled.add(ticket.id)
      // 回合结束才回读日志：工具结果阶段只读已经折好的绑定，别把整份日志翻一遍。
      const bound = await attach(ticket, project, await evidenceOf(source, project, worker.branch ?? null, event.type === 'turn/end', true))
      if (!bound.ok && bound.reason === 'owned')
        getServerContext<Context>(server).logger.warn('supermesh: forge binding for %s refused: change request already owned by %s', ticket.id, bound.owner)
    }
    catch (error) {
      getServerContext<Context>(server).logger.warn('supermesh: forge binding failed for %s: %s', source.id, error instanceof Error ? error.message : String(error))
    }
  },
  /** 补挂历史票：Worker 早就开过 PR，但当时没挂上。每个运行时每张票只补一次。 */
  async reconcile(): Promise<void> {
    for (const ticket of await db.ticket.listOpen()) {
      if (ticket.prUrl || reconciled.has(ticket.id))
        continue
      if (ticket.status !== 'idle' && ticket.status !== 'review')
        continue
      reconciled.add(ticket.id)
      const worker = (await db.worker.listByTicket(ticket.id)).at(-1)
      const project = await db.project.findById(ticket.projectId)
      if (!worker || !project?.enabled)
        continue
      const source = await session.instance(worker.id)
      if (!source)
        continue
      try {
        await attach(ticket, project, await evidenceOf(source, project, worker.branch ?? null, true, false))
      }
      catch (error) {
        getServerContext<Context>(server).logger.warn('supermesh: forge backfill failed for %s: %s', ticket.id, error instanceof Error ? error.message : String(error))
      }
    }
  },
  /**
   * Worker 在 report 里带上的变更请求地址：会话证据链漏掉时靠它兜底挂票。
   * 地址必须属于这张票的项目仓库，且这条变更请求还没被别的票认领，否则什么都不写。
   */
  async bind(ticketId: string, url: string): Promise<BindResult> {
    const target = url.trim()
    if (!target)
      return { ok: false, reason: 'repository' }
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || ['done', 'completed', 'cancelled'].includes(ticket.status))
      return { ok: false, reason: 'closed' }
    if (ticket.prUrl === target)
      return { ok: true }
    const project = await db.project.findById(ticket.projectId)
    if (!project?.enabled || !(await changeRequestOf(project, target)))
      return { ok: false, reason: 'repository' }
    return attach(ticket, project, [target])
  },
})

/**
 * 官方 forge 会话把 `gh pr view` / `edit` / `checkout` 选中的 PR 记成 `referenced`，
 * 那只是「看过」，不是这张票的活。只有 Worker 自己开出来的（`created`）
 * 和按自己推的分支反查到的（`discovered`）才构成归属，`tracked` 同理不算。
 */
export function ownedChangeRequestUrls(entries: readonly { url: string, origin: string }[], repository: string | null): string[] {
  return entries
    .filter(entry => entry.origin === 'created' || entry.origin === 'discovered')
    .map(entry => entry.url)
    .filter(url => repository !== null && githubRepositoryOf(url) === repository)
}

/** 回合结束才回读整份会话日志；只有活着的会话才值得让官方按分支反查。 */
async function evidenceOf(source: Session, project: Project, branch: string | null, settled: boolean, live: boolean): Promise<string[]> {
  if (githubResource.of(project.remoteUrl))
    return githubUrls(source, project, branch, settled, live)
  const site = await gitlab.site()
  if (settled && project.remoteUrl && gitlabResource.remote(project.remoteUrl, site))
    return gitlabUrls(source, project, branch)
  return []
}

/**
 * GitHub 走官方 forge-session：绑定来自会话自己的 `gh pr create`、`gh pr view` 等
 * 命令结果，以及推送后按分支反查到的打开状态 PR。官方投影只认 `tool/call` 里的
 * `bash` / `pwsh`，Worker 在程序模式下用 `run_code` 调 shell 时它看不到，
 * 所以再叠一份会话自己的 shell 证据；官方绑定在前，仍是权威来源。
 */
async function githubUrls(source: Session, project: Project, branch: string | null, settled: boolean, live: boolean): Promise<string[]> {
  const service = getServerContext<Context>(server).forgeSession
  const repository = project.remoteUrl ? githubResource.of(project.remoteUrl) : null
  const evidence = settled && repository
    ? githubEvidence((await session.history(source.id)).events, repository)
    : { urls: [], branches: [], forks: [], pushed: false }
  // 按 git push 自己报告的分支让官方反查开放 PR，不用 Worker 建树时的分支名去猜。
  if (live && service) {
    for (const entry of evidence.branches)
      await service.discoverBranch(source, entry.remote, entry.branch)
    // 直 spawn 的 push 没有远程地址，按 Worker 的实际分支查；分支由插件建树时确定，不看模型自由发挥。
    if (evidence.pushed && branch && project.remoteUrl)
      await service.discoverBranch(source, project.remoteUrl, branch)
  }
  // 推送发现由官方按 git push 结果自己做；这里只读它折出来的绑定，不拿分支名去猜。
  const official = service && repository
    ? ownedChangeRequestUrls(service.changeRequests(source), repository)
    : []
  const urls = [...new Set([...official, ...evidence.urls])]
  if (urls.length || !repository)
    return urls
  // 官方投影可能一条都折不出来（provider 没注册、会话已不在）：兜底按 push 报告的分支自己查一次
  // 打开的 PR，与 GitLab 同一条路。fork PR 的 head 在别的仓库，仓库名对不上，但 PR 开在本仓库。
  for (const entry of [...evidence.branches, ...evidence.forks]) {
    const head = githubResource.of(entry.remote)
    if (!head)
      continue
    for (const url of await openPullRequests(repository, head.split('/')[0]!, entry.branch).catch(() => [])) {
      if (!urls.includes(url))
        urls.push(url)
    }
  }
  // 直 spawn 的 push 连远程名都没有：列出打开的 PR 按 head 分支匹配，fork head 也能认出来。
  if (evidence.pushed && branch) {
    for (const url of await openPullRequestsByHead(repository, branch).catch(() => [])) {
      if (!urls.includes(url))
        urls.push(url)
    }
  }
  return urls
}

/** 按 head 分支查这个仓库里打开的 PR：push 之后没走 create 命令时，绑定只能靠这一步。 */
async function openPullRequests(repository: string, owner: string, branch: string): Promise<string[]> {
  const rows = await github.pages(`repos/${repository}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`)
  const urls: string[] = []
  for (const row of rows) {
    if (text(row.state) !== 'open' || text(record(row.head).ref) !== branch)
      continue
    const url = text(row.html_url)
    if (githubRepositoryOf(url) === repository && !urls.includes(url))
      urls.push(url)
  }
  return urls
}

/** head 的 owner 未知时（fork PR、直 spawn 的 push）只能列打开的 PR，再按 head 分支匹配。 */
async function openPullRequestsByHead(repository: string, branch: string): Promise<string[]> {
  const rows = await github.pages(`repos/${repository}/pulls?state=open`)
  const urls: string[] = []
  for (const row of rows) {
    if (text(row.state) !== 'open' || text(record(row.head).ref) !== branch)
      continue
    const url = text(row.html_url)
    if (githubRepositoryOf(url) === repository && !urls.includes(url))
      urls.push(url)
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

/**
 * GitLab 没有官方 provider，按同一套证据自己做：`glab mr create` 打印的地址，
 * 以及 `git push` 之后按源分支反查到的打开状态 MR。
 */
async function gitlabUrls(source: Session, project: Project, branch: string | null): Promise<string[]> {
  const site = await gitlab.site()
  const remote = project.remoteUrl ? gitlabResource.remote(project.remoteUrl, site) : null
  if (!remote)
    return []
  const scope = gitlabResource.source(remote)
  const { events } = await session.history(source.id)
  const evidence = shellEvidence(events)
  const urls = evidence.urls.filter(url => gitlabScopeOf(url, site) === scope)
  // push 报告了分支就按它反查；直 spawn 的 push 没有输出时，用插件建树时定下的 Worker 分支。
  const branches = new Set(evidence.branches.map(entry => entry.branch))
  if (evidence.pushed && branch)
    branches.add(branch)
  for (const name of branches) {
    for (const url of await openMergeRequests(site, scope, name)) {
      if (!urls.includes(url))
        urls.push(url)
    }
  }
  return urls
}

function gitlabScopeOf(url: string, site: string): string | null {
  try {
    const target = gitlabResource.parse(url, site)
    return target.kind === 'pull' ? gitlabResource.source(target) : null
  }
  catch {
    return null
  }
}

async function openMergeRequests(site: string, scope: string, branch: string): Promise<string[]> {
  const repository = scope.slice(site.length + 1)
  if (!repository)
    return []
  const { rows } = await gitlab.pages(site, `projects/${encodeURIComponent(repository)}/merge_requests?state=opened&source_branch=${encodeURIComponent(branch)}`)
  const urls: string[] = []
  for (const row of rows) {
    if (row.state !== 'opened' || row.source_branch !== branch || typeof row.web_url !== 'string')
      continue
    if (gitlabScopeOf(row.web_url, site) === scope)
      urls.push(row.web_url)
  }
  return urls
}

/** report 兜底来的地址同样要过两道校验：属于这张票的项目仓库，且还没被别的票认领。 */
async function changeRequestOf(project: Project, url: string): Promise<boolean> {
  const repository = githubResource.of(project.remoteUrl)
  if (repository)
    return githubRepositoryOf(url) === repository
  const site = await gitlab.site()
  const remote = project.remoteUrl ? gitlabResource.remote(project.remoteUrl, site) : null
  return remote !== null && gitlabScopeOf(url, site) === gitlabResource.source(remote)
}

/** 挂票并订阅 PR 话题：采集只轮询有票订阅的 PR，不建这条链接就永远等不到状态与结单。 */
async function attach(ticket: Ticket, project: Project, urls: readonly string[]): Promise<BindResult> {
  let refusal: BindResult = { ok: false, reason: 'repository' }
  for (const url of urls) {
    const current = await db.ticket.findById(ticket.id)
    if (!current)
      return { ok: false, reason: 'closed' }
    if (current.prUrl)
      return current.prUrl === url ? { ok: true } : { ok: false, reason: 'bound' }
    if (!(await changeRequestOf(project, url))) {
      refusal = { ok: false, reason: 'repository' }
      continue
    }
    const threadId = await ensureThread(current, project, url)
    if (!threadId)
      continue
    // 一条 PR 只归一张票：别人已经认领的地址既不写 prUrl，也不替它建订阅。
    const claim = await db.ticket.claimPullRequest(current.id, threadId, url, now())
    if (claim.ok)
      return claim
    refusal = claim
  }
  return refusal
}

async function ensureThread(ticket: Ticket, project: Project, url: string): Promise<string | null> {
  const repository = githubResource.of(project.remoteUrl)
  if (repository) {
    const target = githubResource.parse(url)
    if (target.kind !== 'pull' || target.repository !== repository)
      return null
    const refId = `${target.repository}:${target.number}`
    const existing = await db.thread.findByRef('github', refId)
    if (existing)
      return existing.id
    const at = now()
    return (await db.thread.record({
      id: `github:${refId}`,
      channelId: 'github',
      refId,
      kind: 'pull',
      title: `PR #${target.number}`,
      url: `https://github.com/${target.repository}/pull/${target.number}`,
      createdAt: at,
      updatedAt: at,
      projectId: ticket.projectId,
      triage: 'claimed',
      triagedAt: at,
    })).id
  }
  const site = await gitlab.site()
  const remote = project.remoteUrl ? gitlabResource.remote(project.remoteUrl, site) : null
  if (remote) {
    const scope = gitlabResource.source(remote)
    const target = gitlabResource.parse(url, site)
    if (target.kind !== 'pull' || gitlabResource.source(target) !== scope)
      return null
    const refId = `${gitlabResource.source(target)}:${target.kind}:${target.number}`
    const existing = await db.thread.findByRef('gitlab', refId)
    if (existing)
      return existing.id
    const at = now()
    return (await db.thread.record({
      id: `gitlab:${refId}`,
      channelId: 'gitlab',
      refId,
      kind: 'pull',
      title: `MR !${target.number}`,
      url: gitlabResource.url(target),
      createdAt: at,
      updatedAt: at,
      projectId: ticket.projectId,
      triage: 'claimed',
      triagedAt: at,
    })).id
  }
  return null
}
