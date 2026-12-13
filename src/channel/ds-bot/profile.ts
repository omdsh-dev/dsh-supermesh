import type { DsBot } from './driver.types'

export const meshProfile = {
  role: 'Supermesh 任务协调',
  instructions: '负责把私聊和群聊中的任务交给 Supermesh，协调多个智能体分工协作，在原会话里追问细节、汇报进度和结果。',
}

export function missingMeshProfile(bot: Pick<DsBot, 'role' | 'instructions'>) {
  if (bot.role?.trim() && bot.instructions?.trim())
    return
  return {
    ...(!bot.role?.trim() && { role: meshProfile.role }),
    ...(!bot.instructions?.trim() && { instructions: meshProfile.instructions }),
  }
}
