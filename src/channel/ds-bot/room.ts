import { isAbsolute, relative } from 'node:path'
import { db } from '@/database'
import { readMeshRoom } from './driver'

interface Project {
  id: string
  name: string
  enabled: number
  directory: string
}

export function meshProjectScope(projects: readonly Project[], directories: readonly string[], override?: string) {
  const matches = projects.filter(project => project.enabled && (override
    ? project.id === override
    : isAbsolute(project.directory) && directories.some(dir => isAbsolute(dir) && relative(dir, project.directory) === '')))
  return {
    projectSource: override ? 'override' : directories.length ? 'workspace' : 'none',
    projects: matches.map(({ id, name }) => ({ id, name })),
    ...(matches.length === 1 && { defaultProjectId: matches[0].id }),
  }
}

export async function meshRoomContext(chatId: string, defaultProjectId?: string) {
  const projects = await db.project.listAll()
  const room = readMeshRoom(chatId)
  if (!room)
    return
  const { directories, ...facts } = room
  return { ...facts, ...meshProjectScope(projects, directories, defaultProjectId) }
}
