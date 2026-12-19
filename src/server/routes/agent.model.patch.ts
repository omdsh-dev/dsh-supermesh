import type { AgentModelState, RoleModel, RoleModels, RoleName } from '@/service/role-model.types'
import { defineHandler, HTTPError, readBody } from 'h3'
import { roleModel } from '@/service/role-model'
import { setting } from '@/service/setting'

interface RoleModelPatch {
  role: RoleName | 'default'
  provider: string
  model: string
  reasoningEffort?: string
}

const roles: readonly (RoleName | 'default')[] = ['default', 'reception', 'orchestrator', 'manager', 'supervisor', 'worker', 'observer']

export default defineHandler(async (event): Promise<AgentModelState> => {
  const body = await readBody<RoleModelPatch>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => !['role', 'provider', 'model', 'reasoningEffort'].includes(key))
    || !roles.includes(body.role)
    || typeof body.provider !== 'string' || typeof body.model !== 'string'
    || (body.reasoningEffort !== undefined && typeof body.reasoningEffort !== 'string')) {
    throw new HTTPError({ status: 400, message: 'invalid_agent_model' })
  }
  const provider = body.provider.trim()
  const name = body.model.trim()
  const effort = body.reasoningEffort?.trim() ?? ''

  if (body.role === 'default') {
    if ((provider || name || effort) && !(provider && name))
      throw new HTTPError({ status: 400, message: 'invalid_agent_model' })
    const entry: RoleModel | null = provider && name ? { provider, model: name, ...(effort ? { reasoningEffort: effort } : {}) } : null
    if (entry) {
      try {
        await roleModel.resolve(entry)
      }
      catch (error) {
        throw new HTTPError({ status: 400, message: `unresolved_agent_model: ${error instanceof Error ? error.message : String(error)}` })
      }
    }
    await setting.save({ defaultModel: entry })
    await roleModel.applyDefault().catch(() => undefined)
    return roleModel.getState()
  }

  const hasProvider = provider.length > 0
  const hasModel = name.length > 0
  if (hasProvider !== hasModel)
    throw new HTTPError({ status: 400, message: 'invalid_agent_model' })

  const entry: RoleModel | null = hasProvider && hasModel
    ? { provider, model: name, ...(effort ? { reasoningEffort: effort } : {}) }
    : effort
      ? { provider: '', model: '', reasoningEffort: effort }
      : null

  if (entry && entry.provider && entry.model) {
    try {
      await roleModel.resolve(entry)
    }
    catch (error) {
      throw new HTTPError({ status: 400, message: `unresolved_agent_model: ${error instanceof Error ? error.message : String(error)}` })
    }
  }
  const current = (await setting.load()).models
  const models: RoleModels = { ...current, [body.role]: entry }
  await setting.save({ models })
  await roleModel.apply(body.role, entry).catch(() => undefined)
  return roleModel.getState()
})
