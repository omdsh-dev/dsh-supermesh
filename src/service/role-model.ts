import type { Context } from '@deepseek-ai/cordis'
import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-workspace'
import type { RoleModel, RoleName } from '@/service/role-model.types'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { getServerContext } from 'dsh-h3/utils'
import { db } from '@/database'
import { server } from '@/server'
import { storage } from '@/storage'
import { orchestratorId } from '@/storage/orchestrator'
import { defineService } from '@/utils/service'

export const roleModel = defineService({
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
    if (!model)
      return
    const ctx = getServerContext<Context>(server)
    const selected = await roleModel.resolve(model)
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
})

async function roleSessionIds(role: RoleName): Promise<string[]> {
  if (role === 'observer')
    return []
  if (role === 'orchestrator') {
    const id = await orchestratorId(() => storage.getItem<string>('orchestrator.id'))
    return id ? [id] : []
  }
  if (role === 'manager')
    return (await db.project.listAll()).flatMap(project => project.orchestratorSessionId ? [project.orchestratorSessionId] : [])
  if (role === 'supervisor')
    return (await db.supervisor.listActive()).flatMap(supervisor => supervisor.sessionId ? [supervisor.sessionId] : [])
  return db.worker.listCurrentSessionIds()
}
