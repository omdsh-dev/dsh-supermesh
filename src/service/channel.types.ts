import type { ChannelCategory } from '@/channel/_shared/types'
import type { BotCapability, BotPlatformId } from '@/types/bot'
import type {
  ChatAccessPolicy,
  ChatCapability,
  ChatChannelConfig,
  ChatConnectionStatus,
  ChatObserverConfig,
  ChatObserverCriteria,
  ChatPlatformId,
} from '@/types/chat'
import type { ChannelGitCapabilities, GitHubAccountPoolView, GitMergeIdentityMode, GitPlatformId } from '@/types/git'

export type { ChannelCategory, ChannelGitCapabilities }

export type ChannelKind = GitPlatformId | ChatPlatformId | BotPlatformId

export type ChannelAuthMethod = 'device' | 'token' | 'qr' | 'app_secret' | 'native'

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
  accountId?: string
  botAccountId?: string | null
  monitorAccountId?: string | null
  mergeMode?: GitMergeIdentityMode
  mergeAccountId?: string | null
  collectIntervalSeconds?: number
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

export interface ChannelCredentialLocation {
  ref: string
  source: 'file' | 'env' | 'project-env' | 'user-env' | 'other' | 'unset'
  path?: string
}

export interface ChannelView {
  id: string
  kind: ChannelKind
  category: ChannelCategory
  mainAgentId?: string | null
  name: string
  host: string | null
  enabled: boolean
  createdAt: string
  configured: boolean
  supported: boolean
  hasCredential: boolean
  credentialLocations?: ChannelCredentialLocation[]
  status: 'unsupported' | 'unconfigured' | 'disabled' | 'offline' | 'online'
  commitName: string
  commitEmail: string
  commitEmailSuggestion: string
  providerId: string
  lastDrop: ChannelDrop | null
  accounts: { id: string, channelId: string, role: 'bot' | 'admin', name: string, avatar: string | null, status: 'online' | 'offline', createdAt: string }[]
  capabilities?: (ChatCapability | BotCapability)[]
  authMethods?: ChannelAuthMethod[]
  defaultHost?: string | null
  supportsMultiInstance?: boolean
  gitCapabilities?: ChannelGitCapabilities
  githubPool?: GitHubAccountPoolView
  collectIntervalSeconds?: number
  missingScopes?: string[]
  proactiveNote?: string | null
  appId?: string
  dsBotAvailable?: boolean
  meshRooms?: ChannelMeshRoom[]
  knownRooms?: { chatId: string, name: string, chatMode?: 'group' | 'topic' }[]
  chatConfig?: ChatChannelConfig
  connectionStatus?: ChatConnectionStatus
  connectionError?: string | null
}
