import type { GitProvider } from '@/channel/git/types'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const tempRoot = resolve('.temp')
const previousHome = process.env.DSH_HOME
let isolatedHome = ''
let previousGitlabHost: string | null | undefined
let db: typeof import('@/database').db
let gitMod: typeof import('@/channel/git')

beforeAll(async () => {
  await mkdir(tempRoot, { recursive: true })
  isolatedHome = await mkdtemp(join(tempRoot, 'channel-git-registry-'))
  process.env.DSH_HOME = isolatedHome
  const { DSH_PLUGIN_HOME } = await import('@/config/paths')
  expect(resolve(DSH_PLUGIN_HOME)).toBe(join(isolatedHome, '.supermesh'))
  db = (await import('@/database')).db
  gitMod = await import('@/channel/git')
  const existing = await db.channel.findById('gitlab')
  previousGitlabHost = existing?.host
  if (existing && existing.host !== null)
    await db.updateTable('channel').set({ host: null }).where('id', '=', 'gitlab').execute()
})

afterAll(async () => {
  if (previousGitlabHost !== undefined && previousGitlabHost !== null)
    await db?.updateTable('channel').set({ host: previousGitlabHost }).where('id', '=', 'gitlab').execute()
  await db?.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  if (isolatedHome && dirname(isolatedHome) === tempRoot)
    await rm(isolatedHome, { recursive: true, force: true })
})

describe('git channel registry', () => {
  it('registers builtin GitHub and GitLab providers and validates git channel IDs', () => {
    expect(gitMod.listGitChannelIds()).toEqual(['github', 'gitlab'])
    expect(gitMod.listGitProviders().map(provider => provider.id)).toEqual(['github', 'gitlab'])
    expect(gitMod.getGitProvider('github')).toBe(gitMod.githubProvider)
    expect(gitMod.getGitProvider('gitlab')).toBe(gitMod.gitlabProvider)
    expect(gitMod.getGitProvider('bitbucket')).toBeUndefined()

    expect(gitMod.isGitChannelId('github')).toBe(true)
    expect(gitMod.isGitChannelId('gitlab')).toBe(true)
    expect(gitMod.isGitChannelId('feishu')).toBe(false)
    expect(gitMod.isGitChannelId('ds-bot')).toBe(false)
    expect(gitMod.isGitChannelId('bitbucket')).toBe(false)
    expect(gitMod.isGitChannelId('')).toBe(false)
  })

  it('maps provider capabilities via toChannelGitCapabilities and hasGitCapability', () => {
    expect(gitMod.toChannelGitCapabilities(gitMod.githubProvider)).toEqual({
      customHost: false,
      allowHttp: false,
      deviceAuth: true,
      tokenAuth: true,
      pollInterval: true,
    })
    expect(gitMod.toChannelGitCapabilities(gitMod.gitlabProvider)).toEqual({
      customHost: true,
      allowHttp: true,
      deviceAuth: false,
      tokenAuth: true,
      pollInterval: false,
    })

    const customCapabilityProvider: GitProvider = {
      ...gitMod.githubProvider,
      capabilities: ['custom_host', 'token_auth'],
    }
    expect(gitMod.toChannelGitCapabilities(customCapabilityProvider)).toEqual({
      customHost: true,
      allowHttp: false,
      deviceAuth: false,
      tokenAuth: true,
      pollInterval: false,
    })
    expect(gitMod.hasGitCapability(customCapabilityProvider.capabilities, 'custom_host')).toBe(true)
    expect(gitMod.hasGitCapability(customCapabilityProvider.capabilities, 'poll_interval')).toBe(false)
    expect(gitMod.hasGitCapability(gitMod.githubProvider.capabilities, 'review_stream')).toBe(true)
  })

  it('builds verification requests for registered git providers and rejects unsupported IDs', () => {
    const ghReq = gitMod.verificationRequest('github', new URL('https://github.com'), 'gh-tok')
    expect(ghReq.endpoint.toString()).toBe('https://api.github.com/user')
    expect(ghReq.headers.authorization).toBe('Bearer gh-tok')

    const glReq = gitMod.verificationRequest('gitlab', new URL('http://git.example.test'), 'gl-tok')
    expect(glReq.endpoint.toString()).toBe('http://git.example.test/api/v4/user')
    expect(glReq.headers['private-token']).toBe('gl-tok')

    expect(() => gitMod.verificationRequest('bitbucket' as never, new URL('https://bitbucket.org'), 'tok')).toThrow('channel_unsupported')
  })

  it('resolves git providers for GitHub and GitLab remotes including custom hosts', async () => {
    const ghHttps = await gitMod.resolveGitProviderForRemote('https://github.com/Owner/Repo.git')
    expect(ghHttps?.provider.id).toBe('github')
    expect(ghHttps?.target).toEqual({ site: 'https://github.com', repository: 'owner/repo' })

    const ghSsh = await gitMod.resolveGitProviderForRemote('git@github.com:org/app.git')
    expect(ghSsh?.provider.id).toBe('github')
    expect(ghSsh?.target).toEqual({ site: 'https://github.com', repository: 'org/app' })

    const glDefault = await gitMod.resolveGitProviderForRemote('https://gitlab.com/group/sub/project.git')
    expect(glDefault?.provider.id).toBe('gitlab')
    expect(glDefault?.target).toEqual({ site: 'https://gitlab.com', repository: 'group/sub/project' })

    const glCustom = await gitMod.resolveGitProviderForRemote('git@git.internal.test:team/repo.git', 'http://git.internal.test')
    expect(glCustom?.provider.id).toBe('gitlab')
    expect(glCustom?.target).toEqual({ site: 'http://git.internal.test', repository: 'team/repo' })

    expect(await gitMod.resolveGitProviderForRemote(null)).toBeNull()
    expect(await gitMod.resolveGitProviderForRemote('')).toBeNull()
    expect(await gitMod.resolveGitProviderForRemote('https://unknown.example.com/a/b.git')).toBeNull()
  })

  it('resolves git providers for GitHub slash/URL and GitLab colon/URL resources', async () => {
    const ghSlash = await gitMod.resolveGitProviderForResource('github/owner/repo/pull/1')
    expect(ghSlash?.provider.id).toBe('github')
    expect(ghSlash?.resource).toEqual({
      site: 'https://github.com',
      repository: 'owner/repo',
      kind: 'pull',
      number: 1,
    })

    const ghShort = await gitMod.resolveGitProviderForResource('github:owner/repo:issue:12')
    expect(ghShort?.provider.id).toBe('github')
    expect(ghShort?.resource).toEqual({
      site: 'https://github.com',
      repository: 'owner/repo',
      kind: 'issue',
      number: 12,
    })

    const glColon = await gitMod.resolveGitProviderForResource('gitlab:group/project:mr:9')
    expect(glColon?.provider.id).toBe('gitlab')
    expect(glColon?.resource).toEqual({
      site: 'https://gitlab.com',
      repository: 'group/project',
      kind: 'pull',
      number: 9,
    })

    const glUrl = await gitMod.resolveGitProviderForResource('https://gitlab.com/group/project/-/issues/7')
    expect(glUrl?.provider.id).toBe('gitlab')
    expect(glUrl?.resource).toEqual({
      site: 'https://gitlab.com',
      repository: 'group/project',
      kind: 'issue',
      number: 7,
    })

    const glSelfHosted = await gitMod.resolveGitProviderForResource(
      'http://git.internal.test/team/repo/-/merge_requests/5',
      'http://git.internal.test',
    )
    expect(glSelfHosted?.provider.id).toBe('gitlab')
    expect(glSelfHosted?.resource).toEqual({
      site: 'http://git.internal.test',
      repository: 'team/repo',
      kind: 'pull',
      number: 5,
    })

    expect(await gitMod.resolveGitProviderForResource('not-a-valid-git-resource')).toBeNull()
  })

  it('supports idempotent provider replacement via registerGitProvider without leaking global state', () => {
    const original = gitMod.getGitProvider('github')!
    const customOverride: GitProvider = {
      ...original,
      name: 'GitHub Override',
    }
    try {
      gitMod.registerGitProvider(customOverride)
      expect(gitMod.getGitProvider('github')?.name).toBe('GitHub Override')
      expect(gitMod.listGitChannelIds()).toEqual(['github', 'gitlab'])
    }
    finally {
      gitMod.registerGitProvider(original)
    }
    expect(gitMod.getGitProvider('github')).toBe(gitMod.githubProvider)
    expect(gitMod.listGitChannelIds()).toEqual(['github', 'gitlab'])
  })
})
