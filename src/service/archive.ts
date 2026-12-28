import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { getServerContext } from 'dsh-h3/utils'
import { server } from '@/server'
import { setting } from '@/service/setting'
import { defineService } from '@/utils/service'

const warned = new Set<string>()

function warnOnce(ctx: Context, key: string, message: string, ...args: unknown[]): void {
  if (warned.has(key))
    return
  if (warned.size >= 256) {
    const oldest = warned.values().next().value
    if (oldest !== undefined)
      warned.delete(oldest)
  }
  warned.add(key)
  ctx.logger.warn(message, ...args)
}

export const archive = defineService({
  async session(id: string, options?: { force?: boolean }): Promise<boolean> {
    const settings = await setting.load()
    if (!options?.force && !settings.autoArchiveWorkers)
      return false
    const ctx = getServerContext<Context>(server)
    if (ctx.workspaceRegistry.archivedSessionIds.includes(id as SessionId))
      return false
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await ctx.workspaceRegistry.archiveSession(id as SessionId, { stopActivity: true })
        return true
      }
      catch (error) {
        if (error instanceof Error && error.name === 'WorkspaceUnknownSessionError') {
          warnOnce(ctx, `unknown:${id}`, 'supermesh: cannot archive session %s: session not found', id)
          return false
        }
        if (attempt === 2) {
          const message = error instanceof Error ? error.message : String(error)
          warnOnce(ctx, `archive:${id}:${message}`, 'supermesh: archiving session %s failed: %s', id, message)
          return false
        }
        await new Promise(resolve => setTimeout(resolve, 500))
      }
    }
    return false
  },
})
