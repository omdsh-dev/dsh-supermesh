import type { GitAuthDiagnostics } from '@/types/git'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { channel } from '@/service/channel'

export default defineHandler(async (event): Promise<GitAuthDiagnostics> => {
  const id = getRouterParam(event, 'id')
  if (!id)
    throw new HTTPError({ status: 400, message: 'invalid_channel' })
  try {
    return await channel.diagnoseAuth(id)
  }
  catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'channel_unsupported')
      throw new HTTPError({ status: 400, message })
    throw new HTTPError({ status: 502, message: 'channel_diagnostics_failed' })
  }
})
