import type { CiState, PullRequestState, RepositorySourceKind, TicketDeliveryMode, TicketMediaKind, TicketMediaRole, TicketRepositoryStatus, TicketStatus } from '@/database/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import type { TimelineSnapshot } from '@/service/timeline.types'

export interface TicketMediaView {
  id: string
  role: TicketMediaRole
  kind: TicketMediaKind
  name: string
  mimeType: string | null
  caption: string | null
  url: string
  createdAt: string
}

export type MergeMethod = 'merge' | 'squash' | 'pr'

export interface FileDiffEntry {
  path: string
  previousPath?: string | null
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied' | 'untracked'
  additions: number
  deletions: number
  binary: boolean
  truncated: boolean
  patch: string
}

export interface RepositoryDiffSummary {
  baseBranch: string | null
  headBranch: string | null
  aheadCommits: number
  filesChanged: number
  additions: number
  deletions: number
  truncated: boolean
  uncommittedChanges: boolean
  files: FileDiffEntry[]
  error: string | null
}

export interface TicketRepositoryResultView {
  repositoryId: string
  repositoryName: string
  repositorySlug: string
  directory: string
  remoteUrl: string | null
  sourceKind: RepositorySourceKind
  gitAvailable: boolean
  worktreePath: string | null
  branch: string | null
  baseBranch: string | null
  status: TicketRepositoryStatus
  prUrl: string | null
  prState: PullRequestState | null
  ciState: CiState | null
  mergeMethod: string | null
  mergedAt: string | null
  mergeError: string | null
  availableMergeMethods: MergeMethod[]
  diff: RepositoryDiffSummary
}

export interface TicketResultView {
  ticketId: string
  projectId: string
  projectName: string
  channelId: string
  title: string
  description: string | null
  status: TicketStatus
  deliveryMode: TicketDeliveryMode
  resultSummary: string | null
  workspaceDir: string | null
  prUrl: string | null
  prState: PullRequestState | null
  ciState: CiState | null
  createdAt: string
  updatedAt: string
  startedAt: string | null
  endedAt: string | null
  resultUrl: string
  latestWorkerId: string | null
  latestWorkerReport: string | null
  repositories: TicketRepositoryResultView[]
  totals: {
    filesChanged: number
    additions: number
    deletions: number
  }
  timeline: TimelineSnapshot | null
  deliverables: DeliveryPackage | null
  media: TicketMediaView[]
}

export interface MergeOptions {
  method?: MergeMethod
}

export interface MergeResult {
  ok: boolean
  repositoryId: string
  repositoryName: string
  method: MergeMethod
  conflict: boolean
  conflictFiles: string[]
  error: string | null
  mergedAt: string | null
  ticketDone: boolean
}

export interface MergeAllResult {
  ok: boolean
  results: MergeResult[]
  ticketDone: boolean
}

export interface RejectTicketInput {
  feedback: string
  repositoryIds?: string[]
  resolveConflict?: boolean
}
