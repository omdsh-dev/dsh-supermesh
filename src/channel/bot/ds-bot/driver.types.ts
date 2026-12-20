import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'

export interface DsBot {
  id: string
  name: string
  role?: string
  instructions?: string
  createdBy?: string | null
  private?: boolean
  privacy?: boolean
  model?: string
}

export interface Room {
  id: string
  seq: number
  name: string
  admin?: string | null
  mode: 'admin' | 'everyone'
  members: readonly string[]
  notice?: string
  workDir?: string
  extraDirs?: readonly string[]
  goal?: { title?: string, status: string }
  todos?: readonly { text: string, done: boolean }[]
  sessions?: Record<string, string>
}

export interface RoomSlot {
  id: string
  name?: string
  status?: string
  ordered?: boolean
  batch?: number
  workId?: string
  by?: string
  activityGoal?: string
  activitySeq?: number
}

export interface RoomRound {
  roomId: string
  startSeq?: number
  from?: number
  to?: number
  slots?: readonly RoomSlot[]
}

interface ImConnection {
  botId?: string
  chats?: Record<string, { target?: { botId?: string, roomId?: string } }>
}

export interface DsBotHost {
  resolveSessionContext: (sessionId: string) => { botId: string | null, roomId: string | null }
  rt: {
    state: {
      bots: Record<string, DsBot>
      rooms: Record<string, Room>
      im?: { connections: Record<string, ImConnection> }
      questions?: Record<string, { id: string, callId?: string }>
    }
    ctx: Pick<Context, 'sessions'>
    resolveAgent: (sessionId: string) => Promise<Pick<Agent, 'session' | 'followup' | 'whenIdle'>>
    withSessionLease: <T>(sessionId: string, fn: () => Promise<T>) => Promise<T>
    findBot: (name: string) => DsBot | undefined
    isMain: (id: string) => boolean
    deleteBot: (id: string) => Promise<void>
    createBot: (options: { name: string, role: string, instructions: string, model: string, createdBy: string, effort: null, agentPreset: null }) => Promise<DsBot>
    updateBot: (id: string, patch: Pick<DsBot, 'role' | 'instructions'>, actorId: string, fromSessionId: string) => Promise<DsBot>
    dropCatalog: () => void
    resolveWork: (id: string) => { work: {
      id: string
      from?: string
      to: string
      toSession?: string
      kind: string
      originKind: string
      status: string
      visibility: string
      privacyScoped: boolean
      room?: string
      imOrigin?: unknown
      apiRunId?: string | null
      activeDeliveryKey?: string
      goal?: string
      meta?: { kind?: string, callerBotId?: string }
    } } | undefined
    cachedCatalog: () => { ref: string, provider: string, providerName: string, id: string, name: string }[]
    captureImOrigin: (sessionId: string) => unknown
    roomHasImOrigin: (roomId: string) => boolean
    isRoomIdentityCancelled: (roomId: string, identity: { inboxId?: string, rpcId?: string }) => boolean
    readOnly: () => string | undefined
    botOf: (botId: string) => DsBot | undefined
    localAgentOf: (bot: DsBot) => string | undefined
    chatOf: (botId: string) => string
    chatOwners: ReadonlyMap<string, string>
    taskOwners: ReadonlyMap<string, unknown>
    groupOwners: ReadonlyMap<string, { botId: string, roomId: string }>
    roomWaiters: ReadonlyMap<string, { sessionId: string, botId: string, roomId: string, slot?: RoomSlot }>
    roomProgress?: ReadonlyMap<string, RoomRound>
    roomOf: (roomId: string) => Room | undefined
    filterGroupLines: (roomId: string, lines: readonly unknown[]) => Record<string, unknown>[]
    projectRoomLine: (room: Room, line: Record<string, unknown>) => { text?: string }
    onRoomLine: (listener: (room: Room, line: { seq: number, who?: string }) => void) => () => boolean
    sessionOfRoom: (room: Room) => string
    deletingRooms: ReadonlySet<string>
    ledger: {
      records: (book: string) => readonly unknown[]
      record: (book: string, seq: number) => { botId?: string, text?: string, route?: { kind?: string, to?: string[], callId?: string } } | undefined
      isPersisted: (book: string, record: object) => boolean
      written: (book: string) => Promise<void>
      hasAnchor: (book: string) => boolean
    }
    originalSessionId: (options: GenerateOptions) => string | undefined
    ownRequest: (options: GenerateOptions) => boolean
    redactSecrets: (text: string) => string
    redactGroupVault: (sessionId: string, text: string) => string
    postRoomStep: (sessionId: string, info: { role: 'room', exchangeId: string, roomId: string }, text: string) => Promise<void>
    postToRoom: (room: Room, sender: DsBot, text: string, options: { quiet: true, progress: true }) => Promise<{ seq?: number } | undefined>
    deliver?: (options: {
      fromId?: string
      fromName?: string
      toId: string
      text: string
      role?: string
      wake?: boolean
      recordExchange?: boolean
      idempotencyKey?: string
    }) => Promise<unknown>
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    dsBotPlugins: {
      registerPlugin: (descriptor: {
        id: string
        name: string
        supportsPerBot: false
        mount: (host: DsBotHost) => Promise<{ dispose: () => void } | undefined>
      }) => () => boolean
    }
  }
}
