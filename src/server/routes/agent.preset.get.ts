import type { Context } from '@deepseek-ai/cordis'
import { getServerContext } from 'dsh-h3/utils'
import { defineHandler } from 'h3'
import { server } from '@/server/index'
import { session } from '@/service/session'
import { setting } from '@/service/setting'

export interface AgentPresetOption {
  id: string
  isDefault: boolean
  name?: string
  description?: string
  broken?: string
}

export interface AgentPresetCatalog {
  selected: string | null
  defaultId: string
  presets: AgentPresetOption[]
}

export default defineHandler(async (): Promise<AgentPresetCatalog> => {
  const ctx = getServerContext<Context>(server)
  const [{ workerPreset }, list] = await Promise.all([setting.load(), ctx.agentPresets.list()])
  const defaultId = ctx.agentPresets.defaultId
  return {
    selected: workerPreset,
    defaultId: defaultId ?? '',
    presets: list
      .filter(preset => session.isWorkerPresetAllowed(preset.id))
      .map(preset => ({
        id: preset.id,
        isDefault: preset.id === defaultId,
        ...(preset.name === undefined ? {} : { name: preset.name }),
        ...(preset.description === undefined ? {} : { description: preset.description }),
        ...(preset.broken === undefined ? {} : { broken: preset.broken }),
      })),
  }
})
