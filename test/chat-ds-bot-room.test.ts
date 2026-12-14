import { join, resolve } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'
import { requireMeshProject, requireMeshSource } from '@/ai/_shared/tools/mesh'
import { meshProjectScope } from '@/channel/ds-bot/room'

const directory = resolve('.temp/rooms/Atlas')
const projects = [
  { id: 'a', name: 'Atlas', enabled: 1, directory },
  { id: 'b', name: 'Atlas', enabled: 1, directory: join(directory, 'api') },
  { id: 'c', name: 'Other', enabled: 0, directory },
  { id: 'd', name: 'Atlas', enabled: 1, directory: 'Atlas' },
]

describe('dS Bot 群可交付项目', () => {
  it('只接受原群触发，不从其他群、私聊或仓库借用开工权限', () => {
    const room = 'ds-bot:group:room:bot:a'
    const other = 'ds-bot:group:room:bot:b'
    const repo = 'github:issue:1'
    const dm = 'ds-bot:c2c:dm:bot'
    expect(() => requireMeshSource([room, repo], room)).not.toThrow()
    expect(() => requireMeshSource([repo, dm])).not.toThrow()
    expect(() => requireMeshSource([room])).toThrow(/来源/)
    expect(() => requireMeshSource([room, other], room)).toThrow(/来源/)
    expect(() => requireMeshSource([room], dm)).toThrow(/来源/)
    expect(() => requireMeshSource([repo, room], repo)).toThrow(/来源/)
    expect(() => requireMeshSource([repo], room)).toThrow(/来源/)
  })

  it('只认完整绝对路径，忽略尾部分隔符、重复目录及同名项目', () => {
    const scope = meshProjectScope(projects, [`${directory}/`, directory, 'Atlas'])
    expect(scope).toEqual({ projectSource: 'workspace', projects: [{ id: 'a', name: 'Atlas' }], defaultProjectId: 'a' })
    expect(meshProjectScope(projects, [directory.toLowerCase()]).defaultProjectId).toBe(process.platform === 'win32' ? 'a' : undefined)
    expect(meshProjectScope(projects, [join(directory, '..'), `${directory}-dev`, 'Atlas']).projects).toEqual([])
  })

  it('空目录不猜项目，多目录不选第一个，失效的单群指定不回落', () => {
    expect(meshProjectScope(projects, [])).toEqual({ projectSource: 'none', projects: [] })
    const dirs = [directory, projects[1].directory]
    expect(meshProjectScope(projects, dirs)).toEqual({ projectSource: 'workspace', projects: [{ id: 'a', name: 'Atlas' }, { id: 'b', name: 'Atlas' }] })
    expect(meshProjectScope(projects, [directory], 'b')).toEqual({ projectSource: 'override', projects: [{ id: 'b', name: 'Atlas' }], defaultProjectId: 'b' })
    for (const id of ['c', 'missing'])
      expect(meshProjectScope(projects, dirs, id)).toEqual({ projectSource: 'override', projects: [] })
  })

  it('不向私聊、其他渠道或代码仓库套用 DS Bot 群范围', async () => {
    await expect(requireMeshProject(['ds-bot:c2c:dm:bot', 'qq:group:room:bot:group', 'feishu:group:room:bot:group', 'github:issue:1'], 'outside')).resolves.toBeUndefined()
  })
})
