import { homedir } from 'node:os'
import { join, parse, resolve, sep } from 'node:path'
import process from 'node:process'

export const DSH_HOME = process.env.DSH_HOME ?? join(homedir(), '.dsh')

export const DSH_PLUGIN_HOME = `${DSH_HOME}/.supermesh`

export const DSH_WORKSPACE_HOME = join(DSH_PLUGIN_HOME, 'workspace')

export const DSH_TICKET_WORKSPACES_HOME = join(DSH_PLUGIN_HOME, 'workspaces')

export const DSH_MANAGED_REPOS_HOME = join(DSH_PLUGIN_HOME, 'repos')

export const DSH_LEGACY_REPOS_HOME = join(DSH_PLUGIN_HOME, 'repositories')

export const DSH_ARTIFACTS_HOME = join(DSH_PLUGIN_HOME, 'artifacts')

function assertSafePathSegment(segment: string, label: string): string {
  const trimmed = segment.trim()
  if (!trimmed || trimmed === '.' || trimmed === '..' || /[/\\\0]/.test(trimmed))
    throw new Error(`invalid_${label}`)
  return trimmed
}

export function ticketWorkspaceDir(ticketId: string): string {
  return join(DSH_TICKET_WORKSPACES_HOME, assertSafePathSegment(ticketId, 'ticket_id'))
}

export function ticketRepoWorktreeDir(ticketId: string, repoSlug: string): string {
  return join(ticketWorkspaceDir(ticketId), assertSafePathSegment(repoSlug, 'repo_slug'))
}

export function ticketArtifactsDir(ticketId: string): string {
  return join(DSH_ARTIFACTS_HOME, assertSafePathSegment(ticketId, 'ticket_id'))
}

export function managedRepoDir(projectId: string, repoSlug: string): string {
  return join(
    DSH_MANAGED_REPOS_HOME,
    assertSafePathSegment(projectId, 'project_id'),
    assertSafePathSegment(repoSlug, 'repo_slug'),
  )
}

export function isForbiddenRepoPath(candidatePath: string): boolean {
  const trimmed = candidatePath.trim()
  if (!trimmed)
    return true
  const resolved = resolve(trimmed)
  const root = parse(resolved).root
  if (resolved === root)
    return true
  const home = resolve(homedir())
  const dshHome = resolve(DSH_HOME)
  const pluginHome = resolve(DSH_PLUGIN_HOME)
  const workspaceHome = resolve(DSH_WORKSPACE_HOME)
  const ticketWorkspacesHome = resolve(DSH_TICKET_WORKSPACES_HOME)
  const managedReposHome = resolve(DSH_MANAGED_REPOS_HOME)
  const legacyReposHome = resolve(DSH_LEGACY_REPOS_HOME)
  const artifactsHome = resolve(DSH_ARTIFACTS_HOME)
  const forbiddenExact = new Set([home, dshHome, pluginHome, workspaceHome, ticketWorkspacesHome, managedReposHome, legacyReposHome, artifactsHome])
  if (forbiddenExact.has(resolved))
    return true
  const insideDshHome = resolved.startsWith(`${dshHome}${sep}`)
  const insideManagedRepos = resolved.startsWith(`${managedReposHome}${sep}`)
  const insideLegacyRepos = resolved.startsWith(`${legacyReposHome}${sep}`)
  if (insideDshHome && !insideManagedRepos && !insideLegacyRepos)
    return true
  return false
}
