import { agents } from '@/ai'

export const presets = Object.values(agents).map(definition => definition.preset)
