import { defineHandler, HTTPError, readBody } from 'h3'
import { administrator } from '@/service/administrator'

interface MigrateBody {
  channelId?: string
  confirm?: boolean
}

export default defineHandler(async (event) => {
  const body = await readBody<MigrateBody>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.channelId !== 'string' || body.confirm !== true || Object.keys(body).some(key => key !== 'channelId' && key !== 'confirm'))
    throw new HTTPError({ status: 400, message: 'confirmation_required' })
  try {
    return await administrator.migrateLegacy(body.channelId, body.confirm)
  }
  catch (error) {
    if (error instanceof TypeError)
      throw new HTTPError({ status: 400, message: error.message })
    if (error instanceof Error && error.message === 'confirmation_required')
      throw new HTTPError({ status: 400, message: 'confirmation_required' })
    throw error
  }
})
