import type { Context } from '@deepseek-ai/cordis'
import type { Agent, SessionStartSource } from '@deepseek-ai/dsh-agent'
import type { MessageSource } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'
import type { AgentPreset } from '@/ai/preset'
import { boundContextSummary, createUserMessage } from '@deepseek-ai/dsh-llm'
import { agents } from '@/ai'
import { worker } from '@/ai/worker'
import { db } from '@/database'
import { chatEnvironment } from '@/service/chat-environment'
import { inbox } from '@/service/inbox'
import { memory } from '@/service/memory'
import { roleModel } from '@/service/role-model'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { skill } from '@/service/skill'
import { worker as workerService } from '@/service/worker'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'supermesh-worker': { kind: 'supermesh-worker', form: 'notice', summary: string }
  }
}

function isOwnerPrompt(source: MessageSource): boolean {
  if (source.kind !== 'user' || !('rpcId' in source) || typeof source.rpcId !== 'string')
    return false
  const id = source.rpcId.trim()
  return !!id && !/^(?:supermesh|im|api):/.test(id) && !('principal' in source && source.principal !== undefined)
    && !('via' in source) && !('imOrigin' in source) && !('senderSessionId' in source)
}

function appendWorkerNotice(agent: Agent, text: string): void {
  const message = createUserMessage({
    content: [{ type: 'text', text }],
    source: { kind: 'supermesh-worker', form: 'notice', summary: boundContextSummary(text) },
  })
  agent.session.append('user/message', message, { surfaceOp: 'append' })
}

export async function attachAgentSkills(ctx: Context, agent: Agent, role: NonNullable<Awaited<ReturnType<typeof session.attach>>>): Promise<void> {
  await ctx.effect(async function* () {
    // 新建项目编排和协调者时，宿主先创建 Agent，再由 session.create 写入归属。
    yield await agent.ctx.effect(() => skill.installChannels(agent.ctx, async () => {
      const identity = await session.resolve(agent.id)
      return identity?.role === role && ctx.agents.get(agent.id) === agent
    }), 'supermesh:channel-skills')
    if (role === 'worker') {
      yield await agent.ctx.effect(() => skill.installRole(agent.ctx, 'worker'), 'supermesh:worker-skills')
      yield await agent.ctx.effect(() => skill.installOptionalWorkerSkill(agent.ctx, 'ui-demo-video', async () => {
        const identity = await session.resolve(agent.id)
        if (identity?.role !== 'worker' || ctx.agents.get(agent.id) !== agent)
          return false
        const [currentSettings, projectRow] = await Promise.all([
          setting.load(),
          identity.projectId ? db.project.findById(identity.projectId) : Promise.resolve(undefined),
        ])
        return setting.resolveUiVideoDemo(projectRow, currentSettings)
      }), 'supermesh:worker-optional-ui-demo-video')
    }
  }, 'supermesh:agent-skills')
}

export async function injectMainAgentMemory(agent: Agent, mainAgentId?: string): Promise<void> {
  const text = await memory.buildInjectionText(mainAgentId)
  if (!text)
    return
  agent.inject(createUserMessage({
    content: [{ type: 'text', text }],
    source: {
      kind: 'supermesh-memory',
      form: 'context',
      summary: boundContextSummary('已注入主代理持久记忆（MEMORY.md）'),
    },
  }))
}

export async function restoreAgentRuntime(ctx: Context, agent: Agent, options: { source?: SessionStartSource, restore?: boolean } = {}): Promise<void> {
  const role = await session.attach(agent)
  if (role === 'worker') {
    ctx.effect(() => agent.ctx.effect(() => {
      const disposers = [
        agent.ctx.on('agent/pre-step', async ({ messages, signal }, next) => {
          const step = await next()
          if (step.kind !== 'enter' || signal.aborted)
            return step
          const owner = messages.some(({ id, source }) =>
            isOwnerPrompt(source) && step.messages.some(message => message.id === id))
          const admission = await workerService.resumeOnInput(agent, signal, owner)
          if (admission.allowed)
            return step
          if (owner && admission.notice)
            appendWorkerNotice(agent, admission.notice)
          return { kind: 'reject' }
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
  if (identity) {
    await ctx.effect(async function* () {
      yield await agent.ctx.effect(() => chatEnvironment.attach(agent, identity), 'supermesh:agent-chat-environment')
    }, 'supermesh:agent-chat-environment')
  }
  const configured = await roleModel.resolveEffective(role, { mainAgentId: identity?.mainAgentId })
  if (configured) {
    await roleModel.initialize(agent, configured).catch((error: unknown) => {
      ctx.logger.warn('supermesh: role model init failed for %s: %s', role, error instanceof Error ? error.message : String(error))
    })
  }
  if (role === 'worker')
    return
  if (!options.restore && (role === 'orchestrator' || role === 'reception') && (!options.source || options.source === 'startup' || options.source === 'clear' || options.source === 'compact')) {
    await injectMainAgentMemory(agent, identity?.mainAgentId).catch((error: unknown) => {
      ctx.logger.warn('supermesh: memory injection failed for %s: %s', role, error instanceof Error ? error.message : String(error))
    })
  }
  ctx.effect(() => agent.ctx.on('agent/status', ({ status }) => {
    if (status === 'idle')
      void inbox.notify(agent).catch(error => ctx.logger.error(error))
  }), 'supermesh:mailbox-notice')
  if (!options.restore)
    await inbox.notify(agent)
}

export async function handleAgentCreated(ctx: Context, agent: Agent, source?: SessionStartSource): Promise<undefined> {
  await restoreAgentRuntime(ctx, agent, { source })
}
