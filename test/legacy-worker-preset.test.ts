import { describe, expect, it } from 'vitest'
import { presets } from '@/ai/presets'
import { legacyWorkerPreset } from '@/ai/worker/legacy'

describe('旧 Worker 会话的兼容预设', () => {
  it('保留 0.0.25 记录的 worker 预设 id，官方恢复会话时才能解析到', () => {
    expect(legacyWorkerPreset.id).toBe('worker')
  })

  it('角色预设照常注册且不再包含已移除的 supervisor，兼容预设只隐藏不删除', () => {
    const ids = presets.map(preset => preset.id)
    expect(ids).toEqual(expect.arrayContaining(['reception', 'orchestrator', 'manager', 'worker']))
    expect(ids).not.toContain('supervisor')
  })

  it('沿用旧 Worker 的插件组合，恢复后仍有 shell、文件、PTC 与压缩能力', () => {
    expect(legacyWorkerPreset.plugins.map(plugin => plugin.id)).toEqual([
      'agent-instructions',
      'compaction',
      'command-goal',
      'delegation',
      'skill-filesystem',
      'time-context',
      'tool-bash',
      'tool-registry-ptc',
      'tool-fs',
      'tool-fs-search',
      'tool-jobs',
      'present',
      'tool-pwsh',
      'tool-skill',
      'tool-todo',
      'tool-web',
    ])
  })

  it.each(['manager', 'worker'])('%s 引用宿主提供的 PTC 工具注册表', (id) => {
    const preset = presets.find(item => item.id === id)
    expect(preset?.plugins).toContainEqual(expect.objectContaining({ id: 'tool-registry-ptc', name: '@deepseek-ai/dsh-tool-registry-ptc' }))
  })

  it('不重复注入旧 Worker 提示词，提示词与 report/ask 仍由 agent/created 统一注入', () => {
    expect('instruction' in legacyWorkerPreset).toBe(false)
  })
})
