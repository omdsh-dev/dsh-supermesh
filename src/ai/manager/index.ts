import { composePrompt } from '@/ai/_shared/compose-prompt'
import * as plugins from '@/ai/_shared/plugins'
import * as channel from '@/ai/_shared/tools/channel'
import * as contextTools from '@/ai/_shared/tools/context'
import * as inbox from '@/ai/_shared/tools/inbox'
import * as routingTools from '@/ai/_shared/tools/routing'
import * as communicateTools from '@/ai/manager/tools/communicate'
import * as repositoryTools from '@/ai/manager/tools/repository'
import * as ticketTools from '@/ai/manager/tools/ticket'
import * as workerTools from '@/ai/manager/tools/worker'
import { definePreset } from '@/ai/preset'
import { skill } from '@/service/skill'

export const manager = definePreset({
  id: 'manager',
  name: '项目编排',
  description: '一个项目一个（管理绑定的 1..N 个仓库）：派单 Worker 在参与仓库本地 worktree 中协同执行、看 Timeline 与汇报、收尾交付。不写代码。',
  instruction: composePrompt('manager'),
  order: 5,
  tools: [
    channel.read_channel,
    channel.send_channel,

    inbox.inbox_read,
    inbox.inbox_list,
    inbox.inbox_kill,

    communicateTools.report,
    communicateTools.ask,
    communicateTools.escalate,
    routingTools.hand_back_trigger,

    repositoryTools.list_repositories,

    ticketTools.list_ticket,
    ticketTools.link_ticket,
    contextTools.link_context_thread,
    contextTools.unlink_context_thread,
    ticketTools.stop_ticket,
    ticketTools.close_ticket,
    ticketTools.retry_ticket,
    ticketTools.set_ticket_delivery_mode,

    workerTools.dispatch_worker,
    workerTools.send,
    workerTools.view,
    workerTools.cancel,
    workerTools.archive_worker,
    workerTools.list_worker,
  ],
  plugins: [
    plugins.agentInstructions,
    plugins.compaction,
    plugins.commandGoal,
    plugins.progressUpdates,
    {
      ...plugins.skillFilesystem,
      config: {
        customSkillDirs: skill.roots('manager'),
      },
    },
    plugins.timeContext,
    plugins.toolBash,
    plugins.toolRegistryPtc,
    plugins.toolFsRead,
    plugins.toolFsSearch,
    plugins.toolJobs,
    plugins.toolPresent,
    plugins.toolSchedule,
    plugins.toolPwsh,
    plugins.toolSkill,
    plugins.toolTodo,
    plugins.toolWeb,
  ],
})
