import type { Context } from '@deepseek-ai/cordis'
import type { GenerateOptions, StreamChunk, ToolCallBlock } from '@deepseek-ai/dsh-llm'
import type { DsBot, DsBotHost, Room } from './driver.types'
import type { UserQuestion } from '@/channel/_shared/question'
import type { BotChannelStatus, BotDriver, BotDriverHooks, BotInboundMessage, BotOutboundRequest, BotRoomInfo, BotRoundContext } from '@/channel/bot/types'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomUUID } from 'node:crypto'
import { isAgentLoopRequest, LlmAdapter, LlmError, ToolCallId } from '@deepseek-ai/dsh-llm'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { groupHistory, groupHistoryLines, selectHistory } from './history'
import { dsBotTurn, normalizeDsBotInbound, observeDsBotLine, parseDsBotChatId, workDelegationText } from './inbound'
import { registerDirectNotices, sendDirectNotice } from './notice'
import { meshProfile, meshProfilePatch } from './profile'
import { questionCall, questionReceipt, questionStream } from './questions'
import { relayStream } from './relay'

const owner = 'dsh-supermesh'
const route = { provider: 'supermesh', model: 'mesh' }
const modelRef = `${route.provider}/${route.model}`
const creation = new AsyncLocalStorage<DsBotHost>()

interface PendingTurn {
  messages: Set<string>
  triggers?: Set<string>
  routing?: PromiseWithResolvers<void>
  ready: PromiseWithResolvers<void>
  exchangeId?: string
  roomWork?: { id: string, caller: string }
  roomTools?: readonly { name: string }[]
  workId?: string
  rejection?: string
  reply?: {
    text: string
    receipt: PromiseWithResolvers<string | undefined>
    question?: UserQuestion
    call?: ToolCallBlock
    delegate?: string
    index?: number
  }
}

interface Binding {
  botId: string
  hooks: BotDriverHooks
  claimed: Map<string, Set<string>>
  pending: Map<string, PendingTurn>
  unlisten?: () => boolean
}

let host: DsBotHost | undefined
let binding: Binding | undefined
let creating: Promise<DsBot> | undefined

function supportsBridge(candidate: DsBotHost): boolean {
  const rt = candidate?.rt
  return !!rt?.state?.bots && !!rt.state.rooms && [
    candidate.resolveSessionContext,
    rt.readOnly,
    rt.createBot,
    rt.updateBot,
    rt.findBot,
    rt.dropCatalog,
    rt.resolveWork,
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
    rt.onRoomLine,
    rt.sessionOfRoom,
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
  if (rt.readOnly() !== undefined || bot?.createdBy !== owner || bot.model !== modelRef || bot.private || bot.privacy || rt.localAgentOf(bot) || linkedToIm(rt, 'botId', botId))
    return
  return bot
}

function botNoticeDelivered(result: unknown): boolean {
  if (typeof result === 'string')
    return result.length > 0
  if (!result || typeof result !== 'object')
    return false
  if ('delivered' in result)
    return (result as { delivered?: unknown }).delivered === true
  const exchangeId = (result as { exchangeId?: unknown }).exchangeId
  return typeof exchangeId === 'string' && exchangeId.length > 0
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
    creating ??= creation.run(current, () => rt.createBot({ name, ...meshProfile, createdBy: owner, model: modelRef, effort: null, agentPreset: null }))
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

export async function deleteMeshBot(botId: string): Promise<void> {
  const rt = host?.rt
  if (!rt || rt.readOnly() !== undefined || typeof rt.deleteBot !== 'function' || typeof rt.isMain !== 'function')
    throw new ChannelError('mesh_bot_unavailable')
  if (availableBot(rt, botId)?.id !== botId)
    throw new ChannelError('mesh_bot_changed')
  if (rt.isMain(botId))
    throw new ChannelError('mesh_bot_main')
  await rt.deleteBot(botId)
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

function status(botId: string): BotChannelStatus {
  if (!host)
    return { status: 'connecting', botId }
  const bot = availableBot(host.rt, botId)
  return bot
    ? { status: 'connected', botId, botName: bot.name, lastError: null }
    : { status: 'error', botId, lastError: '专属机器人不可用，请检查 DS Bot 设置。' }
}

function delegatedMessage(rt: DsBotHost['rt'], botId: string, sessionId: string, source: Record<string, unknown>, rawText: string): BotInboundMessage | undefined {
  const id = source.coordWorkId
  if (source.kind !== 'bot' || source.role !== 'request' || source.form !== 'relay' || typeof id !== 'string'
    || !id || /[:\s]/u.test(id) || source.work !== id || source.exchangeId !== id || source.roomId || source.imOrigin || source.principal || source.silent) {
    return
  }
  const work = rt.resolveWork(id)?.work
  if (!work || work.id !== id || work.to !== botId || work.toSession !== sessionId || work.kind !== 'task' || work.originKind !== 'bot'
    || work.status !== 'running' || work.visibility !== 'direct' || work.privacyScoped || work.room || work.imOrigin || work.apiRunId
    || !work.activeDeliveryKey || work.activeDeliveryKey !== source.coordDeliveryKey
    || !work.from || work.from === botId || work.from !== source.senderSessionId) {
    return
  }
  const text = workDelegationText(rawText, work.goal)
  if (!text)
    return
  const sender = rt.botOf(work.from)
  if (!sender || sender.private || linkedToIm(rt, 'botId', sender.id))
    return
  const chatId = `work:${botId}:${id}`
  return {
    scope: 'direct',
    chatId,
    messageId: chatId,
    senderId: `ds-bot:${botId}:bot:${sender.id}`,
    senderName: `DS Bot · ${sender.name}`,
    text,
    mentionedBot: false,
    createdAt: now(),
  }
}

function roomRequest(rt: DsBotHost['rt'], room: Room, botId: string, sessionId: string, source: Record<string, unknown>) {
  const { work: id, askedBy: caller, exchangeId } = source
  if (source.kind !== 'bot' || source.form !== 'relay' || source.role !== 'room' || source.roomId !== room.id
    || source.imOrigin || source.principal || source.resultRef || source.resumedUpstream || source.silent
    || typeof caller !== 'string' || caller === botId || !room.members.includes(caller)
    || typeof id !== 'string' || !id || typeof exchangeId !== 'string') {
    return
  }
  const waiter = rt.roomWaiters.get(exchangeId)
  const slot = waiter?.slot
  if (waiter?.sessionId !== sessionId || waiter.roomId !== room.id || waiter.botId !== botId
    || slot?.workId !== id || slot.by !== caller || !slot.activityGoal?.trim()) {
    return
  }
  const work = rt.resolveWork(id)?.work
  const sender = rt.botOf(caller)
  if (!sender || sender.private || sender.privacy || linkedToIm(rt, 'botId', caller)
    || !work || work.id !== id || work.kind !== 'room_work' || work.meta?.kind !== 'room_call' || work.status !== 'running'
    || work.visibility !== 'room' || work.privacyScoped || work.imOrigin || work.apiRunId || work.originKind !== 'group'
    || work.room !== room.id || work.toSession !== sessionId || work.to !== botId || work.from !== caller
    || !work.activeDeliveryKey || work.activeDeliveryKey !== source.idempotencyKey) {
    return
  }
  const chatId = `room:${botId}:${room.id}`
  const goal = slot.activityGoal.trim()
  const prefix = `@${rt.botOf(botId)?.name} `
  const message: BotInboundMessage = {
    scope: 'group',
    chatId,
    chatTitle: room.name,
    messageId: `${chatId}:work:${id}`,
    isBot: true,
    senderId: `ds-bot:${botId}:bot:${caller}`,
    senderName: `DS Bot · ${sender.name}`,
    text: goal.startsWith(prefix) ? goal.slice(prefix.length).trim() : goal,
    mentionedBot: true,
    createdAt: now(),
  }
  return { message, id, caller }
}

function delegateCall(rt: DsBotHost['rt'], room: Room, botId: string, request: BotOutboundRequest, tools: readonly { name: string }[]) {
  if (request.kind !== 'notice' || !request.text.startsWith('@'))
    return
  const targets = room.members.map(id => rt.botOf(id)).filter((bot): bot is DsBot => !!bot && request.text.startsWith(`@${bot.name} `))
  const target = targets[0]
  if (targets.length !== 1 || !target || target.id === botId || target.private || target.privacy || linkedToIm(rt, 'botId', target.id))
    return
  const goal = request.text.slice(target.name.length + 2).trim()
  if (!goal)
    return
  const direct = tools.some(tool => tool.name === 'delegate_work')
  if (!direct && !tools.some(tool => tool.name === 'run_code'))
    throw new ChannelError('scope_denied')
  const args = JSON.stringify({ to: target.name, goal, request_id: `mesh-${createHash('sha256').update(request.inboxId).digest('hex').slice(0, 24)}` })
  const call: ToolCallBlock = {
    type: 'tool-call',
    id: ToolCallId(`toolu_mesh_${randomUUID().replaceAll('-', '')}`),
    name: direct ? 'delegate_work' : 'run_code',
    arguments: direct ? args : JSON.stringify({ description: '请同群成员回复', code: `await tools.delegate_work(${args})` }),
  }
  return { call, delegate: target.id }
}

function cancelTurn(link: Binding, sessionId: string) {
  const pending = link.pending.get(sessionId)
  link.pending.delete(sessionId)
  pending?.routing?.resolve()
  pending?.ready.resolve()
  pending?.reply?.receipt.reject(new ChannelError('transport_unknown'))
}

function cancelPending(link: Binding) {
  link.claimed.clear()
  for (const sessionId of link.pending.keys())
    cancelTurn(link, sessionId)
}

function localRoom(rt: DsBotHost['rt'], roomId: string, botId: string) {
  const room = rt.roomOf(roomId)
  if (room?.id !== roomId || rt.deletingRooms.has(roomId) || !room.members.includes(botId) || rt.roomHasImOrigin(roomId) || linkedToIm(rt, 'roomId', roomId))
    return
  return room
}

function roomRoundContext(rt: DsBotHost['rt'], room: Room, botId: string, exchangeId?: string): BotRoundContext | undefined {
  const waiter = exchangeId ? rt.roomWaiters.get(exchangeId) : undefined
  const slot = waiter?.slot
  if (!slot || waiter?.roomId !== room.id || waiter?.botId !== botId)
    return
  const rounds = rt.roomProgress ? [...rt.roomProgress.values()] : []
  const round = rounds.find(candidate => candidate.roomId === room.id && Array.isArray(candidate.slots)
    && (candidate.slots.includes(slot) || candidate.slots.some(item => item.id === slot.id && item.ordered === slot.ordered && item.batch === slot.batch)))
  const startSeq = round?.startSeq ?? round?.from
  if (!round || typeof startSeq !== 'number')
    return
  const sessionId = rt.sessionOfRoom(room)
  const clean = (text: string) => rt.redactGroupVault(sessionId, rt.redactSecrets(text))
  const slots = Array.isArray(round.slots) ? round.slots : []
  const orderedSlots = slots.filter(item => item.ordered)
  const ordered = Boolean(slot.ordered) && orderedSlots.length > 0
  const seatIndex = ordered ? orderedSlots.findIndex(item => item === slot || item.id === slot.id) : -1
  const selfName = clean(rt.botOf(botId)?.name ?? botId)
  const order = ordered
    ? orderedSlots.map((item) => {
        const bot = rt.botOf(item.id)
        const name = bot && (bot.private || bot.privacy) ? 'unavailable' : bot?.name ?? item.name ?? item.id
        return {
          id: item.id,
          name: clean(name),
          self: item.id === botId,
          ...(item.status ? { status: item.status } : {}),
        }
      })
    : [{ id: botId, name: selfName, self: true }]
  const messages = groupHistoryLines(rt, room, botId)
    .filter(({ seq }) => seq >= startSeq)
    .map(({ seq, item }) => ({
      seq,
      speaker: item.senderName,
      text: item.text,
      ...(item.isBot !== undefined ? { isBot: item.isBot } : {}),
      ...(item.senderId === `ds-bot:${botId}:bot:${botId}` ? { self: true } : {}),
      createdAt: item.createdAt,
    }))
  const previous = rt.ledger.records(`group-${room.id}`).findLast((record) => {
    if (!record || typeof record !== 'object')
      return false
    const value = record as { event?: unknown, from?: unknown, to?: unknown }
    return value.event === 'round' && typeof value.from === 'number' && typeof value.to === 'number' && value.to < startSeq
  }) as { from: number, to: number } | undefined
  return {
    mode: ordered ? 'ordered' : 'direct',
    startSeq,
    ...(ordered && seatIndex >= 0 ? { seat: { index: seatIndex + 1, total: orderedSlots.length } } : {}),
    order,
    messages,
    ...(previous ? { previousRound: { from: previous.from, to: previous.to } } : {}),
  }
}

function roomDirectories(room: Room) {
  return [room.workDir, ...room.extraDirs ?? []].filter((dir): dir is string => !!dir)
}

function toBotRoomInfo(room: Room, botId: string): BotRoomInfo {
  return {
    chatId: `room:${botId}:${room.id}`,
    roomId: room.id,
    name: room.name,
    mode: room.mode,
    admin: room.admin ?? null,
    members: room.members,
    ...(room.notice ? { notice: room.notice } : {}),
    directories: roomDirectories(room),
    ...(room.goal ? { goal: room.goal } : {}),
    ...(room.todos ? { todos: room.todos } : {}),
  }
}

export function meshWorkspaceDirectories() {
  const rt = host?.rt
  const botId = binding?.botId
  if (!rt || !botId || !availableBot(rt, botId))
    return new Set<string>()
  return new Set(Object.keys(rt.state.rooms).flatMap((id) => {
    const room = localRoom(rt, id, botId)
    return room ? roomDirectories(room) : []
  }))
}

export function readMeshRoom(chatId: string) {
  const address = parseDsBotChatId(chatId)
  const rt = host?.rt
  if (!rt || address?.scope !== 'group' || binding?.botId !== address.botId || !availableBot(rt, address.botId))
    return
  const room = localRoom(rt, address.roomId, address.botId)
  if (!room)
    return
  const sessionId = rt.sessionOfRoom(room)
  const clean = (text: string, limit: number) => rt.redactGroupVault(sessionId, rt.redactSecrets(text)).slice(0, limit)
  const members = room.members.flatMap((id) => {
    const bot = rt.botOf(id)
    if (!bot || bot.private || bot.privacy)
      return []
    return [{ name: clean(bot.name, 100), ...(bot.role && { role: clean(bot.role, 160) }), admin: id === room.admin, self: id === address.botId }]
  })
  const todos = room.todos?.filter(item => !item.done) ?? []
  return {
    directories: roomDirectories(room),
    name: clean(room.name, 160),
    mode: room.mode,
    members,
    rosterComplete: members.length === room.members.length,
    ...(room.notice && { notice: clean(room.notice, 600) }),
    ...(room.goal && { goal: { title: clean(room.goal.title ?? '', 240), status: room.goal.status } }),
    openTodoCount: todos.length,
    openTodos: todos.slice(0, 8).map(item => clean(item.text, 160)),
  }
}

export interface DsBotDirectoryBot {
  id: string
  name: string
  role?: string
  self: boolean
  main: boolean
}

export interface DsBotDirectoryGroup {
  chatId: string
  roomId: string
  name: string
  directories: string[]
  adminId: string | null
  adminName?: string
  members: { id: string, name: string, role?: string, self: boolean, admin: boolean }[]
  rosterComplete: boolean
}

export function readDsBotDirectory(botId: string): {
  self: { id: string, name: string }
  adminName?: string
  bots: DsBotDirectoryBot[]
  groups: DsBotDirectoryGroup[]
} | undefined {
  const rt = host?.rt
  const selfBot = rt && availableBot(rt, botId)
  if (!rt || !selfBot)
    return
  const cleanGlobal = (text: string) => rt.redactSecrets(text)
  const bots: DsBotDirectoryBot[] = []
  for (const id of Object.keys(rt.state.bots)) {
    const bot = rt.botOf(id)
    if (!bot || bot.private || bot.privacy)
      continue
    bots.push({
      id: bot.id,
      name: cleanGlobal(bot.name),
      ...(bot.role ? { role: cleanGlobal(bot.role) } : {}),
      self: bot.id === botId,
      main: typeof rt.isMain === 'function' && rt.isMain(bot.id),
    })
  }
  const groups: DsBotDirectoryGroup[] = []
  for (const roomId of Object.keys(rt.state.rooms)) {
    const room = localRoom(rt, roomId, botId)
    if (!room)
      continue
    const sessionId = rt.sessionOfRoom(room)
    const clean = (text: string) => rt.redactGroupVault(sessionId, rt.redactSecrets(text))
    const members: DsBotDirectoryGroup['members'] = []
    for (const id of room.members) {
      const bot = rt.botOf(id)
      if (!bot || bot.private || bot.privacy)
        continue
      members.push({
        id: bot.id,
        name: clean(bot.name),
        ...(bot.role ? { role: clean(bot.role) } : {}),
        self: bot.id === botId,
        admin: room.admin === bot.id,
      })
    }
    const adminBot = room.admin ? rt.botOf(room.admin) : undefined
    const visibleAdmin = adminBot && !adminBot.private && !adminBot.privacy ? clean(adminBot.name) : undefined
    groups.push({
      chatId: `room:${botId}:${roomId}`,
      roomId,
      name: clean(room.name),
      directories: roomDirectories(room),
      adminId: room.admin ?? null,
      ...(visibleAdmin ? { adminName: visibleAdmin } : {}),
      members,
      rosterComplete: members.length === room.members.length,
    })
  }
  const adminNames = [...new Set(groups.flatMap(group => group.adminName ? [group.adminName] : []))]
  return {
    self: { id: selfBot.id, name: cleanGlobal(selfBot.name) },
    ...(adminNames.length ? { adminName: adminNames.join('、') } : {}),
    bots,
    groups,
  }
}

export function readDsBotGroupHistory(roomId: string, botId?: string): { chatId: string, title: string, items: { id: string, kind: 'message', actor: string, body: string, url: string, createdAt: string, updatedAt: string }[] } | undefined {
  const rt = host?.rt
  const selected = botId ?? binding?.botId
  if (!rt || !selected || !availableBot(rt, selected))
    return
  const room = localRoom(rt, roomId, selected)
  if (!room)
    return
  const chatId = `room:${selected}:${roomId}`
  const sessionId = rt.sessionOfRoom(room)
  const title = rt.redactGroupVault(sessionId, rt.redactSecrets(room.name))
  return {
    chatId,
    title,
    items: groupHistory(rt, room, selected).map(item => ({
      id: item.messageId,
      kind: 'message' as const,
      actor: item.senderName,
      body: item.text,
      url: `thread/ds-bot:group:${roomId}`,
      createdAt: item.createdAt,
      updatedAt: item.createdAt,
    })),
  }
}

export function listMeshRooms(botId: string): { chatId: string, name: string }[] {
  const rt = host?.rt
  if (!rt || !availableBot(rt, botId))
    return []
  return Object.keys(rt.state.rooms).flatMap((roomId) => {
    const room = localRoom(rt, roomId, botId)
    return room ? [{ chatId: `room:${botId}:${roomId}`, name: room.name }] : []
  })
}

function listenToRooms({ rt }: DsBotHost, link: Binding) {
  const { botId, hooks } = link
  const unlisten = rt.onRoomLine((room, line) => {
    if (line.who !== 'User' || !room.members.includes(botId))
      return
    const book = `group-${room.id}`
    const record = rt.ledger.record(book, line.seq)
    if (!record)
      return
    void rt.ledger.written(book).then(async () => {
      if (link.unlisten !== unlisten || !rt.ledger.isPersisted(book, record)
        || !availableBot(rt, botId) || localRoom(rt, room.id, botId) !== room) {
        return
      }
      const message = observeDsBotLine(botId, {
        ...room,
        records: rt.ledger.records(book),
        isCancelled: (inboxId, rpcId) => rt.isRoomIdentityCancelled(room.id, { inboxId, rpcId }),
      }, record)
      if (message)
        await hooks.onMessage({ ...message, text: rt.redactGroupVault(rt.sessionOfRoom(room), message.text) })
    }).catch(() => {
      if (link.unlisten === unlisten)
        hooks.onStatusChange({ ...status(botId), lastError: '接收 DS Bot 群消息失败。' })
    })
  })
  link.unlisten = unlisten
}

function memberRoom(rt: DsBotHost['rt'], roomId: string, botId: string) {
  const room = localRoom(rt, roomId, botId)
  if (!room)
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

async function sendTurnReply(link: Binding, sessionId: string, turn: PendingTurn, request: BotOutboundRequest, signal?: AbortSignal, delegation?: { call: ToolCallBlock, delegate: string }) {
  if (request.inboxId === `drop:${request.replyToMessageId}`) {
    turn.rejection = request.text
    return { remoteId: request.inboxId }
  }
  const receipt = Promise.withResolvers<string | undefined>()
  const question = request.kind === 'ask' && !request.approval && request.chatId === `dm:${link.botId}` && !turn.workId ? request.question : undefined
  turn.reply = { text: request.text, receipt, question, ...delegation }
  turn.ready.resolve()
  const timeout = AbortSignal.timeout(60_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  const abort = () => {
    if (link.pending.get(sessionId) === turn)
      cancelTurn(link, sessionId)
  }
  stop.addEventListener('abort', abort, { once: true })
  try {
    const remoteId = await receipt.promise
    if (remoteId)
      return { remoteId }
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
    const delegated = !room && turn.inputs.length === 1 ? delegatedMessage(rt, botId, sessionId, turn.inputs[0].source, turn.inputs[0].text) : undefined
    const request = room && turn.inputs.length === 1 ? roomRequest(rt, room, botId, sessionId, turn.inputs[0].source) : undefined
    const inbound = request
      ? [request.message]
      : delegated
        ? [delegated]
        : normalizeDsBotInbound(botId, turn, room && {
            ...room,
            records: rt.ledger.records(`group-${room.id}`),
            isCancelled: (inboxId, rpcId) => rt.isRoomIdentityCancelled(room.id, { inboxId, rpcId }),
            roundContext: exchangeId => roomRoundContext(rt, room, botId, exchangeId),
          })
    if (!inbound?.length)
      return yield* replyStream([])

    const pending: PendingTurn = { messages: new Set(), ready: Promise.withResolvers<void>() }
    if (delegated)
      pending.workId = parseDsBotChatId(delegated.chatId)?.workId
    if (room) {
      if (request)
        pending.roomWork = { id: request.id, caller: request.caller }
      else if (turn.inputs.every(({ source }) => source.userOriginated === true && !source.askedBy && !source.resultRef && !source.resumedUpstream))
        pending.roomTools = options.tools ?? []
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
    if (!pending.workId)
      pending.routing = Promise.withResolvers<void>()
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
        if (pending.routing && (outcome?.action === 'answered' || outcome?.action === 'triggered') && outcome.triggerId) {
          pending.triggers ??= new Set()
          pending.triggers.add(outcome.triggerId)
        }
        else if (outcome?.action !== 'triggered') {
          pending.messages.delete(message.messageId)
        }
      }
      pending.routing?.resolve()
      if (pending.messages.size && (!room || pending.exchangeId)) {
        // 群聊不能在 DS Bot 的 ROOM_REPLY_TIMEOUT_MS 前返回空回复，否则管理员会被判为跳过。
        const timeout = AbortSignal.timeout(room ? 240_000 : 120_000)
        const expire = pending.workId ? () => pending.ready.resolve() : abort
        timeout.addEventListener('abort', expire, { once: true })
        await pending.ready.promise
        timeout.removeEventListener('abort', expire)
      }
      options.signal?.throwIfAborted()
      if (link.pending.get(sessionId) !== pending || binding !== link || host !== current || !availableBot(rt, botId))
        return yield* replyStream([])
      if (room) {
        if (!pending.reply || !pending.exchangeId || rt.roomWaiters.get(pending.exchangeId)?.sessionId !== sessionId || !memberRoom(rt, room.id, botId))
          return yield* replyStream([])
        if (pending.reply.call)
          return yield* questionStream(pending.reply.call)
        if (pending.roomWork) {
          pending.reply.index = 0
          return yield* replyStream([pending.reply.text])
        }
        return yield* replyStream([])
      }
      if (!directSession(rt, sessionId, botId))
        return yield* replyStream([])
      if (pending.workId && !pending.reply && !pending.rejection)
        return yield* replyStream(['Mesh 未收到主编排的回复，请检查渠道权限和收件箱推送。'])
      const texts = pending.rejection ? [pending.rejection] : []
      if (pending.reply) {
        if (pending.reply.question && !pending.rejection && rt.state.questions && !rt.state.questions[sessionId]) {
          pending.reply.call = questionCall(pending.reply.question, options.tools ?? [])
          if (pending.reply.call)
            return yield* questionStream(pending.reply.call)
        }
        pending.reply.index = texts.length
        texts.push(pending.reply.text)
      }
      yield* replyStream(texts)
    }
    finally {
      options.signal?.removeEventListener('abort', abort)
      if (pending.reply?.index === undefined && !pending.reply?.call)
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
        binding.unlisten?.()
        binding.unlisten = undefined
        cancelPending(binding)
        binding.hooks.onStatusChange(status(binding.botId))
      }
    }
    const unregister = ctx.dsBotPlugins.registerPlugin({
      id: owner,
      name: 'Supermesh',
      supportsPerBot: false,
      async mount(next) {
        if (!active || !supportsBridge(next))
          return
        const { rt } = next
        for (const id of Object.keys(rt.state.bots)) {
          const bot = availableBot(rt, id)
          const patch = bot && meshProfilePatch(bot)
          if (patch) {
            await rt.updateBot(id, patch, id, rt.chatOf(id))
            if (!active)
              return
          }
        }
        mounted = next
        host = next
        restoreCatalog = exposeMeshRoute(next)
        if (binding) {
          listenToRooms(next, binding)
          binding.hooks.onStatusChange({ ...status(binding.botId), lastConnectedAt: now() })
        }
        return { dispose: unmount }
      },
    })
    return () => {
      active = false
      unmount()
      unregister()
    }
  }, 'supermesh:ds-bot')
  registerDirectNotices(ctx)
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
    const { rt } = host
    const sessionId = rt.originalSessionId(options) ?? options.sessionId
    if (binding && options.purpose === undefined && options.tools?.some(tool => tool.name === 'run_code')
      && !options.tools.some(tool => tool.name === 'group_relay') && isAgentLoopRequest(options)) {
      const room = rt.roomOf(sessionId)
      if (room && rt.sessionOfRoom(room) === sessionId && room.members.includes(binding.botId) && !rt.ownRequest(options)
        && !rt.deletingRooms.has(room.id) && !rt.roomHasImOrigin(room.id) && !linkedToIm(rt, 'roomId', room.id) && availableBot(rt, binding.botId)) {
        return relayStream(next())
      }
    }
    const { botId } = host.resolveSessionContext(sessionId)
    const bot = botId && rt.botOf(botId)
    if (!bot || bot.createdBy !== owner || bot.model !== modelRef)
      return next()
    if (options.provider !== route.provider || options.model !== route.model || !isAgentLoopRequest(options) || options.purpose !== undefined)
      return replyStream([])
    return adapter.stream(options)
  }, { prepend: true })
  ctx.on('session/event', (session, event) => {
    if (!binding || (event.type !== 'assistant/message' && event.type !== 'turn/end' && event.type !== 'tool/result'))
      return
    if (event.type === 'turn/end')
      binding.claimed.delete(session.id)
    const reply = binding.pending.get(session.id)?.reply
    if (event.type === 'tool/result') {
      if (!reply?.call || event.data.message.toolCallId !== reply.call.id)
        return
      if (reply.delegate) {
        binding.pending.delete(session.id)
        reply.receipt.resolve(event.data.message.isError ? undefined : event.data.message.id)
        return
      }
      if (!host || !availableBot(host.rt, binding.botId) || !directSession(host.rt, session.id, binding.botId))
        return cancelTurn(binding, session.id)
      const card = host.rt.state.questions?.[session.id]
      const remoteId = questionReceipt(`dm:${binding.botId}`, reply.call, card)
      if (card && (!remoteId || event.data.message.isError))
        return cancelTurn(binding, session.id)
      binding.pending.delete(session.id)
      reply.receipt.resolve(remoteId)
      return
    }
    if (reply?.call && event.type === 'assistant/message' && !event.data.interrupted)
      return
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

export const dsBotDriver: BotDriver = {
  id: 'ds-bot',
  name: 'DS Bot',
  category: 'bot',
  capabilities: ['text', 'mention', 'history', 'native_question', 'room_workspace', 'bot_delegation'],
  async listRooms({ appId }, signal) {
    signal?.throwIfAborted()
    const rt = host?.rt
    if (!rt || !availableBot(rt, appId))
      return []
    return Object.keys(rt.state.rooms).flatMap((roomId) => {
      const room = localRoom(rt, roomId, appId)
      return room ? [toBotRoomInfo(room, appId)] : []
    })
  },
  async fetchRoomInfo(chatId, { appId }, signal) {
    signal?.throwIfAborted()
    const rt = host?.rt
    const address = parseDsBotChatId(chatId)
    if (!rt || address?.scope !== 'group' || address.botId !== appId || !availableBot(rt, appId))
      return null
    const room = localRoom(rt, address.roomId, appId)
    return room ? toBotRoomInfo(room, appId) : null
  },
  async fetchHistory(query, { appId }, signal) {
    signal?.throwIfAborted()
    if (query.scope === 'direct')
      return []
    const rt = host?.rt
    const target = parseDsBotChatId(query.chatId)
    if (!rt || binding?.botId !== appId || !availableBot(rt, appId) || target?.scope !== 'group' || target.botId !== appId
      || query.refId !== `group:${query.chatId}` || query.threadId !== `ds-bot:${query.refId}`) {
      throw new ChannelError('gone')
    }
    const room = localRoom(rt, target.roomId, appId)
    if (!room || !rt.ledger.hasAnchor(`group-${room.id}`) || typeof rt.filterGroupLines !== 'function' || typeof rt.projectRoomLine !== 'function')
      throw new ChannelError('gone')
    return selectHistory(groupHistory(rt, room, appId), query)
  },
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
    if (host)
      listenToRooms(host, link)
    binding = link
    const disconnect = () => {
      signal?.removeEventListener('abort', disconnect)
      link.unlisten?.()
      link.unlisten = undefined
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
    if (request.target?.type === 'bot') {
      if (!bot)
        throw new ChannelError('gone')
      const targetBot = rt.botOf(request.target.id)
      if (!targetBot || targetBot.private || targetBot.privacy || typeof rt.deliver !== 'function')
        throw new ChannelError('gone')
      const key = `supermesh:notice:${request.inboxId}`
      const delivered = await rt.deliver({
        fromId: appId,
        toId: targetBot.id,
        role: 'note',
        text: request.text,
        wake: true,
        recordExchange: false,
        idempotencyKey: key,
      })
      if (!botNoticeDelivered(delivered))
        throw new ChannelError('transport_unknown')
      return { remoteId: `post:${key}` }
    }
    const target = parseDsBotChatId(request.chatId)
    if (!bot || !target || target.botId !== appId || target.scope !== request.scope)
      throw new ChannelError('gone')
    if (request.target?.type === 'group') {
      if (target.scope !== 'group')
        throw new ChannelError('gone')
      const targetRoom = localRoom(rt, target.roomId, appId)
      if (!targetRoom)
        throw new ChannelError('gone')
      const book = `group-${targetRoom.id}`
      const before = targetRoom.seq
      const delivery = rt.postToRoom(targetRoom, bot, request.text, { quiet: true, progress: true })
      const appended = targetRoom.seq === before + 1 ? rt.ledger.record(book, before + 1) : undefined
      const posted = await delivery
      if (posted?.seq !== undefined)
        return { remoteId: `${request.chatId}:${posted.seq}` }
      if (appended?.botId === appId && appended.text === request.text && rt.ledger.isPersisted(book, appended))
        return { remoteId: `${request.chatId}:${before + 1}` }
      throw new ChannelError('transport_unknown')
    }
    const link = binding
    const room = target.scope === 'group' ? memberRoom(rt, target.roomId, appId) : undefined
    const sessionId = target.scope === 'group' ? room?.sessions?.[appId] : rt.chatOf(appId)
    if (!sessionId || (room ? !rt.ledger.hasAnchor(`group-${room.id}`) : !directSession(rt, sessionId, appId)))
      throw new ChannelError('gone')
    const turn = link.pending.get(sessionId)
    const matchesMessage = request.replyToMessageId && turn?.messages.has(request.replyToMessageId)
    if (!matchesMessage && turn?.routing) {
      // 答案可在入站回调返回前唤醒主编排，续答仍指向原问题的触发。
      await turn.routing.promise
      signal?.throwIfAborted()
    }
    const pending = turn && link.pending.get(sessionId) === turn && (matchesMessage || turn.triggers?.has(request.triggerId)) ? turn : undefined
    if (target.workId) {
      const work = rt.resolveWork(target.workId)?.work
      if (!pending || pending.workId !== target.workId || pending.reply || work?.status !== 'running' || work.toSession !== sessionId || work.to !== appId)
        throw new ChannelError('gone')
      const sent = await sendTurnReply(link, sessionId, pending, request, signal)
      if (!sent)
        throw new ChannelError('transport_unknown')
      return sent
    }
    if (!room) {
      if (pending && !pending.workId && !pending.reply) {
        const sent = await sendTurnReply(link, sessionId, pending, request, signal)
        if (sent)
          return sent
      }
      const valid = () => binding === link && host?.rt === rt && !!availableBot(rt, appId) && directSession(rt, sessionId, appId)
      return sendDirectNotice(rt, appId, request.text, signal, request.inboxId, valid)
    }
    const book = `group-${room.id}`
    const before = room.seq
    const work = pending?.roomWork
    if (request.replyToMessageId?.startsWith(`${request.chatId}:work:`) && !work)
      throw new ChannelError('delivery_superseded')
    if (pending?.exchangeId) {
      const { exchangeId } = pending
      const waiter = rt.roomWaiters.get(exchangeId)
      if (pending.reply)
        throw new ChannelError('delivery_superseded')
      try {
        if (waiter?.sessionId !== sessionId || waiter.botId !== appId || waiter.roomId !== room.id)
          throw new ChannelError('delivery_superseded')
        if (work && (waiter.slot?.workId !== work.id || waiter.slot.by !== work.caller || !room.members.includes(work.caller)
          || rt.resolveWork(work.id)?.work.status !== 'running' || request.kind !== 'notice')) {
          throw new ChannelError('delivery_superseded')
        }
        const delegation = pending.roomTools && delegateCall(rt, room, appId, request, pending.roomTools)
        if (work || delegation) {
          const line = Promise.withResolvers<number>()
          const off = rt.onRoomLine((current, item) => {
            if (current !== room || item.seq <= before)
              return
            const row = rt.ledger.record(book, item.seq)
            const route = row?.route
            if (row?.botId !== appId || !route || !route.to?.includes(work?.caller ?? delegation!.delegate))
              return
            if (work ? route.kind === 'result' && route.callId === work.id : route.kind === 'request' && row.text === request.text)
              line.resolve(item.seq)
          })
          const deadline = AbortSignal.timeout(60_000)
          const stop = signal ? AbortSignal.any([signal, deadline]) : deadline
          const expired = Promise.withResolvers<undefined>()
          const abort = () => expired.resolve(undefined)
          stop.addEventListener('abort', abort, { once: true })
          try {
            const sent = await sendTurnReply(link, sessionId, pending, request, stop, delegation)
            const seq = sent && await Promise.race([line.promise, expired.promise])
            if (!seq)
              throw new ChannelError('transport_unknown')
            await rt.ledger.written(book)
            return { remoteId: `${request.chatId}:${seq}` }
          }
          finally {
            off()
            stop.removeEventListener('abort', abort)
          }
        }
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
