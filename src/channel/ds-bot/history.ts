import type { DsBotHost, Room } from './driver.types'
import type { ChatHistoryItem, ChatHistoryQuery } from '@/channel/chat/types'
import { dsBotQuoteKey } from './inbound'

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function selectHistory(items: ChatHistoryItem[], { chatId, mode, messageId, limit = 50 }: ChatHistoryQuery) {
  if (mode === 'thread')
    return items
  if (mode === 'around') {
    const anchor = items.findIndex(item => item.messageId === messageId)
    if (anchor < 0)
      return []
    const start = Math.max(0, Math.min(anchor - Math.floor(limit / 2), items.length - limit))
    return items.slice(start, start + limit)
  }
  if (mode === 'parent' && messageId?.startsWith(`quote:${chatId}:`)) {
    const matches = items.filter(item => dsBotQuoteKey(chatId, item.text) === messageId)
    return matches.length === 1 ? matches : []
  }
  return items.filter(item => item.messageId === messageId)
}

export function groupHistoryLines(rt: DsBotHost['rt'], room: Room, botId: string): { seq: number, item: ChatHistoryItem }[] {
  const chatId = `room:${botId}:${room.id}`
  const book = `group-${room.id}`
  const records = rt.ledger.records(book)
  const excluded = new Set<number>()
  const cancelled = new Set<string>()
  function cancel(row: unknown) {
    if (!record(row))
      return
    for (const key of ['rpcId', 'messageId']) {
      const id = row[key]
      if (typeof id === 'string' && id.trim())
        cancelled.add(`${key}:${id.trim()}`)
    }
  }
  for (const row of records) {
    if (!record(row))
      continue
    if (row.event === 'supersede' && typeof row.targetSeq === 'number')
      excluded.add(row.targetSeq)
    if (row.event !== 'dispatched' || row.all !== true || row.cancelled !== true)
      continue
    cancel(row)
    if (typeof row.targetSeq === 'number') {
      excluded.add(row.targetSeq)
      cancel(rt.ledger.record(book, row.targetSeq))
    }
  }
  const items = new Map<string, { seq: number, item: ChatHistoryItem }>()
  const sessionId = rt.sessionOfRoom(room)
  for (const line of rt.filterGroupLines(room.id, records)) {
    const { seq, time, route, botId: sender } = line
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1 || excluded.has(seq)
      || typeof time !== 'number' || !Number.isFinite(new Date(time).getTime()) || !rt.ledger.isPersisted(book, line)
      || line.event !== undefined || line.kind !== undefined || line.schedule || line.principal || line.via || line.imOrigin
      || line.senderSessionId || line.private || line.privacyScoped || line.taskId || line.work || (line.roomId && line.roomId !== room.id)) {
      continue
    }
    let messageId = `${chatId}:${seq}`
    let senderId = `ds-bot:${botId}:user`
    let senderName = 'DS Bot 用户'
    if (sender === undefined) {
      if (line.who !== 'User' || route !== undefined)
        continue
      const inboxId = typeof line.messageId === 'string' ? line.messageId.trim() : ''
      const rpcId = typeof line.rpcId === 'string' ? line.rpcId.trim() : ''
      if (/^(?:im|api):/.test(rpcId) || cancelled.has(`messageId:${inboxId}`) || cancelled.has(`rpcId:${rpcId}`))
        continue
      if (inboxId || rpcId)
        messageId = `${chatId}:${inboxId ? `msg:${inboxId}` : `rpc:${rpcId}`}`
    }
    else {
      if (typeof sender !== 'string' || (route != null && (!record(route) || (route.kind !== 'visible' && route.kind !== 'note'))))
        continue
      const bot = rt.botOf(sender)
      if (!bot || bot.private || bot.privacy)
        continue
      senderId = `ds-bot:${botId}:bot:${sender}`
      senderName = rt.redactGroupVault(sessionId, rt.redactSecrets(bot.name))
    }
    const text = rt.projectRoomLine(room, line).text
    if (typeof text !== 'string' || !text.trim())
      continue
    items.set(messageId, {
      seq,
      item: { messageId, senderId, senderName, isBot: sender !== undefined, text: rt.redactGroupVault(sessionId, rt.redactSecrets(text)), createdAt: new Date(time).toISOString() },
    })
  }
  return [...items.values()].sort((a, b) => a.seq - b.seq)
}

export function groupHistory(rt: DsBotHost['rt'], room: Room, botId: string) {
  return groupHistoryLines(rt, room, botId)
    .map(row => row.item)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
