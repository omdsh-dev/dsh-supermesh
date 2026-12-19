import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { db } from '@/database'

interface ProjectPatch {
  enabled?: boolean
  defaultMainAgentId?: string | null
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<ProjectPatch>(event)
  if (
    !id?.trim()
    || !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).length === 0
    || Object.keys(body).some(key => key !== 'enabled' && key !== 'defaultMainAgentId')
    || (body.enabled !== undefined && typeof body.enabled !== 'boolean')
    || (body.defaultMainAgentId !== undefined && body.defaultMainAgentId !== null && typeof body.defaultMainAgentId !== 'string')
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_enabled' })
  }
  const current = await db.project.findById(id)
  if (!current)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const now = new Date().toISOString()
  let project = current
  if (body.enabled !== undefined) {
    if (body.enabled && !current.remoteUrl?.trim())
      throw new HTTPError({ status: 409, message: 'repository_identity_unverified' })
    const updated = await db.project.setEnabled(id, body.enabled, now)
    if (!updated)
      throw new HTTPError({ status: 409, message: 'project_unavailable' })
    project = updated
  }
  if (body.defaultMainAgentId !== undefined) {
    const targetId = body.defaultMainAgentId?.trim() || null
    if (targetId && !(await db.mainAgent.findById(targetId)))
      throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
    const updated = await db.project.setDefaultMainAgent(id, targetId, now)
    if (updated)
      project = updated
  }
  return project
})
