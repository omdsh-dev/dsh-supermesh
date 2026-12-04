import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'
import { describe, expect, it } from 'vitest'
import { fallbackPreset, selectablePresets } from '@/client/ui/agent-preset/presets'

function preset(id: string, extra: Partial<AgentPresetRow> = {}): AgentPresetRow {
  return { id, isDefault: false, ...extra }
}

describe('新会话选择器的预设可见性', () => {
  it('隐藏 manager / supervisor / worker，保留 orchestrator 与官方预设', () => {
    const rows = [preset('standard', { isDefault: true }), preset('orchestrator'), preset('manager'), preset('supervisor'), preset('worker')]
    expect(selectablePresets(rows, true).map(row => row.id)).toEqual(['standard', 'orchestrator'])
  })
  it('coding Tools 关闭时与官方一致地撤下 PTC 与 Minimal', () => {
    const rows = [preset('standard'), preset('ptc'), preset('minimal'), preset('cordis'), preset('orchestrator')]
    expect(selectablePresets(rows, false).map(row => row.id)).toEqual(['standard', 'cordis', 'orchestrator'])
    expect(selectablePresets(rows, true).map(row => row.id)).toContain('ptc')
  })
  it('加载失败的预设不进入选择器', () => {
    expect(selectablePresets([preset('orchestrator'), preset('manager', { broken: 'boom' }), preset('standard', { broken: 'x' })], true).map(row => row.id)).toEqual(['orchestrator'])
  })
  it('回退优先宿主默认，其次是第一个可见预设', () => {
    expect(fallbackPreset([preset('standard'), preset('orchestrator', { isDefault: true })])).toBe('orchestrator')
    expect(fallbackPreset([preset('standard'), preset('orchestrator')])).toBe('standard')
    expect(fallbackPreset([])).toBe('')
  })
})
