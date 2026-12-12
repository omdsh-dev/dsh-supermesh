import type { Context } from '@deepseek-ai/cordis'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { DsBot, DsBotHost } from './driver.types'
import type { ChatDriver, ChatDriverHooks, ChatDriverStatus, ChatOutboundRequest } from '@/channel/chat/types'
import { AsyncLocalStorage } from 'node:async_hooks'
import { isAgentLoopRequest, LlmAdapter, LlmError } from '@deepseek-ai/dsh-llm'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { dsBotTurn, normalizeDsBotInbound, parseDsBotChatId } from './inbound'
import { sendDirectNotice } from './notice'

const owner = 'dsh-supermesh'
const route = { provider: 'supermesh', model: 'mesh' }
const modelRef = `${route.provider}/${route.model}`
const creation = new AsyncLocalStorage<DsBotHost>()

interface PendingTurn {
  messages: Set<string>
  ready: PromiseWithResolvers<void>
  exchangeId?: string
  rejection?: string
  reply?: { text: string, receipt: PromiseWithResolvers<string>, index?: number }
}

interface Binding {
  botId: string
  hooks: ChatDriverHooks
  claimed: Map<string, Set<string>>
  pending: Map<string, PendingTurn>
}

let host: DsBotHost | undefined
let binding: Binding | undefined
let creating: Promise<DsBot> | undefined

function supportsBridge(candidate: DsBotHost): boolean {
  const rt = candidate?.rt
  return !!rt?.state?.bots && [
    candidate.resolveSessionContext,
    rt.readOnly,
    rt.createBot,
    rt.findBot,
    rt.dropCatalog,
    rt.cachedCatalog,
    rt.resolveAgent,
    rt.withSessionLease,
    rt.ctx?.sessions?.flush,
    rt.botOf,
    rt.localAgentOf,
    rt.chatOf,
    rt.chatOwners?.get,
    rt.taskOwners?.has,
    rt.groupOwners?.get,
    rt.roomWaiters?.get,
    rt.roomOf,
    rt.deletingRooms?.has,
    rt.ledger?.records,
    rt.ledger?.record,
    rt.ledger?.isPersisted,
    rt.ledger?.written,
    rt.ledger?.hasAnchor,
    rt.captureImOrigin,
    rt.roomHasImOrigin,
    rt.isRoomIdentityCancelled,
    rt.originalSessionId,
    rt.ownRequest,
    rt.redactSecrets,
    rt.redactGroupVault,
    rt.postRoomStep,
    rt.postToRoom,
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
  if (rt.readOnly() !== undefined || bot?.createdBy !== owner || bot.model !== modelRef || bot.private || rt.localAgentOf(bot) || linkedToIm(rt, 'botId', botId))
    return
  return bot
}

export function isDsBotAvailable(): boolean {
  return !!host && host.rt.readOnly() === undefined
}

export async function createMeshBot(name = 'Mesh'): Promise<{ botId: string, botName: string }> {
  const current = host
  if (!current || current.rt.readOnly() !== undefined)
    throw new ChannelError('not_logged_in')
  const { rt } = current
  let bot = Object.values(rt.state.bots).find(bot => bot.createdBy === owner)
  if (!bot || creating) {
    if (!creating && rt.findBot(name))
      throw new ChannelError('bot_name_taken')
    creating ??= creation.run(current, () => rt.createBot({ name, createdBy: owner, model: modelRef, effort: null, agentPreset: null }))
      .finally(() => { creating = undefined })
    try {
      bot = await creating
    }
    catch {
      throw new ChannelError('bot_create_failed')
    }
  }
  if (current !== host || !availableBot(rt, bot.id))
    throw new ChannelError('not_found')
  return { botId: bot.id, botName: bot.name }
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
    : { status: 'error', botId, lastError: '专属机器人不可用，请检查 DS Bot 设置。' }
}

function cancelTurn(link: Binding, sessionId: string) {
  const pending = link.pending.get(sessionId)
  link.pending.delete(sessionId)
  pending?.ready.resolve()
  pending?.reply?.receipt.reject(new ChannelError('transport_unknown'))
}

function cancelPending(link: Binding) {
  link.claimed.clear()
  for (const sessionId of link.pending.keys())
    cancelTurn(link, sessionId)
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

async function sendDirectReply(link: Binding, sessionId: string, turn: PendingTurn, request: ChatOutboundRequest, signal?: AbortSignal) {
  if (request.inboxId === `drop:${request.replyToMessageId}`) {
    turn.rejection = request.text
    return { remoteId: request.inboxId }
  }
  const receipt = Promise.withResolvers<string>()
  turn.reply = { text: request.text, receipt }
  turn.ready.resolve()
  const timeout = AbortSignal.timeout(60_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  const abort = () => {
    if (link.pending.get(sessionId) === turn)
      cancelTurn(link, sessionId)
  }
  stop.addEventListener('abort', abort, { once: true })
  try {
    return { remoteId: await receipt.promise }
  }
  finally {
    stop.removeEventListener('abort', abort)
  }
}

class MeshAdapter extends LlmAdapter {
  override async listModels() {
    const current = creation.getStore()
    if (!current || current !== host)
      return []
    // DS Bot 创建时只认目录中的模型，临时目录不能进入其默认模型缓存。
    current.rt.dropCatalog()
    return [{ provider: route.provider, id: route.model, name: 'Supermesh' }]
  }

  override async* stream(options: GenerateOptions): AsyncGenerator<StreamChunk> {
    options.signal?.throwIfAborted()
    const link = binding
    const current = host
    if (!current || options.model !== route.model || options.purpose !== undefined || !isAgentLoopRequest(options))
      throw new LlmError('该路由仅供 Supermesh 专属机器人使用。', 'INVALID_REQUEST')
    const { rt } = current
    const sessionId = rt.originalSessionId(options) ?? options.sessionId
    if (!sessionId || rt.ownRequest(options) || rt.taskOwners.has(sessionId))
      return yield* replyStream([])
    const { botId, roomId } = current.resolveSessionContext(sessionId)
    if (!botId || rt.botOf(botId)?.createdBy !== owner)
      throw new LlmError('该路由仅供 Supermesh 专属机器人使用。', 'INVALID_REQUEST')
    if (!link || botId !== link.botId || !availableBot(rt, botId))
      return yield* replyStream([])

    const room = roomId ? memberRoom(rt, roomId, botId) : undefined
    if (roomId ? room?.sessions?.[botId] !== sessionId : !directSession(rt, sessionId, botId))
      return yield* replyStream([])
    const claimed = link.claimed.get(sessionId)
    if (!claimed)
      return yield* replyStream([])
    link.claimed.delete(sessionId)
    const turn = dsBotTurn(options.messages, claimed)
    const inbound = normalizeDsBotInbound(botId, turn, room && {
      id: room.id,
      name: room.name,
      members: room.members,
      records: rt.ledger.records(`group-${room.id}`),
      isCancelled: (inboxId, rpcId) => rt.isRoomIdentityCancelled(room.id, { inboxId, rpcId }),
    })
    if (!inbound?.length)
      return yield* replyStream([])

    const pending: PendingTurn = { messages: new Set(), ready: Promise.withResolvers<void>() }
    if (room) {
      for (const { source } of turn.inputs) {
        if (source.roomId !== room.id || typeof source.exchangeId !== 'string')
          continue
        const waiter = rt.roomWaiters.get(source.exchangeId)
        if (waiter?.sessionId === sessionId && waiter.botId === botId && waiter.roomId === room.id) {
          pending.exchangeId = source.exchangeId
          break
        }
      }
    }
    cancelTurn(link, sessionId)
    link.pending.set(sessionId, pending)
    const abort = () => {
      if (link.pending.get(sessionId) === pending)
        cancelTurn(link, sessionId)
    }
    options.signal?.addEventListener('abort', abort, { once: true })
    try {
      for (const message of inbound) {
        options.signal?.throwIfAborted()
        if (binding !== link || current !== host || !availableBot(rt, botId))
          throw new ChannelError('delivery_superseded')
        pending.messages.add(message.messageId)
        const text = room ? rt.redactGroupVault(sessionId, message.text) : rt.redactSecrets(message.text)
        const outcome = await link.hooks.onMessage({ ...message, text })
        if (outcome?.action !== 'triggered')
          pending.messages.delete(message.messageId)
      }
      if (pending.messages.size && (!room || pending.exchangeId)) {
        const timeout = AbortSignal.timeout(120_000)
        timeout.addEventListener('abort', abort, { once: true })
        await pending.ready.promise
        timeout.removeEventListener('abort', abort)
      }
      options.signal?.throwIfAborted()
      if (room || link.pending.get(sessionId) !== pending || binding !== link || host !== current || !availableBot(rt, botId))
        return yield* replyStream([])
      if (!directSession(rt, sessionId, botId))
        return yield* replyStream([])
      const texts = pending.rejection ? [pending.rejection] : []
      if (pending.reply) {
        pending.reply.index = texts.length
        texts.push(pending.reply.text)
      }
      yield* replyStream(texts)
    }
    finally {
      options.signal?.removeEventListener('abort', abort)
      if (pending.reply?.index === undefined)
        abort()
    }
  }
}

async function* replyStream(texts: string[]): AsyncGenerator<StreamChunk> {
  for (const [index, text] of texts.entries()) {
    yield { type: 'block-start', index, blockType: 'text' }
    yield { type: 'text-delta', index, text }
    yield { type: 'block-end', index, block: { type: 'text', text } }
  }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

// DS Bot 0.4.12 用 cachedCatalog 判断聊天页的模型是否丢失，自动选模则读取独立的 catalog。
function exposeMeshRoute({ rt }: DsBotHost) {
  const original = rt.cachedCatalog
  const cachedCatalog = () => {
    const entries = original.call(rt)
    if (!Object.values(rt.state.bots).some(bot => bot.createdBy === owner && bot.model === modelRef) || entries.some(entry => entry.ref === modelRef))
      return entries
    return [...entries, { ref: modelRef, provider: route.provider, providerName: 'Supermesh', id: route.model, name: 'Mesh（专属机器人）' }]
  }
  rt.cachedCatalog = cachedCatalog
  return () => {
    if (rt.cachedCatalog === cachedCatalog)
      rt.cachedCatalog = original
  }
}

export function registerDsBot(ctx: Context): void {
  const adapter = new MeshAdapter()
  ctx.llm.registerAdapter([route.provider], adapter)
  ctx.effect(() => {
    let active = true
    let mounted: DsBotHost | undefined
    let restoreCatalog: (() => void) | undefined
    const unmount = () => {
      restoreCatalog?.()
      restoreCatalog = undefined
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
      id: owner,
      name: 'Supermesh',
      supportsPerBot: false,
      mount(next) {
        if (!active || !supportsBridge(next))
          return
        mounted = next
        host = next
        restoreCatalog = exposeMeshRoute(next)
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
  ctx.on('agent/inbox/claimed', ({ agent, message }) => {
    if (!host)
      return
    const sessionId = agent.session.id
    const { botId } = host.resolveSessionContext(sessionId)
    const bot = botId && host.rt.botOf(botId)
    if (!bot || bot.createdBy !== owner || bot.model !== modelRef)
      return
    const selection = agent.model.current()
    if (selection?.provider !== route.provider || selection.model !== route.model || selection.reasoningEffort !== undefined)
      agent.model.select(route)
    if (binding?.botId === botId) {
      const claimed = binding.claimed.get(sessionId) ?? new Set<string>()
      claimed.add(message.id)
      binding.claimed.set(sessionId, claimed)
    }
  })
  ctx.on('llm/stream', (options, next) => {
    if (!host || !options.sessionId)
      return next()
    const { botId } = host.resolveSessionContext(options.sessionId)
    const bot = botId && host.rt.botOf(botId)
    if (!bot || bot.createdBy !== owner || bot.model !== modelRef)
      return next()
    if (options.provider !== route.provider || options.model !== route.model || !isAgentLoopRequest(options) || options.purpose !== undefined)
      return replyStream([])
    return adapter.stream(options)
  }, { prepend: true })
  ctx.on('session/event', (session, event) => {
    if (!binding || (event.type !== 'assistant/message' && event.type !== 'turn/end'))
      return
    if (event.type === 'turn/end')
      binding.claimed.delete(session.id)
    const reply = binding.pending.get(session.id)?.reply
    if (reply?.index !== undefined && event.type === 'assistant/message' && !event.data.interrupted) {
      const block = event.data.message.content[reply.index]
      if (block?.type === 'text' && block.text === reply.text) {
        binding.pending.delete(session.id)
        reply.receipt.resolve(event.data.message.id)
        return
      }
    }
    cancelTurn(binding, session.id)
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
    if (host && !availableBot(host.rt, appId))
      throw new ChannelError('not_found')
    const link: Binding = { botId: appId, hooks, claimed: new Map(), pending: new Map() }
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
    const link = binding
    const room = target.scope === 'group' ? memberRoom(rt, target.roomId, appId) : undefined
    const sessionId = target.scope === 'group' ? room?.sessions?.[appId] : rt.chatOf(appId)
    if (!sessionId || (room ? !rt.ledger.hasAnchor(`group-${room.id}`) : !directSession(rt, sessionId, appId)))
      throw new ChannelError('gone')
    const turn = link.pending.get(sessionId)
    const pending = turn && request.replyToMessageId && turn.messages.has(request.replyToMessageId) ? turn : undefined
    if (!room) {
      if (pending && !pending.reply)
        return sendDirectReply(link, sessionId, pending, request, signal)
      const valid = () => binding === link && host?.rt === rt && !!availableBot(rt, appId) && directSession(rt, sessionId, appId)
      return sendDirectNotice(rt, appId, request.text, signal, request.inboxId, valid)
    }
    const book = `group-${room.id}`
    const before = room.seq
    if (pending?.exchangeId) {
      const { exchangeId } = pending
      const waiter = rt.roomWaiters.get(exchangeId)
      try {
        if (waiter?.sessionId !== sessionId || waiter.botId !== appId || waiter.roomId !== room.id)
          throw new ChannelError('delivery_superseded')
        const posted = rt.postRoomStep(sessionId, { role: 'room', exchangeId, roomId: room.id }, request.text)
        const record = room.seq === before + 1 ? rt.ledger.record(book, room.seq) : undefined
        await Promise.all([posted, rt.ledger.written(book)])
        if (record?.botId !== appId || !rt.ledger.isPersisted(book, record))
          throw new ChannelError('transport_unknown')
        return { remoteId: `${request.chatId}:${before + 1}` }
      }
      finally {
        pending.ready.resolve()
      }
    }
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
