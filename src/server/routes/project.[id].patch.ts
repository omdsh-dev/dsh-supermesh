import type { ProjectRow } from '@/service/repository.types'
import type { ProjectWorktreeHooksOverride } from '@/types/worktree-hooks'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { project } from '@/service/project'
import { normalizeProjectWorktreeHooks, parseProjectWorktreeHooks } from '@/types/worktree-hooks'

interface ProjectPatch {
  name?: string
  enabled?: boolean
  monitorEnabled?: boolean
  monitorAccountId?: string | null
  worktreeHooks?: ProjectWorktreeHooksOverride | null
  defaultMainAgentId?: string | null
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
  'enabled',
  'monitorEnabled',
  'monitorAccountId',
  'worktreeHooks',
  'defaultMainAgentId',
  'uiVideoDemo',
  'visibleMainAgentIds',
])

export default defineHandler(async (event): Promise<ProjectResponse> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<ProjectPatch>(event)
  if (
    !id?.trim()
    || !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).length === 0
    || Object.keys(body).some(key => !ALLOWED_KEYS.has(key))
    || (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim()))
    || (body.enabled !== undefined && typeof body.enabled !== 'boolean')
    || (body.monitorEnabled !== undefined && typeof body.monitorEnabled !== 'boolean')
    || (body.monitorAccountId !== undefined && body.monitorAccountId !== null && typeof body.monitorAccountId !== 'string')
    || (body.uiVideoDemo !== undefined && body.uiVideoDemo !== null && typeof body.uiVideoDemo !== 'boolean')
    || (body.defaultMainAgentId !== undefined && body.defaultMainAgentId !== null && typeof body.defaultMainAgentId !== 'string')
    || (body.visibleMainAgentIds !== undefined && (!Array.isArray(body.visibleMainAgentIds) || !body.visibleMainAgentIds.every(item => typeof item === 'string')))
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_project_patch' })
  }
  const current = await db.project.findById(id)
  if (!current)
    throw new HTTPError({ status: 404, message: 'not_found' })
  let targetMainAgentId: string | null | undefined
  if (body.defaultMainAgentId !== undefined) {
    targetMainAgentId = body.defaultMainAgentId?.trim() || null
    if (targetMainAgentId && !(await db.mainAgent.findById(targetMainAgentId)))
      throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
  }
  let serializedHooks: string | null | undefined
  if (body.worktreeHooks !== undefined) {
    const normalized = normalizeProjectWorktreeHooks(body.worktreeHooks)
    serializedHooks = normalized ? JSON.stringify(normalized) : null
  }
  const updated = await project.update(id, {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
    ...(body.monitorEnabled !== undefined ? { monitorEnabled: body.monitorEnabled } : {}),
    ...(body.monitorAccountId !== undefined ? { monitorAccountId: body.monitorAccountId?.trim() || null } : {}),
    ...(serializedHooks !== undefined ? { worktreeHooks: serializedHooks } : {}),
    ...(body.uiVideoDemo !== undefined ? { uiVideoDemo: body.uiVideoDemo } : {}),
    ...(targetMainAgentId !== undefined ? { defaultMainAgentId: targetMainAgentId } : {}),
    ...(body.visibleMainAgentIds !== undefined ? { visibleMainAgentIds: body.visibleMainAgentIds } : {}),
  })
  return {
    ...updated,
    monitorEnabled: Boolean(updated.monitorEnabled),
    worktreeHooks: parseProjectWorktreeHooks(updated.worktreeHooks),
    uiVideoDemo: updated.uiVideoDemo === null ? null : Boolean(updated.uiVideoDemo),
  }
})
