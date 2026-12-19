import { manager } from '@/ai/manager'
import { orchestrator } from '@/ai/orchestrator'
import { reception } from '@/ai/reception'
import { supervisor } from '@/ai/supervisor'

export const agents = {
  reception,
  manager,
  orchestrator,
  supervisor,
}
