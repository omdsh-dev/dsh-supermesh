import type { ProjectRow } from '@/service/repository.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { project } from '@/service/project'

interface ProjectPatch {
  name?: string
  enabled?: boolean
  defaultMainAgentId?: string | null
  uiVideoDemo?: boolean | null
}

type ProjectResponse = Omit<ProjectRow, 'uiVideoDemo'> & { uiVideoDemo: boolean | null }

const ALLOWED_KEYS = new Set(['name', 'enabled', 'defaultMainAgentId', 'uiVideoDemo'])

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
    || (body.uiVideoDemo !== undefined && body.uiVideoDemo !== null && typeof body.uiVideoDemo !== 'boolean')
    || (body.defaultMainAgentId !== undefined && body.defaultMainAgentId !== null && typeof body.defaultMainAgentId !== 'string')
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
  const updated = await project.update(id, {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
    ...(body.uiVideoDemo !== undefined ? { uiVideoDemo: body.uiVideoDemo } : {}),
    ...(targetMainAgentId !== undefined ? { defaultMainAgentId: targetMainAgentId } : {}),
  })
  return {
    ...updated,
    uiVideoDemo: updated.uiVideoDemo === null ? null : Boolean(updated.uiVideoDemo),
  }
})
