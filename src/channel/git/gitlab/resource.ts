import type { ChannelItem, ChannelRow } from '@/channel/_shared/types'
import type { GitRemoteTarget, GitResource } from '@/channel/git/types'
import { ChannelError } from '@/channel/_shared/error'
import { identity, number, record, text, timestamp } from '@/channel/_shared/primitives'
import { gitlabHosts } from '@/channel/git/gitlab/hosts'
import { gitlabSite } from '@/channel/git/gitlab/site'
import { defineService } from '@/utils/service'

export const gitlabResource = defineService({
  remote(remoteUrl: string | null, host: string): GitRemoteTarget | null {
    if (!remoteUrl)
      return null
    const site = gitlabSite(host)
    const allowed = gitlabHosts.allowed(site)
    const scp = /^git@([^/:]+):(.+)$/.exec(remoteUrl)
    if (scp) {
      if (!allowed.some(entry => hostnameOf(entry) === scp[1]!.toLowerCase()))
        return null
      const repository = gitlabResource.path(scp[2]!.replace(/\.git$/, ''))
      return repository ? { site, repository } : null
    }
    try {
      const url = new URL(remoteUrl)
      if (!['http:', 'https:', 'ssh:'].includes(url.protocol) || !allowed.includes(url.host) || url.password || url.search || url.hash)
        return null
      if (url.protocol === 'ssh:' ? url.username !== 'git' : Boolean(url.username))
        return null
      const repository = gitlabResource.path(url.pathname.replace(/^\//, '').replace(/\/$/, '').replace(/\.git$/, ''))
      return repository ? { site, repository } : null
    }
    catch {
      return null
    }
  },
  path(value: string): string | null {
    const segments = value.split('/')
    return segments.length >= 2 && segments.every(segment => /^\w[\w.-]*$/.test(segment) && segment !== '.' && segment !== '..') ? value : null
  },
  parse(value: string, site: string): GitResource {
    const short = /^gitlab:([^:]+):(issue|pull|mr):([1-9]\d*)$/.exec(value)
    if (short) {
      const repository = gitlabResource.path(short[1]!)
      const num = Number(short[3])
      if (repository && Number.isSafeInteger(num))
        return { site, repository, kind: short[2] === 'issue' ? 'issue' : 'pull', number: num }
      throw new ChannelError('invalid_resource')
    }
    let url: URL
    try {
      url = new URL(value.startsWith('gitlab/') ? `${site}/${value.slice(7)}` : value)
    }
    catch {
      throw new ChannelError('invalid_resource')
    }
    // Accept all four GitLab URL shapes (11.3.5 legacy without `/-/` and newer `/-/issues|work_items|merge_requests`).
    const match = /^\/(.+?)(?:\/-\/(issues|work_items|merge_requests)|\/(issues|merge_requests))\/([1-9]\d*)\/?$/.exec(url.pathname)
    const repository = match && gitlabResource.path(match[1]!)
    const num = Number(match?.[4])
    if (!['http:', 'https:'].includes(url.protocol) || !gitlabHosts.allowed(site).includes(url.host) || url.username || url.password || url.search || (url.hash && !/^#note_[1-9]\d*$/.test(url.hash)) || !repository || !Number.isSafeInteger(num))
      throw new ChannelError('invalid_resource')
    const kind = (match![2] ?? match![3]) === 'merge_requests' ? 'pull' : 'issue'
    return { site, repository, kind, number: num }
  },
  source(target: GitRemoteTarget): string {
    return `${target.site}/${target.repository}`
  },
  url(target: GitResource): string {
    // Emit legacy 11.3.5 form without `/-/`: newer GitLab redirects 301, old 11.3.5 avoids 404.
    return `${gitlabResource.source(target)}/${target.kind === 'issue' ? 'issues' : 'merge_requests'}/${target.number}`
  },
  apiRoot(target: GitResource): string {
    return `projects/${encodeURIComponent(target.repository)}/${target.kind === 'issue' ? 'issues' : 'merge_requests'}/${target.number}`
  },
  commentsPath(target: GitResource): string {
    return `${gitlabResource.apiRoot(target)}/notes?sort=asc&order_by=updated_at`
  },
  threadRefId(target: GitResource): string {
    return `${gitlabResource.source(target)}:${target.kind}:${target.number}`
  },
  validateTopic(row: ChannelRow, target: GitResource): void {
    const remote = gitlabResource.parse(text(row.web_url), target.site)
    if (number(row.iid) !== target.number || gitlabResource.url(remote) !== gitlabResource.url(target))
      throw new ChannelError('source_repository_mismatch')
  },
  validateNote(row: ChannelRow, target: GitResource): void {
    identity(row.id)
    if (row.noteable_iid !== undefined && number(row.noteable_iid) !== target.number)
      throw new ChannelError('source_repository_mismatch')
    if (row.noteable_type !== undefined && row.noteable_type !== (target.kind === 'issue' ? 'Issue' : 'MergeRequest'))
      throw new ChannelError('source_repository_mismatch')
    if (row.web_url !== undefined && gitlabResource.url(gitlabResource.parse(text(row.web_url), target.site)) !== gitlabResource.url(target))
      throw new ChannelError('source_repository_mismatch')
  },
  item(row: ChannelRow, kind: ChannelItem['kind'], target: GitResource): ChannelItem {
    if (kind === 'comment')
      gitlabResource.validateNote(row, target)
    return {
      id: identity(row.id),
      kind,
      actor: text(record(row.author).username),
      body: typeof row.body === 'string' ? row.body : typeof row.description === 'string' ? row.description : typeof row.state === 'string' ? row.state : '',
      url: kind === 'comment' ? `${gitlabResource.url(target)}#note_${identity(row.id)}` : text(row.web_url),
      createdAt: timestamp(row.created_at),
      updatedAt: timestamp(row.updated_at ?? row.created_at),
    }
  },
})

function hostnameOf(host: string): string {
  try {
    return new URL(`http://${host}`).hostname
  }
  catch {
    return host
  }
}
