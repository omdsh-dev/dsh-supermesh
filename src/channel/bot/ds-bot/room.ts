import type { ChannelMeshProjectStatus, ChannelMeshRoom } from '@/service/channel.types'
import { isAbsolute, relative } from 'node:path'
import { db } from '@/database'
import { readMeshRoom } from './driver'

interface Project {
  id: string
  name: string
  enabled: number
  directory?: string | null
  directories?: readonly string[]
}

export interface MeshProjectScope {
  projectSource: 'override' | 'workspace' | 'none'
  projects: { id: string, name: string }[]
  defaultProjectId?: string
}

function projectDirectories(project: Project): string[] {
  const list = [
    ...(project.directories ?? []),
    ...(project.directory ? [project.directory] : []),
  ]
  return list.filter(dir => isAbsolute(dir))
}

function matchesDirectories(project: Project, directories: readonly string[]): boolean {
  const dirs = projectDirectories(project)
  return dirs.some(projectDir => directories.some(dir => isAbsolute(dir) && relative(dir, projectDir) === ''))
}

async function loadProjectsWithDirectories(): Promise<Project[]> {
  const projects = await db.project.listVisible()
  const repos = await db.repository.listByProjectIds(projects.map(project => project.id))
  const dirsByProject = new Map<string, string[]>()
  for (const repo of repos) {
    if (!repo.enabled)
      continue
    const list = dirsByProject.get(repo.projectId)
    if (list)
      list.push(repo.directory)
    else
      dirsByProject.set(repo.projectId, [repo.directory])
  }
  return projects.map(project => ({
    id: project.id,
    name: project.name,
    enabled: project.enabled,
    directories: dirsByProject.get(project.id) ?? [],
  }))
}

export function meshProjectScope(projects: readonly Project[], directories: readonly string[], override?: string): MeshProjectScope {
  const matches = projects.filter(project => project.enabled && (override
    ? project.id === override
    : matchesDirectories(project, directories)))
  return {
    projectSource: override ? 'override' : directories.length ? 'workspace' : 'none',
    projects: matches.map(({ id, name }) => ({ id, name })),
    ...(matches.length === 1 && { defaultProjectId: matches[0].id }),
  }
}

export async function meshRoomContext(chatId: string, defaultProjectId?: string) {
  const projects = await loadProjectsWithDirectories()
  const room = readMeshRoom(chatId)
  if (!room)
    return
  const { directories, ...facts } = room
  return { ...facts, ...meshProjectScope(projects, directories, defaultProjectId) }
}

export function meshProjectStatus(
  projects: readonly Project[],
  directories: readonly string[],
  workspaceDirectories: readonly string[],
): ChannelMeshProjectStatus {
  if (!directories.length)
    return 'none'
  const matching = projects.filter(project => matchesDirectories(project, directories))
  const enabled = matching.filter(project => project.enabled)
  if (enabled.length > 1)
    return 'ambiguous'
  if (enabled.length === 1)
    return 'matched'
  if (matching.length)
    return 'disabled'
  const registered = directories.some(dir => workspaceDirectories.some(workspace => isAbsolute(workspace) && relative(dir, workspace) === ''))
  return registered ? 'unmatched' : 'unregistered'
}

export function meshProjectOverrideStatus(projects: readonly Project[], override: string): ChannelMeshProjectStatus {
  const selected = projects.find(project => project.id === override)
  if (!selected)
    return 'unmatched'
  return selected.enabled ? 'matched' : 'disabled'
}

export async function meshRoomProject(
  chatId: string,
  defaultProjectId: string | undefined,
  workspaceDirectories: readonly string[],
): Promise<ChannelMeshRoom | undefined> {
  const room = readMeshRoom(chatId)
  if (!room)
    return
  const projects = await loadProjectsWithDirectories()
  const scope = meshProjectScope(projects, room.directories, defaultProjectId)
  return {
    chatId,
    name: room.name,
    directories: room.directories,
    ...scope,
    projectStatus: defaultProjectId
      ? meshProjectOverrideStatus(projects, defaultProjectId)
      : meshProjectStatus(projects, room.directories, workspaceDirectories),
  }
}
