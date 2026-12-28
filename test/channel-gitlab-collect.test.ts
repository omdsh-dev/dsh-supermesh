import type { CredentialInfo, CredentialKey, CredentialRecord, CredentialRecordEntry, CredentialRecordInfo, CredentialRef, ResolvedCredential } from '@deepseek-ai/dsh-credentials'
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { GitRequest } from '@/channel/git'
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { CredentialProvider } from '@deepseek-ai/dsh-credentials'
import { WebServer } from '@deepseek-ai/dsh-host-webserver'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { recordThread } from '@/channel/_shared/thread'
import { createGitChannel, FetchGitLabRunner, gitlabProvider } from '@/channel/git'
import { db } from '@/database'
import { server } from '@/server'
import { git } from '@/service/git'

const suffix = randomUUID().slice(0, 8)
const repository = `group/collect-${suffix}`
const projectId = `gitlab-collect-${suffix}`
const bot = `gitlab-bot-${suffix}`
const token = `gitlab-test-token-${suffix}`
const holdChannel = `gitlab-hold-${suffix}`
const at = '2026-12-01T00:00:00.000Z'

class MemoryCredentialProvider extends CredentialProvider {
  private readonly references = new Map<string, string>()
  private readonly records = new Map<CredentialKey, CredentialRecord>()

  async resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined> {
    const value = this.references.get(ref)
    return value ? { value, source: 'file' } : undefined
  }

  async describe(ref: CredentialRef): Promise<CredentialInfo> {
    return this.references.has(ref)
      ? { configured: true, source: 'file', writable: true }
      : { configured: false, writable: true }
  }

  async set(ref: CredentialRef, value: string): Promise<void> {
    if (!value)
      throw new TypeError('empty credential')
    this.references.set(ref, value)
    this.notifyUpdated(ref)
  }

  async unset(ref: CredentialRef): Promise<void> {
    this.references.delete(ref)
    this.notifyUpdated(ref)
  }

  async readRecord(key: CredentialKey): Promise<CredentialRecord | undefined> {
    return this.records.get(key)
  }

  async describeRecord(key: CredentialKey): Promise<CredentialRecordInfo> {
    const record = this.records.get(key)
    return record ? { configured: true, kind: record.kind, writable: true } : { configured: false, writable: true }
  }

  async listRecords(): Promise<readonly CredentialRecordEntry[]> {
    return [...this.records].map(([key, record]) => ({ key, kind: record.kind }))
  }

  async modifyRecord(key: CredentialKey, mutate: (current: CredentialRecord | undefined) => Promise<CredentialRecord | undefined>): Promise<CredentialRecord | undefined> {
    const next = await mutate(this.records.get(key))
    if (next)
      this.records.set(key, next)
    return next ?? this.records.get(key)
  }

  async deleteRecord(key: CredentialKey): Promise<void> {
    this.records.delete(key)
  }
}

interface LoggedRequest {
  method: string
  pathname: string
  query: Record<string, string>
  headers: IncomingHttpHeaders
  status: number
  body?: unknown
}

const requests: LoggedRequest[] = []
const fixture = {
  issueVersion: 1,
  pullVersion: 1,
  issueNotesVersion: 1,
  pullNotesVersion: 1,
  issueUpdatedAt: at,
  pullUpdatedAt: at,
  pullNotesOverride: null as unknown[] | null,
  discussions: [] as unknown[],
}

const issueTag = () => `W/"issues-${fixture.issueVersion}"`
const pullTag = () => `W/"pulls-${fixture.pullVersion}"`
const issueNotesTag = () => `W/"notes-issue-${fixture.issueNotesVersion}"`
const pullNotesTag = () => `W/"notes-pull-${fixture.pullNotesVersion}"`

let site = ''
let httpServer: Server
let host: Context
let disposeServer: (() => void) | undefined
let repoDirectory = ''
let previousGitlab: { host: string | null, enabled: number } | undefined
let heldThreads: string[] = []
const channel = createGitChannel(gitlabProvider, new FetchGitLabRunner())

function basePath() {
  return `/api/v4/projects/${encodeURIComponent(repository)}`
}

function issueRow() {
  return {
    id: 11,
    iid: 1,
    title: 'GitLab issue',
    description: 'issue body',
    state: 'opened',
    web_url: `${site}/${repository}/-/issues/1`,
    created_at: at,
    updated_at: fixture.issueUpdatedAt,
    author: { id: 5, username: 'alice', name: 'Alice' },
    system: false,
  }
}

function mergeRequestRow() {
  return {
    id: 22,
    iid: 2,
    title: 'GitLab merge request',
    description: 'merge request body',
    state: 'opened',
    source_branch: 'feature',
    target_branch: 'main',
    web_url: `${site}/${repository}/-/merge_requests/2`,
    created_at: at,
    updated_at: fixture.pullUpdatedAt,
    author: { id: 6, username: 'bob', name: 'Bob' },
    system: false,
  }
}

function issueNoteRow() {
  return {
    id: 101,
    body: `issue note v${fixture.issueNotesVersion}`,
    author: { id: 5, username: 'alice', name: 'Alice' },
    created_at: at,
    updated_at: at,
    system: false,
    noteable_iid: 1,
    noteable_type: 'Issue',
    web_url: `${site}/${repository}/-/issues/1#note_101`,
  }
}

function pullNoteRow() {
  return {
    id: 102,
    body: `merge request note v${fixture.pullNotesVersion}`,
    author: { id: 6, username: 'bob', name: 'Bob' },
    created_at: at,
    updated_at: at,
    system: false,
    noteable_iid: 2,
    noteable_type: 'MergeRequest',
    web_url: `${site}/${repository}/-/merge_requests/2#note_102`,
  }
}

function json(entry: LoggedRequest, response: ServerResponse, status: number, payload: unknown, headers: Record<string, string> = {}): void {
  entry.status = status
  response.writeHead(status, { 'content-type': 'application/json', ...headers })
  response.end(JSON.stringify(payload))
}

function conditional(entry: LoggedRequest, request: IncomingMessage, response: ServerResponse, tag: string, payload: () => unknown): void {
  if (request.headers['if-none-match'] === tag) {
    entry.status = 304
    response.writeHead(304, { etag: tag })
    response.end()
    return
  }
  json(entry, response, 200, payload(), { etag: tag })
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? '/', site || 'http://127.0.0.1')
  const entry: LoggedRequest = {
    method: request.method ?? 'GET',
    pathname: url.pathname,
    query: Object.fromEntries(url.searchParams),
    headers: request.headers,
    status: 0,
  }
  requests.push(entry)
  if (request.headers['private-token'] !== token) {
    json(entry, response, 401, { message: '401 Unauthorized' })
    return
  }
  const base = basePath()
  if (request.method === 'GET' && url.pathname === '/api/v4/user') {
    json(entry, response, 200, { id: 77, username: bot, name: 'GitLab Bot', state: 'active' })
    return
  }
  if (request.method === 'GET' && url.pathname === base) {
    json(entry, response, 200, {
      id: 9001,
      path_with_namespace: repository,
      web_url: `${site}/${repository}`,
      default_branch: 'main',
    })
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/issues` && url.searchParams.get('state') === 'all') {
    conditional(entry, request, response, issueTag(), () => [issueRow()])
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/merge_requests` && url.searchParams.get('state') === 'all') {
    conditional(entry, request, response, pullTag(), () => [mergeRequestRow()])
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/merge_requests` && url.searchParams.get('state') === 'opened') {
    json(entry, response, 200, [mergeRequestRow()])
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/issues/1/notes`) {
    conditional(entry, request, response, issueNotesTag(), () => [issueNoteRow()])
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/merge_requests/2/notes` && fixture.pullNotesOverride) {
    json(entry, response, 200, fixture.pullNotesOverride)
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/merge_requests/2/notes`) {
    conditional(entry, request, response, pullNotesTag(), () => [pullNoteRow()])
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/merge_requests/2/discussions`) {
    json(entry, response, 200, fixture.discussions)
    return
  }
  if (request.method === 'POST' && url.pathname === `${base}/merge_requests/2/discussions/discussion-abc/notes`) {
    const chunks: Buffer[] = []
    for await (const chunk of request)
      chunks.push(Buffer.from(chunk))
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { body?: string }
    entry.body = parsed
    const id = 2001
    json(entry, response, 201, {
      id,
      body: parsed.body ?? '',
      author: { id: 77, username: bot },
      created_at: at,
      updated_at: at,
      noteable_iid: 2,
      noteable_type: 'MergeRequest',
      web_url: `${site}/${repository}/-/merge_requests/2#note_${id}`,
    })
    return
  }
  if (request.method === 'GET' && url.pathname === `${base}/pipelines`) {
    json(entry, response, 200, [])
    return
  }
  json(entry, response, 404, { message: `unexpected ${request.method} ${url.pathname}${url.search}` })
}

const issueReads = () => requests.filter(request => request.pathname === `${basePath()}/issues`)
const pullReads = () => requests.filter(request => request.pathname === `${basePath()}/merge_requests` && request.query.state === 'all')
const issueNoteReads = () => requests.filter(request => request.pathname === `${basePath()}/issues/1/notes`)
const pullNoteReads = () => requests.filter(request => request.pathname === `${basePath()}/merge_requests/2/notes`)

async function cursor(name: string) {
  const row = await db.sourceState.find('gitlab', `${site}/${repository}:cursor:${name}`)
  expect(row, `cursor ${name}`).toBeDefined()
  return JSON.parse(row!.value) as { since: string, etag?: string, through?: string, signature?: string }
}

beforeAll(async () => {
  httpServer = createServer(handle)
  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject)
    httpServer.listen(0, '127.0.0.1', () => resolve())
  })
  site = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`
  host = new Context()
  await host.plugin(WebServer, { host: '127.0.0.1', port: 0 }).await()
  await host.plugin(MemoryCredentialProvider).await()
  disposeServer = server(host, {
    admit: () => {
      throw new Error('unused')
    },
  })
  await git.storeCredential('gitlab', token)
  const previous = await db.channel.findById('gitlab')
  if (previous) {
    previousGitlab = { host: previous.host, enabled: previous.enabled }
    await db.updateTable('channel').set({ host: site, enabled: 1 }).where('id', '=', 'gitlab').execute()
  }
  else {
    await db.insertInto('channel').values({ id: 'gitlab', name: 'GitLab', enabled: 1, host: site, createdAt: at }).execute()
  }
  await db.insertInto('channel_account').values({ id: `gitlab-account-${suffix}`, channelId: 'gitlab', role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).execute()
  heldThreads = (await db.thread.listByChannel('gitlab')).map(thread => thread.id)
  if (heldThreads.length) {
    await db.insertInto('channel').values({ id: holdChannel, name: 'GitLab held', enabled: 0, host: null, createdAt: at }).execute()
    await db.updateTable('thread').set({ channelId: holdChannel }).where('id', 'in', heldThreads).execute()
  }
  const tempRoot = resolve('.temp')
  mkdirSync(tempRoot, { recursive: true })
  const repoPath = join(tempRoot, `${projectId}-${suffix}`)
  mkdirSync(repoPath, { recursive: true })
  repoDirectory = realpathSync(repoPath)
  execFileSync('git', ['init', repoDirectory], { stdio: 'ignore' })
  execFileSync('git', ['-C', repoDirectory, 'remote', 'add', 'origin', `${site}/${repository}.git`], { stdio: 'ignore' })
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, isGroup: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({
    id: `repo-${suffix}`,
    projectId,
    name: projectId,
    slug: suffix,
    workspaceId: `workspace-${suffix}`,
    directory: repoDirectory,
    remoteUrl: `${site}/${repository}`,
    defaultBranch: null,
    sourceKind: 'clone',
    enabled: 1,
    createdAt: at,
    updatedAt: at,
  })
})

beforeEach(() => {
  Object.assign(fixture, {
    issueVersion: 1,
    pullVersion: 1,
    issueNotesVersion: 1,
    pullNotesVersion: 1,
    issueUpdatedAt: at,
    pullUpdatedAt: at,
    pullNotesOverride: null,
    discussions: [],
  })
  requests.length = 0
})

afterAll(async () => {
  try {
    const scope = `${site}/${repository}`
    const threadIds = (await db.thread.listByChannel('gitlab')).filter(thread => thread.refId.startsWith(`${scope}:`)).map(thread => thread.id)
    if (threadIds.length) {
      const links = await db.selectFrom('trigger_thread').select(['triggerId']).where('threadId', 'in', threadIds).execute()
      const triggerIds = [...new Set(links.map(link => link.triggerId))]
      if (triggerIds.length) {
        await db.deleteFrom('trigger_disposition').where('triggerId', 'in', triggerIds).execute()
        await db.deleteFrom('trigger_route').where('triggerId', 'in', triggerIds).execute()
        await db.deleteFrom('trigger_fanout').where('triggerId', 'in', triggerIds).execute()
        await db.deleteFrom('trigger_handback').where('triggerId', 'in', triggerIds).execute()
        await db.deleteFrom('trigger_thread').where('triggerId', 'in', triggerIds).execute()
        await db.deleteFrom('trigger').where('id', 'in', triggerIds).execute()
      }
      await db.deleteFrom('trigger_thread').where('threadId', 'in', threadIds).execute()
      await db.deleteFrom('thread').where('id', 'in', threadIds).execute()
    }
    if (heldThreads.length) {
      await db.updateTable('thread').set({ channelId: 'gitlab' }).where('id', 'in', heldThreads).execute()
      await db.deleteFrom('channel').where('id', '=', holdChannel).execute()
    }
    await db.deleteFrom('source_state').where('channelId', '=', 'gitlab').where(eb => eb.or([
      eb('name', 'like', `${scope}:%`),
      eb('name', '=', `${projectId}:collection_status`),
    ])).execute()
    await db.deleteFrom('repository').where('id', '=', `repo-${suffix}`).execute()
    await db.deleteFrom('project').where('id', '=', projectId).execute()
    await db.deleteFrom('channel_account').where('id', '=', `gitlab-account-${suffix}`).execute()
    if (previousGitlab)
      await db.updateTable('channel').set(previousGitlab).where('id', '=', 'gitlab').execute()
    else
      await db.deleteFrom('channel').where('id', '=', 'gitlab').execute()
  }
  finally {
    disposeServer?.()
    await host?.fiber.dispose()
    if (httpServer) {
      httpServer.closeAllConnections()
      await new Promise<void>(resolve => httpServer.close(() => resolve()))
    }
    if (repoDirectory && resolve(repoDirectory).startsWith(`${resolve('.temp')}`))
      rmSync(repoDirectory, { recursive: true, force: true })
  }
})

describe('gitLab 真实 FetchGitLabRunner 采集联动', () => {
  it('200 与 304 返回完整元数据，requestMetadata 与 pages 保留数组、etag 和 notModified', async () => {
    const runner = new FetchGitLabRunner()
    const path = `projects/${encodeURIComponent(repository)}/issues?state=all&scope=all`
    const initial: GitRequest = { site, method: 'GET', path, withEtag: true }
    await expect(runner.request(initial)).resolves.toEqual({
      body: [issueRow()],
      etag: 'W/"issues-1"',
      pollInterval: null,
      oauthScopes: null,
      notModified: false,
    })
    await expect(runner.request({ ...initial, headers: { 'if-none-match': 'W/"issues-1"' } })).resolves.toEqual({
      body: null,
      etag: 'W/"issues-1"',
      pollInterval: null,
      oauthScopes: null,
      notModified: true,
    })
    await expect(channel.requestMetadata(site, path)).resolves.toEqual({
      body: [issueRow()],
      etag: 'W/"issues-1"',
      pollInterval: null,
      oauthScopes: null,
      notModified: false,
    })
    const cached = await channel.requestMetadata(site, path, undefined, { 'if-none-match': 'W/"issues-1"' })
    expect(cached).toEqual({
      body: null,
      etag: 'W/"issues-1"',
      pollInterval: null,
      oauthScopes: null,
      notModified: true,
    })
    const collection = `${path}&order_by=updated_at&sort=asc`
    await expect(channel.pages(site, collection, undefined, { since: '1970-01-01T00:00:00.000Z' })).resolves.toEqual({
      rows: [issueRow()],
      etag: 'W/"issues-1"',
      notModified: false,
    })
    await expect(channel.pages(site, collection, undefined, { since: '1970-01-01T00:00:00.000Z', etag: 'W/"issues-1"' })).resolves.toEqual({
      rows: [],
      etag: 'W/"issues-1"',
      notModified: true,
    })
    expect(issueReads().map(request => request.status)).toEqual([200, 304, 200, 304, 200, 304])
    expect(issueReads().at(-1)?.headers['if-none-match']).toBe('W/"issues-1"')
    expect(issueReads().every(request => request.headers['private-token'] === token)).toBe(true)
  }, 30_000)

  it('collect() 通过真实 runner 采集 issues、MR 和 notes，304 续用 ETag 且数据变化后游标推进', async () => {
    const first = await channel.collect(projectId)
    expect(first).toEqual({ projectId, ok: true })
    const threads = (await db.thread.listByChannel('gitlab')).filter(thread => thread.refId.startsWith(`${site}/${repository}:`))
    expect(threads.map(thread => [thread.refId, thread.kind])).toEqual([
      [`${site}/${repository}:issue:1`, 'issue'],
      [`${site}/${repository}:pull:2`, 'pull'],
    ])
    const initial = {
      issue: await cursor('issue'),
      pull: await cursor('pull'),
      issueNotes: await cursor('notes:issue:1'),
      pullNotes: await cursor('notes:pull:2'),
    }
    expect(initial.issue).toMatchObject({ etag: 'W/"issues-1"' })
    expect(initial.pull).toMatchObject({ etag: 'W/"pulls-1"' })
    expect(initial.issueNotes).toMatchObject({ etag: 'W/"notes-issue-1"' })
    expect(initial.pullNotes).toMatchObject({ etag: 'W/"notes-pull-1"' })

    expect(issueReads()).toHaveLength(1)
    expect(issueReads()[0]).toMatchObject({ status: 200, query: { state: 'all', scope: 'all', order_by: 'updated_at', sort: 'asc', updated_after: '1970-01-01T00:00:00.000Z', per_page: '100', page: '1' } })
    expect(issueReads()[0]!.headers['if-none-match']).toBeUndefined()
    expect(pullReads()).toHaveLength(1)
    expect(pullReads()[0]).toMatchObject({ status: 200, query: { state: 'all', scope: 'all', order_by: 'updated_at', sort: 'asc', updated_after: '1970-01-01T00:00:00.000Z', per_page: '100', page: '1' } })
    expect(pullReads()[0]!.headers['if-none-match']).toBeUndefined()
    expect(issueNoteReads()).toHaveLength(1)
    expect(issueNoteReads()[0]).toMatchObject({ status: 200, query: { sort: 'asc', order_by: 'updated_at', per_page: '100', page: '1' } })
    expect(pullNoteReads()).toHaveLength(1)
    expect(pullNoteReads()[0]).toMatchObject({ status: 200, query: { sort: 'asc', order_by: 'updated_at', per_page: '100', page: '1' } })

    const beforeSteady = requests.length
    const second = await channel.collect(projectId)
    expect(second).toEqual({ projectId, ok: true })
    const steady = requests.slice(beforeSteady)
    const inSteady = (pathname: string) => steady.filter(request => request.pathname === pathname)
    expect(inSteady(`${basePath()}/issues`)).toHaveLength(1)
    expect(inSteady(`${basePath()}/issues`)[0]).toMatchObject({ status: 304, query: { updated_after: initial.issue.since }, headers: { 'if-none-match': 'W/"issues-1"' } })
    expect(inSteady(`${basePath()}/merge_requests`).filter(request => request.query.state === 'all')).toHaveLength(1)
    expect(inSteady(`${basePath()}/merge_requests`).find(request => request.query.state === 'all')).toMatchObject({ status: 304, query: { updated_after: initial.pull.since }, headers: { 'if-none-match': 'W/"pulls-1"' } })
    expect(inSteady(`${basePath()}/issues/1/notes`)).toHaveLength(1)
    expect(inSteady(`${basePath()}/issues/1/notes`)[0]).toMatchObject({ status: 304, headers: { 'if-none-match': 'W/"notes-issue-1"' } })
    expect(inSteady(`${basePath()}/issues/1/notes`)[0]!.query.updated_after).toBeUndefined()
    expect(inSteady(`${basePath()}/merge_requests/2/notes`)).toHaveLength(1)
    expect(inSteady(`${basePath()}/merge_requests/2/notes`)[0]).toMatchObject({ status: 304, headers: { 'if-none-match': 'W/"notes-pull-1"' } })
    expect({
      issue: await cursor('issue'),
      pull: await cursor('pull'),
      issueNotes: await cursor('notes:issue:1'),
      pullNotes: await cursor('notes:pull:2'),
    }).toEqual(initial)

    Object.assign(fixture, {
      issueVersion: 2,
      pullVersion: 2,
      issueNotesVersion: 2,
      pullNotesVersion: 2,
      issueUpdatedAt: '2026-12-02T00:00:00.000Z',
      pullUpdatedAt: '2026-12-02T01:00:00.000Z',
    })
    const beforeChanged = requests.length
    const third = await channel.collect(projectId)
    expect(third).toEqual({ projectId, ok: true })
    const changed = requests.slice(beforeChanged)
    const changedReads = (pathname: string) => changed.filter(request => request.pathname === pathname)
    expect(changedReads(`${basePath()}/issues`)).toHaveLength(1)
    expect(changedReads(`${basePath()}/issues`)[0]).toMatchObject({ status: 200, query: { updated_after: initial.issue.since }, headers: { 'if-none-match': 'W/"issues-1"' } })
    const pullChanged = changedReads(`${basePath()}/merge_requests`).filter(request => request.query.state === 'all')
    expect(pullChanged).toHaveLength(1)
    expect(pullChanged[0]).toMatchObject({ status: 200, query: { updated_after: initial.pull.since }, headers: { 'if-none-match': 'W/"pulls-1"' } })
    expect(changedReads(`${basePath()}/issues/1/notes`)).toHaveLength(1)
    expect(changedReads(`${basePath()}/issues/1/notes`)[0]).toMatchObject({ status: 200, headers: { 'if-none-match': 'W/"notes-issue-1"' } })
    expect(changedReads(`${basePath()}/merge_requests/2/notes`)).toHaveLength(1)
    expect(changedReads(`${basePath()}/merge_requests/2/notes`)[0]).toMatchObject({ status: 200, headers: { 'if-none-match': 'W/"notes-pull-1"' } })
    const advanced = {
      issue: await cursor('issue'),
      pull: await cursor('pull'),
      issueNotes: await cursor('notes:issue:1'),
      pullNotes: await cursor('notes:pull:2'),
    }
    expect(advanced.issue).toMatchObject({ etag: 'W/"issues-2"' })
    expect(advanced.pull).toMatchObject({ etag: 'W/"pulls-2"' })
    expect(advanced.issueNotes).toMatchObject({ etag: 'W/"notes-issue-2"' })
    expect(advanced.pullNotes).toMatchObject({ etag: 'W/"notes-pull-2"' })
    for (const name of ['issue', 'pull', 'issueNotes', 'pullNotes'] as const)
      expect(Date.parse(advanced[name].since), name).toBeGreaterThan(Date.parse(initial[name].since))
    const updatedThread = await db.thread.findById(`gitlab:${site}/${repository}:issue:1`)
    expect(updatedThread).toMatchObject({ title: 'GitLab issue', updatedAt: '2026-12-02T00:00:00.000Z' })
    const noteTriggers = await db.trigger.listByThread(`gitlab:${site}/${repository}:issue:1`)
    expect(noteTriggers.some(trigger => trigger.text === 'issue note v2')).toBe(true)

    const beforeSteadyAgain = requests.length
    const fourth = await channel.collect(projectId)
    expect(fourth).toEqual({ projectId, ok: true })
    const steadyAgain = requests.slice(beforeSteadyAgain)
    const inSteadyAgain = (pathname: string) => steadyAgain.filter(request => request.pathname === pathname)
    expect(inSteadyAgain(`${basePath()}/issues`)[0]).toMatchObject({ status: 304, query: { updated_after: advanced.issue.since }, headers: { 'if-none-match': 'W/"issues-2"' } })
    expect(inSteadyAgain(`${basePath()}/merge_requests`).find(request => request.query.state === 'all')).toMatchObject({ status: 304, query: { updated_after: advanced.pull.since }, headers: { 'if-none-match': 'W/"pulls-2"' } })
    expect(inSteadyAgain(`${basePath()}/issues/1/notes`)[0]).toMatchObject({ status: 304, headers: { 'if-none-match': 'W/"notes-issue-2"' } })
    expect(inSteadyAgain(`${basePath()}/merge_requests/2/notes`)[0]).toMatchObject({ status: 304, headers: { 'if-none-match': 'W/"notes-pull-2"' } })
    expect({
      issue: await cursor('issue'),
      pull: await cursor('pull'),
      issueNotes: await cursor('notes:issue:1'),
      pullNotes: await cursor('notes:pull:2'),
    }).toEqual(advanced)
  }, 30_000)

  it('diff discussion 回复通过真实 runner 发到原 discussion', async () => {
    const thread = await recordThread({
      channel: 'gitlab',
      refId: `${site}/${repository}:pull:2`,
      kind: 'pull',
      title: 'GitLab merge request',
      url: `${site}/${repository}/-/merge_requests/2`,
      createdAt: at,
      updatedAt: at,
      projectId,
    })
    const note = {
      id: 501,
      type: 'DiffNote',
      body: '这里需要修改',
      author: { id: 5, username: 'alice', name: 'Alice' },
      created_at: at,
      updated_at: at,
      noteable_iid: 2,
      noteable_type: 'MergeRequest',
      web_url: `${site}/${repository}/-/merge_requests/2#note_501`,
      position: { new_path: 'src/a.ts', new_line: 12 },
    }
    fixture.pullNotesOverride = [note]
    fixture.discussions = [{ id: 'discussion-abc', individual_note: false, notes: [note] }]
    const triggerId = `${thread.id}:note:501`
    await db.trigger.ingest({ id: triggerId, channelId: 'gitlab', threadId: thread.id, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '请修改', url: `${site}/${repository}/-/merge_requests/2#note_501`, at, ref: null })
    const inboxId = `gitlab-inline-reply-${suffix}`
    await db.inbox.enqueueReply({
      id: inboxId,
      type: 'user',
      origin: 'orchestrator',
      kind: 'notice',
      replyPurpose: 'answer',
      dedupeKey: `answer:${inboxId}`,
      projectId,
      triggerId,
      threadId: thread.id,
      message: '已按讨论修改',
    })

    const result = await channel.publish(inboxId)
    expect(result).toMatchObject({ ok: true })
    const posts = requests.filter(request => request.method === 'POST')
    expect(posts.map(request => request.pathname)).toEqual([`${basePath()}/merge_requests/2/discussions/discussion-abc/notes`])
    expect(posts[0]!.body).toMatchObject({ body: expect.stringContaining('已按讨论修改') })
    expect((posts[0]!.body as { body: string }).body).toContain(`<!-- supermesh:${inboxId} -->`)
    expect(requests.some(request => request.pathname === `${basePath()}/merge_requests/2/discussions` && request.method === 'GET')).toBe(true)
  }, 30_000)
})
