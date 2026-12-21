import type { GitHubCiRemote, GitHubCiSnapshot, GitHubPullFact, GitHubPullRemote } from '@/channel/git/github/types'
import { ChannelError } from '@/channel/_shared/error'
import { array, digest, identity, now, number, record, text, timestamp } from '@/channel/_shared/primitives'
import { isStaleChangeRequestSnapshot, recordChangeRequestCiRevision, syncChangeRequestState } from '@/channel/git/change-request'
import { isBranchCiObserved, reportBranchCi } from '@/channel/git/ci'
import { GITHUB_SITE, githubResource } from '@/channel/git/github/resource'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { courier } from '@/service/courier'
import { defineService } from '@/utils/service'

export const githubCi = defineService({
  async snapshot(remote: GitHubCiRemote, root: string, head: string, signal?: AbortSignal): Promise<GitHubCiSnapshot> {
    const previous = await courier.state<GitHubCiSnapshot>('github', root.slice(6), `ci_runs:${head}`)
    const checks = new Map<string, Record<string, unknown>>()
    const statuses = new Map<string, Record<string, unknown>>()
    const acceptCheck = (check: Record<string, unknown>): void => {
      if (check.head_sha !== head)
        return
      const key = `${identity(record(check.app).id)}:${text(check.name)}`
      const prior = checks.get(key)
      if (!prior || number(check.id) > number(prior.id) || (check.id === prior.id && !(prior.status === 'completed' && check.status !== 'completed') && timestamp(check.completed_at ?? check.started_at ?? check.created_at) >= timestamp(prior.completed_at ?? prior.started_at ?? prior.created_at)))
        checks.set(key, check)
    }
    const acceptStatus = (status: Record<string, unknown>): void => {
      const key = text(status.context)
      const prior = statuses.get(key)
      if (!prior || timestamp(status.updated_at ?? status.created_at) > timestamp(prior.updated_at ?? prior.created_at) || (timestamp(status.updated_at ?? status.created_at) === timestamp(prior.updated_at ?? prior.created_at) && number(status.id) > number(prior.id)))
        statuses.set(key, status)
    }
    for (const check of previous?.checks ?? [])
      acceptCheck(check)
    for (const status of previous?.statuses ?? [])
      acceptStatus(status)
    for (const kind of ['check-runs', 'status'] as const) {
      for (let page = 1; ; page++) {
        const response = record(await remote.request(GITHUB_SITE, `${root}/commits/${encodeURIComponent(head)}/${kind}?per_page=100&page=${page}`, signal))
        if (kind === 'status' && response.sha !== head)
          throw new ChannelError('ci_head_mismatch')
        const rows = array(response[kind === 'check-runs' ? 'check_runs' : 'statuses']).map(record)
        for (const row of rows)
          (kind === 'check-runs' ? acceptCheck : acceptStatus)(row)
        if (rows.length < 100)
          break
      }
    }
    const states = [...checks.values()].map(check => check.status === 'in_progress' ? 'running' : check.status !== 'completed' ? 'pending' : ['success', 'neutral', 'skipped'].includes(String(check.conclusion)) ? 'passing' : 'failing')
    states.push(...[...statuses.values()].map(status => status.state === 'success' ? 'passing' : status.state === 'pending' ? 'pending' : 'failing'))
    const state = states.includes('failing') ? 'failing' : states.includes('running') ? 'running' : !states.length || states.includes('pending') ? 'pending' : 'passing'
    const result: GitHubCiSnapshot = { state, checks: [...checks.values()], statuses: [...statuses.values()] }
    await courier.record('github', root.slice(6), `ci_runs:${head}`, result)
    return result
  },
  async branch(remote: GitHubCiRemote, projectId: string, branch: string, signal?: AbortSignal, scope?: string): Promise<void> {
    await remote.project(projectId)
    const repos = (await db.repository.listEnabledByProject(projectId))
      .map(repo => githubResource.of(repo.remoteUrl))
      .filter((name): name is string => Boolean(name))
    for (const repository of [...new Set(repos)]) {
      if (scope && scope !== repository)
        continue
      const ref = `${repository}:branch:${branch}`
      if (!await isBranchCiObserved('github', projectId, ref, branch))
        continue
      await remote.probe(projectId, signal, repository)
      const commit = record(await remote.request(GITHUB_SITE, `repos/${repository}/commits/${encodeURIComponent(branch)}`, signal))
      const head = text(commit.sha)
      const snapshot = await githubCi.snapshot(remote, `repos/${repository}`, head, signal)
      const failing = snapshot.checks.filter(check => check.status === 'completed' && !['success', 'neutral', 'skipped'].includes(String(check.conclusion))).map(check => text(check.name))
      failing.push(...snapshot.statuses.filter(status => !['success', 'pending'].includes(String(status.state))).map(status => text(status.context)))
      await reportBranchCi({
        channel: 'github',
        projectId,
        ref,
        fingerprint: digest({ state: snapshot.state, failing: failing.sort() }),
        head,
        title: `CI ${branch}`,
        message: `${branch} CI ${snapshot.state}${failing.length ? `: ${failing.join(', ')}` : ''}`,
        url: `${GITHUB_SITE}/${repository}/commit/${head}`,
        silent: !failing.length,
      })
    }
  },
})

export const githubPull = defineService({
  async collect(remote: GitHubPullRemote, projectId: string, threadId: string, signal?: AbortSignal): Promise<{ ok: boolean, reason?: string, location?: string }> {
    return singlet.immediate(`github:exclusive:pull:${threadId}`, async () => {
      await remote.project(projectId)
      const thread = await db.thread.findById(threadId)
      if (!thread?.url || thread.kind !== 'pull')
        throw new ChannelError('invalid_pull_request')
      const target = githubResource.parse(thread.url)
      const projectRepos = await db.repository.listByProject(projectId)
      const matchedRepo = projectRepos.find(repo => githubResource.of(repo.remoteUrl) === target.repository)
      if (!matchedRepo)
        throw new ChannelError('source_repository_mismatch')
      await remote.probe(projectId, signal, target.repository)
      const root = `repos/${target.repository}`
      const detail = record(await remote.request(GITHUB_SITE, `${root}/pulls/${target.number}`, signal))
      githubResource.validate(detail, target)
      const head = text(record(detail.head).sha)
      const base = record(detail.base)
      if (text(record(base.repo).full_name).toLowerCase() !== target.repository)
        throw new ChannelError('pull_request_mismatch')
      const state = detail.merged === true ? 'merged' : detail.state === 'open' ? 'open' : detail.state === 'closed' ? 'closed' : null
      if (!state)
        throw new ChannelError('invalid_response')
      const previous = await courier.state<GitHubPullFact>('github', target.repository, `pr_fact:${target.number}`)
      const updatedAt = timestamp(detail.updated_at)
      if (isStaleChangeRequestSnapshot(previous, updatedAt, state))
        return { ok: false, reason: 'stale_pr_snapshot' }
      let ciState: GitHubCiSnapshot['state'] = previous?.head === head ? previous.ciState : 'pending'
      let ciError: string | undefined
      let ciLocation: string | undefined
      let snapshot: GitHubCiSnapshot | undefined
      try {
        snapshot = await githubCi.snapshot(remote, root, head, signal)
        ciState = snapshot.state
      }
      catch (error) {
        if (signal?.aborted)
          throw error
        ciError = courier.failure(error, false)
        ciLocation = `pull:${target.number}:ci`
      }
      const fact: GitHubPullFact = { head, base: text(base.ref), state, ciState, collectedAt: now(), updatedAt, ciError, url: text(detail.html_url) }
      await courier.record('github', target.repository, `pr_fact:${target.number}`, fact)
      const closedAt = state === 'merged'
        ? timestamp(detail.merged_at ?? detail.closed_at ?? detail.updated_at)
        : state === 'closed'
          ? timestamp(detail.closed_at ?? detail.updated_at)
          : undefined
      const subscriptions = await syncChangeRequestState({
        projectId,
        repositoryId: matchedRepo.id,
        thread,
        title: typeof detail.title === 'string' ? detail.title : null,
        state,
        ciState,
        closedAt,
        onClosed: (id, row, outcome, at) => remote.threadClosed(id, row, outcome, at),
      })
      const fingerprint = digest({ head, state, ciState, ciError, checks: snapshot?.checks, statuses: snapshot?.statuses })
      const ref = `${target.repository}:${target.number}`
      const message = `PR #${target.number}: ${state}, CI ${ciState}${ciError ? ` (${ciError})` : ''}`
      await recordChangeRequestCiRevision({
        channelId: 'github',
        projectId,
        threadId,
        threadUrl: thread.url,
        ref,
        head,
        fingerprint,
        message,
        subscriptions,
      })
      return { ok: !ciError, ...(ciError ? { reason: ciError, location: ciLocation } : {}) }
    })
  },
})
