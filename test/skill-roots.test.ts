import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { skill } from '@/service/skill'

describe('默认加载的 skill 目录', () => {
  it('从包根解析 assets/skills，源码入口与打包后的 dist 入口指向同一份包', () => {
    const roots = skill.roots()
    expect(roots).toHaveLength(1)
    expect(existsSync(join(roots[0]!, 'supermesh', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(roots[0]!, 'supermesh-channel-github', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(roots[0]!, 'supermesh-channel-feishu', 'SKILL.md'))).toBe(true)
  })
})
