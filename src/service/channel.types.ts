import type { ChatAccessPolicy, ChatCapability, ChatChannelConfig, ChatConnectionStatus, ChatObserverConfig, ChatObserverCriteria, ChatPlatformId } from '@/types/chat'

export type ChannelKind = 'github' | 'gitlab' | ChatPlatformId

export interface ChannelConnection {
  readonly host: string | null
  readonly token: string | undefined
  readonly enabled: boolean
}

export interface ChannelConfiguration {
  host?: string
  enabled?: boolean
  commitName?: string
  commitEmail?: string
  token?: string
  appId?: string
  appSecret?: string
  createMeshBot?: boolean
  meshBotName?: string
  chatConfig?: Partial<Omit<ChatChannelConfig, 'observer' | 'access'>> & {
    access?: Partial<ChatAccessPolicy>
    observer?: Partial<Omit<ChatObserverConfig, 'criteria'>> & {
      criteria?: Partial<ChatObserverCriteria>
    }
  }
}

export interface ChannelDrop {
  reason: string
  actor: string
  senderId?: string
  at: string
}

export type ChannelMeshProjectStatus = 'matched' | 'ambiguous' | 'disabled' | 'unregistered' | 'unmatched' | 'none'

export interface ChannelMeshRoom {
  chatId: string
  name: string
  directories: string[]
  projectSource: 'override' | 'workspace' | 'none'
  projects: { id: string, name: string }[]
  defaultProjectId?: string
  projectStatus: ChannelMeshProjectStatus
}

export interface ChannelView {
  id: string
  kind: ChannelKind
  category: 'forge' | 'chat'
  mainAgentId?: string | null
  name: string
  host: string | null
  enabled: boolean
  createdAt: string
  configured: boolean
  supported: boolean
  hasCredential: boolean
  status: 'unsupported' | 'unconfigured' | 'disabled' | 'offline' | 'online'
  commitName: string
  commitEmail: string
  commitEmailSuggestion: string
  providerId: string
  lastDrop: ChannelDrop | null
  accounts: { id: string, channelId: string, role: 'bot' | 'admin', name: string, avatar: string | null, status: 'online' | 'offline', createdAt: string }[]
  capabilities?: ChatCapability[]
  appId?: string
  dsBotAvailable?: boolean
  meshRooms?: ChannelMeshRoom[]
  knownRooms?: { chatId: string, name: string }[]
  chatConfig?: ChatChannelConfig
  connectionStatus?: ChatConnectionStatus
  connectionError?: string | null
}
