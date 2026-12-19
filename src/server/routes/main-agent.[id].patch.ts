import type { MainAgentView, UpdateMainAgentInput } from '@/service/main-agent.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { mainAgent } from '@/service/main-agent'

export default defineHandler(async (event): Promise<MainAgentView> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<UpdateMainAgentInput>(event)
  if (!id?.trim() || !body || typeof body !== 'object' || Array.isArray(body))
    throw new HTTPError({ status: 400, message: 'invalid_main_agent' })
  try {
    return await mainAgent.update(id, body)
  }
  catch (error) {
    const message = error instanceof Error ? error.message : 'main_agent_update_failed'
    throw new HTTPError({
      status: error instanceof TypeError ? 400 : message === 'main_agent_not_found' ? 404 : message === 'cannot_disable_default_main_agent' ? 409 : 500,
      message,
    })
  }
})
