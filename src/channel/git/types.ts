import type {
  ChannelIdentity,
  ChannelItem,
  ChannelRow,
  CollectOutcome,
  DeliveryResult,
  ItemKind,
  ProjectRow,
  RepositoryRow,
  ResourceReaded,
  ThreadRow,
  TicketRow,
} from '@/channel/_shared/types'
import type { AnswerPort, CollectContext, CollectPort, Cursor, DeliveryPort, DeliveryReply, IngestPort } from '@/service/courier.types'
import type { ChannelGitCapabilities, GitCapability, GitPlatformId } from '@/types/git'

export type { ChannelGitCapabilities, GitCapability, GitPlatformId }

export type GitHttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT'

export interface GitRemoteTarget {
  site: string
  repository: string
}

export interface GitResource extends GitRemoteTarget {
  number: number
  kind: 'issue' | 'pull'
}

export interface GitRequest {
  site: string
  method: GitHttpMethod
  path: string
  body?: Record<string, unknown>
  headers?: Record<string, string>
  withEtag?: boolean
  authRole?: 'bot' | 'monitor'
  accountId?: string
  signal?: AbortSignal
}

export interface GitMetadataResponse {
  body: unknown
  etag: string | null
  pollInterval?: number | null
  oauthScopes?: string | null
  notModified: boolean
}

export interface GitRunner {
  request: (request: GitRequest) => Promise<unknown>
}

export interface GitAuthStartOptions {
  host?: string
  signal?: AbortSignal
}

export interface GitVerificationRequest {
  endpoint: URL
  headers: Record<string, string>
}

export interface GitVerifiedAccount {
  providerId: string
  login: string
  name?: string
  email?: string | null
  avatar?: string | null
}

export interface GitCredentialEnv {
  configEnv: string
  hostEnv?: string
  keyringEnv?: Record<string, string>
}

export interface GitStreamOptions {
  site: string
  scope: string
  name: string
  path: string
  baseline: string
  useSince?: boolean
  accept: (row: ChannelRow) => Promise<void>
  signal?: AbortSignal
}

export interface GitBindingPorts {
  delivery: DeliveryPort<GitResource>
  collector: CollectPort
  ingestor: IngestPort
  answerer: AnswerPort
}

export interface GitRemotePort {
  readonly id: GitPlatformId
  readonly provider: GitProvider
  site: () => Promise<string>
  request: (
    site: string,
    path: string,
    signal?: AbortSignal,
    method?: GitHttpMethod,
    body?: Record<string, unknown>,
    headers?: Record<string, string>,
    authRole?: 'bot' | 'monitor',
  ) => Promise<unknown>
  requestMetadata: (
    site: string,
    path: string,
    signal?: AbortSignal,
    headers?: Record<string, string>,
    authRole?: 'bot' | 'monitor',
  ) => Promise<GitMetadataResponse>
  pages: (
    site: string,
    path: string,
    signal?: AbortSignal,
    options?: { since?: string, etag?: string },
  ) => Promise<{ rows: ChannelRow[], etag: string | null, notModified: boolean }>
  project: (projectId: string) => Promise<ProjectRow>
  repositories: (projectId: string) => Promise<{ project: ProjectRow, repos: RepositoryRow[] }>
  bindingProject: (site: string, repository: string) => Promise<string | null>
  projectForRepository: (repository: string, site?: string, ticketProjectId?: string) => Promise<ProjectRow>
  scopesOf: (project: ProjectRow) => Promise<string[]>
  probeRepository: CollectPort['probe']
  probe: (projectId: string, signal?: AbortSignal, scope?: string) => Promise<ChannelIdentity>
  stream: (input: GitStreamOptions) => Promise<void>
  ensureThread: (target: GitResource, row: ChannelRow, projectId: string | null) => Promise<ThreadRow>
  threadClosed: (projectId: string, thread: ThreadRow, outcome: 'merged' | 'closed', at: string) => Promise<void>
}

export interface GitChannelInstance extends GitRemotePort {
  readonly category: 'git'
  read: (resource: string, offset?: number, limit?: number, signal?: AbortSignal) => Promise<ResourceReaded>
  normalize: (resource: string) => Promise<string>
  readable: (resource: string) => Promise<boolean>
  harvest: (signal?: AbortSignal) => Promise<CollectOutcome[]>
  collect: (projectId: string, branch?: string, signal?: AbortSignal) => Promise<CollectOutcome>
  collectProject: (context: CollectContext, signal?: AbortSignal) => Promise<void>
  publish: (inboxId: string, signal?: AbortSignal) => Promise<DeliveryResult>
  flush: (signal?: AbortSignal) => Promise<({ id: string } & DeliveryResult)[]>
  pollInterval: (signal?: AbortSignal) => Promise<number>
  pollIntervalSeconds: () => number
  invalidateIdentity: () => void
}

export interface GitProvider {
  readonly id: GitPlatformId
  readonly category: 'git'
  readonly name: string
  readonly defaultHost: string
  readonly capabilities: ReadonlySet<GitCapability> | readonly GitCapability[]
  readonly authMethods: readonly ('device' | 'token')[]
  readonly uiCapabilities: ChannelGitCapabilities
  readonly credentialRef: string
  readonly legacyCredentialRef?: string
  readonly cliName: string
  readonly cliConfigFile?: string
  readonly cliEnv: GitCredentialEnv
  readonly authDevicePaths?: readonly string[]
  readonly authAllowedPaths?: readonly string[]
  readonly detailErrors: boolean
  readonly skipReasons: readonly string[]
  readonly changeRequestLabel: string
  readonly changeRequestSymbol: string
  readonly probeTtlMs?: number
  readonly requiresAvailableProject?: boolean
  readonly conditionalFirstPageOnly?: boolean
  readonly supportsUpdatedAfter?: (path: string) => boolean
  normalizeSite: (host?: string | null) => string
  noreplyEmail: (login: string, providerId?: string, host?: string | null) => string
  verificationRequest: (site: URL, token: string) => GitVerificationRequest
  parseIdentity: (account: ChannelRow) => GitVerifiedAccount
  verifyAccountActive?: (account: ChannelRow) => boolean
  hostsConfig?: (site: string, token: string, login: string) => string
  gitCredentialHelper?: (site: string, cliPath?: string) => string
  gitInsteadOf?: (site: string) => readonly [string, string][]
  createRunner: () => GitRunner
  site: () => Promise<string>
  remote: (url: string | null, site: string) => GitRemoteTarget | null
  parse: (value: string, site: string) => GitResource
  source: (target: GitRemoteTarget) => string
  url: (target: GitResource) => string
  apiRoot: (target: GitResource) => string
  commentsPath: (target: GitResource) => string
  threadRefId: (target: GitResource) => string
  deliveryComments?: (remote: GitRemotePort, target: GitResource, signal?: AbortSignal) => Promise<ChannelRow[]>
  postReply?: (remote: GitRemotePort, target: GitResource, body: string, reply: DeliveryReply, signal?: AbortSignal) => Promise<ChannelRow>
  validateTopic: (row: ChannelRow, target: GitResource) => void
  validateNote?: (row: ChannelRow, target: GitResource) => void
  item: (row: ChannelRow, kind: ItemKind, target: GitResource) => ChannelItem
  fetchRepository: (remote: GitRemotePort, site: string, repository: string, signal?: AbortSignal) => Promise<ChannelRow>
  verifyRepository: (
    remote: GitRemotePort,
    site: string,
    target: GitRemoteTarget,
    repoRow: ChannelRow,
    repository: RepositoryRow,
  ) => Promise<{ canonical: string, repositoryId: string, defaultBranch: string | null }>
  canonicalRepository?: (remote: GitRemotePort, site: string, repository: string, signal?: AbortSignal) => Promise<string | null>
  learnWebHost?: (site: string, webUrl: string) => Promise<void>
  fetchPollInterval?: (remote: GitRemotePort, signal?: AbortSignal) => Promise<number | null>
  readExtraStreams?: (remote: GitRemotePort, target: GitResource, signal?: AbortSignal) => Promise<ChannelItem[]>
  actor: (row: ChannelRow) => string
  authorId: (row: ChannelRow) => string | null
  human: (row: ChannelRow, bots: { name: string }[]) => boolean
  admin: (row: ChannelRow) => Promise<boolean>
  body: (row: ChannelRow) => string
  deliveryBody: (row: ChannelRow) => string
  commentUrl: (row: ChannelRow, target: GitResource) => string
  topicUrl?: (row: ChannelRow) => string
  topicNumber?: (row: ChannelRow) => number
  ingestUrl: (row: ChannelRow, sourceKind: string, thread: ThreadRow) => string
  ref: (row: ChannelRow) => string | null
  at: (row: ChannelRow, kind: 'open' | 'comment' | 'close') => string
  createdAt: (row: ChannelRow) => string
  mentioned: (body: string, bots: { name: string }[]) => boolean
  mentionedOthers: (body: string, bots: { name: string }[]) => boolean
  onSubscribedTicket?: (ticket: TicketRow) => Promise<void>
  initialCursor: (baseline: string) => Cursor
  advanceCursor: (cursor: Cursor, rows: ChannelRow[], startedAt: string) => Cursor
  collectProject: (remote: GitRemotePort, context: CollectContext, ports: GitBindingPorts, signal?: AbortSignal) => Promise<void>
  collectBranchCi: (remote: GitRemotePort, projectId: string, branch: string, signal?: AbortSignal) => Promise<void>
  closeIssue: (remote: GitRemotePort, target: GitResource, signal?: AbortSignal) => Promise<void>
  openChangeRequestsByHead?: (remote: GitRemotePort, remoteUrl: string | null, branch: string, signal?: AbortSignal, owner?: string) => Promise<string[]>
}
