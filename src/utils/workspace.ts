import type { Context } from '@deepseek-ai/cordis'
import type { Workspace } from '@deepseek-ai/dsh-workspace'

export function workspaceDirectory(registry: Context['workspaceRegistry'], workspace: Workspace): string | undefined {
  if (!registry.environments.get(workspace.defaultEnvironmentId))
    return undefined
  return registry.environments.mainDirectory(workspace.defaultEnvironmentId)
}

export async function isWorkspaceAvailable(registry: Context['workspaceRegistry'], workspace: Workspace): Promise<boolean> {
  const env = registry.environments.get(workspace.defaultEnvironmentId)
  if (!env)
    return false
  return (await registry.environments.unavailable(env.resources)).length === 0
}
