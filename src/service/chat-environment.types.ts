import type { MessagingChannelId } from '@/types/chat'

export interface ChatEnvironmentTarget {
  target: string
  channelId: MessagingChannelId
  targetType: 'bot' | 'group'
  targetId: string
  name: string
  unavailable?: boolean
}

export interface ChatEnvironmentBot extends ChatEnvironmentTarget {
  targetType: 'bot'
  id: string
  role?: string
  self: boolean
  main: boolean
}

export interface ChatEnvironmentMember {
  id: string
  name: string
  role?: string
  self: boolean
  admin: boolean
}

export interface ChatEnvironmentGroup extends ChatEnvironmentTarget {
  targetType: 'group'
  chatId: string
  roomId?: string
  adminId?: string | null
  adminName?: string | null
  members?: ChatEnvironmentMember[] | null
  rosterComplete?: boolean
  unavailable?: boolean
}

export interface ChatEnvironmentDsBot {
  self: string | null
  admin: string | null
  bots: ChatEnvironmentBot[] | null
  groups: ChatEnvironmentGroup[] | null
  unavailable?: boolean
}

export interface ChatEnvironmentChannel {
  id: MessagingChannelId
  name: string
  enabled: boolean
  privateOnly?: boolean
  dsBot?: ChatEnvironmentDsBot
  groups?: ChatEnvironmentGroup[] | null
}

export interface ChatEnvironmentCatalog {
  revision: number
  channels: ChatEnvironmentChannel[]
  targets: ChatEnvironmentTarget[]
}

export interface ChatEnvironmentIdentity {
  role: string
  mainAgentId?: string
  projectId?: string
  ticketId?: string
  supervisorId?: string
}
