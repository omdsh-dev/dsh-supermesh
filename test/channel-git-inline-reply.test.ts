import type { ChannelRow } from '@/channel/_shared/types'
import type { GitRequest, GitRunner } from '@/channel/git'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { ChannelError } from '@/channel/_shared/error'
import { createGitChannel, githubProvider, gitlabProvider } from '@/channel/git'
import { db } from '@/database'

const at = '2026-12-20T00:00:00.000Z'

interface GitHubState {
  requests: GitRequest[]
  comments: Map<number, ChannelRow>
  reviews: ChannelRow[]
  issueComments: ChannelRow[]
  nextId: number
  failAfterCreate: boolean
}

interface GitLabState {
  requests: GitRequest[]
  discussions: ChannelRow[]
  notes: ChannelRow[]
  nextId: number
  failAfterCreate: boolean
  failDiscussionPost: boolean
}

function githubRow(id: number, repository: string, number: number, body: string, bot: string, extra: ChannelRow = {}): ChannelRow {
  return {
    id,
    body,
    user: { id: 100, login: bot, type: 'User' },
    html_url: `https://github.com/${repository}/pull/${number}#discussion_r${id}`,
    pull_request_url: `https://api.github.com/repos/${repository}/pulls/${number}`,
    created_at: at,
    updated_at: at,
    ...extra,
  }
}

function githubRunner(repository: string, number: number, bot: string, state: GitHubState): GitRunner {
  const base = `repos/${repository}`
  return {
    async request(request) {
      state.requests.push(request)
      const { path, method = 'GET', body } = request
      if (path === 'user')
        return { id: 100, login: bot }
      if (path === base)
        return { id: 200, full_name: repository, default_branch: 'main' }
      if (method === 'GET' && path.startsWith(`${base}/issues/${number}/comments?`))
        return state.issueComments
      if (method === 'POST' && path === `${base}/issues/${number}/comments`) {
        const id = state.nextId++
        const row: ChannelRow = {
          id,
          body: body?.body,
          user: { id: 100, login: bot, type: 'User' },
          html_url: `https://github.com/${repository}/pull/${number}#issuecomment-${id}`,
          created_at: at,
          updated_at: at,
        }
        state.issueComments.push(row)
        return row
      }
      const reviewComment = new RegExp(`^${base}/pulls/comments/(\\d+)$`).exec(path)
      if (method === 'GET' && reviewComment) {
        const row = state.comments.get(Number(reviewComment[1]))
        if (!row)
          throw new ChannelError('not_found')
        return row
      }
      if (method === 'GET' && path.startsWith(`${base}/pulls/${number}/comments?`))
        return state.reviews
      const reply = new RegExp(`^${base}/pulls/${number}/comments/(\\d+)/replies$`).exec(path)
      if (method === 'POST' && reply) {
        const root = Number(reply[1])
        if (!state.comments.has(root))
          throw new ChannelError('not_found')
        const id = state.nextId++
        const row = githubRow(id, repository, number, String(body?.body ?? ''), bot, { in_reply_to_id: root })
        state.comments.set(id, row)
        state.reviews.push(row)
        if (state.failAfterCreate) {
          state.failAfterCreate = false
          throw new Error('connection reset')
        }
        return row
      }
      throw new Error(`unexpected github request: ${method} ${path}`)
    },
  }
}

function gitlabRow(id: number, repository: string, number: number, body: string, bot: string, kind: 'issue' | 'pull' = 'pull', extra: ChannelRow = {}): ChannelRow {
  const url = kind === 'issue'
    ? `https://gitlab.com/${repository}/-/issues/${number}#note_${id}`
    : `https://gitlab.com/${repository}/-/merge_requests/${number}#note_${id}`
  return {
    id,
    body,
    author: { id: 100, username: bot },
    noteable_iid: number,
    noteable_type: kind === 'issue' ? 'Issue' : 'MergeRequest',
    web_url: url,
    created_at: at,
    updated_at: at,
    ...extra,
  }
}

function gitlabRunner(repository: string, number: number, bot: string, state: GitLabState, kind: 'issue' | 'pull' = 'pull'): GitRunner {
  const project = `projects/${encodeURIComponent(repository)}`
  const base = `${project}/${kind === 'issue' ? 'issues' : 'merge_requests'}/${number}`
  const page = (request: GitRequest, rows: ChannelRow[]): unknown => request.withEtag
    ? { body: rows, etag: 'W/"test"', pollInterval: null, oauthScopes: null, notModified: false }
    : rows
  return {
    async request(request) {
      state.requests.push(request)
      const { path, method = 'GET', body } = request
      if (path === 'user')
        return { id: 100, username: bot, state: 'active' }
      if (method === 'GET' && path === project)
        return { id: 200, path_with_namespace: repository, web_url: `https://gitlab.com/${repository}`, default_branch: 'main' }
      if (method === 'GET' && path.startsWith(`${base}/notes?`))
        return page(request, state.notes)
      if (method === 'GET' && path.startsWith(`${base}/discussions?`))
        return page(request, state.discussions)
      if (method === 'POST' && path === `${base}/notes`) {
        const id = state.nextId++
        const row = gitlabRow(id, repository, number, String(body?.body ?? ''), bot, kind, { body: body?.body })
        state.notes.push(row)
        return row
      }
      const discussionReply = kind === 'pull' ? new RegExp(`^${base}/discussions/([^/]+)/notes$`).exec(path) : null
      if (method === 'POST' && discussionReply) {
        if (state.failDiscussionPost) {
          state.failDiscussionPost = false
          throw new ChannelError('not_found')
        }
        const discussion = state.discussions.find(item => item.id === decodeURIComponent(discussionReply[1]!))
        if (!discussion)
          throw new ChannelError('not_found')
        const id = state.nextId++
        const row = gitlabRow(id, repository, number, String(body?.body ?? ''), bot, kind, { body: body?.body })
        ;(discussion.notes as ChannelRow[]).push(row)
        state.notes.push(row)
        if (state.failAfterCreate) {
          state.failAfterCreate = false
          throw new Error('connection reset')
        }
        return row
      }
      throw new Error(`unexpected gitlab request: ${method} ${path}`)
    },
  }
}

async function setupProject(channelId: 'github' | 'gitlab', repository: string, bot: string, threadUrl: string, refId: string, kind: 'issue' | 'pull') {
  const id = randomUUID().slice(0, 8)
  const projectId = `project-${id}`
  const threadId = `${channelId}:${refId}`
  let directory = `/isolated/${id}`
  if (channelId === 'gitlab') {
    const root = resolve('.temp')
    mkdirSync(root, { recursive: true })
    const repoDirectory = resolve(root, `gitlab-inline-reply-${id}`)
    mkdirSync(repoDirectory, { recursive: true })
    execFileSync('git', ['init', repoDirectory], { stdio: 'ignore' })
    execFileSync('git', ['-C', repoDirectory, 'remote', 'add', 'origin', `https://gitlab.com/${repository}.git`], { stdio: 'ignore' })
    directory = realpathSync(repoDirectory)
  }
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, isGroup: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  await db.repository.createRepository({
    id: `repo-${id}`,
    projectId,
    name: projectId,
    slug: `slug-${id}`,
    workspaceId: `workspace-${id}`,
    directory,
    remoteUrl: channelId === 'github' ? `https://github.com/${repository}` : `https://gitlab.com/${repository}`,
    defaultBranch: null,
    sourceKind: 'clone',
    enabled: 1,
    createdAt: at,
    updatedAt: at,
  })
  await db.insertInto('channel_account').values({ id: `account-${id}`, channelId, role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).execute()
  await db.thread.record({ id: threadId, channelId, refId, kind, title: `话题 ${id}`, url: threadUrl, createdAt: at, updatedAt: at, projectId, triage: 'claimed', triagedAt: at })
  return { projectId, threadId }
}

async function trigger(id: string, channelId: 'github' | 'gitlab', threadId: string, url: string) {
  await db.trigger.ingest({ id, channelId, threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '@bot 请看这里', url, at, ref: null })
}

async function enqueue(channelId: 'github' | 'gitlab', threadId: string, triggerId: string, projectId: string, message: string, suffix: string) {
  const id = `reply-${channelId}-${suffix}-${randomUUID().slice(0, 6)}`
  return db.inbox.enqueueReply({
    id,
    type: 'user',
    origin: 'orchestrator',
    kind: 'notice',
    replyPurpose: 'answer',
    dedupeKey: `answer:${id}`,
    projectId,
    triggerId,
    threadId,
    message,
  })
}

beforeAll(async () => {
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doUpdateSet({ enabled: 1, host: null })).execute()
  await db.insertInto('channel').values({ id: 'gitlab', name: 'GitLab', enabled: 1, host: 'https://gitlab.com', createdAt: at }).onConflict(oc => oc.column('id').doUpdateSet({ enabled: 1, host: 'https://gitlab.com' })).execute()
})

describe('gitHub 行内 review 回复', () => {
  it('根评论触发时回复原 review thread 根评论，不落到 PR 顶层', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `owner/inline-${tag}`
    const bot = `bot-${tag}`
    const prUrl = `https://github.com/${repository}/pull/7`
    const fixture = await setupProject('github', repository, bot, prUrl, `${repository}:7`, 'pull')
    const root = githubRow(500, repository, 7, '这里需要修改', bot)
    const state: GitHubState = { requests: [], comments: new Map([[500, root]]), reviews: [root], issueComments: [], nextId: 9000, failAfterCreate: false }
    const channel = createGitChannel(githubProvider, githubRunner(repository, 7, bot, state))
    const triggerId = `${fixture.threadId}:review_comment:500`
    await trigger(triggerId, 'github', fixture.threadId, `${prUrl}#discussion_r500`)
    const row = await enqueue('github', fixture.threadId, triggerId, fixture.projectId, '已经修复，请复查', tag)

    const result = await channel.publish(row.id)
    expect(result).toMatchObject({ ok: true })
    const posts = state.requests.filter(request => request.method === 'POST')
    expect(posts.map(request => request.path)).toEqual([`repos/${repository}/pulls/7/comments/500/replies`])
    expect(String(posts[0]!.body?.body)).toContain('已经修复，请复查')
    expect(String(posts[0]!.body?.body)).toContain(`<!-- supermesh:${row.id} -->`)
    expect(state.reviews).toHaveLength(2)
    expect(state.reviews[1]).toMatchObject({ in_reply_to_id: 500 })
    expect(state.issueComments).toEqual([])
    expect(await db.inbox.findById(row.id)).toMatchObject({ status: 'done', deliveryState: 'sent' })
    const receipt = await db.sourceState.find('github', `${repository}:comment:${row.id}`)
    expect(JSON.parse(receipt!.value)).toMatchObject({ remoteId: '9000' })
  }, 30_000)

  it('回复评论沿 in_reply_to_id 找到根评论后进入同一 thread', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `owner/reply-${tag}`
    const bot = `bot-${tag}`
    const prUrl = `https://github.com/${repository}/pull/7`
    const fixture = await setupProject('github', repository, bot, prUrl, `${repository}:7`, 'pull')
    const root = githubRow(600, repository, 7, '根评论', bot)
    const reply = githubRow(601, repository, 7, '第一条回复', bot, { in_reply_to_id: 600 })
    const nested = githubRow(602, repository, 7, '第二条回复', bot, { in_reply_to_id: 601 })
    const state: GitHubState = { requests: [], comments: new Map([[600, root], [601, reply], [602, nested]]), reviews: [root, reply, nested], issueComments: [], nextId: 9100, failAfterCreate: false }
    const channel = createGitChannel(githubProvider, githubRunner(repository, 7, bot, state))
    const triggerId = `${fixture.threadId}:review_comment:602`
    await trigger(triggerId, 'github', fixture.threadId, `${prUrl}#discussion_r602`)
    const row = await enqueue('github', fixture.threadId, triggerId, fixture.projectId, '收到', tag)

    expect(await channel.publish(row.id)).toMatchObject({ ok: true })
    expect(state.requests.filter(request => request.method === 'GET' && request.path.startsWith(`repos/${repository}/pulls/comments/`)).map(request => request.path)).toEqual([
      `repos/${repository}/pulls/comments/602`,
      `repos/${repository}/pulls/comments/601`,
      `repos/${repository}/pulls/comments/600`,
    ])
    expect(state.requests.filter(request => request.method === 'POST').map(request => request.path)).toEqual([`repos/${repository}/pulls/7/comments/600/replies`])
  }, 30_000)

  it.each([
    ['触发的 review 评论已删除', 0],
    ['根评论已删除', 1],
  ])('%s时安全回退 PR 顶层且不报错', async (label, scenario) => {
    const tag = randomUUID().slice(0, 8)
    const repository = `owner/deleted-${tag}`
    const bot = `bot-${tag}`
    const prUrl = `https://github.com/${repository}/pull/7`
    const fixture = await setupProject('github', repository, bot, prUrl, `${repository}:7`, 'pull')
    const comments = new Map<number, ChannelRow>()
    if (scenario === 1) {
      comments.set(701, githubRow(701, repository, 7, '父评论还在', bot, { in_reply_to_id: 700 }))
    }
    const state: GitHubState = { requests: [], comments, reviews: [...comments.values()], issueComments: [], nextId: 9200, failAfterCreate: false }
    const channel = createGitChannel(githubProvider, githubRunner(repository, 7, bot, state))
    const commentId = scenario === 0 ? 700 : 701
    const triggerId = `${fixture.threadId}:review_comment:${commentId}`
    await trigger(triggerId, 'github', fixture.threadId, `${prUrl}#discussion_r${commentId}`)
    const row = await enqueue('github', fixture.threadId, triggerId, fixture.projectId, `回退消息 ${label}`, tag)

    await expect(channel.publish(row.id)).resolves.toMatchObject({ ok: true })
    const posts = state.requests.filter(request => request.method === 'POST')
    expect(posts.map(request => request.path)).toEqual([`repos/${repository}/issues/7/comments`])
    expect(state.issueComments).toHaveLength(1)
    expect(String(state.issueComments[0]!.body)).toContain(`回退消息 ${label}`)
    expect(state.issueComments[0]).toMatchObject({ html_url: expect.stringContaining('#issuecomment-') })
  }, 30_000)

  it('普通 PR 会话评论与 issue 评论保持顶层路径', async () => {
    for (const kind of ['pull', 'issue'] as const) {
      const tag = randomUUID().slice(0, 8)
      const repository = `owner/top-${kind}-${tag}`
      const bot = `bot-${tag}`
      const number = kind === 'pull' ? 7 : 3
      const url = kind === 'pull' ? `https://github.com/${repository}/pull/${number}` : `https://github.com/${repository}/issues/${number}`
      const fixture = await setupProject('github', repository, bot, url, `${repository}:${number}`, kind)
      const state: GitHubState = { requests: [], comments: new Map(), reviews: [], issueComments: [], nextId: 9300, failAfterCreate: false }
      const channel = createGitChannel(githubProvider, githubRunner(repository, number, bot, state))
      const triggerId = `${fixture.threadId}:comment:810`
      await trigger(triggerId, 'github', fixture.threadId, `${url}#issuecomment-810`)
      const row = await enqueue('github', fixture.threadId, triggerId, fixture.projectId, `顶层回复 ${kind}`, tag)

      expect(await channel.publish(row.id), kind).toMatchObject({ ok: true })
      const posts = state.requests.filter(request => request.method === 'POST')
      expect(posts.map(request => request.path), kind).toEqual([`repos/${repository}/issues/${number}/comments`])
      expect(state.requests.some(request => request.path.includes('/pulls/comments/')), kind).toBe(false)
      expect(posts.some(request => request.path.includes('/pulls/')), kind).toBe(false)
    }
  }, 30_000)

  it('触发地址不属于当前 PR 时不会跨 PR 回复', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `owner/mismatch-${tag}`
    const bot = `bot-${tag}`
    const prUrl = `https://github.com/${repository}/pull/7`
    const fixture = await setupProject('github', repository, bot, prUrl, `${repository}:7`, 'pull')
    const state: GitHubState = { requests: [], comments: new Map([[500, githubRow(500, repository, 7, '别的 PR 评论', bot)]]), reviews: [], issueComments: [], nextId: 9400, failAfterCreate: false }
    const channel = createGitChannel(githubProvider, githubRunner(repository, 7, bot, state))
    const triggerId = `${fixture.threadId}:review_comment:500`
    await trigger(triggerId, 'github', fixture.threadId, `https://github.com/${repository}/pull/8#discussion_r500`)
    const row = await enqueue('github', fixture.threadId, triggerId, fixture.projectId, '不跨 PR 回复', tag)

    expect(await channel.publish(row.id)).toMatchObject({ ok: true })
    expect(state.requests.some(request => request.method === 'GET' && request.path.includes('/pulls/comments/'))).toBe(false)
    expect(state.requests.filter(request => request.method === 'POST').map(request => request.path)).toEqual([`repos/${repository}/issues/7/comments`])
  }, 30_000)

  it('评论已投递但响应丢失时重试从 review thread 找回原回复，不重复发送', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `owner/retry-${tag}`
    const bot = `bot-${tag}`
    const prUrl = `https://github.com/${repository}/pull/7`
    const fixture = await setupProject('github', repository, bot, prUrl, `${repository}:7`, 'pull')
    const root = githubRow(950, repository, 7, '需要修复', bot)
    const state: GitHubState = { requests: [], comments: new Map([[950, root]]), reviews: [root], issueComments: [], nextId: 9500, failAfterCreate: true }
    const channel = createGitChannel(githubProvider, githubRunner(repository, 7, bot, state))
    const triggerId = `${fixture.threadId}:review_comment:950`
    await trigger(triggerId, 'github', fixture.threadId, `${prUrl}#discussion_r950`)
    const row = await enqueue('github', fixture.threadId, triggerId, fixture.projectId, '只发一次', tag)

    expect(await channel.publish(row.id)).toMatchObject({ ok: false })
    expect(state.reviews).toHaveLength(2)
    expect(state.requests.filter(request => request.method === 'POST')).toHaveLength(1)

    const recovered = await channel.publish(row.id)
    expect(recovered).toMatchObject({ ok: true, remoteId: '9500' })
    expect(state.reviews).toHaveLength(2)
    expect(state.requests.filter(request => request.method === 'POST')).toHaveLength(1)
    expect(await db.inbox.findById(row.id)).toMatchObject({ status: 'done', deliveryState: 'sent' })
  }, 30_000)
})

describe('gitLab MR diff 讨论回复', () => {
  it('diff discussion 根 note 触发时回复原 discussion，不发普通顶层 note', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `group/inline-${tag}`
    const bot = `bot-${tag}`
    const mrUrl = `https://gitlab.com/${repository}/-/merge_requests/2`
    const fixture = await setupProject('gitlab', repository, bot, mrUrl, `${mrUrl}`, 'pull')
    const rootNote = gitlabRow(700, repository, 2, '这里需要调整', bot, 'pull', { type: 'DiffNote', position: { new_path: 'src/a.ts', new_line: 12 } })
    rootNote.author = { id: 100, username: 'alice' }
    const discussion: ChannelRow = { id: 'discussion-700', individual_note: false, notes: [rootNote] }
    const state: GitLabState = { requests: [], discussions: [discussion], notes: [rootNote], nextId: 9000, failAfterCreate: false, failDiscussionPost: false }
    const channel = createGitChannel(gitlabProvider, gitlabRunner(repository, 2, bot, state))
    const triggerId = `${fixture.threadId}:note:700`
    await trigger(triggerId, 'gitlab', fixture.threadId, `${mrUrl}#note_700`)
    const row = await enqueue('gitlab', fixture.threadId, triggerId, fixture.projectId, '已按讨论修改', tag)

    expect(await channel.publish(row.id)).toMatchObject({ ok: true })
    const posts = state.requests.filter(request => request.method === 'POST')
    expect(posts.map(request => request.path)).toEqual([`projects/${encodeURIComponent(repository)}/merge_requests/2/discussions/discussion-700/notes`])
    expect(String(posts[0]!.body?.body)).toContain('已按讨论修改')
    expect(String(posts[0]!.body?.body)).toContain(`<!-- supermesh:${row.id} -->`)
    expect(state.notes).toHaveLength(2)
    expect(state.notes[1]).toMatchObject({ body: expect.stringContaining('已按讨论修改') })
    expect((discussion.notes as ChannelRow[])).toHaveLength(2)
  }, 30_000)

  it('diff discussion 内的回复 note 触发时也回到同一 discussion', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `group/inner-${tag}`
    const bot = `bot-${tag}`
    const mrUrl = `https://gitlab.com/${repository}/-/merge_requests/2`
    const fixture = await setupProject('gitlab', repository, bot, mrUrl, `${mrUrl}:2`, 'pull')
    const root = gitlabRow(710, repository, 2, '根 note', 'alice', 'pull', { type: 'DiffNote', position: { new_path: 'a.ts', new_line: 1 } })
    const replyNote = gitlabRow(711, repository, 2, '讨论里的回复', 'alice')
    const discussion: ChannelRow = { id: 'discussion-711', individual_note: false, notes: [root, replyNote] }
    const state: GitLabState = { requests: [], discussions: [discussion], notes: [root, replyNote], nextId: 9100, failAfterCreate: false, failDiscussionPost: false }
    const channel = createGitChannel(gitlabProvider, gitlabRunner(repository, 2, bot, state))
    const triggerId = `${fixture.threadId}:note:711`
    await trigger(triggerId, 'gitlab', fixture.threadId, `${mrUrl}#note_711`)
    const row = await enqueue('gitlab', fixture.threadId, triggerId, fixture.projectId, '回到原讨论', tag)

    expect(await channel.publish(row.id)).toMatchObject({ ok: true })
    expect(state.requests.filter(request => request.method === 'POST').map(request => request.path)).toEqual([`projects/${encodeURIComponent(repository)}/merge_requests/2/discussions/discussion-711/notes`])
  }, 30_000)

  it('diff note 已删除或 discussion 已删除时安全回退普通 note', async () => {
    for (const scenario of ['note_missing', 'discussion_missing'] as const) {
      const tag = randomUUID().slice(0, 8)
      const repository = `group/fallback-${scenario}-${tag}`
      const bot = `bot-${tag}`
      const mrUrl = `https://gitlab.com/${repository}/-/merge_requests/2`
      const fixture = await setupProject('gitlab', repository, bot, mrUrl, `${repository}:2`, 'pull')
      const root = gitlabRow(720, repository, 2, '这里要改', 'alice', 'pull', { type: 'DiffNote', position: { new_path: 'a.ts', new_line: 1 } })
      const discussion: ChannelRow = { id: 'discussion-720', individual_note: false, notes: [root] }
      const state: GitLabState = {
        requests: [],
        discussions: scenario === 'discussion_missing' ? [discussion] : [],
        notes: scenario === 'discussion_missing' ? [root] : [],
        nextId: 9200,
        failAfterCreate: false,
        failDiscussionPost: scenario === 'discussion_missing',
      }
      const channel = createGitChannel(gitlabProvider, gitlabRunner(repository, 2, bot, state))
      const triggerId = `${fixture.threadId}:note:720`
      await trigger(triggerId, 'gitlab', fixture.threadId, `${mrUrl}#note_720`)
      const row = await enqueue('gitlab', fixture.threadId, triggerId, fixture.projectId, `回退 note ${scenario}`, tag)

      await expect(channel.publish(row.id), scenario).resolves.toMatchObject({ ok: true })
      const posts = state.requests.filter(request => request.method === 'POST')
      expect(posts.at(-1)?.path, scenario).toBe(`projects/${encodeURIComponent(repository)}/merge_requests/2/notes`)
      expect(posts, scenario).toHaveLength(scenario === 'discussion_missing' ? 2 : 1)
      expect(state.notes.some(note => String(note.body).includes(`回退 note ${scenario}`)), scenario).toBe(true)
    }
  }, 30_000)

  it('普通 MR 顶层 note 与 issue note 保持原路径', async () => {
    for (const kind of ['pull', 'issue'] as const) {
      const tag = randomUUID().slice(0, 8)
      const repository = `group/top-${kind}-${tag}`
      const bot = `bot-${tag}`
      const number = kind === 'pull' ? 2 : 1
      const url = kind === 'pull' ? `https://gitlab.com/${repository}/-/merge_requests/${number}` : `https://gitlab.com/${repository}/-/issues/${number}`
      const fixture = await setupProject('gitlab', repository, bot, url, kind === 'pull' ? `${repository}:2` : `${repository}:issue:1`, kind)
      const note = gitlabRow(800, repository, number, '普通顶层评论', 'alice', kind)
      const discussion: ChannelRow = kind === 'pull'
        ? { id: 'discussion-800', individual_note: true, notes: [note] }
        : { id: 'discussion-801', individual_note: true, notes: [{ ...note, id: 801 }] }
      const state: GitLabState = { requests: [], discussions: [discussion], notes: [kind === 'pull' ? note : { ...note, id: 801 }], nextId: 9300, failAfterCreate: false, failDiscussionPost: false }
      const channel = createGitChannel(gitlabProvider, gitlabRunner(repository, number, bot, state, kind))
      const noteId = kind === 'pull' ? 800 : 801
      const triggerId = `${fixture.threadId}:note:${noteId}`
      await trigger(triggerId, 'gitlab', fixture.threadId, `${url}#note_${noteId}`)
      const row = await enqueue('gitlab', fixture.threadId, triggerId, fixture.projectId, `普通回复 ${kind}`, tag)

      expect(await channel.publish(row.id), kind).toMatchObject({ ok: true })
      const posts = state.requests.filter(request => request.method === 'POST')
      const expectedPath = kind === 'pull'
        ? `projects/${encodeURIComponent(repository)}/merge_requests/${number}/notes`
        : `projects/${encodeURIComponent(repository)}/issues/${number}/notes`
      expect(posts.map(request => request.path), kind).toEqual([expectedPath])
      expect(posts.some(request => request.path.includes('/discussions/')), kind).toBe(false)
      expect(state.requests.some(request => request.path.includes('/discussions')), kind).toBe(kind === 'pull')
    }
  }, 30_000)

  it('discussion 回复已发出但响应丢失时重试不重复发送', async () => {
    const tag = randomUUID().slice(0, 8)
    const repository = `group/retry-${tag}`
    const bot = `bot-${tag}`
    const mrUrl = `https://gitlab.com/${repository}/-/merge_requests/2`
    const fixture = await setupProject('gitlab', repository, bot, mrUrl, `${repository}:2`, 'pull')
    const root = gitlabRow(960, repository, 2, '需要调整', 'alice', 'pull', { type: 'DiffNote', position: { new_path: 'a.ts', new_line: 1 } })
    const discussion: ChannelRow = { id: 'discussion-960', individual_note: false, notes: [root] }
    const state: GitLabState = { requests: [], discussions: [discussion], notes: [root], nextId: 9400, failAfterCreate: true, failDiscussionPost: false }
    const channel = createGitChannel(gitlabProvider, gitlabRunner(repository, 2, bot, state))
    const triggerId = `${fixture.threadId}:note:960`
    await trigger(triggerId, 'gitlab', fixture.threadId, `${mrUrl}#note_960`)
    const row = await enqueue('gitlab', fixture.threadId, triggerId, fixture.projectId, '只回原 discussion 一次', tag)

    expect(await channel.publish(row.id)).toMatchObject({ ok: false })
    expect(state.notes).toHaveLength(2)
    expect(state.requests.filter(request => request.method === 'POST')).toHaveLength(1)

    expect(await channel.publish(row.id)).toMatchObject({ ok: true })
    expect(state.notes).toHaveLength(2)
    expect(state.requests.filter(request => request.method === 'POST')).toHaveLength(1)
    expect(await db.inbox.findById(row.id)).toMatchObject({ status: 'done', deliveryState: 'sent' })
  }, 30_000)
})
