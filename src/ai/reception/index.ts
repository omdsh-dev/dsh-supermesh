import { composePrompt } from '@/ai/_shared/compose-prompt'
import * as plugins from '@/ai/_shared/plugins'
import * as channel from '@/ai/_shared/tools/channel'
import * as sharedCommunicate from '@/ai/_shared/tools/communicate'
import * as inbox from '@/ai/_shared/tools/inbox'
import * as memoryTools from '@/ai/_shared/tools/memory'
import * as communicateTools from '@/ai/orchestrator/tools/communicate'
import * as observerTools from '@/ai/orchestrator/tools/observer'
import * as projectTools from '@/ai/orchestrator/tools/project'
import * as ticketTools from '@/ai/orchestrator/tools/ticket'
import { definePreset } from '@/ai/preset'
import * as delegateTools from '@/ai/reception/tools/delegate'

export const reception = definePreset({
  id: 'reception',
  name: '前台接待',
  instruction: composePrompt('reception'),
  order: 3,
  tools: [
    channel.read_channel,
    channel.send_channel,
    channel.react_channel,

    sharedCommunicate.answer,

    inbox.inbox_read,
    inbox.inbox_list,
    inbox.inbox_kill,

    communicateTools.ask_user,
    delegateTools.delegate_to_orchestrator,

    projectTools.list_projects,
    ticketTools.list_ticket,

    observerTools.get_chat_observer,
    observerTools.update_chat_observer,
    observerTools.request_group_preset_change,

    memoryTools.memory_list,
    memoryTools.memory_upsert,
    memoryTools.memory_delete,
  ],
  plugins: [
    plugins.agentInstructions,
    plugins.compaction,
    plugins.skillFilesystem,
    plugins.timeContext,
    plugins.toolSchedule,
    plugins.toolSkill,
    plugins.toolWeb,
  ],
})
