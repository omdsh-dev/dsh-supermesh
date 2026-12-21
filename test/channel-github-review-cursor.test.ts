import type { GitRunner } from '@/channel/git'
import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { createGitChannel, githubProvider } from '@/channel/git'
import { db } from '@/database'
import { courier } from '@/service/courier'

const suffix = randomUUID().slice(0, 8)
const repository = `owner/review-${suffix}`
const projectId = `review-${suffix}`
const bot = `review-bot-${suffix}`
const ticketId = `ticket-${suffix}`
const threadId = `github:${repository}:7`
const prUrl = `https://github.com/${repository}/pull/7`
const head = 'cf85275ad410509c3177a2fbb0d44f15e9aac067'
const at = '2026-12-01T00:00:00.000Z'
const reviewedAt = '2026-12-01T00:05:00.000Z'
const reviewId = 6145676018

const runner: GitRunner = {
  async request(request) {
    const { path } = request
    const reply = (body: unknown, tag: string): unknown => request.withEtag
      ? { body, etag: tag, pollInterval: null, notModified: false }
      : body
    if (path === 'user')
      return { id: 100, login: bot }
    if (path === `repos/${repository}`)
      return { id: 200, full_name: repository, default_branch: 'main' }
    if (path.startsWith(`repos/${repository}/issues?`))
      return reply([], 'W/"issues"')
    if (path.startsWith(`repos/${repository}/issues/comments?`))
      return reply([], 'W/"comments"')
    if (path.startsWith(`repos/${repository}/pulls/7/reviews?`))
      return reply([{ id: reviewId, state: 'COMMENTED', body: 'LGTM', submitted_at: reviewedAt, user: { login: 'coderabbitai[bot]', type: 'Bot' }, html_url: `${prUrl}#pullrequestreview-${reviewId}` }], 'W/"reviews"')
    if (path.startsWith(`repos/${repository}/pulls/7/comments?`))
      return reply([], 'W/"review-comments"')
    if (path === `repos/${repository}/pulls/7`)
      return { number: 7, state: 'open', merged: false, updated_at: reviewedAt, html_url: prUrl, title: 'PR 7', head: { sha: head }, base: { ref: 'main', repo: { full_name: repository } } }
    if (path === `repos/${repository}/commits/main`)
      return { sha: head }
    if (path.includes('/check-runs'))
      return { check_runs: [] }
    if (path.includes('/status'))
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

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({ id: `repo-${suffix}`, projectId, name: projectId, slug: suffix, workspaceId: `workspace-${suffix}`, directory: `/isolated/${suffix}`, remoteUrl: `https://github.com/${repository}`, defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at })
  await db.insertInto('channel_account').values({ id: `account-${suffix}`, channelId: 'github', role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).execute()
  await db.thread.record({ id: threadId, channelId: 'github', refId: `${repository}:7`, kind: 'pull', title: 'PR 7', url: prUrl, createdAt: at, updatedAt: at, projectId, triage: 'claimed', triagedAt: at })
  await db.ticket.create({ id: ticketId, projectId, channelId: 'github', title: '修 PR', description: null, status: 'ready', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null })
  await db.ticketRepository.attachMany(ticketId, [`repo-${suffix}`], at)
  await db.ticketRepository.setPullRequest(ticketId, `repo-${suffix}`, prUrl, 'open', 'pending', at)
  await db.ticketThread.link(ticketId, threadId, at)
  // 基线决定本轮增量的起点；review 的 submitted_at 必须在它之后才会推动游标。
  await courier.record('github', repository, 'baseline', at)
})

describe('pR review 流的时间戳字段', () => {
  // GitHub 的 review 对象只有 submitted_at，没有 updated_at/created_at。
  // 统一取 updated_at 会让 timestamp(undefined) 抛 invalid_response，游标永远写不进去、每轮重读同一批 review。
  it('review 行只带 submitted_at 时按它推进游标，不再报 invalid_response', async () => {
    await channel.collectProject(context())
    expect(errors).toEqual([])
    const cursor = await db.sourceState.find('github', `${repository}:cursor:pull:7:reviews`)
    expect(cursor).toBeDefined()
    expect(JSON.parse(cursor!.value)).toMatchObject({ since: '2026-12-01T00:04:55.000Z' })
    expect(await db.trigger.findById(`${threadId}:review:${reviewId}`)).toMatchObject({ kind: 'comment', human: 0 })
  }, 30_000)
})
