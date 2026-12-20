import type { ChannelRow, ThreadRow } from '@/channel/_shared/types'
import type { GitLabCiRemote, GitLabMergeRequestRemote } from '@/channel/git/gitlab/types'
import { ChannelError } from '@/channel/_shared/error'
import { array, digest, record, text, timestamp } from '@/channel/_shared/primitives'
import { syncChangeRequestState } from '@/channel/git/change-request'
import { reportBranchCi } from '@/channel/git/ci'
import { gitlabResource } from '@/channel/git/gitlab/resource'
import { db } from '@/database'
import { defineService } from '@/utils/service'

export const gitlabCi = defineService({
  async branch(remote: GitLabCiRemote, projectId: string, branch: string, signal?: AbortSignal): Promise<void> {
    await remote.project(projectId)
    const site = await remote.site()
    const targets = (await db.repository.listEnabledByProject(projectId))
      .map(repo => gitlabResource.remote(repo.remoteUrl, site))
      .filter((item): item is { site: string, repository: string } => Boolean(item))
    const seen = new Set<string>()
    for (const target of targets) {
      if (seen.has(target.repository))
        continue
      seen.add(target.repository)
      const path = `projects/${encodeURIComponent(target.repository)}/pipelines?ref=${encodeURIComponent(branch)}&per_page=1`
      const rows = array(await remote.request(site, path, signal)).map(record)
      const latest = rows[0]
      if (!latest)
        continue
      const state = text(latest.status)
      const head = text(latest.sha)
      await reportBranchCi({
        channel: 'gitlab',
        projectId,
        ref: `${target.repository}:branch:${branch}`,
        fingerprint: digest({ state, head }),
        head,
        title: `CI ${branch}`,
        message: `${branch} CI ${state}`,
        url: text(latest.web_url),
        silent: ['success', 'skipped', 'manual'].includes(state),
      })
    }
  },
  async activeBranches(remote: GitLabCiRemote, site: string, repository: string, signal?: AbortSignal): Promise<string[]> {
    const path = `projects/${encodeURIComponent(repository)}/merge_requests?state=opened&per_page=100`
    const rows = array(await remote.request(site, path, signal)).map(record)
    return [...new Set(rows.map(row => text(row.source_branch)).filter(Boolean))]
  },
  async defaultBranch(remote: GitLabCiRemote, site: string, repository: string, signal?: AbortSignal): Promise<string | null> {
    const row = record(await remote.request(site, `projects/${encodeURIComponent(repository)}`, signal))
    const branch = typeof row.default_branch === 'string' ? row.default_branch.trim() : ''
    return branch || null
  },
})

export const gitlabMergeRequest = defineService({
  async observe(remote: GitLabMergeRequestRemote, projectId: string, thread: ThreadRow, row: ChannelRow): Promise<void> {
    const site = await remote.site()
    const target = gitlabResource.parse(thread.url!, site)
    if (target.kind !== 'pull')
      return
    gitlabResource.validateTopic(row, target)
    const state = row.state === 'merged' ? 'merged' : row.state === 'closed' ? 'closed' : row.state === 'opened' ? 'open' : null
    if (!state)
      throw new ChannelError('invalid_response')
    const matchedRepo = (await db.repository.listByProject(projectId)).find(repo => gitlabResource.remote(repo.remoteUrl, site)?.repository === target.repository)
    const closedAt = state === 'open' ? undefined : timestamp(row.merged_at ?? row.closed_at ?? row.updated_at)
    await syncChangeRequestState({
      projectId,
      repositoryId: matchedRepo?.id ?? null,
      thread,
      title: typeof row.title === 'string' ? row.title : null,
      state,
      skipClosedTickets: true,
      closedAt,
      onClosed: (id, threadRow, outcome, at) => remote.threadClosed(id, threadRow, outcome, at),
    })
  },
})
