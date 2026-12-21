import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { db } from '@/database'
import { project } from '@/service/project'

export default defineHandler(async (event): Promise<{ ok: true, id: string }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_project' })
  const current = await db.project.findById(id)
  if (!current)
    throw new HTTPError({ status: 404, message: 'not_found' })
  if (current.isDefault)
    throw new HTTPError({ status: 400, message: 'cannot_delete_default_project' })
  await project.remove(id)
  return { ok: true, id }
})
