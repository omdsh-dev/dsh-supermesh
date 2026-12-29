import { createGitChannel, GitChannel } from '@/channel/git/adapter'
import { githubProvider } from '@/channel/git/github/provider'
import { gitlabProvider } from '@/channel/git/gitlab/provider'
import { registerGitProvider } from '@/channel/git/registry'

registerGitProvider(githubProvider)
registerGitProvider(gitlabProvider)

export const github = createGitChannel(githubProvider)
export const gitlab = createGitChannel(gitlabProvider)

export { createGitChannel, GitChannel }
export { createGitBinding } from '@/channel/git/binding'
export {
  isSettledChangeRequest,
  isStaleChangeRequestSnapshot,
  recordChangeRequestCiRevision,
  syncChangeRequestState,
} from '@/channel/git/change-request'
export type {
  ChangeRequestCiRevisionInput,
  ChangeRequestCiState,
  ChangeRequestState,
  ChangeRequestSyncInput,
} from '@/channel/git/change-request'
export { collectBranchesCi, isBranchCiObserved, reportBranchCi } from '@/channel/git/ci'
export type { BranchCiNotice } from '@/channel/git/ci'
export { githubCi, githubPull } from '@/channel/git/github/ci'
export { githubProvider } from '@/channel/git/github/provider'
export { githubRateLimit } from '@/channel/git/github/rate-limit'
export { GITHUB_SITE, githubResource } from '@/channel/git/github/resource'
export { parseResponse } from '@/channel/git/github/response'
export type { ParsedGhResponse } from '@/channel/git/github/response'
export { FetchGitHubRunner, GhError } from '@/channel/git/github/runner'
export type { GitHubCiRemote, GitHubCiSnapshot, GitHubPullFact, GitHubPullRemote } from '@/channel/git/github/types'
export { gitlabCi, gitlabMergeRequest } from '@/channel/git/gitlab/ci'
export { gitlabHosts } from '@/channel/git/gitlab/hosts'
export { gitlabProvider } from '@/channel/git/gitlab/provider'
export { gitlabResource } from '@/channel/git/gitlab/resource'
export { FetchGitLabRunner, GITLAB_DEFAULT_SITE, GitLabError, gitlabSite } from '@/channel/git/gitlab/runner'
export type { GitLabCiRemote, GitLabMergeRequestRemote } from '@/channel/git/gitlab/types'
export {
  getGitProvider,
  hasGitCapability,
  isGitChannelId,
  listGitChannelIds,
  listGitProviders,
  registerGitProvider,
  resolveGitProviderForRemote,
  resolveGitProviderForResource,
  toChannelGitCapabilities,
  verificationRequest,
} from '@/channel/git/registry'
export type {
  ChannelGitCapabilities,
  GitAuthStartOptions,
  GitBindingPorts,
  GitCapability,
  GitChannelInstance,
  GitCredentialEnv,
  GitHttpMethod,
  GitMetadataResponse,
  GitPlatformId,
  GitProvider,
  GitRemotePort,
  GitRemoteTarget,
  GitRequest,
  GitResource,
  GitRunner,
  GitStreamOptions,
  GitVerificationRequest,
  GitVerifiedAccount,
} from '@/channel/git/types'
