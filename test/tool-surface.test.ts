import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agents } from '@/ai'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { inbox_list, inbox_read } from '@/ai/_shared/tools/inbox'
import { link_ticket } from '@/ai/manager/tools/ticket'
import { dispatch_worker } from '@/ai/manager/tools/worker'
import { dispatch_ticket, note_ticket } from '@/ai/orchestrator/tools/ticket'
import { presets } from '@/ai/presets'
import { session } from '@/service/session'

function names(role: keyof typeof agents): string[] {
  return agents[role].tools.map(tool => tool.name)
}

function properties(tool: ToolDefinition): Record<string, unknown> {
  return (tool.parameters as { properties?: Record<string, unknown> }).properties ?? {}
}

function required(tool: ToolDefinition): string[] {
  return (tool.parameters as { required?: string[] }).required ?? []
}

function pluginConfig(role: keyof typeof agents, id: string): unknown {
  return agents[role].preset.plugins.find(plugin => plugin.id === id)?.config
}

describe('角色预设与工具面', () => {
  it('只注册当前角色预设，旧 worker 兼容预设与已移除的 supervisor 均不可再选', () => {
    expect(presets.map(preset => preset.id)).toEqual(['reception', 'manager', 'orchestrator'])
    expect(session.isWorkerPresetAllowed('worker')).toBe(false)
  })

  it('主编排、项目编排与前台注册当前工具名，旧名字不再暴露', () => {
    expect(names('orchestrator')).toEqual(expect.arrayContaining(['dispatch_ticket', 'note_ticket', 'inbox_read', 'inbox_list', 'inbox_kill']))
    expect(names('manager')).toEqual(expect.arrayContaining(['dispatch_worker', 'inbox_read', 'inbox_list', 'inbox_kill', 'link_ticket']))
    expect(names('reception')).toEqual(expect.arrayContaining(['inbox_read', 'inbox_list', 'inbox_kill']))
    for (const role of ['orchestrator', 'manager', 'reception'] as const) {
      for (const removed of ['create_worker', 'read_mailbox'])
        expect(names(role), `${role} must not expose ${removed}`).not.toContain(removed)
    }
    expect(dispatch_ticket.name).toBe('dispatch_ticket')
    expect(note_ticket.name).toBe('note_ticket')
    expect(dispatch_worker.name).toBe('dispatch_worker')
    expect(inbox_read.name).toBe('inbox_read')
  })

  it('项目编排的文件系统插件只保留只读工具，没有 write 与 edit', () => {
    expect(pluginConfig('manager', 'tool-fs')).toEqual({
      read: true,
      readImage: true,
      write: false,
      edit: false,
      applyPatch: false,
    })
    expect(pluginConfig('orchestrator', 'tool-fs')).toEqual(pluginConfig('manager', 'tool-fs'))
  })

  it('主编排与项目编排挂载官方 progress-updates，前台接待不挂载', () => {
    expect(agents.orchestrator.preset.plugins).toContainEqual({
      id: 'progress-updates',
      name: '@deepseek-ai/dsh-progress-updates',
    })
    expect(agents.manager.preset.plugins).toContainEqual({
      id: 'progress-updates',
      name: '@deepseek-ai/dsh-progress-updates',
    })
    expect(agents.reception.preset.plugins.some(plugin => plugin.id === 'progress-updates')).toBe(false)
  })

  it('inbox_list 只有摘要且不声明 detail 参数', () => {
    expect(properties(inbox_list)).toEqual({})
    expect(inbox_list.description).toContain('只读')
    expect(inbox_list.description).not.toContain('detail')
  })

  it('dispatch_ticket 支持项目级工作流与工单一步派发', () => {
    expect(properties(dispatch_ticket)).toHaveProperty('projectId')
    expect(properties(dispatch_ticket)).toHaveProperty('ticketId')
    expect(properties(dispatch_ticket)).toHaveProperty('workflow')
    expect(properties(dispatch_ticket)).toHaveProperty('repositoryIds')
  })

  it('项目编排 link_ticket 必须声明 depends 或 relates', () => {
    expect(required(link_ticket)).toEqual(expect.arrayContaining(['ticketId', 'relatedId', 'kind']))
    expect((properties(link_ticket).kind as { enum?: string[] }).enum).toEqual(['depends', 'relates'])
  })

  it('角色提示词同步新工具名与统一派单入口', () => {
    for (const role of ['orchestrator', 'manager', 'reception', 'worker'] as const) {
      const prompt = composePrompt(role)
      for (const removed of ['create_worker', 'read_mailbox'])
        expect(prompt, `${role} prompt must not mention ${removed}`).not.toContain(removed)
    }
    expect(composePrompt('orchestrator')).toContain('dispatch_ticket')
    expect(composePrompt('orchestrator')).toContain('inbox_read')
    expect(composePrompt('manager')).toContain('dispatch_worker')
    expect(composePrompt('manager')).toContain('inbox_read')
    expect(composePrompt('reception')).toContain('inbox_read')
  })

  it('代理与流程文档同步新工具名与多仓工单边界', () => {
    const agentsDoc = readFileSync(join(process.cwd(), 'docs', 'agents.md'), 'utf8')
    const flowDoc = readFileSync(join(process.cwd(), 'docs', 'flow.md'), 'utf8')
    for (const [name, content] of [['agents.md', agentsDoc], ['flow.md', flowDoc]] as const) {
      for (const removed of ['create_worker', 'read_mailbox'])
        expect(content, `${name} must not mention ${removed}`).not.toContain(removed)
    }
    expect(flowDoc).toContain('dispatch_worker')
    expect(agentsDoc).toContain('inbox_read')
    expect(agentsDoc).toContain('inbox_list')
  })
})
