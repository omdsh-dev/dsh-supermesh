import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { manager } from '@/ai/manager'
import { orchestrator } from '@/ai/orchestrator'
import { skill } from '@/service/skill'

describe('默认加载的 skill 目录', () => {
  it('从包根解析 assets/skills，源码入口与打包后的 dist 入口指向同一份包', () => {
    const roots = skill.roots()
    expect(roots).toHaveLength(1)
    expect(existsSync(join(roots[0]!, 'supermesh', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(roots[0]!, 'supermesh-channel-github', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(roots[0]!, 'supermesh-channel-feishu', 'SKILL.md'))).toBe(true)
  })

  it('项目编排专属目录只包含 triage / review / simplify 三个 skill，并挂载到 manager 预设', () => {
    const roots = skill.roots('manager')
    expect(roots).toHaveLength(1)
    const entries = readdirSync(roots[0]!, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
    expect(entries).toEqual(['review', 'simplify', 'triage'])
    for (const name of entries)
      expect(existsSync(join(roots[0]!, name, 'SKILL.md'))).toBe(true)
    const plugin = manager.preset.plugins.find(entry => entry.id === 'skill-filesystem')
    expect(plugin).toBeDefined()
    expect(plugin?.config).toEqual({ customSkillDirs: roots })
  })

  it('worker 专属目录包含 create-pr 及其 references/pr-body.md 与 references/visual-evidence.md', () => {
    const roots = skill.roots('worker')
    expect(roots).toHaveLength(1)
    const entries = readdirSync(roots[0]!, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
    expect(entries).toEqual(['create-pr'])
    expect(existsSync(join(roots[0]!, 'create-pr', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(roots[0]!, 'create-pr', 'references', 'pr-body.md'))).toBe(true)
    expect(existsSync(join(roots[0]!, 'create-pr', 'references', 'visual-evidence.md'))).toBe(true)
  })
})

describe('两层编排提示词与工具装配', () => {
  it('主编排与项目编排共用提问协议，项目编排包含 triage 流程与 PR 运维策略', () => {
    const orchestratorPrompt = composePrompt('orchestrator')
    const managerPrompt = composePrompt('manager')
    const workerPrompt = composePrompt('worker')

    for (const prompt of [orchestratorPrompt, managerPrompt]) {
      expect(prompt).toContain('提问协议（query）')
      expect(prompt).toContain('2-4 个')
      expect(prompt).toContain('(Recommended)')
      expect(prompt).toContain('escalate')
      expect(prompt).toContain('send_channel')
      expect(prompt).toContain('ask_user')
      expect(prompt).not.toContain('reply_channel')
    }

    expect(orchestratorPrompt).toContain('dispatch_ticket')
    expect(orchestratorPrompt).toContain('新增、克隆或初始化')
    expect(orchestratorPrompt).not.toContain('delegate_manager')
    expect(orchestratorPrompt).not.toContain('create_ticket')
    expect(orchestrator.tools.some(tool => tool.name === 'dispatch_ticket')).toBe(true)
    expect(orchestrator.tools.some(tool => tool.name === 'request_add_repository')).toBe(true)
    expect(orchestrator.tools.some(tool => tool.name === 'delegate_manager')).toBe(false)
    expect(orchestrator.tools.some(tool => tool.name === 'create_ticket')).toBe(false)
    expect(orchestrator.tools.some(tool => tool.name === 'create_supervisor')).toBe(false)

    expect(managerPrompt).toContain('Triage 流程')
    expect(managerPrompt).toContain('在途 PR 运维策略')
    expect(managerPrompt).toContain('巡检')
    expect(managerPrompt).toContain('自愈')
    expect(managerPrompt).toContain('review 评论分级')
    expect(managerPrompt).toContain('收敛')

    expect(workerPrompt).toContain('create-pr')
    expect(workerPrompt).not.toContain('提问协议（query）')
  })
})
