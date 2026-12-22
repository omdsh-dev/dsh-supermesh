import type { Context } from '@deepseek-ai/cordis'
import { existsSync, readdirSync } from 'node:fs'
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
  optionalWorkerSkillRoot(name: string): string | null {
    const root = join(packageRoot(), 'assets', 'skills-worker-optional', name)
    return existsSync(join(root, 'SKILL.md')) ? root : null
  },
  async install(ctx: Context): Promise<() => void> {
    const roots = skill.roots().map(root => join(root, 'supermesh'))
    if (!roots.length)
      return () => undefined
    const fiber = ctx.plugin(await import('@deepseek-ai/dsh-skill-filesystem'), {
      providerName: 'supermesh',
      includeDefaultRoots: false,
      customSkillDirs: roots,
    })
    await fiber.await()
    return () => fiber.dispose()
  },
  async installChannels(ctx: Context, authorized: () => Promise<boolean>): Promise<() => void> {
    const roots = skill.roots().flatMap(root => readdirSync(root, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name.startsWith('supermesh-channel-'))
      .map(entry => join(root, entry.name)))
    const { FileSystemSkillProvider } = await import('@deepseek-ai/dsh-skill-filesystem')
    const fiber = ctx.plugin({
      name: 'supermesh-channel-skills',
      inject: ['skills'],
      apply(scope: Context) {
        scope.skills.registerProvider((control) => {
          const files = new FileSystemSkillProvider(scope, control, {
            providerName: 'supermesh-channels',
            includeDefaultRoots: false,
            customSkillDirs: roots,
            watch: false,
          })
          return {
            name: files.name,
            list: async options => await authorized() ? files.list(options) : [],
            get: async (candidate, options) => await authorized() ? files.get(candidate, options) : undefined,
          }
        })
      },
    })
    await fiber.await()
    return () => fiber.dispose()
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
    return () => fiber.dispose()
  },
  async installOptionalWorkerSkill(ctx: Context, name: string, enabled: () => Promise<boolean>): Promise<() => void> {
    const root = skill.optionalWorkerSkillRoot(name)
    if (!root)
      return () => undefined
    const { FileSystemSkillProvider } = await import('@deepseek-ai/dsh-skill-filesystem')
    const fiber = ctx.plugin({
      name: `supermesh-worker-optional-${name}`,
      inject: ['skills'],
      apply(scope: Context) {
        scope.skills.registerProvider((control) => {
          const files = new FileSystemSkillProvider(scope, control, {
            providerName: `supermesh-worker-optional-${name}`,
            includeDefaultRoots: false,
            customSkillDirs: [root],
            watch: false,
          })
          return {
            name: files.name,
            list: async options => await enabled() ? files.list(options) : [],
            get: async (candidate, options) => await enabled() ? files.get(candidate, options) : undefined,
          }
        })
      },
    })
    await fiber.await()
    return () => fiber.dispose()
  },
})
