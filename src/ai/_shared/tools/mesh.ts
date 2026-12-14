import { resolveGroupPolicy } from '@/channel/chat/config'
import { meshRoomContext } from '@/channel/ds-bot/room'
import { chat } from '@/service/chat'

export async function currentRoom(chatId: string) {
  const policy = resolveGroupPolicy(await chat.loadConfig('ds-bot'), chatId)
  return meshRoomContext(chatId, policy.defaultProjectId)
}

const prefix = 'ds-bot:group:'

export function requireMeshSource(threadIds: readonly string[], source?: string) {
  const rooms = threadIds.filter(id => id.startsWith(prefix))
  if (!rooms.length && !source?.startsWith(prefix))
    return
  if (!source || source !== threadIds[0] || !rooms.includes(source) || rooms.some(id => id !== source))
    throw new Error('DS Bot 群建票必须以触发所在群为首条来源，不能同时关联其他群')
}

export async function requireMeshProject(threadIds: readonly string[], projectId: string) {
  for (const id of threadIds) {
    if (!id.startsWith(prefix))
      continue
    const room = await currentRoom(id.slice(prefix.length))
    if (!room?.projects.some(project => project.id === projectId))
      throw new Error('项目不在当前 DS Bot 群的交付范围。请用 read_channel 的 meta 视图核对本群可用项目，必要时调整群工作目录或默认项目。')
  }
}
