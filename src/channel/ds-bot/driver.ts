import type { Context } from '@deepseek-ai/cordis'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { DsBot, DsBotHost } from './driver.types'
import type { ChatDriver, ChatDriverHooks, ChatDriverStatus, ChatOutboundRequest } from '@/channel/chat/types'
import { randomUUID } from 'node:crypto'
import { isAgentLoopRequest } from '@deepseek-ai/dsh-llm'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { dsBotTurn, normalizeDsBotInbound, parseDsBotChatId } from './inbound'

interface Binding {
  botId: string
  hooks: ChatDriverHooks
  rejections: Map<string, string[]>
  pending: Map<string, {
    sessionId: string
    text: string
    index?: number
    receipt: PromiseWithResolvers<string>
  }>
}

let host: DsBotHost | undefined
let binding: Binding | undefined

function supportsBridge(candidate: DsBotHost): boolean {
  const rt = candidate?.rt
  return !!rt?.state?.bots && [
    candidate.resolveSessionContext,
    rt.readOnly,
    rt.botOf,
    rt.localAgentOf,
    rt.chatOf,
    rt.chatOwners?.get,
    rt.taskOwners?.has,
    rt.groupOwners?.get,
    rt.roomOf,
    rt.deletingRooms?.has,
    rt.ledger?.records,
    rt.ledger?.record,
    rt.ledger?.isPersisted,
    rt.ledger?.hasAnchor,
    rt.captureImOrigin,
    rt.roomHasImOrigin,
    rt.isRoomIdentityCancelled,
    rt.originalSessionId,
    rt.ownRequest,
    rt.redactSecrets,
    rt.redactGroupVault,
    rt.postToRoom,
    rt.deliver,
  ].every(method => typeof method === 'function')
}

function linkedToIm(rt: DsBotHost['rt'], target: 'botId' | 'roomId', id: string): boolean {
  return Object.values(rt.state.im?.connections ?? {}).some(connection =>
    (target === 'botId' && connection.botId === id)
    || Object.values(connection.chats ?? {}).some(chat => chat.target?.[target] === id),
  )
}

function availableBot(rt: DsBotHost['rt'], botId: string): DsBot | undefined {
  const bot = rt.botOf(botId)
  if (rt.readOnly() !== undefined || !bot?.model || bot.private || rt.localAgentOf(bot) || linkedToIm(rt, 'botId', botId))
    return
  return bot
}

export function listDsBots(): { botId: string, botName: string }[] {
  if (!host)
    return []
  const { rt } = host
  return Object.keys(rt.state.bots).flatMap((botId) => {
    const bot = availableBot(rt, botId)
    return bot ? [{ botId: bot.id, botName: bot.name }] : []
  })
}

function status(botId: string): ChatDriverStatus {
  if (!host)
    return { status: 'connecting', botId }
  const bot = availableBot(host.rt, botId)
  return bot
    ? { status: 'connected', botId, botName: bot.name, lastError: null }
    : { status: 'error', botId, lastError: 'DS Bot 不可用，请重新选择普通模型机器人。' }
}

function cancelPending(link: Binding) {
  for (const pending of link.pending.values())
    pending.receipt.reject(new ChannelError('transport_unknown'))
  link.pending.clear()
  link.rejections.clear()
}

function memberRoom(rt: DsBotHost['rt'], roomId: string, botId: string) {
  const room = rt.roomOf(roomId)
  if (room?.id !== roomId || rt.deletingRooms.has(roomId) || !room.members.includes(botId) || rt.roomHasImOrigin(roomId) || linkedToIm(rt, 'roomId', roomId))
    return
  const sessionId = room.sessions?.[botId]
  if (!sessionId || rt.taskOwners.has(sessionId))
    return
  const owner = rt.groupOwners.get(sessionId)
  if (owner?.botId === botId && owner.roomId === roomId)
    return room
}

function directSession(rt: DsBotHost['rt'], sessionId: string, botId: string) {
  return rt.chatOf(botId) === sessionId && rt.chatOwners.get(sessionId) === botId && !rt.taskOwners.has(sessionId) && rt.captureImOrigin(sessionId) === undefined
}

async function sendDirect(rt: DsBotHost['rt'], link: Binding, request: ChatOutboundRequest, signal?: AbortSignal) {
  const rejection = link.rejections.get(request.inboxId)
  if (rejection) {
    rejection.push(request.text)
    return { remoteId: request.inboxId }
  }

  const { botId } = link
  const sessionId = rt.chatOf(botId)
  if (!directSession(rt, sessionId, botId))
    throw new ChannelError('gone')
  const exchangeId = `supermesh:reply:${randomUUID()}`
  const receipt = Promise.withResolvers<string>()
  link.pending.set(exchangeId, { sessionId, text: request.text, receipt })
  const timeout = AbortSignal.timeout(60_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  const abort = () => receipt.reject(new ChannelError('transport_unknown'))
  stop.addEventListener('abort', abort, { once: true })
  try {
    const [, remoteId] = await Promise.all([
      rt.deliver({
        toId: botId,
        sessionId,
        fromName: 'Supermesh',
        role: 'request',
        audience: 'user',
        deferred: true,
        exchangeId,
        text: '[PASS]',
        recordExchange: false,
        shouldEnqueue() {
          if (stop.aborted || !link.pending.has(exchangeId) || !availableBot(rt, botId) || !directSession(rt, sessionId, botId))
            throw new ChannelError('delivery_superseded')
          return true
        },
      }),
      receipt.promise,
    ])
    return { remoteId }
  }
  finally {
    stop.removeEventListener('abort', abort)
    link.pending.delete(exchangeId)
  }
}

function stream(options: GenerateOptions, next: () => AsyncIterable<StreamChunk>): AsyncIterable<StreamChunk> {
  const link = binding
  const current = host
  if (!current || options.purpose !== undefined || !isAgentLoopRequest(options))
    return next()
  const { rt } = current
  const sessionId = rt.originalSessionId(options) ?? options.sessionId
  if (!sessionId || rt.ownRequest(options) || rt.taskOwners.has(sessionId))
    return next()
  const { botId, roomId } = current.resolveSessionContext(sessionId)
  if (!botId)
    return next()
  const turn = dsBotTurn(options.messages)
  const stale = !roomId && turn.exchangeIds.length > 0 && !turn.inputs.length
    && turn.exchangeIds.every(id => link?.pending.get(id)?.sessionId !== sessionId)
  if (stale)
    return replyStream([])
  if (!link || botId !== link.botId || !availableBot(rt, botId))
    return next()

  const room = roomId ? memberRoom(rt, roomId, botId) : undefined
  if (roomId ? room?.sessions?.[botId] !== sessionId : !directSession(rt, sessionId, botId))
    return next()

  const inbound = normalizeDsBotInbound(botId, turn, room && {
    id: room.id,
    name: room.name,
    members: room.members,
    records: rt.ledger.records(`group-${room.id}`),
    isCancelled: (inboxId, rpcId) => rt.isRoomIdentityCancelled(room.id, { inboxId, rpcId }),
  })
  const exchanges = room ? [] : turn.exchangeIds.filter(id => link.pending.get(id)?.sessionId === sessionId)
  if (!inbound && !exchanges.length)
    return next()

  return (async function* (): AsyncGenerator<StreamChunk> {
    const texts: string[] = []
    for (const message of inbound ?? []) {
      options.signal?.throwIfAborted()
      if (binding !== link || current !== host)
        throw new ChannelError('delivery_superseded')
      const rejection = `drop:${message.messageId}`
      if (!room)
        link.rejections.set(rejection, texts)
      try {
        const text = room ? rt.redactGroupVault(sessionId, message.text) : rt.redactSecrets(message.text)
        await link.hooks.onMessage({ ...message, text })
      }
      finally {
        link.rejections.delete(rejection)
      }
    }
    options.signal?.throwIfAborted()
    if (binding !== link || current !== host || !availableBot(rt, botId) || (!room && !directSession(rt, sessionId, botId)))
      throw new ChannelError('delivery_superseded')
    for (const id of exchanges) {
      const reply = link.pending.get(id)
      if (!reply || reply.index !== undefined)
        continue
      reply.index = texts.length
      texts.push(reply.text)
    }
    yield* replyStream(texts)
  })()
}

async function* replyStream(texts: string[]): AsyncGenerator<StreamChunk> {
  for (const [index, text] of (texts.length ? texts : ['[PASS]']).entries()) {
    yield { type: 'block-start', index, blockType: 'text' }
    yield { type: 'text-delta', index, text }
    yield { type: 'block-end', index, block: { type: 'text', text } }
  }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

export function registerDsBot(ctx: Context): void {
  ctx.effect(() => {
    let active = true
    let mounted: DsBotHost | undefined
    const unmount = () => {
      if (!mounted || host !== mounted)
        return
      mounted = undefined
      host = undefined
      if (binding) {
        cancelPending(binding)
        binding.hooks.onStatusChange(status(binding.botId))
      }
    }
    const unregister = ctx.dsBotPlugins.registerPlugin({
      id: 'dsh-supermesh',
      name: 'Supermesh',
      supportsPerBot: false,
      mount(next) {
        if (!active || !supportsBridge(next))
          return
        mounted = next
        host = next
        if (binding)
          binding.hooks.onStatusChange({ ...status(binding.botId), lastConnectedAt: now() })
        return { dispose: unmount }
      },
    })
    return () => {
      active = false
      unmount()
      unregister()
    }
  }, 'supermesh:ds-bot')
  ctx.on('llm/stream', stream, { prepend: true })
  ctx.on('session/event', (session, event) => {
    if (!binding?.pending.size || (event.type !== 'assistant/message' && event.type !== 'turn/end'))
      return
    for (const reply of binding.pending.values()) {
      if (reply.sessionId !== session.id || reply.index === undefined)
        continue
      if (event.type === 'assistant/message' && !event.data.interrupted) {
        const block = event.data.message.content[reply.index]
        if (block?.type === 'text' && block.text === reply.text) {
          reply.receipt.resolve(event.data.message.id)
          continue
        }
      }
      reply.receipt.reject(new ChannelError('transport_unknown'))
    }
  })
}

export const dsBotDriver: ChatDriver = {
  id: 'ds-bot',
  name: 'DS Bot',
  capabilities: ['text', 'mention'],
  async probe({ appId }, signal) {
    signal?.throwIfAborted()
    if (!host)
      throw new ChannelError('not_logged_in')
    const bot = availableBot(host.rt, appId)
    if (!bot)
      throw new ChannelError('not_found')
    return { botId: bot.id, botName: bot.name }
  },
  async connect({ appId }, hooks, signal) {
    signal?.throwIfAborted()
    if (binding)
      throw new ChannelError('already_connected')
    const link: Binding = { botId: appId, hooks, pending: new Map(), rejections: new Map() }
    binding = link
    const disconnect = () => {
      signal?.removeEventListener('abort', disconnect)
      if (binding === link)
        binding = undefined
      cancelPending(link)
    }
    signal?.addEventListener('abort', disconnect, { once: true })
    return {
      status: () => binding === link ? status(appId) : { status: 'disconnected' },
      async stop() {
        disconnect()
      },
    }
  },
  async send(request, { appId }, signal) {
    signal?.throwIfAborted()
    if (!host || !binding || appId !== binding.botId)
      throw new ChannelError('not_logged_in')
    const { rt } = host
    const bot = availableBot(rt, appId)
    const target = parseDsBotChatId(request.chatId)
    if (!bot || !target || target.botId !== appId || target.scope !== request.scope)
      throw new ChannelError('gone')
    if (target.scope === 'direct')
      return sendDirect(rt, binding, request, signal)
    const room = memberRoom(rt, target.roomId, appId)
    if (!room || !rt.ledger.hasAnchor(`group-${room.id}`))
      throw new ChannelError('gone')
    const book = `group-${room.id}`
    const before = room.seq
    const delivery = rt.postToRoom(room, bot, request.text, { quiet: true, progress: true })
    const appended = room.seq === before + 1 ? rt.ledger.record(book, before + 1) : undefined
    const posted = await delivery
    if (posted?.seq !== undefined)
      return { remoteId: `${request.chatId}:${posted.seq}` }
    // DS Bot 0.4.12 在写盘期间结束群轮次时不返回 seq，只认本次同步追加且已经落盘的原记录。
    if (appended?.botId === appId && appended.text === request.text && rt.ledger.isPersisted(book, appended))
      return { remoteId: `${request.chatId}:${before + 1}` }
    throw new ChannelError('transport_unknown')
  },
}
