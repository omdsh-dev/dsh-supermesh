import { describe, expect, it } from 'vitest'
import { presets } from '@/ai/presets'

const SCHEDULE_TOOL = '@deepseek-ai/dsh-tool-schedule'

function pluginNames(id: string): string[] {
  return (presets.find(preset => preset.id === id)?.plugins ?? []).map(plugin => plugin.name ?? '').filter(Boolean)
}

describe('编排预设定时任务工具', () => {
  it('主编排与项目编排挂载官方定时任务工具', () => {
    for (const id of ['orchestrator', 'manager'])
      expect(pluginNames(id)).toContain(SCHEDULE_TOOL)
  })
  it('其他角色不暴露调度工具', () => {
    for (const id of ['supervisor', 'worker'])
      expect(pluginNames(id)).not.toContain(SCHEDULE_TOOL)
  })
})
