import type { Context } from '@deepseek-ai/cordis'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { packageRoot } from '@/utils/package-root'
import { defineService } from '@/utils/service'

type SkillRole = 'manager' | 'worker'

const ROLE_SKILL_DIRS: Record<SkillRole, string> = {
  manager: 'skills-manager',
  worker: 'skills-worker',
}

export const skill = defineService({
  roots(role?: SkillRole): string[] {
    const directory = role ? ROLE_SKILL_DIRS[role] : 'skills'
    return [join(packageRoot(), 'assets', directory)].filter(path => existsSync(path))
  },
  async install(ctx: Context): Promise<() => void> {
    const roots = skill.roots()
    if (!roots.length)
      return () => undefined
    const fiber = ctx.plugin(await import('@deepseek-ai/dsh-skill-filesystem'), {
      providerName: 'supermesh',
      includeDefaultRoots: false,
      customSkillDirs: roots,
    })
    await fiber.await()
    return () => void fiber.dispose()
  },
  async installRole(ctx: Context, role: SkillRole): Promise<() => void> {
    const roots = skill.roots(role)
    if (!roots.length)
      return () => undefined
    const fiber = ctx.plugin(await import('@deepseek-ai/dsh-skill-filesystem'), {
      providerName: `supermesh-${role}`,
      includeDefaultRoots: false,
      customSkillDirs: roots,
    })
    await fiber.await()
    return () => void fiber.dispose()
  },
})
