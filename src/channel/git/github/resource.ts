import type { ChannelItem, ChannelRow } from '@/channel/_shared/types'
import type { GitRemoteTarget, GitResource } from '@/channel/git/types'
import { ChannelError } from '@/channel/_shared/error'
import { identity, number, record, text, timestamp } from '@/channel/_shared/primitives'
import { defineService } from '@/utils/service'

export const GITHUB_SITE = 'https://github.com'

export const githubResource = defineService({
  of(remoteUrl: string | null): string | null {
    if (!remoteUrl)
      return null
    const ssh = /^git@github\.com:([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(remoteUrl)
    if (ssh)
      return ssh[1]!.toLowerCase()
    try {
      const url = new URL(remoteUrl)
      if (!['https:', 'ssh:'].includes(url.protocol) || url.hostname !== 'github.com' || url.password || url.search || url.hash || url.port)
        return null
      const match = /^\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url.pathname)
      return match?.[1]?.toLowerCase() ?? null
    }
    catch {
      return null
    }
  },
  remote(remoteUrl: string | null): GitRemoteTarget | null {
    const repository = githubResource.of(remoteUrl)
    return repository ? { site: GITHUB_SITE, repository } : null
  },
  renamed(configured: string, fullName: string): string | null {
    const canonical = githubResource.of(`${GITHUB_SITE}/${fullName}`)
    if (!canonical)
      throw new ChannelError('invalid_response')
    return canonical === configured ? null : canonical
  },
  parse(value: string): GitResource {
    const short = /^github:([^/:]+\/[^/:]+):(issue|pull):([1-9]\d*)$/.exec(value)
    if (short)
      return { site: GITHUB_SITE, repository: short[1]!.toLowerCase(), kind: short[2] as 'issue' | 'pull', number: Number(short[3]) }
    let url: URL
    try {
      url = new URL(value.startsWith('github/') ? `${GITHUB_SITE}/${value.slice(7)}` : value)
    }
    catch {
      throw new ChannelError('invalid_resource')
    }
    const match = /^\/([\w.-]+\/[\w.-]+)\/(issues|pull)\/([1-9]\d*)\/?$/i.exec(url.pathname)
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.port || !match)
      throw new ChannelError('invalid_resource')
    return { site: GITHUB_SITE, repository: match[1]!.toLowerCase(), kind: match[2] === 'pull' ? 'pull' : 'issue', number: Number(match[3]) }
  },
  source(target: GitRemoteTarget): string {
    return target.repository
  },
  url(target: GitResource): string {
    return `${GITHUB_SITE}/${target.repository}/${target.kind === 'pull' ? 'pull' : 'issues'}/${target.number}`
  },
  apiRoot(target: GitResource): string {
    return `repos/${target.repository}/${target.kind === 'pull' ? 'pulls' : 'issues'}/${target.number}`
  },
  commentsPath(target: GitResource): string {
    return `repos/${target.repository}/issues/${target.number}/comments`
  },
  threadRefId(target: GitResource): string {
    return `${target.repository}:${target.number}`
  },
  validate(row: ChannelRow, target: GitResource): void {
    const url = githubResource.parse(text(row.html_url))
    if (number(row.number) !== target.number || url.repository !== target.repository || url.kind !== target.kind)
      throw new ChannelError('source_repository_mismatch')
  },
  item(row: ChannelRow, kind: ChannelItem['kind']): ChannelItem {
    const replyToId = row.in_reply_to_id
    const replyTo = kind === 'review_comment' && typeof replyToId === 'number' && Number.isSafeInteger(replyToId) && replyToId > 0 ? String(replyToId) : undefined
    return {
      id: identity(row.id),
      kind,
      actor: text(record(row.user).login),
      body: typeof row.body === 'string' ? row.body : typeof row.state === 'string' ? row.state : '',
      url: text(row.html_url),
      createdAt: timestamp(row.created_at ?? row.submitted_at),
      updatedAt: timestamp(row.updated_at ?? row.submitted_at ?? row.created_at),
      ...(replyTo ? { replyTo } : {}),
    }
  },
})
