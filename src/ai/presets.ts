import { agents } from '@/ai'
import { legacyWorkerPreset } from '@/ai/worker/legacy'

export const presets = [
  ...Object.values(agents).map(definition => definition.preset),
  legacyWorkerPreset,
]
