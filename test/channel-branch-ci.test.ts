import type { Selectable } from 'kysely'
import type { GitHubCiRemote } from '@/channel/git'
import type { DB } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { githubCi as ci } from '@/channel/git'
import { db } from '@/database'

const suffix = randomUUID().slice(0, 8)
const projectId = `gate-${suffix}`
const repository = `owner/gate-${suffix}`
const ref = `${repository}:branch:main`
const threadId = `github:${ref}`
const ticketId = `gate-ticket-${suffix}`
const at = '2026-12-01T00:00:00.000Z'
const head = 'cf85275ad410509c3177a2fbb0d44f15e9aac067'

let project: Selectable<DB['project']>
const requests: string[] = []

const remote: GitHubCiRemote = {
  project: async () => project,
  probe: async () => ({ providerId: '1', login: 'gate-bot', repositoryId: '2', defaultBranch: 'main' }),
  request: async (_site, path) => {
    requests.push(path)
    if (path.includes('/check-runs?'))
      return { check_runs: [] }
    if (path.includes('/status?'))
      return { sha: head, statuses: [] }
    if (path.startsWith(`repos/${repository}/commits/`))
      return { sha: head }
    throw new Error(`unexpected request: ${path}`)
  },
}

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({ id: `repo-${suffix}`, projectId, name: projectId, slug: suffix, workspaceId: `workspace-${suffix}`, directory: `/isolated/gate-${suffix}`, remoteUrl: `https://github.com/${repository}`, defaultBranch: null, sourceKind: 'clone', enabled: 1, createdAt: at, updatedAt: at })
  project = (await db.project.findById(projectId))!
})

beforeEach(() => {
  requests.length = 0
})

describe('gitHub 分支 CI 的订阅闸', () => {
  it('升级前只落过基线、没建话题的分支补建话题但不重复轮询', async () => {
    await db.ciWatch.recordRevision({ id: `github:${ref}`, channelId: 'github', kind: 'branch', ref, fingerprint: 'legacy', head: null, updatedAt: at })
    await ci.branch(remote, projectId, 'main')
    expect(requests).toEqual([])
    expect(await db.thread.findById(threadId)).toMatchObject({ kind: 'ci', projectId })
  })

  it('没有基线时先跑一次基线并建好订阅入口', async () => {
    await ci.branch(remote, projectId, 'release')
    expect(requests.map(path => path.split('?')[0])).toEqual([
      `repos/${repository}/commits/release`,
      `repos/${repository}/commits/${head}/check-runs`,
      `repos/${repository}/commits/${head}/status`,
    ])
    expect(await db.thread.findById(`github:${repository}:branch:release`)).toMatchObject({ kind: 'ci', projectId })
  })

  it('挂了活票的默认分支恢复轮询，没人订阅后再次跳过', async () => {
    await db.ticket.create({ id: ticketId, projectId, channelId: 'github', title: '看 CI', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null })
    await db.ticketThread.link(ticketId, threadId, at)
    await ci.branch(remote, projectId, 'main')
    expect(requests[0]).toContain(`repos/${repository}/commits/main`)

    await db.ticket.update(ticketId, { status: 'done', updatedAt: at })
    requests.length = 0
    await ci.branch(remote, projectId, 'main')
    expect(requests).toEqual([])
  })
})
