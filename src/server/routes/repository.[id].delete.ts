import { defineHandler, getQuery, getRouterParam, HTTPError } from 'h3'
import { repository } from '@/service/repository'

export default defineHandler(async (event): Promise<{ ok: true, id: string, deletedProjectId: string | null, directoryDeleted: boolean }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_repository' })
  const existing = await repository.get(id)
  if (!existing)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const query = getQuery<{ deleteDirectory?: string }>(event)
  const deleteDirectory = query.deleteDirectory === 'true' || query.deleteDirectory === '1'
  try {
    const result = await repository.remove(id, { deleteDirectory })
    if (!result.deleted)
      throw new HTTPError({ status: 404, message: 'not_found' })
    return {
      ok: true,
      id,
      deletedProjectId: result.deletedProjectId,
      directoryDeleted: result.directoryDeleted,
    }
  }
  catch (error) {
    if (error instanceof HTTPError)
      throw error
    if (error instanceof Error && error.message === 'repository_in_use')
      throw new HTTPError({ status: 409, message: 'repository_in_use' })
    throw error
  }
})
