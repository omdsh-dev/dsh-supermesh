import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { MessageSource } from '@deepseek-ai/dsh-llm'
import type { AgentPreset } from '@/ai/preset'
import { agents } from '@/ai'
import { worker } from '@/ai/worker'
import { chatEnvironment } from '@/service/chat-environment'
import { inbox } from '@/service/inbox'
import { roleModel } from '@/service/role-model'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { skill } from '@/service/skill'
import { worker as workerService } from '@/service/worker'

function isOwnerPrompt(source: MessageSource): boolean {
  if (source.kind !== 'user' || !('rpcId' in source) || typeof source.rpcId !== 'string')
    return false
  const id = source.rpcId.trim()
  return !!id && !/^(?:supermesh|im|api):/.test(id) && !('principal' in source && source.principal !== undefined)
    && !('via' in source) && !('imOrigin' in source) && !('senderSessionId' in source)
}

export async function attachAgentSkills(ctx: Context, agent: Agent, role: NonNullable<Awaited<ReturnType<typeof session.attach>>>): Promise<void> {
  await ctx.effect(async function* () {
    // 新建项目编排和协调者时，宿主先创建 Agent，再由 session.create 写入归属。
    yield await agent.ctx.effect(() => skill.installChannels(agent.ctx, async () => {
      const identity = await session.resolve(agent.id)
      return identity?.role === role && ctx.agents.get(agent.id) === agent
    }), 'supermesh:channel-skills')
    if (role === 'worker')
      yield await agent.ctx.effect(() => skill.installRole(agent.ctx, 'worker'), 'supermesh:worker-skills')
  }, 'supermesh:agent-skills')
}

export async function handleAgentCreated(ctx: Context, agent: Agent): Promise<undefined> {
  const role = await session.attach(agent)
  if (role === 'worker') {
    ctx.effect(() => agent.ctx.effect(() => {
      const disposers = [
        agent.ctx.on('agent/pre-step', async ({ messages, signal }, next) => {
          const step = await next()
          if (step.kind === 'enter' && !signal.aborted && messages.some(({ id, source }) =>
            isOwnerPrompt(source) && step.messages.some(message => message.id === id))) {
            await workerService.resumeOnInput(agent, signal)
          }
          return step
        }),
        ...worker.tools.map(tool => agent.ctx.tools.register(tool)),
        agent.ctx.systemPrompt.section({
          name: 'supermesh:worker',
          order: agent.ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 10,
          text: worker.instruction,
          interpolate: false,
        }),
      ]
      return () => disposers.forEach(dispose => dispose())
    }, 'supermesh:worker-runtime'), 'supermesh:agent-worker')
  }
  else {
    const id = ctx.agentPresets.composedPreset(agent.ctx)
    const definition = agents[id as keyof typeof agents] as AgentPreset | undefined
    if (definition?.tools.length) {
      ctx.effect(() => agent.ctx.effect(() => {
        const disposers = definition.tools.map(tool => agent.ctx.tools.register(tool))
        return () => disposers.forEach(dispose => dispose())
      }, 'supermesh:tools'), 'supermesh:agent-tools')
    }
  }
  if (!role)
    return
  await attachAgentSkills(ctx, agent, role)
  const identity = await session.resolve(agent.id)
  if (identity)
    await chatEnvironment.attach(agent, identity)
  const configured = (await setting.load()).models[role]
  if (configured) {
    await roleModel.initialize(agent, configured).catch((error: unknown) => {
      ctx.logger.warn('supermesh: role model init failed for %s: %s', role, error instanceof Error ? error.message : String(error))
    })
  }
  if (role === 'worker')
    return
  ctx.effect(() => agent.ctx.on('agent/status', ({ status }) => {
    if (status === 'idle')
      void inbox.notify(agent).catch(error => ctx.logger.error(error))
  }), 'supermesh:mailbox-notice')
  await inbox.notify(agent)
}
