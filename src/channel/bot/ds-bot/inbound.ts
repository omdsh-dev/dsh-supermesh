import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import type { Room as DsBotRoom } from './driver.types'
import type { BotInboundMessage, BotRoundContext } from '@/channel/bot/types'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { questionAnswer } from './questions'

// DS Bot 0.4.12 的「回复」只插入 Markdown 引文，不带原消息标识。
export function dsBotQuoteKey(chatId: string, text: string) {
  return `quote:${chatId}:${createHash('sha256').update(text.replace(/\r\n/g, '\n').trim()).digest('hex')}`
}

function quotedReply(chatId: string, text: string) {
  const lines = text.split(/\r?\n/)
  const end = lines.findIndex(line => !/^>(?: |$)/.test(line))
  if (end <= 0 || lines[end]!.trim())
    return
  const quote = lines.slice(0, end).map(line => line.slice(2)).join('\n')
  const body = lines.slice(end).join('\n').trim()
  return { replyToMessageId: dsBotQuoteKey(chatId, quote), text: body.startsWith('>') ? '' : body }
}

interface Room extends Pick<DsBotRoom, 'id' | 'name' | 'admin' | 'mode' | 'members'> {
  records: readonly unknown[]
  isCancelled?: (inboxId?: string, rpcId?: string) => boolean
  roundContext?: (exchangeId?: string) => BotRoundContext | undefined
}

type Address = { scope: 'direct', botId: string, workId?: string, roomId?: never } | { scope: 'group', botId: string, roomId: string, workId?: never }

export function parseDsBotChatId(chatId: string): Address | undefined {
  const [kind, botId, roomId, extra] = chatId.split(':')
  if (!botId || extra !== undefined || /\s/.test(chatId))
    return
  if (kind === 'dm' && roomId === undefined)
    return { scope: 'direct', botId }
  if (kind === 'work' && roomId)
    return { scope: 'direct', botId, workId: roomId }
  if (kind === 'room' && roomId)
    return { scope: 'group', botId, roomId }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extractDsBotContentText(content: readonly unknown[]): string {
  const parts: string[] = []
  for (const raw of content) {
    if (!isRecord(raw))
      continue
    if (raw.type === 'text' && typeof raw.text === 'string' && raw.text.trim()) {
      parts.push(raw.text)
      continue
    }
    if (raw.type === 'image') {
      const localPath = typeof raw.path === 'string' && raw.path.trim()
        ? raw.path.trim()
        : typeof raw.filePath === 'string' && raw.filePath.trim()
          ? raw.filePath.trim()
          : null
      if (localPath) {
        parts.push(`[图片附件: ${localPath}]`)
        continue
      }
      const url = typeof raw.url === 'string' && raw.url.trim()
        ? raw.url.trim()
        : isRecord(raw.source) && typeof raw.source.url === 'string' && raw.source.url.trim()
          ? raw.source.url.trim()
          : null
      if (url && !url.startsWith('data:')) {
        parts.push(`[图片附件: ${url}]`)
        continue
      }
      const dataStr = typeof raw.data === 'string' && raw.data.trim()
        ? raw.data.trim()
        : isRecord(raw.source) && typeof raw.source.data === 'string' && raw.source.data.trim()
          ? raw.source.data.trim()
          : url?.startsWith('data:image/')
            ? url.split(',')[1] ?? ''
            : ''
      if (dataStr) {
        try {
          const bytes = Buffer.from(dataStr, 'base64')
          if (bytes.byteLength > 0 && bytes.byteLength <= 10 * 1024 * 1024) {
            const mediaType = (typeof raw.mediaType === 'string' ? raw.mediaType : isRecord(raw.source) && typeof raw.source.media_type === 'string' ? raw.source.media_type : 'image/png').toLowerCase()
            const ext = mediaType.includes('jpeg') || mediaType.includes('jpg') ? '.jpg' : mediaType.includes('webp') ? '.webp' : mediaType.includes('gif') ? '.gif' : '.png'
            const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
            const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
            const dir = join(dshHome, '.supermesh', 'uploads', 'ds-bot')
            mkdirSync(dir, { recursive: true })
            const target = join(dir, `${hash}${ext}`)
            if (!existsSync(target))
              writeFileSync(target, bytes)
            parts.push(`[图片附件: ${target}]`)
          }
        }
        catch {}
      }
    }
  }
  return parts.join('\n').trim()
}

export function dsBotTurn(messages: GenerateOptions['messages'], claimed: ReadonlySet<string>) {
  const inputs: { source: Record<string, unknown>, id: string, text: string }[] = []
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message.role === 'assistant' || message.role === 'tool')
      break
    if (message.role !== 'user' || !message.id || !claimed.has(message.id) || !isRecord(message.source))
      continue
    const source: Record<string, unknown> = message.source
    if (source.kind === 'user' || source.kind === 'user-question-reply') {
      const text = extractDsBotContentText(message.content)
      inputs.push({ source, id: message.id, text })
    }
    else if (source.kind === 'bot' && (source.role === 'room' || source.role === 'request')) {
      const text = source.role === 'request'
        ? extractDsBotContentText(message.content)
        : ''
      inputs.push({ source, id: message.id, text })
    }
  }
  return { inputs: inputs.reverse() }
}

export function workDelegationText(rawText: string | undefined, goal: string | undefined): string | undefined {
  const rendered = rawText?.replace(/\r\n/g, '\n').trim()
  if (rendered) {
    const lineEnd = rendered.indexOf('\n')
    const header = lineEnd > 0 && /^\[Work[^\]]*\]$/.test(rendered.slice(0, lineEnd))
    if (header) {
      const body = rendered.slice(lineEnd + 1).trim()
      if (body)
        return body
    }
    else if (!/^\[Work[^\]]*\]$/.test(rendered)) {
      return rendered
    }
  }
  return goal?.trim() || undefined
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

function localUserLine(record: unknown) {
  if (!isRecord(record) || record.who !== 'User' || record.kind !== undefined || record.event !== undefined
    || record.schedule || record.route !== undefined || !localOrigin(record)) {
    return
  }
  const { seq, messageId, rpcId, text, time, mentionRefs } = record
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1 || typeof text !== 'string' || !text.trim()
    || typeof time !== 'number' || !Number.isFinite(new Date(time).getTime())) {
    return
  }
  const msg = typeof messageId === 'string' ? messageId.trim() : ''
  const rpc = typeof rpcId === 'string' ? rpcId.trim() : ''
  const keys = [msg && `msg:${msg}`, rpc && `rpc:${rpc}`].filter(Boolean)
  return { seq, text, time, mentionRefs, msg, rpc, keys }
}

function invitedByDefault(botId: string, room: Room) {
  return room.mode === 'everyone' || (room.mode === 'admin' && (!room.admin || !room.members.includes(room.admin) || room.admin === botId))
}

// DS Bot 的 mentionRefs 只记录成员，不记录全员点名。最终仍须由宿主投递给本成员。
const everyoneMention = /(?:^|[^\w./])@(?:all|everyone|所有人|全体)(?![\w/\\-]|\.[\w-])/i

export function observeDsBotLine(botId: string, room: Room, record: object): BotInboundMessage | undefined {
  if (invitedByDefault(botId, room))
    return
  const line = localUserLine(record)
  if (!line?.rpc || !room.members.includes(botId) || !Array.isArray(line.mentionRefs) || line.mentionRefs.length)
    return
  const { seq, text, time, msg, rpc, keys } = line
  const chatId = `room:${botId}:${room.id}`
  if (everyoneMention.test(text) || quotedReply(chatId, text) || room.isCancelled?.(msg, rpc) || !room.records.includes(record))
    return
  for (const row of room.records) {
    if (!isRecord(row))
      continue
    if (row.event === 'supersede' && row.targetSeq === seq)
      return
    if (typeof row.seq === 'number' && row.seq < seq && (row.rpcId === rpc || (msg && row.messageId === msg)) && localUserLine(row))
      return
  }
  return {
    senderId: `ds-bot:${botId}:user`,
    senderName: 'DS Bot 用户',
    scope: 'group',
    chatId,
    chatTitle: room.name,
    messageId: `${chatId}:${keys[0]}`,
    createdAt: new Date(time).toISOString(),
    text,
    mentionedBot: false,
  }
}

export function normalizeDsBotInbound(botId: string, turn: ReturnType<typeof dsBotTurn>, room?: Room): BotInboundMessage[] | undefined {
  const actor = { senderId: `ds-bot:${botId}:user`, senderName: 'DS Bot 用户' }
  const messages: BotInboundMessage[] = []
  if (!room) {
    const chatId = `dm:${botId}`
    for (const { source, id, text } of turn.inputs) {
      if (!localOrigin(source) || source.form !== undefined || source.role !== undefined || source.roomId !== undefined || !text)
        continue
      const base = { ...actor, chatId, messageId: `${chatId}:${id}`, mentionedBot: false, createdAt: new Date().toISOString() }
      if (source.kind === 'user-question-reply') {
        const answer = questionAnswer(chatId, source, text)
        if (answer)
          messages.push({ ...base, scope: 'direct', ...answer })
      }
      else if (source.kind === 'user' && typeof source.rpcId === 'string' && source.rpcId.trim()) {
        messages.push({ ...base, scope: 'direct', text, ...quotedReply(chatId, text) })
      }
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
  const deliveryContexts = deliveries.map(({ source }) => {
    const keys = new Set<string>()
    const seqs = new Set<number>()
    if (Array.isArray(source.roomMessageIdentities)) {
      for (const key of source.roomMessageIdentities) keys.add(String(key))
    }
    if (Array.isArray(source.ledgerDispatchSeqs)) {
      for (const seq of source.ledgerDispatchSeqs) {
        if (typeof seq === 'number')
          seqs.add(seq)
      }
    }
    const round = typeof source.exchangeId === 'string' ? room.roundContext?.(source.exchangeId) : undefined
    return { keys, seqs, round }
  })
  const chatId = `room:${botId}:${room.id}`
  const superseded = new Set(room.records.flatMap(row => isRecord(row) && row.event === 'supersede' ? [row.targetSeq] : []))
  const admitted = new Set<string>()
  for (const row of room.records) {
    const record = localUserLine(row)
    if (!record || superseded.has(record.seq))
      continue
    const { seq, msg, rpc, keys, text, time } = record
    if ((!sequences.has(seq) && !keys.some(key => identities.has(key)))
      || keys.some(key => admitted.has(key)) || room.isCancelled?.(msg, rpc)) {
      continue
    }
    const addressed = addressedText(text, record.mentionRefs, room.members, botId)
    const reply = quotedReply(chatId, addressed?.text ?? text)
    const invited = Array.isArray(record.mentionRefs) && (everyoneMention.test(text) || (!record.mentionRefs.length && invitedByDefault(botId, room)))
    if (!addressed && !reply && !invited)
      continue
    if (reply && Array.isArray(record.mentionRefs)) {
      const offset = text.lastIndexOf(reply.text)
      for (const ref of record.mentionRefs) {
        if (isRecord(ref) && ref.start === offset && typeof ref.end === 'number' && ref.botId === botId)
          reply.text = text.slice(ref.end).trim()
      }
      if (record.mentionRefs.some(ref => isRecord(ref) && ref.botId !== botId && typeof ref.start === 'number' && ref.start >= offset))
        continue
    }
    for (const key of keys)
      admitted.add(key)
    const round = deliveryContexts.find(({ keys: deliveryKeys, seqs: deliverySeqs }) =>
      deliverySeqs.has(seq) || keys.some(key => deliveryKeys.has(key)))?.round
    messages.push({
      ...actor,
      text,
      mentionedBot: invited,
      ...addressed,
      ...reply,
      scope: 'group',
      chatId,
      chatTitle: room.name,
      messageId: `${chatId}:${keys[0] ?? seq}`,
      createdAt: new Date(time).toISOString(),
      ...(round ? { round } : {}),
    })
  }
  return messages
}
