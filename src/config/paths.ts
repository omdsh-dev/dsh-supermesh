import { homedir } from 'node:os'
import { isAbsolute, join, parse, resolve, sep } from 'node:path'
import process from 'node:process'

export const DSH_HOME = process.env.DSH_HOME ?? join(homedir(), '.dsh')

export const DSH_PLUGIN_HOME = process.env.SUPERMESH_HOME?.trim()
  ? resolve(process.env.SUPERMESH_HOME.trim())
  : `${DSH_HOME}/.supermesh`

export const DSH_WORKSPACE_HOME = join(DSH_PLUGIN_HOME, 'workspace')

export const DSH_TICKET_WORKSPACES_HOME = join(DSH_PLUGIN_HOME, 'workspaces')

export const DSH_MANAGED_REPOS_HOME = process.env.SUPERMESH_REPOS_HOME?.trim()
  ? resolve(process.env.SUPERMESH_REPOS_HOME.trim())
  : join(DSH_PLUGIN_HOME, 'repos')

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

export function managedRepoDir(projectId: string, repoSlug: string, customBaseDir?: string | null): string {
  const baseDir = customBaseDir?.trim() ? resolve(customBaseDir.trim()) : DSH_MANAGED_REPOS_HOME
  return join(
    baseDir,
    assertSafePathSegment(projectId, 'project_id'),
    assertSafePathSegment(repoSlug, 'repo_slug'),
  )
}

function comparePath(candidate: string): string {
  const resolved = resolve(candidate)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

export function isForbiddenReposBaseDir(candidatePath: string): boolean {
  const trimmed = candidatePath.trim()
  if (!trimmed || !isAbsolute(trimmed))
    return true
  const resolved = comparePath(trimmed)
  const root = comparePath(parse(resolve(trimmed)).root)
  if (resolved === root)
    return true
  const home = comparePath(homedir())
  const dshHome = comparePath(DSH_HOME)
  const pluginHome = comparePath(DSH_PLUGIN_HOME)
  const workspaceHome = comparePath(DSH_WORKSPACE_HOME)
  const ticketWorkspacesHome = comparePath(DSH_TICKET_WORKSPACES_HOME)
  const managedReposHome = comparePath(DSH_MANAGED_REPOS_HOME)
  const legacyReposHome = comparePath(DSH_LEGACY_REPOS_HOME)
  const artifactsHome = comparePath(DSH_ARTIFACTS_HOME)
  const forbiddenExact = new Set([home, dshHome, pluginHome, workspaceHome, ticketWorkspacesHome, artifactsHome])
  if (forbiddenExact.has(resolved))
    return true
  const insideDshHome = resolved.startsWith(`${dshHome}${sep}`)
  const insidePluginHome = resolved.startsWith(`${pluginHome}${sep}`)
  const allowedInternal = resolved === managedReposHome
    || resolved.startsWith(`${managedReposHome}${sep}`)
    || resolved === legacyReposHome
    || resolved.startsWith(`${legacyReposHome}${sep}`)
  if ((insideDshHome || insidePluginHome) && !allowedInternal)
    return true
  return false
}

export function isForbiddenRepoPath(candidatePath: string, customReposBaseDir?: string | null): boolean {
  const trimmed = candidatePath.trim()
  if (!trimmed)
    return true
  const resolved = comparePath(trimmed)
  const root = comparePath(parse(resolve(trimmed)).root)
  if (resolved === root)
    return true
  const home = comparePath(homedir())
  const dshHome = comparePath(DSH_HOME)
  const pluginHome = comparePath(DSH_PLUGIN_HOME)
  const workspaceHome = comparePath(DSH_WORKSPACE_HOME)
  const ticketWorkspacesHome = comparePath(DSH_TICKET_WORKSPACES_HOME)
  const managedReposHome = comparePath(DSH_MANAGED_REPOS_HOME)
  const legacyReposHome = comparePath(DSH_LEGACY_REPOS_HOME)
  const artifactsHome = comparePath(DSH_ARTIFACTS_HOME)
  const customBase = customReposBaseDir?.trim() ? comparePath(customReposBaseDir.trim()) : null
  const forbiddenExact = new Set([
    home,
    dshHome,
    pluginHome,
    workspaceHome,
    ticketWorkspacesHome,
    managedReposHome,
    legacyReposHome,
    artifactsHome,
    ...(customBase ? [customBase] : []),
  ])
  if (forbiddenExact.has(resolved))
    return true
  const insideDshHome = resolved.startsWith(`${dshHome}${sep}`)
  const insidePluginHome = resolved.startsWith(`${pluginHome}${sep}`)
  const insideManagedRepos = resolved.startsWith(`${managedReposHome}${sep}`)
  const insideLegacyRepos = resolved.startsWith(`${legacyReposHome}${sep}`)
  const insideCustomRepos = Boolean(customBase && resolved.startsWith(`${customBase}${sep}`))
  if ((insideDshHome || insidePluginHome) && !insideManagedRepos && !insideLegacyRepos && !insideCustomRepos)
    return true
  return false
}
