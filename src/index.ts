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
import { handleAgentCreated, restoreAgentRuntime } from '@/events/agent-created'
import { handleSessionEvent } from '@/events/session-event'
import { server } from '@/server'
import { auxiliary } from '@/service/auxiliary'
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
    // 宿主恢复的会话不会重播 agent/created；插件重载后同样需要恢复完整角色运行时。
    for (const agent of existing) {
      if (ctx.agents.get(agent.id) === agent)
        await restoreAgentRuntime(ctx, agent, { restore: true })
    }
    yield await runtime.start()
  }, 'supermesh:runtime')
}
