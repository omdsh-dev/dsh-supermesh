export type AuthorizationBasis = 'admin_mention' | 'subscribed_follow' | 'admission' | 'inferred' | 'approval' | 'self' | 'manual'

export type AuthorizationRecheckResult = 'allowed' | 'denied'

export type AuthorizationReason
  = | 'administrator_removed'
    | 'permission_denied'
    | 'group_disabled'
    | 'admission_revoked'
    | 'inference_disabled'
    | 'approval_invalid'
    | 'trigger_missing'
    | 'actor_mismatch'
    | 'source_unlinked'

export interface AuthorizationScope {
  projectId: string
  threadIds: string[]
  chatScope?: 'group' | 'direct'
  chatId?: string
}
