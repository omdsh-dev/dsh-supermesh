import type { ProjectRow } from '@/service/repository.types'
import type { ProjectWorktreeHooksOverride } from '@/types/worktree-hooks'
import { defineHandler, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { project } from '@/service/project'
import { normalizeProjectWorktreeHooks } from '@/types/worktree-hooks'

interface CreateProjectBody {
  name: string
  defaultMainAgentId?: string | null
  enabled?: boolean
  monitorEnabled?: boolean
  monitorAccountId?: string | null
  worktreeHooks?: ProjectWorktreeHooksOverride | null
  uiVideoDemo?: boolean | null
  visibleMainAgentIds?: string[]
}

type ProjectResponse = Omit<ProjectRow, 'uiVideoDemo' | 'monitorEnabled' | 'worktreeHooks'> & {
  uiVideoDemo: boolean | null
  monitorEnabled: boolean
  worktreeHooks: ProjectWorktreeHooksOverride | null
}

const ALLOWED_KEYS = new Set([
  'name',
  'defaultMainAgentId',
  'enabled',
  'monitorEnabled',
  'monitorAccountId',
  'worktreeHooks',
  'uiVideoDemo',
  'visibleMainAgentIds',
])

export default defineHandler(async (event): Promise<ProjectResponse> => {
  const body = await readBody<CreateProjectBody>(event)
  if (
    !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).some(key => !ALLOWED_KEYS.has(key))
    || typeof body.name !== 'string'
    || !body.name.trim()
    || (body.enabled !== undefined && typeof body.enabled !== 'boolean')
    || (body.monitorEnabled !== undefined && typeof body.monitorEnabled !== 'boolean')
    || (body.monitorAccountId !== undefined && body.monitorAccountId !== null && typeof body.monitorAccountId !== 'string')
    || (body.uiVideoDemo !== undefined && body.uiVideoDemo !== null && typeof body.uiVideoDemo !== 'boolean')
    || (body.defaultMainAgentId !== undefined && body.defaultMainAgentId !== null && typeof body.defaultMainAgentId !== 'string')
    || (body.visibleMainAgentIds !== undefined && (!Array.isArray(body.visibleMainAgentIds) || !body.visibleMainAgentIds.every(item => typeof item === 'string')))
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_project_name' })
  }
  const targetMainAgentId = body.defaultMainAgentId?.trim() || null
  if (targetMainAgentId && !(await db.mainAgent.findById(targetMainAgentId)))
    throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
  const normalizedHooks = body.worktreeHooks !== undefined ? normalizeProjectWorktreeHooks(body.worktreeHooks) : null
  try {
    const created = await project.create({
      name: body.name,
      enabled: body.enabled,
      monitorEnabled: body.monitorEnabled,
      monitorAccountId: body.monitorAccountId?.trim() || null,
      worktreeHooks: normalizedHooks ? JSON.stringify(normalizedHooks) : null,
      uiVideoDemo: body.uiVideoDemo,
      defaultMainAgentId: targetMainAgentId,
      visibleMainAgentIds: body.visibleMainAgentIds,
    })
    return {
      ...created,
      monitorEnabled: Boolean(created.monitorEnabled),
      worktreeHooks: normalizedHooks,
      uiVideoDemo: created.uiVideoDemo === null ? null : Boolean(created.uiVideoDemo),
    }
  }
  catch (error) {
    if (error instanceof Error && error.message === 'invalid_project_name')
      throw new HTTPError({ status: 400, message: 'invalid_project_name' })
    throw error
  }
})
