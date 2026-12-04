import type { Context } from '@deepseek-ai/cordis'
import { getServerContext } from 'dsh-h3/utils'
import { defineHandler, HTTPError, readBody } from 'h3'
import { server } from '@/server/index'
import { session } from '@/service/session'
import { setting } from '@/service/setting'

interface AgentPresetPatch {
  preset: string | null
}

export default defineHandler(async (event): Promise<{ selected: string | null }> => {
  const body = await readBody<AgentPresetPatch>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => key !== 'preset')
    || (body.preset !== null && typeof body.preset !== 'string')) {
    throw new HTTPError({ status: 400, message: 'invalid_agent_preset' })
  }
  const trimmed = typeof body.preset === 'string' ? body.preset.trim() : ''
  const next = trimmed.length > 0 ? trimmed : null
  if (next !== null) {
    if (!session.isWorkerPresetAllowed(next))
      throw new HTTPError({ status: 400, message: 'invalid_agent_preset' })
    const ctx = getServerContext<Context>(server)
    try {
      const resolved = await ctx.agentPresets.resolve(next)
      if (resolved.broken)
        throw new Error(resolved.broken)
    }
    catch (error) {
      throw new HTTPError({ status: 400, message: `unresolved_agent_preset: ${error instanceof Error ? error.message : String(error)}` })
    }
  }
  const saved = await setting.save({ workerPreset: next })
  return { selected: saved.workerPreset }
})
