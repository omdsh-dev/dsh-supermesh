import type { Buffer } from 'node:buffer'
import type {
  WorktreeEndHookRule,
  WorktreeHookFailurePolicy,
  WorktreeHookPayload,
  WorktreeHookRule,
  WorktreeHooksConfig,
} from '@/types/worktree-hooks'
import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import process from 'node:process'
import { db } from '@/database'
import { setting } from '@/service/setting'
import { parseProjectWorktreeHooks } from '@/types/worktree-hooks'
import { defineService } from '@/utils/service'

export interface WorktreeHookRunResult {
  executed: boolean
  skipped?: boolean
  ok: boolean
  exitCode: number | null
  stdout: string
  stderr: string
  error?: string
  onFailure?: WorktreeHookFailurePolicy
  shouldKeepWorktree?: boolean
}

const MAX_OUTPUT_CHARS = 8_000

function buildHookEnvironment(payload: WorktreeHookPayload): NodeJS.ProcessEnv {
  return {
    ...process.env,
    SUPERMESH_HOOK_PHASE: payload.phase,
    SUPERMESH_HOOK_TICKET_ID: payload.ticketId ?? '',
    SUPERMESH_HOOK_TICKET_TITLE: payload.ticketTitle ?? '',
    SUPERMESH_HOOK_TICKET_STATUS: payload.ticketStatus ?? '',
    SUPERMESH_HOOK_PROJECT_ID: payload.projectId ?? '',
    SUPERMESH_HOOK_PROJECT_NAME: payload.projectName ?? '',
    SUPERMESH_HOOK_REPOSITORY_ID: payload.repositoryId ?? '',
    SUPERMESH_HOOK_REPOSITORY_NAME: payload.repositoryName ?? '',
    SUPERMESH_HOOK_REPOSITORY_SLUG: payload.repositorySlug ?? '',
    SUPERMESH_HOOK_REPO_DIR: payload.repoDir,
    SUPERMESH_HOOK_REMOTE_URL: payload.remoteUrl ?? '',
    SUPERMESH_HOOK_SOURCE_KIND: payload.sourceKind ?? '',
    SUPERMESH_HOOK_WORKTREE_PATH: payload.worktreePath,
    SUPERMESH_HOOK_BRANCH: payload.branch ?? '',
    SUPERMESH_HOOK_BASE_BRANCH: payload.baseBranch ?? '',
    SUPERMESH_HOOK_HEAD_SHA: payload.headSha ?? '',
    SUPERMESH_HOOK_REUSED: payload.reused ? '1' : '0',
    SUPERMESH_HOOK_HAS_CHANGES: payload.hasChanges ? '1' : '0',
    SUPERMESH_HOOK_CHANGED_FILES_COUNT: String(payload.changedFilesCount ?? 0),
    SUPERMESH_HOOK_COMMIT_COUNT: String(payload.commitCount ?? 0),
    SUPERMESH_HOOK_UNCOMMITTED_CHANGES: payload.uncommittedChanges ? '1' : '0',
    SUPERMESH_HOOK_CLOSE_REASON: payload.closeReason ?? '',
    SUPERMESH_HOOK_MERGE_METHOD: payload.mergeMethod ?? '',
    SUPERMESH_HOOK_MERGE_COMMIT: payload.mergeCommit ?? '',
    SUPERMESH_HOOK_PR_URL: payload.prUrl ?? '',
    SUPERMESH_HOOK_IS_MONOREPO: payload.isMonorepo ? '1' : '0',
    SUPERMESH_HOOK_MONOREPO_TOOL: payload.monorepoTool ?? '',
    SUPERMESH_HOOK_MONOREPO_PACKAGES: (payload.monorepoPackages ?? []).join(','),
  }
}

async function runShellCommand(rule: WorktreeHookRule, payload: WorktreeHookPayload): Promise<WorktreeHookRunResult> {
  const cwdExists = await access(payload.worktreePath).then(() => true, () => false)
  const cwd = cwdExists ? payload.worktreePath : payload.repoDir
  const env = buildHookEnvironment(payload)
  const stdinJson = `${JSON.stringify(payload)}\n`
  const timeoutMs = Math.max(5, rule.timeoutSeconds) * 1000

  return new Promise<WorktreeHookRunResult>((resolveResult) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const finish = (result: WorktreeHookRunResult) => {
      if (settled)
        return
      settled = true
      if (timer)
        clearTimeout(timer)
      resolveResult(result)
    }

    const child = spawn(rule.command, {
      cwd,
      env,
      shell: true,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    timer = setTimeout(() => {
      timedOut = true
      try {
        child.kill('SIGTERM')
      }
      catch {}
      setTimeout(() => {
        try {
          child.kill('SIGKILL')
        }
        catch {}
      }, 2000).unref()
    }, timeoutMs)
    timer.unref()

    child.stdout?.on('data', (chunk: Buffer | string) => {
      if (stdout.length < MAX_OUTPUT_CHARS)
        stdout += String(chunk).slice(0, MAX_OUTPUT_CHARS - stdout.length)
    })
    child.stderr?.on('data', (chunk: Buffer | string) => {
      if (stderr.length < MAX_OUTPUT_CHARS)
        stderr += String(chunk).slice(0, MAX_OUTPUT_CHARS - stderr.length)
    })

    child.on('error', (error) => {
      finish({
        executed: true,
        ok: false,
        exitCode: null,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        error: error.message,
      })
    })

    child.on('close', (code, signal) => {
      if (timedOut) {
        finish({
          executed: true,
          ok: false,
          exitCode: code,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          error: `hook_timeout (${rule.timeoutSeconds}s)`,
        })
        return
      }
      if (code === 0) {
        finish({
          executed: true,
          ok: true,
          exitCode: 0,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
        })
        return
      }
      const detail = stderr.trim() || stdout.trim() || (signal ? `signal ${signal}` : `exit ${code ?? 'unknown'}`)
      finish({
        executed: true,
        ok: false,
        exitCode: code,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        error: detail.slice(0, 500),
      })
    })

    try {
      child.stdin?.end(stdinJson)
    }
    catch {}
  })
}

async function resolveEffective(projectId?: string | null): Promise<WorktreeHooksConfig> {
  const settings = await setting.load()
  const globalHooks = settings.worktreeHooks
  if (!projectId?.trim())
    return globalHooks
  const project = await db.project.findById(projectId.trim()).catch(() => undefined)
  const override = parseProjectWorktreeHooks(project?.worktreeHooks)
  if (!override || override.mode === 'inherit')
    return globalHooks
  if (override.mode === 'disabled')
    return { start: null, end: null }
  return {
    start: override.start ?? null,
    end: override.end ?? null,
  }
}

export const worktreeHooks = defineService({
  resolveEffective,

  async runStart(payload: Omit<WorktreeHookPayload, 'phase'>): Promise<WorktreeHookRunResult> {
    const config = await resolveEffective(payload.projectId)
    const rule = config.start
    if (!rule?.command.trim())
      return { executed: false, skipped: true, ok: true, exitCode: 0, stdout: '', stderr: '' }
    const fullPayload: WorktreeHookPayload = { ...payload, phase: 'start' }
    const result = await runShellCommand(rule, fullPayload)
    if (!result.ok)
      console.warn(`[supermesh:worktree-hook:start] failed ticket=${payload.ticketId ?? '-'} repo=${payload.repositorySlug ?? payload.repoDir}: ${result.error ?? 'unknown_error'}`)
    return result
  },

  async runEnd(payload: Omit<WorktreeHookPayload, 'phase'>): Promise<WorktreeHookRunResult> {
    const config = await resolveEffective(payload.projectId)
    const rule: WorktreeEndHookRule | null = config.end
    if (!rule?.command.trim())
      return { executed: false, skipped: true, ok: true, exitCode: 0, stdout: '', stderr: '' }
    if (rule.onlyWhenChanged && !payload.hasChanges)
      return { executed: false, skipped: true, ok: true, exitCode: 0, stdout: '', stderr: '', onFailure: rule.onFailure }
    const fullPayload: WorktreeHookPayload = { ...payload, phase: 'end' }
    const result = await runShellCommand(rule, fullPayload)
    if (!result.ok) {
      const shouldKeepWorktree = rule.onFailure === 'keep'
      console.warn(
        `[supermesh:worktree-hook:end] failed ticket=${payload.ticketId ?? '-'} repo=${payload.repositorySlug ?? payload.repoDir} policy=${rule.onFailure}: ${result.error ?? 'unknown_error'}`,
      )
      return { ...result, onFailure: rule.onFailure, shouldKeepWorktree }
    }
    return { ...result, onFailure: rule.onFailure, shouldKeepWorktree: false }
  },
})
