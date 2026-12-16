import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import * as channel from '@/ai/_shared/tools/channel'
import * as routingTools from '@/ai/_shared/tools/routing'
import * as tools from '@/ai/worker/tools'

export const worker: {
  instruction: string
  tools: ToolDefinition[]
} = {
  instruction: composePrompt('worker'),
  tools: [
    channel.read_channel,
    routingTools.hand_back_trigger,

    tools.report,
    tools.ask,
  ],
}
