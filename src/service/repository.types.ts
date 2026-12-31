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
}

export interface CloneRemoteRepositoryInput {
  projectId?: string
  projectName?: string
  url: string
  name?: string
  slug?: string
  directory?: string
  defaultBranch?: string
}

export interface InitLocalRepositoryInput {
  projectId?: string
  projectName?: string
  name: string
  slug?: string
  directory?: string
  defaultBranch?: string
}

export interface UpdateRepositoryInput {
  name?: string
  enabled?: boolean
  projectId?: string | null
  addProjectId?: string
  removeProjectId?: string
  defaultBranch?: string | null
}

export interface RepositoryMutationResult {
  project: ProjectRow
  repository: RepositoryRow
}

export interface RepoActionPayload {
  sourceKind: RepositorySourceKind
  reason?: string
  projectId?: string
  projectName?: string
  directory?: string
  url?: string
  name?: string
  slug?: string
  defaultBranch?: string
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
