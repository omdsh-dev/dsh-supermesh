import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import type { AuthorizationBasis, AuthorizationReason } from '@/types/authorization'

export interface AuthorizationGrantInput {
  channelId: string
  basis: AuthorizationBasis
  projectId: string
  threadIds: string[]
  triggerId?: string | null
  threadId?: string | null
  actorName?: string | null
  actorId?: string | null
}

export interface PreparedAuthorization {
  channelId: string
  triggerId: string | null
  threadId: string | null
  actorName: string | null
  actorId: string | null
  basis: AuthorizationBasis
  scope: string
  policyDigest: string
}

export interface AuthorizationDecision {
  allowed: boolean
  reason: AuthorizationReason | null
  ticketId: string
  grant: Selectable<DB['ticket_authorization']>
  recheck: Selectable<DB['ticket_authorization']>
  recorded: boolean
}
