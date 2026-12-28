import type { ChannelRow } from '@/channel/_shared/types'
import type { GitRemotePort, GitResource } from '@/channel/git/types'
import type { DeliveryReply } from '@/service/courier.types'
import { ChannelError } from '@/channel/_shared/error'
import { record } from '@/channel/_shared/primitives'
import { githubResource } from '@/channel/git/github/resource'
import { defineService } from '@/utils/service'

const MAX_PARENT_HOPS = 16

function missing(error: unknown): boolean {
  return error instanceof ChannelError && error.code === 'not_found'
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function inThread(row: ChannelRow, target: GitResource): boolean {
  if (typeof row.html_url === 'string' && row.html_url) {
    try {
      const parsed = githubResource.parse(row.html_url)
      return parsed.kind === 'pull' && parsed.repository === target.repository && parsed.number === target.number
    }
    catch {
      return false
    }
  }
  if (typeof row.pull_request_url === 'string' && row.pull_request_url) {
    const match = /\/repos\/([^/]+\/[^/]+)\/pulls\/([1-9]\d*)$/.exec(row.pull_request_url)
    return Boolean(match && match[1]!.toLowerCase() === target.repository && Number(match[2]) === target.number)
  }
  return true
}

function triggerCommentId(reply: DeliveryReply, target: GitResource): number | null {
  if (reply.triggerUrl) {
    try {
      const parsed = githubResource.parse(reply.triggerUrl)
      if (parsed.kind !== 'pull' || parsed.repository !== target.repository || parsed.number !== target.number)
        return null
      const match = /^#discussion_r([1-9]\d*)$/.exec(new URL(reply.triggerUrl).hash)
      if (match) {
        const id = Number(match[1])
        return Number.isSafeInteger(id) ? id : null
      }
    }
    catch {
      return null
    }
  }
  const parts = reply.triggerId.split(':')
  if (parts.at(-2) !== 'review_comment')
    return null
  const suffix = parts.at(-1)
  if (!suffix || !/^[1-9]\d*$/.test(suffix))
    return null
  const id = Number(suffix)
  return Number.isSafeInteger(id) ? id : null
}

async function resolveRoot(remote: GitRemotePort, target: GitResource, commentId: number, signal?: AbortSignal): Promise<number | null> {
  let current = commentId
  const seen = new Set<number>()
  for (let hop = 0; hop < MAX_PARENT_HOPS; hop += 1) {
    if (seen.has(current))
      return null
    seen.add(current)
    let row: ChannelRow
    try {
      row = record(await remote.request(target.site, `repos/${target.repository}/pulls/comments/${current}`, signal))
    }
    catch (error) {
      if (missing(error))
        return null
      throw error
    }
    if (!inThread(row, target))
      return null
    if (positiveInteger(row.in_reply_to_id)) {
      current = row.in_reply_to_id
      continue
    }
    return current
  }
  return null
}

export const githubReply = defineService({
  async comments(remote: GitRemotePort, target: GitResource, signal?: AbortSignal): Promise<ChannelRow[]> {
    const rows = (await remote.pages(target.site, githubResource.commentsPath(target), signal)).rows
    if (target.kind === 'pull')
      rows.push(...(await remote.pages(target.site, `${githubResource.apiRoot(target)}/comments`, signal)).rows)
    return rows
  },
  async reply(remote: GitRemotePort, target: GitResource, body: string, reply: DeliveryReply, signal?: AbortSignal): Promise<ChannelRow> {
    if (target.kind === 'pull') {
      const commentId = triggerCommentId(reply, target)
      const root = commentId ? await resolveRoot(remote, target, commentId, signal) : null
      if (root) {
        try {
          return record(await remote.request(target.site, `repos/${target.repository}/pulls/${target.number}/comments/${root}/replies`, signal, 'POST', { body }))
        }
        catch (error) {
          if (!missing(error))
            throw error
        }
      }
    }
    return record(await remote.request(target.site, githubResource.commentsPath(target), signal, 'POST', { body }))
  },
})
