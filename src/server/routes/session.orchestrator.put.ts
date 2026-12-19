import { defineHandler, HTTPError, readBody } from 'h3'
import { session } from '@/service/session'

interface OpenMainSessionBody {
  mainAgentId?: string
  role?: 'orchestrator' | 'reception'
}

export default defineHandler(async (event) => {
  const body = await readBody<OpenMainSessionBody | undefined>(event).catch(() => undefined)
  const role = body?.role === 'reception' ? 'reception' : 'orchestrator'
  const mainAgentId = typeof body?.mainAgentId === 'string' && body.mainAgentId.trim() ? body.mainAgentId.trim() : undefined
  try {
    return { sessionId: await session.create(role, { ...(mainAgentId ? { mainAgentId } : {}) }) }
  }
  catch (error) {
    const message = error instanceof Error ? error.message : 'session_open_failed'
    throw new HTTPError({ status: message === 'ambiguous_orchestrator_session' || message === 'ambiguous_reception_session' ? 409 : message === 'main_agent_not_found' ? 404 : message === 'runtime_stopping' ? 503 : 502, message })
  }
})
