import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agents } from '@/ai'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { worker } from '@/ai/worker'

describe('角色收到的操作指令', () => {
  it.each(['reception', 'orchestrator', 'manager', 'worker'] as const)('%s 的渠道回复与答复工具和实际授权一致', (role) => {
    const tools = role === 'worker' ? worker.tools : agents[role].tools
    const prompt = composePrompt(role)
    const replyTools = Array.from(prompt.matchAll(/`(send_channel|answer|send)`/g), match => match[1])
    expect(tools.map(tool => tool.name)).toEqual(expect.arrayContaining(replyTools))
  })

  it('只移除旧 reply_channel，正式 ask_user 仅保留给前台接待与主编排，不再包含 supervisor 角色', () => {
    expect('supervisor' in agents).toBe(false)
    for (const role of ['reception', 'orchestrator', 'manager', 'worker'] as const) {
      const tools = role === 'worker' ? worker.tools : agents[role].tools
      const prompt = composePrompt(role)
      expect(tools.some(tool => tool.name === 'reply_channel')).toBe(false)
      expect(tools.some(tool => tool.name === 'ask_user')).toBe(role === 'reception' || role === 'orchestrator')
      expect(prompt).not.toContain('reply_channel')
      expect(prompt.toLowerCase()).not.toContain('supervisor')
      expect(prompt).not.toContain('`sv:`')
      expect(prompt).not.toContain('delegate_manager')
      expect(prompt).not.toContain('create_ticket')
      expect(tools.some(tool => tool.name === 'send_channel')).toBe(role !== 'worker')
    }
    expect(composePrompt('orchestrator')).toContain('ask_user')
    expect(composePrompt('manager')).toContain('ask_user')
  })

  it('四角色分层提示词隔离：reception 与 orchestrator 零 team/*、filter-branch、gh-default 与 create-pr 污染', () => {
    for (const role of ['reception', 'orchestrator'] as const) {
      const prompt = composePrompt(role)
      expect(prompt, role).not.toContain('filter-branch')
      expect(prompt, role).not.toContain('gh-default')
      expect(prompt, role).not.toContain('create-pr')
      expect(prompt, role).not.toContain('interpret-trailers')
    }
    expect(composePrompt('reception')).not.toContain('提问协议（query）')
    expect(composePrompt('manager')).toContain('gh-default')
    expect(composePrompt('worker')).toContain('filter-branch')
    expect(composePrompt('worker')).toContain('create-pr')
  })

  it('提示词与技能无上游模板残留（antfu-query / simple-english / 旧署名）', () => {
    const forbidden = ['antfu-query', 'simple-english', '🤖 *by agent on behalf of*']
    for (const role of ['reception', 'orchestrator', 'manager', 'worker'] as const) {
      const prompt = composePrompt(role)
      for (const marker of forbidden)
        expect(prompt, `${role} contains ${marker}`).not.toContain(marker)
    }
    for (const dir of ['skills', 'skills-manager', 'skills-worker', 'skills-worker-optional']) {
      const root = join(process.cwd(), 'assets', dir)
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory())
          continue
        const skillPath = join(root, entry.name, 'SKILL.md')
        const content = readFileSync(skillPath, 'utf8')
        for (const marker of forbidden)
          expect(content, `${dir}/${entry.name}`).not.toContain(marker)
      }
    }
  })

  it('渠道 Skills 移除旧发送名并保留提问入口', () => {
    const root = join(process.cwd(), 'assets', 'skills')
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory())
        continue
      const content = readFileSync(join(root, entry.name, 'SKILL.md'), 'utf8')
      expect(content, entry.name).not.toContain('reply_channel')
      if (['supermesh-channel-ds-bot', 'supermesh-channel-qq', 'supermesh-channel-feishu', 'supermesh-channel-wechat'].includes(entry.name))
        expect(content, entry.name).toContain('ask_user')
    }
  })

  it('执行会话只收到一套自动合并、撤销与署名命令', () => {
    const commands = Array.from(worker.instruction.matchAll(/`(gh-default pr merge [^`]+|FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch [^`]+)`/g), match => match[1])
    expect(commands).toHaveLength(3)
    expect(commands).toEqual(expect.arrayContaining([
      'gh-default pr merge <number> --auto --merge --match-head-commit <sha> --repo <repository>',
      'gh-default pr merge <number> --disable-auto --repo <repository>',
      expect.stringContaining('git interpret-trailers --if-exists addIfDifferent'),
    ]))
  })
})
