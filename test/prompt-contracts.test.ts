import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agents } from '@/ai'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { worker } from '@/ai/worker'

describe('角色收到的操作指令', () => {
  it.each(['orchestrator', 'manager', 'supervisor', 'worker'] as const)('%s 的渠道回复与答复工具和实际授权一致', (role) => {
    const tools = role === 'worker' ? worker.tools : agents[role].tools
    const prompt = composePrompt(role)
    const replyTools = Array.from(prompt.matchAll(/`(send_channel|answer|send)`/g), match => match[1])
    expect(tools.map(tool => tool.name)).toEqual(expect.arrayContaining(replyTools))
  })

  it('只移除旧 reply_channel，正式 ask_user 仅保留给主编排', () => {
    for (const role of ['orchestrator', 'manager', 'supervisor', 'worker'] as const) {
      const tools = role === 'worker' ? worker.tools : agents[role].tools
      expect(tools.some(tool => tool.name === 'reply_channel')).toBe(false)
      expect(tools.some(tool => tool.name === 'ask_user')).toBe(role === 'orchestrator')
      expect(composePrompt(role)).not.toContain('reply_channel')
      expect(tools.some(tool => tool.name === 'send_channel')).toBe(role === 'orchestrator' || role === 'manager')
    }
    expect(composePrompt('orchestrator')).toContain('ask_user')
    expect(composePrompt('manager')).toContain('ask_user')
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
