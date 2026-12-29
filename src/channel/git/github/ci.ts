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

interface BranchHeadState {
  sha: string
  etag?: string | null
}

async function fetchMetadata(
  remote: Pick<GitHubCiRemote, 'request' | 'requestMetadata'>,
  site: string,
  path: string,
  signal?: AbortSignal,
  headers?: Record<string, string>,
) {
  if (remote.requestMetadata)
    return remote.requestMetadata(site, path, signal, headers)
  const body = await remote.request(site, path, signal, 'GET', undefined, headers)
  return { body, etag: null as string | null, notModified: false }
}

export const githubCi = defineService({
  async snapshot(remote: GitHubCiRemote, root: string, head: string, signal?: AbortSignal): Promise<GitHubCiSnapshot> {
    const scope = root.slice(6)
    const previous = await courier.state<GitHubCiSnapshot>('github', scope, `ci_runs:${head}`)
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

    let checkRunsEtag = previous?.checkRunsEtag ?? null
    let statusEtag = previous?.statusEtag ?? null
    let checkRunsNotModified = false
    let statusNotModified = false

    for (const kind of ['check-runs', 'status'] as const) {
      const priorEtag = kind === 'check-runs' ? checkRunsEtag : statusEtag
      for (let page = 1; ; page++) {
        const headers = page === 1 && priorEtag ? { 'If-None-Match': priorEtag } : undefined
        const meta = await fetchMetadata(remote, GITHUB_SITE, `${root}/commits/${encodeURIComponent(head)}/${kind}?per_page=100&page=${page}`, signal, headers)
        if (page === 1 && meta.notModified) {
          if (kind === 'check-runs') {
            checkRunsEtag = meta.etag ?? checkRunsEtag
            checkRunsNotModified = true
          }
          else {
            statusEtag = meta.etag ?? statusEtag
            statusNotModified = true
          }
          break
        }
        const response = record(meta.body)
        if (kind === 'status' && response.sha !== head)
          throw new ChannelError('ci_head_mismatch')
        const rows = array(response[kind === 'check-runs' ? 'check_runs' : 'statuses']).map(record)
        if (page === 1) {
          // Only cache page-1 ETag when all items fit on page 1; multi-page commits must still poll page 2+.
          const nextEtag = rows.length < 100 ? (meta.etag ?? null) : null
          if (kind === 'check-runs')
            checkRunsEtag = nextEtag
          else
            statusEtag = nextEtag
        }
        for (const row of rows)
          (kind === 'check-runs' ? acceptCheck : acceptStatus)(row)
        if (rows.length < 100)
          break
      }
    }

    if (previous && checkRunsNotModified && statusNotModified)
      return previous

    const states = [...checks.values()].map(check => check.status === 'in_progress' ? 'running' : check.status !== 'completed' ? 'pending' : ['success', 'neutral', 'skipped'].includes(String(check.conclusion)) ? 'passing' : 'failing')
    states.push(...[...statuses.values()].map(status => status.state === 'success' ? 'passing' : status.state === 'pending' ? 'pending' : 'failing'))
    const state = states.includes('failing') ? 'failing' : states.includes('running') ? 'running' : !states.length || states.includes('pending') ? 'pending' : 'passing'
    const result: GitHubCiSnapshot = {
      state,
      checks: [...checks.values()],
      statuses: [...statuses.values()],
      ...(checkRunsEtag ? { checkRunsEtag } : {}),
      ...(statusEtag ? { statusEtag } : {}),
    }
    await courier.record('github', scope, `ci_runs:${head}`, result)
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
      const prevHead = await courier.state<BranchHeadState>('github', repository, `branch_head:${branch}`)
      const commitMeta = await fetchMetadata(
        remote,
        GITHUB_SITE,
        `repos/${repository}/commits/${encodeURIComponent(branch)}`,
        signal,
        prevHead?.etag ? { 'If-None-Match': prevHead.etag } : undefined,
      )
      let head: string
      if (commitMeta.notModified && prevHead?.sha) {
        head = prevHead.sha
      }
      else {
        const commit = record(commitMeta.body)
        head = text(commit.sha)
        if (commitMeta.etag)
          await courier.record('github', repository, `branch_head:${branch}`, { sha: head, etag: commitMeta.etag })
      }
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
      const previous = await courier.state<GitHubPullFact>('github', target.repository, `pr_fact:${target.number}`)
      const detailMeta = await fetchMetadata(
        remote,
        GITHUB_SITE,
        `${root}/pulls/${target.number}`,
        signal,
        previous?.etag ? { 'If-None-Match': previous.etag } : undefined,
      )

      if (detailMeta.notModified && previous) {
        if (previous.state !== 'open')
          return { ok: true }
        let ciState: GitHubCiSnapshot['state'] = previous.ciState
        let ciError: string | undefined
        let ciLocation: string | undefined
        let snapshot: GitHubCiSnapshot | undefined
        try {
          snapshot = await githubCi.snapshot(remote, root, previous.head, signal)
          ciState = snapshot.state
        }
        catch (error) {
          if (signal?.aborted)
            throw error
          ciError = courier.failure(error, false)
          ciLocation = `pull:${target.number}:ci`
        }
        if (ciState === previous.ciState && ciError === previous.ciError)
          return { ok: !ciError, ...(ciError ? { reason: ciError, location: ciLocation } : {}) }
        const fact: GitHubPullFact = { ...previous, ciState, ciError, collectedAt: now(), etag: detailMeta.etag ?? previous.etag }
        await courier.record('github', target.repository, `pr_fact:${target.number}`, fact)
        const subscriptions = await syncChangeRequestState({
          projectId,
          repositoryId: matchedRepo.id,
          thread,
          state: previous.state,
          ciState,
          onClosed: (id, row, outcome, at) => remote.threadClosed(id, row, outcome, at),
        })
        const fingerprint = digest({ head: previous.head, state: previous.state, ciState, ciError, checks: snapshot?.checks, statuses: snapshot?.statuses })
        const ref = `${target.repository}:${target.number}`
        const message = `PR #${target.number}: ${previous.state}, CI ${ciState}${ciError ? ` (${ciError})` : ''}`
        await recordChangeRequestCiRevision({
          channelId: 'github',
          projectId,
          threadId,
          threadUrl: thread.url,
          ref,
          head: previous.head,
          fingerprint,
          message,
          subscriptions,
        })
        return { ok: !ciError, ...(ciError ? { reason: ciError, location: ciLocation } : {}) }
      }

      const detail = record(detailMeta.body)
      githubResource.validate(detail, target)
      const head = text(record(detail.head).sha)
      const base = record(detail.base)
      if (text(record(base.repo).full_name).toLowerCase() !== target.repository)
        throw new ChannelError('pull_request_mismatch')
      const state = detail.merged === true ? 'merged' : detail.state === 'open' ? 'open' : detail.state === 'closed' ? 'closed' : null
      if (!state)
        throw new ChannelError('invalid_response')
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
      const fact: GitHubPullFact = {
        head,
        base: text(base.ref),
        state,
        ciState,
        collectedAt: now(),
        updatedAt,
        ciError,
        url: text(detail.html_url),
        ...(detailMeta.etag ? { etag: detailMeta.etag } : {}),
      }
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
