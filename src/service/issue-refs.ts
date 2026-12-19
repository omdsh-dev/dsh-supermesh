import type { ThreadRow } from '@/service/courier.types'
import { ChannelError } from '@/channel/_shared/error'
import { record, text, timestamp } from '@/channel/_shared/primitives'
import { github } from '@/channel/github/channel'
import { resource as gh } from '@/channel/github/service/resource'
import { gitlab } from '@/channel/gitlab/channel'
import { resource as gl } from '@/channel/gitlab/service/resource'
import { db } from '@/database'
import { defineService } from '@/utils/service'

type Repository = { channelId: 'github', repository: string } | { channelId: 'gitlab', repository: string, site: string }
interface Issue { number: number, thread: ThreadRow, existing: boolean, state?: 'open' | 'closed' }

async function repositoryFor(remoteUrl: string | null): Promise<Repository> {
  const repository = gh.of(remoteUrl)
  if (repository)
    return { channelId: 'github', repository }
  const remote = gl.remote(remoteUrl, await gitlab.site())
  if (!remote)
    throw new ChannelError('unknown_repository')
  return { channelId: 'gitlab', ...remote }
}

function validateUrl(repo: Repository, number: number, url: string) {
  const target = repo.channelId === 'github' ? gh.parse(url) : gl.parse(url, repo.site)
  if (target.kind !== 'issue')
    throw new ChannelError('not_issue')
  if (target.repository !== repo.repository || target.number !== number)
    throw new ChannelError('source_repository_mismatch')
}

async function resolve(projectId: string, repo: Repository, number: number, signal?: AbortSignal): Promise<Issue> {
  const { channelId, repository } = repo
  const refId = repo.channelId === 'github' ? `${repository}:${number}` : `${gl.source(repo)}:issue:${number}`
  const existing = await db.thread.findByRef(channelId, refId)
  if (existing) {
    if (existing.kind !== 'issue')
      throw new ChannelError('not_issue')
    if (existing.projectId && existing.projectId !== projectId)
      throw new ChannelError('source_repository_mismatch')
    validateUrl(repo, number, text(existing.url))
    if (existing.title !== `#${number}`)
      return { number, thread: existing, existing: true }
  }
  const row = record(repo.channelId === 'github'
    ? await github.request(`repos/${repository}/issues/${number}`, signal)
    : await gitlab.request(repo.site, gl.apiRoot({ ...repo, kind: 'issue', number }), signal))
  if (row.pull_request)
    throw new ChannelError('not_issue')
  if ((channelId === 'github' ? row.number : row.iid) !== number)
    throw new ChannelError('source_repository_mismatch')
  const url = text(channelId === 'github' ? row.html_url : row.web_url)
  validateUrl(repo, number, url)
  const state = row.state === 'opened' ? 'open' : row.state
  if (state !== 'open' && state !== 'closed')
    throw new ChannelError('invalid_response')
  const thread: ThreadRow = {
    id: existing?.id ?? `${channelId}:${refId}`,
    channelId,
    mainAgentId: existing?.mainAgentId ?? null,
    projectId,
    refId,
    kind: 'issue',
    title: text(row.title),
    url,
    createdAt: timestamp(row.created_at),
    updatedAt: timestamp(row.updated_at),
    triage: existing?.triage ?? 'pending',
    triagedAt: existing?.triagedAt ?? null,
  }
  return { number, thread, existing: Boolean(existing), state }
}

function reason(error: unknown): string {
  if (!(error instanceof ChannelError))
    throw error
  return error.code.split(':')[0]!
}

export const issueRefs = defineService({
  async prepare(projectId: string, refs: readonly number[], signal?: AbortSignal) {
    const issues: Issue[] = []
    const errors: { issueRef: number, reason: string }[] = []
    const numbers = [...new Set(refs)]
    for (const issueRef of numbers) {
      if (!Number.isSafeInteger(issueRef) || issueRef <= 0)
        errors.push({ issueRef, reason: 'invalid_issue_ref' })
    }
    if (!numbers.length || errors.length)
      return { issues, errors, remoteUrl: undefined }
    const project = await db.project.findById(projectId)
    const remoteUrl = project?.remoteUrl
    let repo: Repository
    try {
      if (!project?.enabled)
        throw new ChannelError(project ? 'project_disabled' : 'unknown_project')
      repo = await repositoryFor(project.remoteUrl)
      if (!(await db.channel.findById(repo.channelId))?.enabled)
        throw new ChannelError('channel_disabled')
    }
    catch (error) {
      return { issues, remoteUrl, errors: numbers.map(issueRef => ({ issueRef, reason: reason(error) })) }
    }
    for (const issueRef of numbers) {
      signal?.throwIfAborted()
      try {
        issues.push(await resolve(projectId, repo, issueRef, signal))
      }
      catch (error) {
        signal?.throwIfAborted()
        errors.push({ issueRef, reason: reason(error) })
      }
    }
    return { issues, errors, remoteUrl }
  },
})
