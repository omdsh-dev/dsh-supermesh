import type { DsBot } from './driver.types'

const previousProfile = {
  role: 'Supermesh 任务协调',
  instructions: '负责把私聊和群聊中的任务交给 Supermesh，协调多个智能体分工协作，在原会话里追问细节、汇报进度和结果。',
}

export const meshProfile = {
  role: 'DSH工作区管理与GitHub/GitLab联动',
  instructions: '受 DSH Superagent 启发，管理所有 DSH 工作区，打通 DS Bot、GitHub、GitLab 等渠道。查项目进度、跨工作区分派任务、跟进 Issue、PR 或 MR，通过 Supermesh 协调各工作区的智能体，在原会话或对应的讨论中追问细节、汇报进度和结果。',
}

export function meshProfilePatch(bot: Pick<DsBot, 'role' | 'instructions'>) {
  const role = !bot.role?.trim() || bot.role === previousProfile.role
  const instructions = !bot.instructions?.trim() || bot.instructions === previousProfile.instructions
  if (!role && !instructions)
    return
  return {
    ...(role && { role: meshProfile.role }),
    ...(instructions && { instructions: meshProfile.instructions }),
  }
}
