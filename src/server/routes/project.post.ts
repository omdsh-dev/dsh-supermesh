import type { ProjectRow } from '@/service/repository.types'
import { defineHandler, HTTPError, readBody } from 'h3'
import { db } from '@/database'
import { project } from '@/service/project'

interface CreateProjectBody {
  name: string
  defaultMainAgentId?: string | null
  enabled?: boolean
  uiVideoDemo?: boolean | null
}

type ProjectResponse = Omit<ProjectRow, 'uiVideoDemo'> & { uiVideoDemo: boolean | null }

const ALLOWED_KEYS = new Set(['name', 'defaultMainAgentId', 'enabled', 'uiVideoDemo'])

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
    || (body.uiVideoDemo !== undefined && body.uiVideoDemo !== null && typeof body.uiVideoDemo !== 'boolean')
    || (body.defaultMainAgentId !== undefined && body.defaultMainAgentId !== null && typeof body.defaultMainAgentId !== 'string')
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_project_name' })
  }
  const targetMainAgentId = body.defaultMainAgentId?.trim() || null
  if (targetMainAgentId && !(await db.mainAgent.findById(targetMainAgentId)))
    throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
  try {
    const created = await project.create({
      name: body.name,
      enabled: body.enabled,
      uiVideoDemo: body.uiVideoDemo,
      defaultMainAgentId: targetMainAgentId,
    })
    return {
      ...created,
      uiVideoDemo: created.uiVideoDemo === null ? null : Boolean(created.uiVideoDemo),
    }
  }
  catch (error) {
    if (error instanceof Error && error.message === 'invalid_project_name')
      throw new HTTPError({ status: 400, message: 'invalid_project_name' })
    throw error
  }
})
