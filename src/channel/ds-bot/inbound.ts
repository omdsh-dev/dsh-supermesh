import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import type { ChatInboundMessage } from '@/channel/chat/types'

interface Room {
  id: string
  name: string
  members: readonly string[]
  records: readonly unknown[]
  isCancelled?: (inboxId?: string, rpcId?: string) => boolean
}

type Address = { scope: 'direct', botId: string, roomId?: never } | { scope: 'group', botId: string, roomId: string }

export function parseDsBotChatId(chatId: string): Address | undefined {
  const [kind, botId, roomId, extra] = chatId.split(':')
  if (!botId || extra !== undefined || /\s/.test(chatId))
    return
  if (kind === 'dm' && roomId === undefined)
    return { scope: 'direct', botId }
  if (kind === 'room' && roomId)
    return { scope: 'group', botId, roomId }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function dsBotTurn(messages: GenerateOptions['messages']) {
  const exchangeIds: string[] = []
  const inputs: { source: Record<string, unknown>, id: string, text: string }[] = []
  const start = messages.findLastIndex(message => message.role === 'assistant' || message.role === 'tool') + 1
  for (const message of messages.slice(start)) {
    if (message.role !== 'user' || !message.id || !isRecord(message.source))
      continue
    const source: Record<string, unknown> = message.source
    if (source.kind === 'bot' && source.form === 'relay' && source.role === 'request'
      && source.audience === 'user' && source.deferred === true && source.senderName === 'Supermesh'
      && typeof source.exchangeId === 'string' && source.exchangeId.startsWith('supermesh:reply:')) {
      exchangeIds.push(source.exchangeId)
    }
    if (source.kind === 'user') {
      const text = message.content.filter(block => block.type === 'text').map(block => block.text).join('\n').trim()
      inputs.push({ source, id: message.id, text })
    }
    else if (source.kind === 'bot' && source.role === 'room') {
      inputs.push({ source, id: message.id, text: '' })
    }
  }
  return { exchangeIds, inputs }
}

function localOrigin(value: Record<string, unknown>) {
  return value.principal === undefined && value.via === undefined && value.imOrigin === undefined
    && value.senderSessionId === undefined && value.botId === undefined
    && value.work === undefined && value.askedBy === undefined && value.resultRef === undefined && value.taskId === undefined
    && (value.rpcId === undefined || (typeof value.rpcId === 'string' && !/^(?:im|api):/.test(value.rpcId.trim())))
}

function addressedText(text: string, refs: unknown, members: readonly string[], target: string) {
  if (!Array.isArray(refs))
    return
  let addressed = false
  let mentionedOthers = false
  let prefixEnd = 0
  for (const ref of refs) {
    if (!isRecord(ref))
      continue
    const { botId, start, end } = ref
    if (typeof botId !== 'string' || !members.includes(botId)
      || typeof start !== 'number' || !Number.isInteger(start) || text[start] !== '@'
      || typeof end !== 'number' || !Number.isInteger(end) || end <= start + 1 || end > text.length) {
      continue
    }
    if (botId === target) {
      addressed = true
      if (start === 0)
        prefixEnd = end
    }
    else {
      mentionedOthers = true
    }
  }
  if (addressed)
    return { text: text.slice(prefixEnd).trim() || text, mentionedBot: true, mentionedOthers }
}

export function normalizeDsBotInbound(botId: string, turn: ReturnType<typeof dsBotTurn>, room?: Room): ChatInboundMessage[] | undefined {
  const actor = { senderId: `ds-bot:${botId}:user`, senderName: 'DS Bot 用户' }
  const messages: ChatInboundMessage[] = []
  if (!room) {
    const chatId = `dm:${botId}`
    for (const { source, id, text } of turn.inputs) {
      if (source.kind !== 'user' || !localOrigin(source) || typeof source.rpcId !== 'string' || !source.rpcId.trim()
        || source.form !== undefined || source.role !== undefined || source.roomId !== undefined || !text) {
        continue
      }
      messages.push({ ...actor, scope: 'direct', chatId, messageId: `${chatId}:${id}`, text, mentionedBot: false, createdAt: new Date().toISOString() })
    }
    return messages.length ? messages : undefined
  }

  if (!room.members.includes(botId))
    return
  const deliveries = turn.inputs.filter(({ source }) => source.kind === 'bot' && source.form === 'relay'
    && source.role === 'room' && source.roomId === room.id && source.userOriginated === true && localOrigin(source)
    && !source.silent && !source.deferred && !source.retried && !source.resumed && !source.resumedUpstream)
  if (!deliveries.length)
    return

  const identities = new Set<string>()
  const sequences = new Set<number>()
  for (const { source } of deliveries) {
    if (Array.isArray(source.roomMessageIdentities)) {
      for (const key of source.roomMessageIdentities)
        identities.add(key)
    }
    if (Array.isArray(source.ledgerDispatchSeqs)) {
      for (const seq of source.ledgerDispatchSeqs)
        sequences.add(seq)
    }
  }
  if (!identities.size && !sequences.size)
    return
  const chatId = `room:${botId}:${room.id}`
  const superseded = new Set(room.records.flatMap(row => isRecord(row) && row.event === 'supersede' ? [row.targetSeq] : []))
  const admitted = new Set<string>()
  for (const record of room.records) {
    if (!isRecord(record) || record.who !== 'User' || record.kind !== undefined || record.event !== undefined
      || record.schedule || record.route !== undefined || !localOrigin(record)) {
      continue
    }
    const { seq, messageId, rpcId, text, time } = record
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1 || superseded.has(seq) || typeof text !== 'string' || !text.trim())
      continue
    const msg = typeof messageId === 'string' ? messageId.trim() : ''
    const rpc = typeof rpcId === 'string' ? rpcId.trim() : ''
    const keys = [msg && `msg:${msg}`, rpc && `rpc:${rpc}`].filter(Boolean)
    if ((!sequences.has(seq) && !keys.some(key => identities.has(key)))
      || keys.some(key => admitted.has(key)) || room.isCancelled?.(msg, rpc)) {
      continue
    }
    const addressed = addressedText(text, record.mentionRefs, room.members, botId)
    if (!addressed || typeof time !== 'number' || !Number.isFinite(new Date(time).getTime()))
      continue
    for (const key of keys)
      admitted.add(key)
    messages.push({
      ...actor,
      ...addressed,
      scope: 'group',
      chatId,
      chatTitle: room.name,
      messageId: `${chatId}:${keys[0] ?? seq}`,
      createdAt: new Date(time).toISOString(),
    })
  }
  return messages
}
