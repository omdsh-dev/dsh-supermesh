import { composePrompt } from '@/ai/_shared/compose-prompt'
import * as plugins from '@/ai/_shared/plugins'
import * as channel from '@/ai/_shared/tools/channel'
import * as sharedCommunicate from '@/ai/_shared/tools/communicate'
import * as inbox from '@/ai/_shared/tools/inbox'
import * as memoryTools from '@/ai/_shared/tools/memory'
import * as communicateTools from '@/ai/orchestrator/tools/communicate'
import * as observerTools from '@/ai/orchestrator/tools/observer'
import * as projectTools from '@/ai/orchestrator/tools/project'
import * as threadTools from '@/ai/orchestrator/tools/thread'
import * as ticketTools from '@/ai/orchestrator/tools/ticket'
import { definePreset } from '@/ai/preset'

export const orchestrator = definePreset({
  id: 'orchestrator',
  name: '主编排',
  instruction: composePrompt('orchestrator'),
  order: 4,
  tools: [
    channel.read_channel,
    channel.send_channel,
    channel.react_channel,

    sharedCommunicate.answer,

    inbox.inbox_read,
    inbox.inbox_list,
    inbox.inbox_kill,

    communicateTools.ask_user,
    observerTools.get_chat_observer,
    observerTools.update_chat_observer,
    observerTools.request_group_preset_change,

    memoryTools.memory_list,
    memoryTools.memory_upsert,
    memoryTools.memory_delete,

    projectTools.list_projects,
    projectTools.create_project,
    projectTools.request_add_repository,
    projectTools.update_project_repository,

    ticketTools.list_ticket,
    ticketTools.dispatch_ticket,
    ticketTools.note_ticket,

    threadTools.triage_thread,
    threadTools.attach_thread_to_ticket,
    threadTools.unlink_thread,
  ],
  plugins: [
    plugins.agentInstructions,
    plugins.compaction,
    plugins.commandGoal,
    plugins.progressUpdates,
    plugins.skillFilesystem,
    plugins.timeContext,
    plugins.toolFsRead,
    plugins.toolFsSearch,
    plugins.toolPresent,
    plugins.toolSchedule,
    plugins.toolSkill,
    plugins.toolTodo,
    plugins.toolWeb,
  ],
})
