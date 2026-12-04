import { agents } from '@/ai'
import { legacyWorkerPreset } from '@/ai/worker/legacy'

/**
 * 插件注册的全部预设：三个角色预设，以及只用于恢复 0.0.25 Worker 会话的兼容预设。
 * 兼容预设与角色预设一样注册，但客户端新会话选择器不会展示它。
 */
export const presets = [
  ...Object.values(agents).map(definition => definition.preset),
  legacyWorkerPreset,
]
