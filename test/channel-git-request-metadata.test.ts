import type { GitRequest, GitRunner } from '@/channel/git'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createGitChannel, githubProvider, gitlabProvider } from '@/channel/git'
import { db } from '@/database'

const suffix = randomUUID().slice(0, 8)
const at = '2026-12-01T00:00:00.000Z'

describe('gitChannel.requestMetadata 元数据判别', () => {
  const partial: GitRunner = {
    async request(request: GitRequest): Promise<unknown> {
      if (request.path.startsWith('projects/partial/issues')) {
        if (!request.withEtag)
          return [{ id: 1 }]
        if (request.headers?.['if-none-match'] === 'W/"partial"')
          return { body: null, etag: 'W/"partial"', notModified: true }
        return { body: [{ id: 1, title: 'partial' }], etag: 'W/"partial"' }
      }
      if (request.path === 'user' && request.withEtag)
        return { id: 7, login: 'raw-user' }
      throw new Error(`unexpected request: ${request.path}`)
    },
  }
  const channel = createGitChannel(gitlabProvider, partial)

  it('已封装但缺 notModified 等可选字段的响应不再被二次包裹，裸响应兜底仍保留', async () => {
    await expect(channel.requestMetadata('https://gitlab.example.com', 'projects/partial/issues')).resolves.toEqual({
      body: [{ id: 1, title: 'partial' }],
      etag: 'W/"partial"',
      pollInterval: null,
      oauthScopes: undefined,
      notModified: false,
    })
    await expect(channel.pages('https://gitlab.example.com', 'projects/partial/issues', undefined, { since: at })).resolves.toEqual({
      rows: [{ id: 1, title: 'partial' }],
      etag: 'W/"partial"',
      notModified: false,
    })
    await expect(channel.pages('https://gitlab.example.com', 'projects/partial/issues', undefined, { since: at, etag: 'W/"partial"' })).resolves.toEqual({
      rows: [],
      etag: 'W/"partial"',
      notModified: true,
    })
    await expect(channel.requestMetadata('https://gitlab.example.com', 'user')).resolves.toEqual({
      body: { id: 7, login: 'raw-user' },
      etag: null,
      pollInterval: null,
      oauthScopes: undefined,
      notModified: false,
    })
  }, 30_000)

  it('gitHub verify 完整元数据仍读取 oauthScopes 并写入 token_scopes', async () => {
    const projectId = `gh-scopes-${suffix}`
    const repository = `owner/scopes-${suffix}`
    const bot = `gh-bot-${suffix}`
    const scope = `https://github.com/${repository}`
    const previousChannel = await db.channel.findById('github')
    const previousTokenScopes = await db.sourceState.find('github', 'token_scopes')
    if (previousChannel)
      await db.updateTable('channel').set({ enabled: 1 }).where('id', '=', 'github').execute()
    else
      await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
    await db.insertInto('channel_account').values({ id: `gh-account-${suffix}`, channelId: 'github', role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).execute()
    const runner: GitRunner = {
      async request(request: GitRequest): Promise<unknown> {
        if (request.path === 'user' && request.withEtag) {
          return {
            body: { id: 100, login: bot },
            etag: null,
            pollInterval: 30,
            oauthScopes: 'repo, read:org',
            notModified: false,
          }
        }
        if (request.path === `repos/${repository}`)
          return { id: 200, full_name: repository, default_branch: 'main' }
        throw new Error(`unexpected request: ${request.path}`)
      },
    }
    const github = createGitChannel(githubProvider, runner)
    try {
      await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, isGroup: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
      await db.repository.createRepository({
        id: `repo-${suffix}`,
        projectId,
        name: projectId,
        slug: suffix,
        workspaceId: `workspace-${suffix}`,
        directory: `/isolated/${suffix}`,
        remoteUrl: scope,
        defaultBranch: null,
        sourceKind: 'clone',
        enabled: 1,
        createdAt: at,
        updatedAt: at,
      })
      await expect(github.probe(projectId)).resolves.toMatchObject({ login: bot, repositoryId: '200' })
      expect((await db.sourceState.find('github', 'token_scopes'))?.value).toBe('repo, read:org')
    }
    finally {
      await db.deleteFrom('source_state').where('channelId', '=', 'github').where('name', 'like', `${scope}:%`).execute()
      if (previousTokenScopes)
        await db.sourceState.set('github', 'token_scopes', previousTokenScopes.value, previousTokenScopes.updatedAt)
      else
        await db.sourceState.remove('github', 'token_scopes')
      await db.deleteFrom('repository').where('id', '=', `repo-${suffix}`).execute()
      await db.deleteFrom('project').where('id', '=', projectId).execute()
      await db.deleteFrom('channel_account').where('id', '=', `gh-account-${suffix}`).execute()
      if (previousChannel)
        await db.updateTable('channel').set({ enabled: previousChannel.enabled }).where('id', '=', 'github').execute()
      else
        await db.deleteFrom('channel').where('id', '=', 'github').execute()
    }
  }, 30_000)
})
