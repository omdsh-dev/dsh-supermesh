import type { Context } from '@deepseek-ai/cordis'
import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-workspace'
import type { ModelCatalog, ModelCatalogModel } from '@/service/model-catalog.types'
import type { AgentModelState, DefaultModelSource, RoleModel, RoleModels, RoleName } from '@/service/role-model.types'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { getServerContext } from 'dsh-h3/utils'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { server } from '@/server'
import { modelCatalog } from '@/service/model-catalog'
import { setting } from '@/service/setting'
import { storage } from '@/storage'
import { orchestratorId } from '@/storage/orchestrator'
import { defineService } from '@/utils/service'

const OFF_EFFORT_IDS = new Set(['off', 'none', 'disabled', 'minimal', '0'])
const ALL_ROLES: readonly RoleName[] = ['reception', 'orchestrator', 'manager', 'supervisor', 'worker', 'observer']

export function isEffortOnlyRoleModel(value: RoleModel | null | undefined): boolean {
  return Boolean(value && !value.provider.trim() && !value.model.trim() && value.reasoningEffort?.trim())
}

function findCatalogModel(catalog: ModelCatalog | null | undefined, provider: string, modelId: string): ModelCatalogModel | undefined {
  if (!catalog)
    return undefined
  return catalog.groups.find(group => group.id === provider)?.models.find(item => item.id === modelId)
}

export function resolveEffortForCatalogModel(
  modelInfo: ModelCatalogModel | undefined,
  desiredEffort: string | undefined,
): string | undefined {
  const effort = desiredEffort?.trim()
  if (!effort)
    return undefined
  const efforts = modelInfo?.reasoning?.efforts
  if (!efforts || efforts.length === 0)
    return modelInfo ? undefined : (OFF_EFFORT_IDS.has(effort.toLowerCase()) ? effort : effort)
  const lower = effort.toLowerCase()
  const exact = efforts.find(item => item.id.toLowerCase() === lower)
  if (exact)
    return exact.id
  if (OFF_EFFORT_IDS.has(lower)) {
    const offLike = efforts.find(item => OFF_EFFORT_IDS.has(item.id.toLowerCase()))
    return offLike?.id ?? efforts[0]?.id
  }
  if (lower === 'max')
    return efforts.at(-1)?.id
  return undefined
}

export function findAutoDeepseekFlash(catalog: ModelCatalog | null | undefined): RoleModel | null {
  if (!catalog?.groups?.length)
    return null
  const matches: { provider: string, model: ModelCatalogModel, score: number }[] = []
  for (const group of catalog.groups) {
    for (const model of group.models) {
      const idLower = model.id.toLowerCase()
      const nameLower = model.name.toLowerCase()
      const exactId = idLower === 'deepseek-flash' || idLower.endsWith('/deepseek-flash')
      const looseMatch = !exactId && (idLower.includes('deepseek-flash') || nameLower.includes('deepseek-flash'))
      if (!exactId && !looseMatch)
        continue
      const providerBonus = group.id.toLowerCase().includes('deepseek') ? 2 : 0
      const score = (exactId ? 10 : 5) + providerBonus
      matches.push({ provider: group.id, model, score })
    }
  }
  if (matches.length === 0)
    return null
  matches.sort((a, b) => b.score - a.score)
  const best = matches[0]!
  const effort = resolveEffortForCatalogModel(best.model, 'max')
  return {
    provider: best.provider,
    model: best.model.id,
    ...(effort ? { reasoningEffort: effort } : {}),
  }
}

export function resolveDefaultModel(
  configuredDefault: RoleModel | null,
  catalog: ModelCatalog | null | undefined,
): { model: RoleModel | null, source: DefaultModelSource } {
  if (configuredDefault?.provider && configuredDefault.model) {
    const info = findCatalogModel(catalog, configuredDefault.provider, configuredDefault.model)
    const effort = configuredDefault.reasoningEffort
      ? (info ? resolveEffortForCatalogModel(info, configuredDefault.reasoningEffort) : configuredDefault.reasoningEffort)
      : undefined
    return {
      model: {
        provider: configuredDefault.provider,
        model: configuredDefault.model,
        ...(effort ? { reasoningEffort: effort } : {}),
      },
      source: 'configured',
    }
  }
  const autoFlash = findAutoDeepseekFlash(catalog)
  if (autoFlash)
    return { model: autoFlash, source: 'auto_deepseek_flash' }
  const dshDefault = catalog?.default
  if (dshDefault?.provider && dshDefault.model) {
    return {
      model: {
        provider: dshDefault.provider,
        model: dshDefault.model,
        ...(dshDefault.reasoningEffort ? { reasoningEffort: dshDefault.reasoningEffort } : {}),
      },
      source: 'dsh_default',
    }
  }
  return { model: null, source: 'none' }
}

export function resolveEffectiveRoleModel(input: {
  role: RoleName
  configuredDefault: RoleModel | null
  roleEntry: RoleModel | null
  overrideEntry?: RoleModel | null
  catalog?: ModelCatalog | null
}): RoleModel | null {
  const { model: baseDefault } = resolveDefaultModel(input.configuredDefault, input.catalog)
  const applyEntry = (entry: RoleModel | null | undefined): RoleModel | null => {
    if (!entry)
      return baseDefault
    if (entry.provider && entry.model) {
      const info = findCatalogModel(input.catalog, entry.provider, entry.model)
      const effort = entry.reasoningEffort
        ? (info ? resolveEffortForCatalogModel(info, entry.reasoningEffort) : entry.reasoningEffort)
        : undefined
      return {
        provider: entry.provider,
        model: entry.model,
        ...(effort ? { reasoningEffort: effort } : {}),
      }
    }
    if (entry.reasoningEffort && baseDefault) {
      const info = findCatalogModel(input.catalog, baseDefault.provider, baseDefault.model)
      const effort = info
        ? resolveEffortForCatalogModel(info, entry.reasoningEffort)
        : entry.reasoningEffort
      return {
        provider: baseDefault.provider,
        model: baseDefault.model,
        ...(effort ? { reasoningEffort: effort } : {}),
      }
    }
    return baseDefault
  }
  if (input.overrideEntry !== undefined && input.overrideEntry !== null)
    return applyEntry(input.overrideEntry)
  return applyEntry(input.roleEntry)
}

export const roleModel = defineService({
  async getState(catalogOverride?: ModelCatalog | null): Promise<AgentModelState> {
    const current = await setting.load()
    const catalog = catalogOverride !== undefined
      ? catalogOverride
      : await modelCatalog.list().catch(() => null)
    const { model: resolvedDefault, source: defaultSource } = resolveDefaultModel(current.defaultModel, catalog)
    const effectiveModels = Object.fromEntries(ALL_ROLES.map(role => [
      role,
      resolveEffectiveRoleModel({
        role,
        configuredDefault: current.defaultModel,
        roleEntry: current.models[role],
        catalog,
      }),
    ])) as RoleModels
    return {
      defaultModel: current.defaultModel,
      resolvedDefault,
      defaultSource,
      models: current.models,
      effectiveModels,
    }
  },
  async resolveEffective(role: RoleName, options?: { mainAgentId?: string | null, catalog?: ModelCatalog | null }): Promise<RoleModel | null> {
    const current = await setting.load()
    const catalog = options?.catalog !== undefined
      ? options.catalog
      : await modelCatalog.list().catch(() => null)
    let overrideEntry: RoleModel | null | undefined
    if (role === 'reception' || role === 'orchestrator') {
      const targetId = (options?.mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
      const agentRow = await db.mainAgent.findById(targetId).catch(() => undefined)
      if (agentRow?.modelOverrides) {
        try {
          const parsed = JSON.parse(agentRow.modelOverrides) as Record<string, RoleModel | null | undefined>
          overrideEntry = role === 'orchestrator'
            ? (parsed.orchestrator !== undefined ? parsed.orchestrator : parsed.main)
            : parsed.reception
        }
        catch {}
      }
    }
    return resolveEffectiveRoleModel({
      role,
      configuredDefault: current.defaultModel,
      roleEntry: current.models[role],
      overrideEntry,
      catalog,
    })
  },
  async resolve(model: RoleModel): Promise<ModelSelection> {
    // 走 `ctx.get` 而不是 `ctx.llm`：后者要求把 llm 写进插件 inject，
    // 而缺这个服务的 profile 会因此整块停用。
    const llm = getServerContext<Context>(server).get('llm') as Context['llm'] | undefined
    if (!llm)
      throw new Error('llm_unavailable')
    const value = await llm.resolveCallConfig({
      provider: model.provider,
      model: model.model,
      ...(model.reasoningEffort ? { reasoningEffort: ReasoningEffortId(model.reasoningEffort) } : {}),
    })
    return { provider: value.provider, model: value.model, ...(value.reasoningEffort ? { reasoningEffort: value.reasoningEffort } : {}) }
  },
  async initialize(agent: Agent, model: RoleModel | null): Promise<void> {
    if (!model)
      return
    if (agent.session.requestHeader() || agent.session.snapshotEvents().some(event => event.type === 'model/selection'))
      return
    const ctx = getServerContext<Context>(server)
    const selected = await roleModel.resolve(model)
    agent.session.append('model/selection', selected)
    let initial = true
    let assembled: ModelSelection | undefined
    agent.ctx.effect(() => {
      const disposers = [
        agent.ctx.on('system-prompt/assemble', async (_assembly, _context, next) => {
          const selection = initial ? selected : undefined
          const result = await next()
          assembled = selection
          return selection ? { ...result, variables: { ...result.variables, provider: selection.provider, model: selection.model } } : result
        }, { prepend: true }),
        agent.ctx.on('agent/request', async (_payload, next) => {
          const result = await next()
          if (!assembled)
            return result
          const { reasoningEffort: _inherited, ...rest } = result
          return { ...rest, ...assembled }
        }, { prepend: true }),
        ctx.on('session/event', (session, event) => {
          if (session === agent.session && (event.type === 'request/header' || event.type === 'model/selection'))
            initial = false
        }),
      ]
      return () => disposers.forEach(dispose => dispose())
    })
    await getServerContext<Context>(server).get('sessionPersistence')?.flush()
  },
  async apply(role: RoleName, model: RoleModel | null): Promise<void> {
    const effective = model && model.provider && model.model
      ? model
      : await roleModel.resolveEffective(role)
    if (!effective)
      return
    const ctx = getServerContext<Context>(server)
    const selected = await roleModel.resolve(effective)
    let changed = false
    for (const id of await roleSessionIds(role)) {
      const sessionId = SessionId(id)
      if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId))
        continue
      try {
        let agent = ctx.agents.get(sessionId)
        if (!agent) {
          const resolved = await ctx.sessionController.resolveAgent(sessionId)
          if ('error' in resolved)
            continue
          agent = resolved.agent
        }
        const current = agent.model.current()
        if (current && current.provider === selected.provider && current.model === selected.model && current.reasoningEffort === selected.reasoningEffort)
          continue
        agent.model.select(selected)
        changed = true
      }
      catch (error) {
        ctx.logger.warn('supermesh: role model apply skipped for %s: %s', id, error instanceof Error ? error.message : String(error))
      }
    }
    if (changed)
      await ctx.get('sessionPersistence')?.flush()
  },
  async applyDefault(): Promise<void> {
    const current = await setting.load()
    for (const role of ALL_ROLES) {
      if (role === 'observer')
        continue
      const entry = current.models[role]
      if (!entry || isEffortOnlyRoleModel(entry))
        await roleModel.apply(role, null).catch(() => undefined)
    }
  },
})

async function roleSessionIds(role: RoleName): Promise<string[]> {
  if (role === 'observer')
    return []
  if (role === 'reception') {
    const agents = await db.mainAgent.listAll()
    const ids: string[] = []
    for (const item of agents) {
      if (!item.receptionSessionId)
        continue
      const overrides = item.modelOverrides ? JSON.parse(item.modelOverrides) as Record<string, unknown> : undefined
      if (overrides?.reception)
        continue
      ids.push(item.receptionSessionId)
    }
    return ids
  }
  if (role === 'orchestrator') {
    const agents = await db.mainAgent.listAll()
    const ids = new Set<string>()
    for (const item of agents) {
      if (!item.orchestratorSessionId)
        continue
      const overrides = item.modelOverrides ? JSON.parse(item.modelOverrides) as Record<string, unknown> : undefined
      if (overrides?.orchestrator || overrides?.main)
        continue
      ids.add(item.orchestratorSessionId)
    }
    const legacy = await orchestratorId(() => storage.getItem<string>('orchestrator.id'))
    if (legacy)
      ids.add(legacy)
    return [...ids]
  }
  if (role === 'manager')
    return (await db.project.listAll()).flatMap(project => project.orchestratorSessionId ? [project.orchestratorSessionId] : [])
  if (role === 'supervisor')
    return (await db.supervisor.listActive()).flatMap(supervisor => supervisor.sessionId ? [supervisor.sessionId] : [])
  return db.worker.listCurrentSessionIds()
}
