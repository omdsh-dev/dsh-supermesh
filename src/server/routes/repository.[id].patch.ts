import type { RepositoryRow, UpdateRepositoryInput } from '@/service/repository.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { repository } from '@/service/repository'

const ALLOWED_KEYS = new Set(['name', 'enabled', 'projectId', 'defaultBranch'])

export default defineHandler(async (event): Promise<RepositoryRow> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<UpdateRepositoryInput>(event)
  if (
    !id?.trim()
    || !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).length === 0
    || Object.keys(body).some(key => !ALLOWED_KEYS.has(key))
    || (body.name !== undefined && typeof body.name !== 'string')
    || (body.enabled !== undefined && typeof body.enabled !== 'boolean')
    || (body.projectId !== undefined && typeof body.projectId !== 'string')
    || (body.defaultBranch !== undefined && body.defaultBranch !== null && typeof body.defaultBranch !== 'string')
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_repository_patch' })
  }
  try {
    return await repository.update(id, body)
  }
  catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'repository_not_found' || reason === 'project_not_found')
      throw new HTTPError({ status: 404, message: reason })
    if (reason === 'invalid_repository_name')
      throw new HTTPError({ status: 400, message: reason })
    throw error
  }
})
