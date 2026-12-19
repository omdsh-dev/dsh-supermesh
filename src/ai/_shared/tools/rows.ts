import type { ShortIds } from '@/utils/short-ids'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import { extractChatScopeAndId } from '@/channel/chat/config'
import { isChatChannelId } from '@/channel/chat/registry'

type Kind = Parameters<ShortIds['short']>[0]

const fields = new Map<string, Kind>([
  ['threadId', 'th'],
  ['thread', 'th'],
  ['triggerId', 'tr'],
  ['trigger', 'tr'],
  ['chatId', 'r'],
  ['messageId', 'm'],
  ['fromMessageId', 'm'],
  ['toMessageId', 'm'],
  ['replyTo', 'm'],
  ['replyToMessageId', 'm'],
  ['parentId', 'm'],
  ['askId', 'i'],
  ['messages', 'i'],
  ['projectId', 'p'],
  ['defaultProjectId', 'p'],
  ['project', 'p'],
  ['projects', 'p'],
  ['notified', 'p'],
  ['workerId', 's'],
  ['sessionId', 's'],
  ['supervisorId', 'sv'],
  ['supervisors', 'sv'],
])
const textFields = new Set(['text', 'message', 'title', 'reason', 'answer', 'description', 'deliveryError', 'prepareError', 'report', 'recoveryNote'])

export function shortenValue(refs: ShortIds, value: unknown, kind?: Kind): unknown {
  function visit(item: unknown, register: boolean, type?: Kind, key = '', parentId?: unknown): unknown {
    if (typeof item === 'string') {
      if (type)
        return refs.short(type, item)
      if (key === 'url' && (item.startsWith('thread/') || item.startsWith('trigger/')))
        return refs.text(item)
      return !register && textFields.has(key) ? refs.text(item) : item
    }
    if (!item || typeof item !== 'object')
      return item
    if (Array.isArray(item))
      return item.map(child => visit(child, register, type, key))
    const result: Record<string, unknown> = {}
    for (const [name, child] of Object.entries(item)) {
      if (name === 'id' && child === parentId)
        continue
      if (name === 'message' && 'origin' in item && item.origin === 'channel') {
        result.message = child
        continue
      }
      if (name === 'url' && 'id' in item && (child === `thread/${item.id}` || child === `trigger/${item.id}`))
        continue
      if ((name === 'name' || name === 'chatTitle') && 'chatId' in item && child === item.chatId) {
        result[name] = visit(child, register, 'r')
        continue
      }
      if (name === 'refId' && type === 'th' && typeof child === 'string' && 'channelId' in item && typeof item.channelId === 'string' && (isChatChannelId(item.channelId) || isBotChannelId(item.channelId))) {
        const { scope, chatId } = isBotChannelId(item.channelId)
          ? extractBotScopeAndId(item.channelId, child)
          : extractChatScopeAndId(item.channelId, child)
        if (scope === 'group')
          result.roomId = visit(chatId, register, 'r')
        continue
      }
      const relatedId = name === 'thread' && 'threadId' in item ? item.threadId : name === 'project' && 'projectId' in item ? item.projectId : undefined
      result[name] = visit(child, register, name === 'id' ? type : fields.get(name), name, relatedId)
    }
    return result
  }
  // 同一批结果可能包含新创建的对象；先收齐它们，再确定冲突所需的前缀长度。
  visit(value, true, kind)
  return visit(value, false, kind)
}

export function shortJson(refs: ShortIds, value: unknown, kind?: Kind): string {
  return JSON.stringify(shortenValue(refs, value, kind))
}

export function resolveSources(refs: ShortIds, input: { projectId: string, threadIds: string[], triggerId?: string }) {
  return {
    projectId: refs.resolve('p', input.projectId),
    threadIds: input.threadIds.map(id => refs.resolve('th', id)),
    triggerId: input.triggerId === undefined ? undefined : refs.resolve('tr', input.triggerId),
  }
}
