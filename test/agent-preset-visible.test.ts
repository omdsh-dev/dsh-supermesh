import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'
import { describe, expect, it } from 'vitest'
import { fallbackPreset, isInternalPreset, reconcileBlankSessionPreset, resolveSeatPresentation, selectablePresets } from '@/client/ui/agent-preset/presets'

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
    expect(selectablePresets(rows, true)).toContainEqual(preset('ptc'))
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

describe('空白会话预设对齐（reconcileBlankSessionPreset）', () => {
  const options = [preset('standard', { isDefault: true }), preset('orchestrator')]

  it('遇到内部角色预设 manager / supervisor / worker 时直接锁定，不回退到 standard', () => {
    for (const internal of ['manager', 'supervisor', 'worker'] as const) {
      expect(isInternalPreset(internal)).toBe(true)
      expect(reconcileBlankSessionPreset({
        blank: true,
        actual: internal,
        options,
        staged: undefined,
        current: 'standard',
      })).toEqual({ kind: 'locked', preset: internal })
    }
  })

  it('即使之前有暂存选择，打开内部角色空白会话也绝不覆盖它的预设', () => {
    expect(reconcileBlankSessionPreset({
      blank: true,
      actual: 'manager',
      options,
      staged: 'standard',
      current: 'standard',
    })).toEqual({ kind: 'locked', preset: 'manager' })
  })

  it('普通空白会话使用隐藏或废弃预设（如 Coding Tools 关闭时的 ptc / minimal）时仍纠正为回退预设', () => {
    expect(reconcileBlankSessionPreset({
      blank: true,
      actual: 'ptc',
      options,
      staged: undefined,
      current: 'ptc',
    })).toEqual({ kind: 'reconcile', preset: 'standard' })

    expect(reconcileBlankSessionPreset({
      blank: true,
      actual: 'removed-preset',
      options,
      staged: undefined,
      current: 'standard',
    })).toEqual({ kind: 'reconcile', preset: 'standard' })
  })

  it('普通空白会话有暂存选择时应用暂存预设，可见预设变化时仅同步当前展示', () => {
    expect(reconcileBlankSessionPreset({
      blank: true,
      actual: 'standard',
      options,
      staged: 'orchestrator',
      current: 'orchestrator',
    })).toEqual({ kind: 'apply', preset: 'orchestrator' })

    expect(reconcileBlankSessionPreset({
      blank: true,
      actual: 'orchestrator',
      options,
      staged: undefined,
      current: 'standard',
    })).toEqual({ kind: 'sync', preset: 'orchestrator' })

    expect(reconcileBlankSessionPreset({
      blank: true,
      actual: 'standard',
      options,
      staged: undefined,
      current: 'standard',
    })).toEqual({ kind: 'keep' })
  })
})

describe('新会话预设展示模式（resolveSeatPresentation）', () => {
  const standard = preset('standard', { isDefault: true })
  const orchestrator = preset('orchestrator')
  const options = [standard, orchestrator]

  it('内部角色预设 manager / supervisor / worker 渲染只读角色标签，即使预设列表尚未加载也不闪烁标准模式', () => {
    expect(resolveSeatPresentation({
      sessionPreset: 'manager',
      lockedPreset: null,
      sessionRole: null,
      options: [],
      current: '',
    })).toEqual({ kind: 'readonly', role: 'manager' })

    expect(resolveSeatPresentation({
      sessionPreset: 'supervisor',
      lockedPreset: null,
      sessionRole: null,
      options,
      current: 'standard',
    })).toEqual({ kind: 'readonly', role: 'supervisor' })

    expect(resolveSeatPresentation({
      sessionPreset: 'worker',
      lockedPreset: null,
      sessionRole: null,
      options,
      current: 'standard',
    })).toEqual({ kind: 'readonly', role: 'worker' })
  })

  it('继承 standard 预设的空白 Worker 会话与已绑定的主编排会话也渲染只读角色标签', () => {
    expect(resolveSeatPresentation({
      sessionPreset: 'standard',
      lockedPreset: null,
      sessionRole: 'worker',
      options,
      current: 'standard',
    })).toEqual({ kind: 'readonly', role: 'worker' })

    expect(resolveSeatPresentation({
      sessionPreset: 'orchestrator',
      lockedPreset: null,
      sessionRole: 'orchestrator',
      options,
      current: 'orchestrator',
    })).toEqual({ kind: 'readonly', role: 'orchestrator' })
  })

  it('普通空白会话在加载完预设后显示可选选择器，未加载时隐藏', () => {
    expect(resolveSeatPresentation({
      sessionPreset: 'standard',
      lockedPreset: null,
      sessionRole: null,
      options,
      current: 'orchestrator',
    })).toEqual({ kind: 'picker', chosen: orchestrator })

    expect(resolveSeatPresentation({
      sessionPreset: undefined,
      lockedPreset: null,
      sessionRole: null,
      options: [],
      current: '',
    })).toEqual({ kind: 'hidden' })
  })
})
