import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { administrator } from '@/service/administrator'

interface AdministratorsBody {
  administrators?: string[]
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<AdministratorsBody>(event)
  if (!id?.trim() || !body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.administrators) || Object.keys(body).some(key => key !== 'administrators'))
    throw new HTTPError({ status: 400, message: 'invalid_administrators' })
  try {
    const rows = await administrator.setForChannel(id, body.administrators)
    return { channelId: id, administrators: rows }
  }
  catch (error) {
    if (error instanceof TypeError)
      throw new HTTPError({ status: 400, message: error.message })
    throw error
  }
})
