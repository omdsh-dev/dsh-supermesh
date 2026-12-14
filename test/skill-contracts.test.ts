import { Context } from '@deepseek-ai/cordis'
import { FileSystemSkillProvider } from '@deepseek-ai/dsh-skill-filesystem'
import { expect, it } from 'vitest'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { skill } from '@/service/skill'

it('各角色的渠道索引与可发现的技能一致，本人账号命令仍只允许用户显式调用', async () => {
  const ctx = new Context()
  const provider = new FileSystemSkillProvider(ctx, { signal: new AbortController().signal, invalidate() {} }, {
    includeDefaultRoots: false,
    customSkillDirs: skill.roots(),
    watch: false,
  })
  try {
    const catalog = await provider.list({})
    const skills = Array.isArray(catalog) ? catalog : catalog.candidates
    const channels = skills.filter(item => item.name.startsWith('supermesh-channel-')).map(item => item.name).sort()
    for (const role of ['orchestrator', 'manager', 'supervisor', 'worker'] as const) {
      const listed = Array.from(composePrompt(role).matchAll(/`(supermesh-channel-[a-z-]+)`/g), match => match[1]).sort()
      expect(listed, role).toEqual(channels)
    }
    const mesh = skills.find(item => item.name === 'supermesh-channel-ds-bot')
    expect(mesh?.description).toContain('群成员')
    expect(mesh?.invocation?.modelInvocable).not.toBe(false)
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
