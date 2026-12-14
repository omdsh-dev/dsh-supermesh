import { Context } from '@deepseek-ai/cordis'
import { FileSystemSkillProvider } from '@deepseek-ai/dsh-skill-filesystem'
import { expect, it } from 'vitest'
import { skill } from '@/service/skill'

it('使用本人账号的 supermesh 命令只允许用户显式调用', async () => {
  const ctx = new Context()
  const provider = new FileSystemSkillProvider(ctx, { signal: new AbortController().signal, invalidate() {} }, {
    includeDefaultRoots: false,
    customSkillDirs: skill.roots(),
    watch: false,
  })
  try {
    const catalog = await provider.list({})
    const skills = Array.isArray(catalog) ? catalog : catalog.candidates
    expect(skills.find(item => item.name === 'supermesh')?.invocation).toEqual({
      modelInvocable: false,
      userInvocable: true,
    })
  }
  finally {
    await provider.dispose()
    await ctx.fiber.dispose()
  }
})
