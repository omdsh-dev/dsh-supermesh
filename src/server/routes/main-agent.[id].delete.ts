import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { mainAgent } from '@/service/main-agent'

export default defineHandler(async (event): Promise<{ removed: boolean }> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_main_agent_id' })
  try {
    const removed = await mainAgent.remove(id)
    if (!removed)
      throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
    return { removed }
  }
  catch (error) {
    if (error instanceof HTTPError)
      throw error
    const message = error instanceof Error ? error.message : 'main_agent_delete_failed'
    throw new HTTPError({
      status: message === 'cannot_delete_default_main_agent' || message === 'main_agent_has_channels' ? 409 : 500,
      message,
    })
  }
})
