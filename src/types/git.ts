export type GitPlatformId = 'github' | 'gitlab'

export type GitCapability
  = | 'custom_host'
    | 'allow_http'
    | 'device_auth'
    | 'token_auth'
    | 'poll_interval'
    | 'repo_rename'
    | 'host_aliases'
    | 'official_forge_session'
    | 'branch_ci_gate'
    | 'mr_source_branches'
    | 'auto_merge_default_cli'
    | 'review_stream'

export interface ChannelGitCapabilities {
  customHost: boolean
  allowHttp?: boolean
  deviceAuth: boolean
  tokenAuth: boolean
  pollInterval?: boolean
}

export type GitAccountSource = 'device' | 'token' | 'host_gh'
export type GitTokenKind = 'oauth' | 'classic_pat' | 'fine_grained_pat' | 'unknown'
export type GitMergeIdentityMode = 'bot' | 'account' | 'host_default'

export interface GitPoolAccount {
  id: string
  login: string
  providerId: string
  source: GitAccountSource
  tokenKind: GitTokenKind
  oauthScopes: string | null
  missingScopes: string[]
  commitName: string
  commitEmail: string
  commitEmailSuggestion: string
  credentialRef: string
  hasCredential: boolean
  createdAt: string
  updatedAt: string
}

export interface GitHostDefaultStatus {
  cliInstalled: boolean
  cliVersion: string | null
  authenticated: boolean
  login: string | null
  error: string | null
}

export interface GitRateLimitStatus {
  limit: number | null
  remaining: number | null
  resetAt: string | null
  backoffUntil: string | null
  effectiveIntervalSeconds: number
  baseIntervalSeconds: number
  throttled: boolean
  updatedAt: string | null
}

export interface GitHubAccountPoolView {
  accounts: GitPoolAccount[]
  botAccountId: string | null
  monitorAccountId: string | null
  mergeMode: GitMergeIdentityMode
  mergeAccountId: string | null
  hostDefault: GitHostDefaultStatus | null
  rateLimit: GitRateLimitStatus | null
}

export interface GitAuthDiagnostics {
  cliInstalled: boolean
  cliVersion: string | null
  proxyConfigured: boolean
  proxyReachable: boolean
  proxyError: string | null
  hostDefault: GitHostDefaultStatus
}
