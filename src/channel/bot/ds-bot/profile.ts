import type { DsBot } from './driver.types'

export const meshProfile = {
  role: 'Engineering delivery',
  instructions: '管理所有工作区的工程任务，协调跨项目开发与交付。持续跟进 GitHub / GitLab 上的 Issue、PR、MR 和 CI，分派开发任务、追踪进度、处理阻塞，直到交付完成。',
}

const previousProfiles = [{
  role: '项目交付',
  instructions: '我通过 Supermesh 接手工程事项，协调问题排查和代码修改。我会跟进 GitHub PR、GitLab MR 和 CI 结果，在原对话中汇报进度。',
}, {
  role: 'Workspaces·GitHub/GitLab',
  instructions: '受 DSH Superagent 启发，管理所有 DSH 工作区，打通 DS Bot、GitHub、GitLab 等渠道。查项目进度、跨工作区分派任务、跟进 Issue、PR 或 MR，通过 Supermesh 协调各工作区的智能体，在原会话或对应的讨论中追问细节、汇报进度和结果。',
}]

export function meshProfilePatch(bot: Pick<DsBot, 'role' | 'instructions'>) {
  const role = !bot.role?.trim() || previousProfiles.some(profile => bot.role === profile.role)
  const instructions = !bot.instructions?.trim() || previousProfiles.some(profile => bot.instructions === profile.instructions)
  if (!role && !instructions)
    return
  return {
    ...(role && { role: meshProfile.role }),
    ...(instructions && { instructions: meshProfile.instructions }),
  }
}
