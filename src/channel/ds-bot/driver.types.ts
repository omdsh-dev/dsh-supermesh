import type { GenerateOptions } from '@deepseek-ai/dsh-llm'

export interface DsBot {
  id: string
  name: string
  private?: boolean
  model?: string
}

interface Room {
  id: string
  seq: number
  name: string
  members: readonly string[]
  sessions?: Record<string, string>
}

interface ImConnection {
  botId?: string
  chats?: Record<string, { target?: { botId?: string, roomId?: string } }>
}

export interface DsBotHost {
  resolveSessionContext: (sessionId: string) => { botId: string | null, roomId: string | null }
  rt: {
    state: { bots: Record<string, DsBot>, im?: { connections: Record<string, ImConnection> } }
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
    roomOf: (roomId: string) => Room | undefined
    deletingRooms: ReadonlySet<string>
    ledger: {
      records: (book: string) => readonly unknown[]
      record: (book: string, seq: number) => { botId?: string, text?: string } | undefined
      isPersisted: (book: string, record: object) => boolean
      hasAnchor: (book: string) => boolean
    }
    originalSessionId: (options: GenerateOptions) => string | undefined
    ownRequest: (options: GenerateOptions) => boolean
    redactSecrets: (text: string) => string
    redactGroupVault: (sessionId: string, text: string) => string
    postToRoom: (room: Room, sender: DsBot, text: string, options: { quiet: true, progress: true }) => Promise<{ seq?: number } | undefined>
    deliver: (options: {
      toId: string
      sessionId: string
      fromName: string
      role: 'request'
      audience: 'user'
      deferred: true
      exchangeId: string
      text: string
      recordExchange: false
      shouldEnqueue: () => boolean
    }) => Promise<string>
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    dsBotPlugins: {
      registerPlugin: (descriptor: {
        id: string
        name: string
        supportsPerBot: false
        mount: (host: DsBotHost) => { dispose: () => void } | undefined
      }) => () => boolean
    }
  }
}
