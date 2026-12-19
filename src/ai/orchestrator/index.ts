import { composePrompt } from '@/ai/_shared/compose-prompt'
import * as plugins from '@/ai/_shared/plugins'
import * as channel from '@/ai/_shared/tools/channel'
import * as sharedCommunicate from '@/ai/_shared/tools/communicate'
import * as contextTools from '@/ai/_shared/tools/context'
import * as inbox from '@/ai/_shared/tools/inbox'
import * as memoryTools from '@/ai/_shared/tools/memory'
import * as sharedTicket from '@/ai/_shared/tools/ticket'
import * as communicateTools from '@/ai/orchestrator/tools/communicate'
import * as observerTools from '@/ai/orchestrator/tools/observer'
import * as supervisorTools from '@/ai/orchestrator/tools/supervisor'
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

    inbox.read_mailbox,
    inbox.inbox_list,
    inbox.inbox_kill,

    communicateTools.ask_user,
    observerTools.get_chat_observer,
    observerTools.update_chat_observer,
    observerTools.request_group_preset_change,

    memoryTools.memory_list,
    memoryTools.memory_upsert,
    memoryTools.memory_delete,

    supervisorTools.supervisor_list,
    supervisorTools.create_supervisor,
    supervisorTools.close_supervisor,
    supervisorTools.attach_tickets_to_supervisor,
    supervisorTools.detach_tickets_from_supervisor,

    ticketTools.list_ticket,
    ticketTools.create_ticket,
    sharedTicket.dispatch_ticket,
    sharedTicket.note_ticket,

    threadTools.triage_thread,
    threadTools.attach_thread_to_ticket,
    threadTools.unlink_thread,
    contextTools.link_context_thread,
    contextTools.unlink_context_thread,
    threadTools.delegate_manager,
  ],
  plugins: [
    plugins.agentInstructions,
    plugins.compaction,
    plugins.commandGoal,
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
