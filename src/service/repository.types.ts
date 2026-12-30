import type { Selectable } from 'kysely'
import type { DB, RepositorySourceKind } from '@/database/types'

export type ProjectRow = Selectable<DB['project']>
export type RepositoryRow = Selectable<DB['repository']>

export interface AddLocalRepositoryInput {
  projectId?: string
  projectName?: string
  directory: string
  name?: string
  slug?: string
  defaultBranch?: string
  mainAgentId?: string | null
  reuseExisting?: boolean
}

export interface CloneRemoteRepositoryInput {
  projectId?: string
  projectName?: string
  url: string
  name?: string
  slug?: string
  directory?: string
  defaultBranch?: string
  mainAgentId?: string | null
  reuseExisting?: boolean
}

export interface InitLocalRepositoryInput {
  projectId?: string
  projectName?: string
  name: string
  slug?: string
  directory?: string
  defaultBranch?: string
  mainAgentId?: string | null
}

export interface UpdateRepositoryInput {
  name?: string
  enabled?: boolean
  monitorEnabled?: boolean
  projectId?: string | null
  addProjectId?: string
  removeProjectId?: string
  defaultBranch?: string | null
}

export interface RemoveRepositoryOptions {
  deleteDirectory?: boolean
}

export interface RemoveRepositoryResult {
  deleted: boolean
  deletedProjectId: string | null
  directoryDeleted: boolean
}

export interface RepositoryMutationResult {
  project: ProjectRow
  repository: RepositoryRow
  reused?: boolean
}

export interface RepoActionPayload {
  sourceKind: RepositorySourceKind
  projectId?: string
  projectName?: string
  directory?: string
  url?: string
  name?: string
  slug?: string
  defaultBranch?: string
  mainAgentId?: string | null
}

export interface RepoActionOutcome {
  ok: boolean
  projectId?: string
  projectName?: string
  repositoryId?: string
  repositoryName?: string
  directory?: string
  error?: string
}
