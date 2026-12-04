import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'

/** 只由插件按预设拉起的内部会话使用，不进入新会话选择器。 */
const INTERNAL = new Set(['manager', 'supervisor', 'worker'])

/** 官方 Coding Tools 关闭时同样从选择器撤下的内置预设。 */
const CODING_TOOLS = new Set(['ptc', 'minimal'])

/** 新会话选择器可见的预设：排除内部角色与加载失败的声明，Coding Tools 关闭时与官方一致地隐藏 PTC / Minimal。 */
export function selectablePresets(presets: readonly AgentPresetRow[], codingTools: boolean): AgentPresetRow[] {
  return presets.filter(preset => preset.broken === undefined
    && !INTERNAL.has(preset.id)
    && (codingTools || !CODING_TOOLS.has(preset.id)))
}

/** 宿主默认预设不可见时的回退：第一个可见预设。 */
export function fallbackPreset(presets: readonly AgentPresetRow[]): string {
  return presets.find(preset => preset.isDefault)?.id ?? presets[0]?.id ?? ''
}
