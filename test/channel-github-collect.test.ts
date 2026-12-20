import type { GitRequest, GitRunner } from '@/channel/git'
import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { createGitChannel, githubProvider } from '@/channel/git'
import { db } from '@/database'

const suffix = randomUUID().slice(0, 8)
const repository = `owner/collect-${suffix}`
const projectId = `collect-${suffix}`
const bot = `collect-bot-${suffix}`
const ticketId = `ticket-${suffix}`
const at = '2026-12-01T00:00:00.000Z'
const head = 'cf85275ad410509c3177a2fbb0d44f15e9aac067'
const ciThreadId = `github:${repository}:branch:main`

let issueUpdatedAt = at
let version = 1
const requests: GitRequest[] = []

const runner: GitRunner = {
  async request(request) {
    requests.push({ ...request, headers: request.headers ? { ...request.headers } : undefined })
    const { path, headers } = request
    if (path === 'user')
      return { id: 100, login: bot }
    if (path === `repos/${repository}`)
      return { id: 200, full_name: repository, default_branch: 'main' }
    const etag = (name: string) => `W/"${name}${version}"`
    const reply = (body: unknown, tag: string): unknown => request.withEtag
      ? { body, etag: tag, pollInterval: null, notModified: false }
      : body
    const untouched = (tag: string): unknown => request.withEtag
      ? { body: null, etag: tag, pollInterval: null, notModified: true }
      : { notModified: true }
    if (path.startsWith(`repos/${repository}/issues?`)) {
      const tag = etag('issues')
      if (headers?.['If-None-Match'] === tag)
        return untouched(tag)
      return reply([{ id: 11, number: 1, title: 'Issue 1', html_url: `https://github.com/${repository}/issues/1`, created_at: at, updated_at: issueUpdatedAt, state: 'open', user: { login: 'alice' } }], tag)
    }
    if (path.startsWith(`repos/${repository}/issues/comments?`)) {
      const tag = etag('comments')
      if (headers?.['If-None-Match'] === tag)
        return untouched(tag)
      return reply([], tag)
    }
    if (path === `repos/${repository}/commits/main`)
      return { sha: head }
    if (path.startsWith(`repos/${repository}/commits/${head}/check-runs?`))
      return { check_runs: [] }
    if (path.startsWith(`repos/${repository}/commits/${head}/status?`))
      return { sha: head, statuses: [] }
    throw new Error(`unexpected request: ${path}`)
  },
}

const channel = createGitChannel(githubProvider, runner)
const errors: string[] = []
function context() {
  return {
    channel: 'github' as const,
    projectId,
    scope: repository,
    baseline: at,
    environment: { providerId: '100', login: bot, repositoryId: '200', defaultBranch: 'main' },
    attempt: async (step: string, operation: () => Promise<unknown>) => {
      try {
        await operation()
      }
      catch (error) {
        errors.push(`${step}:${error instanceof Error ? error.message : String(error)}`)
      }
    },
    fail: (error: unknown, step?: string) => {
      errors.push(`${step}:${error instanceof Error ? error.message : String(error)}`)
    },
  }
}

const issueReads = () => requests.filter(request => request.path.startsWith(`repos/${repository}/issues?`))
const probeRequests = () => requests.filter(request => request.path === 'user' || request.path === `repos/${repository}`)
const ciReads = () => requests.filter(request => request.path.includes('/commits/'))

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({ id: `repo-${suffix}`, projectId, name: projectId, slug: suffix, workspaceId: `workspace-${suffix}`, directory: `/isolated/${suffix}`, remoteUrl: `https://github.com/${repository}`, defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at })
  await db.insertInto('channel_account').values({ id: `account-${suffix}`, channelId: 'github', role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).execute()
})

describe('gitHub 采集的配额收敛', () => {
  it('同一轮只 probe 一次，仓库级流在游标未动时带 If-None-Match，没人订阅就不轮询分支 CI', async () => {
    const count = () => ({ issues: issueReads().length, probes: probeRequests().length, ci: ciReads().length })
    await channel.collectProject(context())
    expect(errors).toEqual([])
    expect(count()).toEqual({ issues: 1, probes: 2, ci: 3 })
    expect(await db.thread.findById(ciThreadId)).toMatchObject({ kind: 'ci', projectId })
    const first = await db.sourceState.find('github', `${repository}:cursor:topics`)
    expect(JSON.parse(first!.value)).toMatchObject({ etag: 'W/"issues1"', etagSince: at })

    // 第二轮数据没变：两条流都发条件请求拿 304，probe 与分支 CI 都不再产生请求。
    await channel.collectProject(context())
    expect(errors).toEqual([])
    expect(issueReads()[1]!.headers).toMatchObject({ 'If-None-Match': 'W/"issues1"' })
    expect(count()).toEqual({ issues: 2, probes: 2, ci: 3 })

    // 数据变了：这一轮的条件请求正常拿到 200；游标前移后下一轮不再带旧 ETag，等新 ETag 落稳后才重新条件请求。
    version = 2
    issueUpdatedAt = '2026-12-01T01:00:00.000Z'
    await channel.collectProject(context())
    expect(issueReads()[2]!.headers?.['If-None-Match']).toBe('W/"issues1"')
    await channel.collectProject(context())
    expect(issueReads()[3]!.headers?.['If-None-Match']).toBeUndefined()
    await channel.collectProject(context())
    expect(issueReads()[4]!.headers).toMatchObject({ 'If-None-Match': 'W/"issues2"' })
    expect(errors).toEqual([])
  }, 30_000)

  it('probe 失败不进缓存，下一轮重新校验', async () => {
    const brokenId = `broken-${suffix}`
    await db.insertInto('project').values({ id: brokenId, name: brokenId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    await db.repository.createRepository({ id: `broken-repo-${suffix}`, projectId: brokenId, name: brokenId, slug: brokenId, workspaceId: `broken-workspace-${suffix}`, directory: `/isolated/broken-${suffix}`, remoteUrl: `https://github.com/owner/broken-${suffix}`, defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at })
    const before = requests.filter(request => request.path === 'user').length
    await expect(channel.probe(brokenId)).rejects.toThrow()
    await expect(channel.probe(brokenId)).rejects.toThrow()
    expect(requests.filter(request => request.path === 'user').length).toBe(before + 2)
  }, 30_000)

  it('票挂上分支 CI 话题后才恢复轮询', async () => {
    await db.ticket.create({ id: ticketId, projectId, channelId: 'github', title: '看 CI', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null })
    await db.ticketThread.link(ticketId, ciThreadId, at)
    await channel.collectProject(context())
    expect(ciReads().filter(request => request.path === `repos/${repository}/commits/main`)).toHaveLength(2)
    expect(errors).toEqual([])
  }, 30_000)
})
