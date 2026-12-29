export type WorktreeHookPhase = 'start' | 'end'

export type WorktreeHookFailurePolicy = 'keep' | 'continue'

export type ProjectWorktreeHookMode = 'inherit' | 'override' | 'disabled'

export type WorktreeCloseReason
  = | 'merged'
    | 'pr_merged'
    | 'accepted'
    | 'dismissed'
    | 'closed'
    | 'cancelled'
    | 'gc'

export interface WorktreeHookRule {
  command: string
  timeoutSeconds: number
}

export interface WorktreeEndHookRule extends WorktreeHookRule {
  onlyWhenChanged: boolean
  onFailure: WorktreeHookFailurePolicy
}

export interface WorktreeHooksConfig {
  start: WorktreeHookRule | null
  end: WorktreeEndHookRule | null
}

export interface ProjectWorktreeHooksOverride {
  mode: ProjectWorktreeHookMode
  start?: WorktreeHookRule | null
  end?: WorktreeEndHookRule | null
}

export interface WorktreeHookPayload {
  phase: WorktreeHookPhase
  ticketId: string | null
  ticketTitle: string | null
  ticketStatus: string | null
  projectId: string | null
  projectName: string | null
  repositoryId: string | null
  repositoryName: string | null
  repositorySlug: string | null
  repoDir: string
  remoteUrl: string | null
  sourceKind: string | null
  worktreePath: string
  branch: string | null
  baseBranch: string | null
  headSha: string | null
  reused?: boolean
  hasChanges?: boolean
  changedFilesCount?: number
  commitCount?: number
  uncommittedChanges?: boolean
  closeReason?: WorktreeCloseReason | null
  mergeMethod?: string | null
  mergeCommit?: string | null
  prUrl?: string | null
  isMonorepo?: boolean
  monorepoTool?: string | null
  monorepoPackages?: string[]
}

export const DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS = 120
export const MIN_WORKTREE_HOOK_TIMEOUT_SECONDS = 5
export const MAX_WORKTREE_HOOK_TIMEOUT_SECONDS = 600
export const MAX_WORKTREE_HOOK_COMMAND_LENGTH = 2000

export const DEFAULT_WORKTREE_HOOKS: WorktreeHooksConfig = {
  start: null,
  end: null,
}

export function normalizeWorktreeHookRule(raw: unknown): WorktreeHookRule | null {
  if (raw === null || raw === undefined)
    return null
  if (typeof raw !== 'object' || Array.isArray(raw))
    return null
  const obj = raw as Record<string, unknown>
  const command = typeof obj.command === 'string' ? obj.command.trim() : ''
  if (!command)
    return null
  const rawTimeout = typeof obj.timeoutSeconds === 'number' && Number.isFinite(obj.timeoutSeconds)
    ? Math.trunc(obj.timeoutSeconds)
    : DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS
  const timeoutSeconds = Math.max(MIN_WORKTREE_HOOK_TIMEOUT_SECONDS, Math.min(MAX_WORKTREE_HOOK_TIMEOUT_SECONDS, rawTimeout))
  return {
    command: command.slice(0, MAX_WORKTREE_HOOK_COMMAND_LENGTH),
    timeoutSeconds,
  }
}

export function normalizeWorktreeEndHookRule(raw: unknown): WorktreeEndHookRule | null {
  const base = normalizeWorktreeHookRule(raw)
  if (!base)
    return null
  const obj = raw as Record<string, unknown>
  const onlyWhenChanged = typeof obj.onlyWhenChanged === 'boolean' ? obj.onlyWhenChanged : true
  const onFailure: WorktreeHookFailurePolicy = obj.onFailure === 'continue' ? 'continue' : 'keep'
  return {
    ...base,
    onlyWhenChanged,
    onFailure,
  }
}

export function normalizeWorktreeHooksConfig(raw: unknown): WorktreeHooksConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return { start: null, end: null }
  const obj = raw as Record<string, unknown>
  return {
    start: normalizeWorktreeHookRule(obj.start),
    end: normalizeWorktreeEndHookRule(obj.end),
  }
}

export function isValidWorktreeHooksPatch(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return false
  const obj = raw as Record<string, unknown>
  const keys = Object.keys(obj)
  if (!keys.every(key => key === 'start' || key === 'end'))
    return false
  const validRule = (entry: unknown, isEnd: boolean): boolean => {
    if (entry === null || entry === undefined)
      return true
    if (typeof entry !== 'object' || Array.isArray(entry))
      return false
    const record = entry as Record<string, unknown>
    if (typeof record.command !== 'string' || record.command.trim().length > MAX_WORKTREE_HOOK_COMMAND_LENGTH)
      return false
    if (record.timeoutSeconds !== undefined) {
      if (
        typeof record.timeoutSeconds !== 'number'
        || !Number.isInteger(record.timeoutSeconds)
        || record.timeoutSeconds < MIN_WORKTREE_HOOK_TIMEOUT_SECONDS
        || record.timeoutSeconds > MAX_WORKTREE_HOOK_TIMEOUT_SECONDS
      ) {
        return false
      }
    }
    if (isEnd) {
      if (record.onlyWhenChanged !== undefined && typeof record.onlyWhenChanged !== 'boolean')
        return false
      if (record.onFailure !== undefined && record.onFailure !== 'keep' && record.onFailure !== 'continue')
        return false
    }
    return true
  }
  return validRule(obj.start, false) && validRule(obj.end, true)
}

export function normalizeProjectWorktreeHooks(raw: unknown): ProjectWorktreeHooksOverride | null {
  if (raw === null || raw === undefined)
    return null
  if (typeof raw !== 'object' || Array.isArray(raw))
    return null
  const obj = raw as Record<string, unknown>
  const mode: ProjectWorktreeHookMode = obj.mode === 'override' || obj.mode === 'disabled' ? obj.mode : 'inherit'
  if (mode === 'inherit')
    return null
  if (mode === 'disabled')
    return { mode: 'disabled' }
  return {
    mode: 'override',
    start: normalizeWorktreeHookRule(obj.start),
    end: normalizeWorktreeEndHookRule(obj.end),
  }
}

export function parseProjectWorktreeHooks(raw: string | null | undefined): ProjectWorktreeHooksOverride | null {
  if (!raw?.trim())
    return null
  try {
    return normalizeProjectWorktreeHooks(JSON.parse(raw))
  }
  catch {
    return null
  }
}
