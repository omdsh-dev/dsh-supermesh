import type { CreateMainAgentInput, MainAgentView } from '@/service/main-agent.types'
import { defineHandler, HTTPError, readBody } from 'h3'
import { mainAgent } from '@/service/main-agent'

export default defineHandler(async (event): Promise<MainAgentView> => {
  const body = await readBody<CreateMainAgentInput>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.name !== 'string')
    throw new HTTPError({ status: 400, message: 'invalid_main_agent' })
  try {
    return await mainAgent.create(body)
  }
  catch (error) {
    const message = error instanceof Error ? error.message : 'main_agent_create_failed'
    throw new HTTPError({
      status: error instanceof TypeError ? 400 : message === 'main_agent_already_exists' ? 409 : 500,
      message,
    })
  }
})
