import type { Selectable } from 'kysely'
import type { readChatContext } from '@/ai/_shared/tools/channel'
import type { ResourceReaded, ThreadRow } from '@/channel/_shared/types'
import type { ChatRoundContext } from '@/channel/chat/types'
import type { DB } from '@/database/types'
import type { ShortIds } from '@/utils/short-ids'
import { extractChatScopeAndId } from '@/channel/chat/config'
import { isChatChannelId } from '@/channel/chat/registry'

function channelUrl(refs: ShortIds, url: string | null, threadId: string) {
  if (url === `thread/${threadId}`)
    return undefined
  if (url?.startsWith('thread/'))
    return `thread/${refs.short('th', url.slice(7))}`
  if (url?.startsWith('trigger/'))
    return `trigger/${refs.short('tr', url.slice(8))}`
  return url
}

export function channelThread(refs: ShortIds, thread: ThreadRow) {
  const group = thread.id.startsWith('ds-bot:group:')
  const address = thread.kind === 'chat' && isChatChannelId(thread.channelId) ? extractChatScopeAndId(thread.channelId, thread.refId) : undefined
  return {
    ...thread,
    id: refs.short('th', thread.id),
    refId: address ? undefined : thread.refId,
    roomId: address?.scope === 'group' ? refs.short('r', address.chatId) : undefined,
    projectId: !group && thread.projectId ? refs.short('p', thread.projectId) : null,
    title: group ? null : refs.text(thread.title),
    url: channelUrl(refs, thread.url, thread.id),
  }
}

export function channelTrigger(refs: ShortIds, trigger: Selectable<DB['trigger']>, thread: ThreadRow, extra?: { round?: ChatRoundContext }) {
  return {
    ...trigger,
    id: refs.short('tr', trigger.id),
    threadId: refs.short('th', thread.id),
    text: thread.id.startsWith('ds-bot:group:') ? undefined : trigger.text,
    ref: thread.kind === 'chat' && trigger.ref && trigger.ref !== 'passive_batch' ? refs.short('m', trigger.ref) : trigger.ref,
    url: channelUrl(refs, trigger.url, thread.id),
    ...(extra?.round ? { round: extra.round } : {}),
  }
}

export function channelMessages(refs: ShortIds, result: ResourceReaded, thread: ThreadRow, trigger?: Selectable<DB['trigger']>, extra?: { round?: ChatRoundContext }) {
  for (const item of result.items)
    refs.add('m', item.id)
  return {
    thread: channelThread(refs, thread),
    trigger: trigger && channelTrigger(refs, trigger, thread, extra),
    ...result,
    items: result.items.map(item => ({
      ...item,
      id: refs.short('m', item.id),
      url: channelUrl(refs, item.url, thread.id),
    })),
  }
}

export function channelContext(refs: ShortIds, context: Awaited<ReturnType<typeof readChatContext>>) {
  if (!context)
    return
  const room = 'room' in context ? context.room : undefined
  return {
    ...context,
    chatId: refs.short('r', context.chatId),
    room: room && {
      ...room,
      projects: room.projects.map(project => ({ ...project, id: refs.short('p', project.id) })),
      defaultProjectId: room.defaultProjectId && refs.short('p', room.defaultProjectId),
    },
  }
}
