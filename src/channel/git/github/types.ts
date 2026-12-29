import type { GitRemotePort } from '@/channel/git/types'

export interface GitHubCiSnapshot {
  state: 'pending' | 'running' | 'passing' | 'failing'
  checks: Record<string, unknown>[]
  statuses: Record<string, unknown>[]
  checkRunsEtag?: string | null
  statusEtag?: string | null
}

export interface GitHubPullFact {
  head: string
  base: string
  state: 'open' | 'closed' | 'merged'
  ciState: GitHubCiSnapshot['state']
  collectedAt: string
  updatedAt: string
  ciError?: string
  url: string
  etag?: string | null
}

export type GitHubCiRemote = Pick<GitRemotePort, 'request' | 'project' | 'probe'> & Partial<Pick<GitRemotePort, 'requestMetadata'>>

export type GitHubPullRemote = Pick<GitRemotePort, 'request' | 'project' | 'probe' | 'threadClosed'> & Partial<Pick<GitRemotePort, 'requestMetadata'>>
