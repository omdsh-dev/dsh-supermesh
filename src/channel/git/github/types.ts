import type { GitRemotePort } from '@/channel/git/types'

export interface GitHubCiSnapshot {
  state: 'pending' | 'running' | 'passing' | 'failing'
  checks: Record<string, unknown>[]
  statuses: Record<string, unknown>[]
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
}

export type GitHubCiRemote = Pick<GitRemotePort, 'request' | 'project' | 'probe'>

export type GitHubPullRemote = Pick<GitRemotePort, 'request' | 'project' | 'probe' | 'threadClosed'>
