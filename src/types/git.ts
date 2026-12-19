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
