import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { repository } from '@/service/repository'

export default defineHandler(async (event): Promise<{ ok: true, id: string }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_repository' })
  const existing = await repository.get(id)
  if (!existing)
    throw new HTTPError({ status: 404, message: 'not_found' })
  await repository.remove(id)
  return { ok: true, id }
})
