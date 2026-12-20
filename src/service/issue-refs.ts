import type { GitChannelInstance, GitProvider, GitRemoteTarget, GitResource } from '@/channel/git'
import type { ThreadRow } from '@/service/courier.types'
import { ChannelError } from '@/channel/_shared/error'
import { number, record, text, timestamp } from '@/channel/_shared/primitives'
import { db } from '@/database'
import { git } from '@/service/git'
import { defineService } from '@/utils/service'

interface ResolvedRepository {
  provider: GitProvider
  channel: GitChannelInstance
  target: GitRemoteTarget
}

interface Issue {
  number: number
  thread: ThreadRow
  existing: boolean
  state?: 'open' | 'closed'
}

async function repositoryFor(remoteUrl: string | null): Promise<ResolvedRepository> {
  const resolved = await git.resolveForRemote(remoteUrl)
  if (!resolved)
    throw new ChannelError('unknown_repository')
  return resolved
}

function validateUrl(repo: ResolvedRepository, issueNumber: number, url: string): void {
  const parsed = repo.provider.parse(url, repo.target.site)
  if (parsed.kind !== 'issue')
    throw new ChannelError('not_issue')
  if (parsed.repository !== repo.target.repository || parsed.number !== issueNumber)
    throw new ChannelError('source_repository_mismatch')
}

async function resolve(projectId: string, repo: ResolvedRepository, issueNumber: number, signal?: AbortSignal): Promise<Issue> {
  const { provider, channel: gitChannel, target } = repo
  const issueTarget: GitResource = { ...target, kind: 'issue', number: issueNumber }
  const refId = provider.threadRefId(issueTarget)
  const existing = await db.thread.findByRef(provider.id, refId)
  if (existing) {
    if (existing.kind !== 'issue')
      throw new ChannelError('not_issue')
    if (existing.projectId && existing.projectId !== projectId)
      throw new ChannelError('source_repository_mismatch')
    validateUrl(repo, issueNumber, text(existing.url))
    if (existing.title !== `#${issueNumber}`)
      return { number: issueNumber, thread: existing, existing: true }
  }
  const row = record(await gitChannel.request(target.site, provider.apiRoot(issueTarget), signal))
  if (row.pull_request)
    throw new ChannelError('not_issue')
  const remoteNumber = provider.topicNumber ? provider.topicNumber(row) : number(row.number ?? row.iid)
  if (remoteNumber !== issueNumber)
    throw new ChannelError('source_repository_mismatch')
  const url = provider.topicUrl ? provider.topicUrl(row) : text(row.html_url ?? row.web_url)
  validateUrl(repo, issueNumber, url)
  const state = row.state === 'opened' ? 'open' : row.state
  if (state !== 'open' && state !== 'closed')
    throw new ChannelError('invalid_response')
  const thread: ThreadRow = {
    id: existing?.id ?? `${provider.id}:${refId}`,
    channelId: provider.id,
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
  return { number: issueNumber, thread, existing: Boolean(existing), state }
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
    let remoteUrl: string | null | undefined
    let repo: ResolvedRepository
    try {
      if (!project?.enabled)
        throw new ChannelError(project ? 'project_disabled' : 'unknown_project')
      const repos = await db.repository.listEnabledByProject(projectId)
      let matched: { repo: ResolvedRepository, remoteUrl: string } | undefined
      for (const candidate of repos) {
        if (!candidate.remoteUrl)
          continue
        try {
          matched = { repo: await repositoryFor(candidate.remoteUrl), remoteUrl: candidate.remoteUrl }
          break
        }
        catch {
          continue
        }
      }
      if (!matched)
        throw new ChannelError('unknown_repository')
      repo = matched.repo
      remoteUrl = matched.remoteUrl
      if (!(await db.channel.findById(repo.provider.id))?.enabled)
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
