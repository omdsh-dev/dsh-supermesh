import type { ChannelRow } from '@/channel/_shared/types'
import type { GitRemotePort, GitResource } from '@/channel/git/types'
import type { DeliveryReply } from '@/service/courier.types'
import { ChannelError } from '@/channel/_shared/error'
import { record } from '@/channel/_shared/primitives'
import { gitlabResource } from '@/channel/git/gitlab/resource'
import { defineService } from '@/utils/service'

function missing(error: unknown): boolean {
  return error instanceof ChannelError && error.code === 'not_found'
}

function notesOf(discussion: ChannelRow): ChannelRow[] {
  if (!Array.isArray(discussion.notes))
    return []
  return discussion.notes.filter((note): note is ChannelRow => Boolean(note) && typeof note === 'object' && !Array.isArray(note))
}

function numericId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
    return value
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) {
    const id = Number(value)
    return Number.isSafeInteger(id) ? id : null
  }
  return null
}

function triggerNoteId(reply: DeliveryReply, target: GitResource): number | null {
  if (reply.triggerUrl) {
    try {
      const parsed = gitlabResource.parse(reply.triggerUrl, target.site)
      if (parsed.kind !== 'pull' || parsed.repository !== target.repository || parsed.number !== target.number)
        return null
      const match = /^#note_([1-9]\d*)$/.exec(new URL(reply.triggerUrl).hash)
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
  if (parts.at(-2) !== 'note')
    return null
  return numericId(parts.at(-1))
}

async function findDiscussion(remote: GitRemotePort, target: GitResource, noteId: number, signal?: AbortSignal): Promise<string | null> {
  let rows: ChannelRow[]
  try {
    rows = (await remote.pages(target.site, `${gitlabResource.apiRoot(target)}/discussions`, signal)).rows
  }
  catch (error) {
    if (missing(error))
      return null
    throw error
  }
  for (const discussion of rows) {
    const notes = notesOf(discussion)
    if (!notes.some(note => numericId(note.id) === noteId))
      continue
    const diff = notes.some(note => note.type === 'DiffNote' || (note.position !== undefined && note.position !== null))
    if (!diff)
      return null
    const id = typeof discussion.id === 'string'
      ? discussion.id
      : typeof discussion.id === 'number' && Number.isSafeInteger(discussion.id) ? String(discussion.id) : ''
    return id || null
  }
  return null
}

export const gitlabReply = defineService({
  async reply(remote: GitRemotePort, target: GitResource, body: string, reply: DeliveryReply, signal?: AbortSignal): Promise<ChannelRow> {
    const topLevel = async (): Promise<ChannelRow> => record(await remote.request(target.site, `${gitlabResource.apiRoot(target)}/notes`, signal, 'POST', { body }))
    if (target.kind !== 'pull')
      return topLevel()
    const noteId = triggerNoteId(reply, target)
    if (!noteId)
      return topLevel()
    const discussionId = await findDiscussion(remote, target, noteId, signal)
    if (!discussionId)
      return topLevel()
    try {
      return record(await remote.request(target.site, `${gitlabResource.apiRoot(target)}/discussions/${encodeURIComponent(discussionId)}/notes`, signal, 'POST', { body }))
    }
    catch (error) {
      if (!missing(error))
        throw error
      return topLevel()
    }
  },
})
