import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import type { BotChannelId } from '@/types/bot'
import type { ChatChannelId } from '@/types/chat'
import type { GitPlatformId } from '@/types/git'

export type ChannelCategory = 'chat' | 'git' | 'bot'

export type ChannelId = GitPlatformId | ChatChannelId | BotChannelId

export type ThreadRow = Selectable<DB['thread']>
export type TriggerRow = Selectable<DB['trigger']> & { threadId: string }
export type { InboxRow } from '@/database/inbox-roles'
export type TicketRow = Selectable<DB['ticket']>
export type ProjectRow = Selectable<DB['project']>
export type RepositoryRow = Selectable<DB['repository']>

export type ItemKind = 'issue' | 'pull' | 'comment' | 'review' | 'review_comment' | 'chat' | 'message'

export type ChannelRow = Record<string, unknown>

export interface ChannelItem {
  id: string
  kind: ItemKind
  actor: string
  body: string
  url: string
  createdAt: string
  updatedAt: string
  replyTo?: string
}

export interface ResourceReaded {
  items: ChannelItem[]
  next_offset: number | null
  next_resource: string | null
}

export interface DeliveryResult {
  ok: boolean
  reason?: string
  remoteId?: string
}

export interface CollectOutcome {
  projectId: string
  ok: boolean
  reason?: string
}

export interface ChannelIdentity {
  providerId: string
  login: string
  repositoryId: string
  defaultBranch?: string | null
}

export interface MessagingChannelRuntime {
  start: (signal?: AbortSignal) => Promise<void>
  stop: () => Promise<void>
  reconcile: (signal?: AbortSignal) => Promise<void>
  normalize: (resource: string) => Promise<string>
  readable: (resource: string) => Promise<boolean>
  publish: (inboxId: string, signal?: AbortSignal) => Promise<DeliveryResult>
  flush: (signal?: AbortSignal) => Promise<({ id: string } & DeliveryResult)[]>
}
