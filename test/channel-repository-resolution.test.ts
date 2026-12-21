import type { GitRunner } from '@/channel/git'
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createGitChannel, GITHUB_SITE, githubProvider, gitlabProvider } from '@/channel/git'
import { db } from '@/database'

const at = '2026-12-10T02:09:25.000Z'

let previousGitLabChannel: { host: string | null, enabled: number } | undefined
const insertedProjects: string[] = []

async function addProject(input: { id: string, name: string, remoteUrl: string, enabled: number }): Promise<void> {
  insertedProjects.push(input.id)
  await db.insertInto('project').values({
    id: input.id,
    name: input.name,
    enabled: input.enabled,
    orchestratorSessionId: null,
    createdAt: at,
    updatedAt: at,
  }).execute()
  await db.repository.createRepository({
    id: `repo-${input.id}`,
    projectId: input.id,
    name: input.name,
    slug: input.id,
    workspaceId: `ws-${input.id}`,
    directory: `/isolated/${input.id}`,
    remoteUrl: input.remoteUrl,
    defaultBranch: null,
    sourceKind: 'clone',
    enabled: input.enabled,
    createdAt: at,
    updatedAt: at,
  })
}

const silentGhRunner: GitRunner = {
  async request(request) {
    throw new Error(`unexpected gh request: ${request.path}`)
  },
}

const silentGitLabRunner: GitRunner = {
  async request(request) {
    throw new Error(`unexpected gitlab request: ${request.path}`)
  },
}

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  previousGitLabChannel = await db.channel.findById('gitlab')
  if (!previousGitLabChannel)
    await db.insertInto('channel').values({ id: 'gitlab', name: 'GitLab', enabled: 1, host: 'https://gitlab.com', createdAt: at }).execute()
})

beforeEach(async () => {
  await db.updateTable('channel').set({ host: 'https://gitlab.com', enabled: 1 }).where('id', '=', 'gitlab').execute()
})

afterEach(async () => {
  for (const id of insertedProjects.splice(0))
    await db.deleteFrom('project').where('id', '=', id).execute()
})

afterAll(async () => {
  if (previousGitLabChannel)
    await db.updateTable('channel').set({ host: previousGitLabChannel.host, enabled: previousGitLabChannel.enabled }).where('id', '=', 'gitlab').execute()
  else
    await db.deleteFrom('channel').where('id', '=', 'gitlab').execute()
})

describe('gitHub projectForRepository 与 bindingProject 仓库解析', () => {
  it('共享仓库只在主组采集，次组工单仅在有效归属期间可投递', async () => {
    const suffix = randomUUID().slice(0, 8)
    const repo = `omdsh-dev/shared-${suffix}`
    const owner = await db.project.createProject({ id: `primary-${suffix}`, name: 'Primary', isGroup: 1, enabled: 1 })
    const member = await db.project.createProject({ id: `secondary-${suffix}`, name: 'Secondary', isGroup: 1, enabled: 1 })
    insertedProjects.push(member.id, owner.id)
    const repository = await db.repository.createRepository({
      id: `repo-${suffix}`,
      projectId: owner.id,
      name: 'Shared',
      slug: 'shared',
      directory: `/isolated/${suffix}`,
      remoteUrl: `https://github.com/${repo}`,
      sourceKind: 'clone',
      enabled: 1,
      createdAt: at,
      updatedAt: at,
    })
    await db.repository.move(repository.id, member.id)
    const channel = createGitChannel(githubProvider)
    expect(await channel.scopesOf(owner)).toEqual([repo])
    expect(await channel.scopesOf(member)).toEqual([])
    const second = `omdsh-dev/second-${suffix}`
    for (const [slug, remoteUrl, enabled] of [
      ['second', `https://github.com/${second}`, 1],
      ['disabled', `https://github.com/omdsh-dev/disabled-${suffix}`, 0],
      ['gitlab', `https://gitlab.com/${second}`, 1],
    ] as const) {
      await db.repository.createRepository({
        id: `${slug}-${suffix}`,
        projectId: owner.id,
        name: slug,
        slug,
        remoteUrl,
        enabled,
        directory: `/isolated/${slug}-${suffix}`,
        sourceKind: 'clone',
        createdAt: at,
        updatedAt: at,
      })
    }
    expect((await channel.scopesOf(owner)).sort()).toEqual([repo, second].sort())
    expect(await channel.bindingProject(GITHUB_SITE, repo)).toBe(owner.id)
    expect((await channel.projectForRepository(repo)).id).toBe(owner.id)
    expect((await channel.projectForRepository(repo, GITHUB_SITE, member.id)).id).toBe(member.id)
    await db.repository.move(repository.id, null, {}, member.id)
    await expect(channel.projectForRepository(repo, GITHUB_SITE, member.id)).rejects.toThrow('scope_denied')
  })

  it('同仓库存在派工 worktree 留下的多条已禁用项目行时只匹配唯一启用项目', async () => {
    const suffix = randomUUID().slice(0, 8)
    const repo = `omdsh-dev/supermesh-${suffix}`
    const remoteUrl = `https://github.com/${repo}`
    const formalId = `gh-formal-${suffix}`
    await addProject({ id: formalId, name: 'DSH Supermesh', remoteUrl, enabled: 1 })
    await addProject({ id: `gh-disabled-a-${suffix}`, name: 'fix-project-session-reuse', remoteUrl, enabled: 0 })
    await addProject({ id: `gh-disabled-b-${suffix}`, name: 'fix-trigger-source-display', remoteUrl: `${remoteUrl}.git`, enabled: 0 })

    const channel = createGitChannel(githubProvider, silentGhRunner)
    expect((await channel.projectForRepository(repo)).id).toBe(formalId)
    expect(await channel.bindingProject(GITHUB_SITE, repo)).toBe(formalId)
  })

  it('同仓库存在多个启用项目时仍按 ambiguous_repository 拒绝，不猜测', async () => {
    const suffix = randomUUID().slice(0, 8)
    const repo = `omdsh-dev/ambiguous-${suffix}`
    const remoteUrl = `https://github.com/${repo}`
    await addProject({ id: `gh-dup-a-${suffix}`, name: 'Formal A', remoteUrl, enabled: 1 })
    await addProject({ id: `gh-dup-b-${suffix}`, name: 'Formal B', remoteUrl: `${remoteUrl}.git`, enabled: 1 })

    const channel = createGitChannel(githubProvider, silentGhRunner)
    await expect(channel.projectForRepository(repo)).rejects.toThrow('ambiguous_repository')
    expect(await channel.bindingProject(GITHUB_SITE, repo)).toBeNull()
  })

  it('同仓库只剩已禁用项目行或无项目时退化为 unknown_repository', async () => {
    const suffix = randomUUID().slice(0, 8)
    const disabledRepo = `omdsh-dev/disabled-${suffix}`
    await addProject({ id: `gh-only-disabled-${suffix}`, name: 'Disabled', remoteUrl: `https://github.com/${disabledRepo}`, enabled: 0 })

    const channel = createGitChannel(githubProvider, silentGhRunner)
    await expect(channel.projectForRepository(disabledRepo)).rejects.toThrow('unknown_repository')
    await expect(channel.projectForRepository(`omdsh-dev/missing-${suffix}`)).rejects.toThrow('unknown_repository')
    expect(await channel.bindingProject(GITHUB_SITE, disabledRepo)).toBeNull()
  })

  it('旧名只剩已禁用行时仍跟随改名重定向，解析到新名下的启用项目', async () => {
    const suffix = randomUUID().slice(0, 8)
    const oldRepo = `omdsh-dev/old-${suffix}`
    const newRepo = `omdsh-dev/new-${suffix}`
    const newId = `gh-new-${suffix}`
    await addProject({ id: `gh-old-${suffix}`, name: 'Old', remoteUrl: `https://github.com/${oldRepo}`, enabled: 0 })
    await addProject({ id: newId, name: 'New', remoteUrl: `https://github.com/${newRepo}`, enabled: 1 })

    const channel = createGitChannel(githubProvider, {
      async request(request) {
        if (request.path === `repos/${oldRepo}`)
          return { full_name: newRepo }
        throw new Error(`unexpected gh request: ${request.path}`)
      },
    })
    expect((await channel.projectForRepository(oldRepo)).id).toBe(newId)
  })
})

describe('gitLab projectForRepository 与 bindingProject 仓库解析', () => {
  it('同仓库存在多条已禁用项目行时只匹配唯一启用项目，不再按 available 口径报 ambiguous_repository', async () => {
    const suffix = randomUUID().slice(0, 8)
    const repoPath = `group/sub/project-${suffix}`
    const remoteUrl = `https://gitlab.com/${repoPath}`
    const formalId = `gl-formal-${suffix}`
    await addProject({ id: formalId, name: 'GitLab Formal', remoteUrl, enabled: 1 })
    await addProject({ id: `gl-disabled-a-${suffix}`, name: 'fix-a', remoteUrl, enabled: 0 })
    await addProject({ id: `gl-disabled-b-${suffix}`, name: 'fix-b', remoteUrl: `${remoteUrl}.git`, enabled: 0 })

    const channel = createGitChannel(gitlabProvider, silentGitLabRunner)
    expect((await channel.projectForRepository(remoteUrl)).id).toBe(formalId)
    expect(await channel.bindingProject('https://gitlab.com', repoPath)).toBe(formalId)
  })

  it('同仓库存在多个启用项目时仍按 ambiguous_repository 拒绝，不猜测', async () => {
    const suffix = randomUUID().slice(0, 8)
    const repoPath = `group/ambiguous-${suffix}`
    const remoteUrl = `https://gitlab.com/${repoPath}`
    await addProject({ id: `gl-dup-a-${suffix}`, name: 'GitLab A', remoteUrl, enabled: 1 })
    await addProject({ id: `gl-dup-b-${suffix}`, name: 'GitLab B', remoteUrl: `${remoteUrl}.git`, enabled: 1 })

    const channel = createGitChannel(gitlabProvider, silentGitLabRunner)
    await expect(channel.projectForRepository(remoteUrl)).rejects.toThrow('ambiguous_repository')
    expect(await channel.bindingProject('https://gitlab.com', repoPath)).toBeNull()
  })
})
