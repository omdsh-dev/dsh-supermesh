import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import * as plugins from '@/ai/_shared/plugins'

/**
 * 0.0.25 及更早的 Worker 会话把 `worker` 记在会话头上；预设删掉后，官方恢复会话
 * 会在 `agent-preset/not-found` 上失败。这份旧组合只用于恢复旧会话，新 Worker
 * 仍按设置继承预设或跟随宿主默认，不会选中它。
 */
export const legacyWorkerPreset: PresetDefinition = {
  id: 'worker',
  plugins: [
    plugins.agentInstructions,
    plugins.compaction,
    plugins.commandGoal,
    plugins.delegation,
    plugins.skillFilesystem,
    plugins.timeContext,
    plugins.toolBash,
    plugins.toolRegistryPtc,
    plugins.toolFs,
    plugins.toolFsSearch,
    plugins.toolJobs,
    plugins.toolPresent,
    plugins.toolPwsh,
    plugins.toolSkill,
    plugins.toolTodo,
    plugins.toolWeb,
  ],
}
