import type { Context } from '@deepseek-ai/cordis'
import type { } from '@deepseek-ai/dsh-agent-preset-registry'
import type { } from '@deepseek-ai/dsh-api-session-controller'
import type { } from '@deepseek-ai/dsh-client-connection'
import type { } from '@deepseek-ai/dsh-credentials'
import type { } from '@deepseek-ai/dsh-session'
import type { } from '@deepseek-ai/dsh-session-query'
import type { } from '@deepseek-ai/dsh-shell-env'
import type { } from '@deepseek-ai/dsh-workspace'

import { presets } from '@/ai/presets'
import { registerDsBot } from '@/channel/bot/ds-bot/driver'
import { attachAgentSkills, handleAgentCreated } from '@/events/agent-created'
import { handleSessionEvent } from '@/events/session-event'
import { server } from '@/server'
import { auxiliary } from '@/service/auxiliary'
import { chatEnvironment } from '@/service/chat-environment'
import { runtime } from '@/service/runtime'
import { session } from '@/service/session'
import { skill } from '@/service/skill'

export const inject = ['agents', 'agentPresets', 'sessionController', 'workspaceRegistry', 'sessionQuery', 'sessionData', 'sessions', 'credentials', 'connection', 'connection:authentication', 'webServer', 'workingDirectory', 'worktrees', 'forgeSession', 'shellEnv', 'tools', 'timeline']

export async function apply(ctx: Context): Promise<void> {
  await ctx.effect(async function* () {
    for (const preset of presets) {
      yield await ctx.agentPresets.register(preset)
      yield session.register(preset.id)
    }
  }, 'supermesh:presets')

  const existing = ctx.agents.list()
  ctx.on('agent/created', ({ agent, source }) => handleAgentCreated(ctx, agent, source))

  ctx.on('session/event', handleSessionEvent)
  ctx.inject(['dsBotPlugins', 'llm'], registerDsBot)

  // 同一 effect 逆序清理，等后台任务退出后再释放 H3 上下文。
  await ctx.effect(async function* () {
    yield server(ctx, {
      admit: event => ctx.connection.admit({ headers: event.req.headers }),
    })
    yield auxiliary.install(ctx)
    yield await skill.install(ctx)
    // 宿主可能先恢复会话，agent/created 不会向后来启动的插件重播。
    for (const agent of existing) {
      const identity = await session.resolve(agent.id)
      if (identity && ctx.agents.get(agent.id) === agent)
        await attachAgentSkills(ctx, agent, identity.role)
    }
    yield await runtime.start()
  }, 'supermesh:runtime')
  for (const agent of existing) {
    const identity = await session.resolve(agent.id)
    if (identity && ctx.agents.get(agent.id) === agent)
      await chatEnvironment.attach(agent, identity)
  }
}
