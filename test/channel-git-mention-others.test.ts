import type { ThreadRow } from '@/channel/_shared/types'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const at = '2026-12-18T10:00:00.000Z'
const baseline = '2026-12-01T00:00:00.000Z'
const other = 'wally8-8'

let tempHome = ''
let previousHome: string | undefined
let db: typeof import('@/database').db
let courier: typeof import('@/service/courier').courier
let administrator: typeof import('@/service/administrator').administrator
let authorization: typeof import('@/service/authorization').authorization
let recordThread: typeof import('@/channel/_shared/thread').recordThread
let createGitBinding: typeof import('@/channel/git').createGitBinding
let githubProvider: typeof import('@/channel/git').githubProvider
let gitlabProvider: typeof import('@/channel/git').gitlabProvider
let github: typeof import('@/channel/git').github
let gitlab: typeof import('@/channel/git').gitlab
let githubIngestor: ReturnType<typeof createGitBinding>['ingestor']
let gitlabIngestor: ReturnType<typeof createGitBinding>['ingestor']
let bot = ''
let admin = ''
let nextCommentId = 1000

type Platform = 'github' | 'gitlab'
type ThreadKind = 'issue' | 'pull'
type SourceKind = 'comment' | 'review' | 'review_comment' | 'note'

interface Scenario {
  platform: Platform
  kind: ThreadKind
  sourceKind: SourceKind
}

interface ThreadFixture {
  thread: ThreadRow
  projectId: string
  ticketId: string
}

beforeAll(async () => {
  const root = resolve('.temp')
  await mkdir(root, { recursive: true })
  tempHome = await mkdtemp(join(root, 'channel-git-mention-others-'))
  previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = tempHome
  const suffix = randomUUID().slice(0, 8)
  bot = `mention-bot-${suffix}`
  admin = `mention-admin-${suffix}`
  const [database, courierService, adminService, authorizationService, threadModule, gitModule] = await Promise.all([
    import('@/database'),
    import('@/service/courier'),
    import('@/service/administrator'),
    import('@/service/authorization'),
    import('@/channel/_shared/thread'),
    import('@/channel/git'),
  ])
  db = database.db
  courier = courierService.courier
  administrator = adminService.administrator
  authorization = authorizationService.authorization
  recordThread = threadModule.recordThread
  createGitBinding = gitModule.createGitBinding
  githubProvider = gitModule.githubProvider
  gitlabProvider = gitModule.gitlabProvider
  github = gitModule.github
  gitlab = gitModule.gitlab
  githubIngestor = createGitBinding(githubProvider, github).ingestor
  gitlabIngestor = createGitBinding(gitlabProvider, gitlab).ingestor
  for (const platform of ['github', 'gitlab'] as const) {
    await db.insertInto('channel').values({ id: platform, name: platform, enabled: 1, host: platform === 'gitlab' ? 'https://gitlab.com' : null, createdAt: at }).onConflict(oc => oc.column('id').doUpdateSet({ enabled: 1, host: platform === 'gitlab' ? 'https://gitlab.com' : null })).execute()
    await db.insertInto('channel_account').values({ id: `${platform}:${bot}`, channelId: platform, role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await administrator.setForChannel(platform, [admin])
  }
})

afterAll(async () => {
  await db?.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  const root = resolve('.temp')
  if (tempHome && (resolve(tempHome).startsWith(`${root}\\`) || resolve(tempHome).startsWith(`${root}/`)))
    await rm(tempHome, { recursive: true, force: true })
})

async function setupThread(platform: Platform, kind: ThreadKind): Promise<ThreadFixture> {
  const suffix = randomUUID().slice(0, 8)
  const projectId = `mention-project-${platform}-${suffix}`
  const ticketId = `T-mention-${platform}-${suffix}`
  const repository = `team/repo-${suffix}`
  const site = platform === 'github' ? 'https://github.com' : 'https://gitlab.com'
  const number = 1
  const url = platform === 'github'
    ? `${site}/${repository}/${kind === 'issue' ? 'issues' : 'pull'}/${number}`
    : `${site}/${repository}/-/${kind === 'issue' ? 'issues' : 'merge_requests'}/${number}`
  await db.insertInto('project').values({
    id: projectId,
    name: projectId,
    enabled: 1,
    orchestratorSessionId: null,
    createdAt: at,
    updatedAt: at,
  }).execute()
  const repoId = `repo-${platform}-${suffix}`
  await db.repository.createRepository({
    id: repoId,
    projectId,
    name: projectId,
    slug: `${platform}-${suffix}`,
    workspaceId: `ws-${suffix}`,
    directory: `/isolated/${suffix}`,
    remoteUrl: `${site}/${repository}`,
    defaultBranch: null,
    sourceKind: 'clone',
    enabled: 1,
    createdAt: at,
    updatedAt: at,
  })
  const thread = await recordThread({
    channel: platform,
    refId: `${repository}:${number}`,
    kind,
    title: `${platform} ${kind} ${suffix}`,
    url,
    createdAt: at,
    updatedAt: at,
    projectId,
  })
  await db.ticket.create({
    id: ticketId,
    projectId,
    channelId: platform,
    title: `${platform} 任务`,
    description: null,
    status: 'ready',
    createdAt: at,
    updatedAt: at,
    startedAt: at,
    endedAt: null,
    paused: 0,
    prepareError: null,
  })
  if (kind === 'pull') {
    await db.ticketRepository.attachMany(ticketId, [repoId], at)
    await db.ticketRepository.setPullRequest(ticketId, repoId, url, 'open', null, at)
  }
  await db.ticketThread.link(ticketId, thread.id, at)
  const seedTriggerId = `${thread.id}:comment:0`
  await db.trigger.ingest({
    id: seedTriggerId,
    channelId: platform,
    threadId: thread.id,
    kind: 'comment',
    actorName: admin,
    human: 1,
    mentioned: 1,
    text: '开始处理',
    url,
    at,
    ref: null,
  })
  const prepared = await authorization.prepareGrant({
    channelId: platform,
    basis: 'admin_mention',
    projectId,
    threadIds: [thread.id],
    triggerId: seedTriggerId,
    threadId: thread.id,
    actorName: admin,
    actorId: admin,
  })
  await db.ticketAuthorization.append({
    id: randomUUID(),
    ticketId,
    ...prepared,
    createdAt: at,
    recheckedAt: null,
    recheckResult: null,
    recheckReason: null,
    revokedAt: null,
  })
  return { thread, projectId, ticketId }
}

function makeComment(fixture: ThreadFixture, scenario: Scenario, body: string, actor = admin) {
  const id = nextCommentId++
  const { thread } = fixture
  if (scenario.platform === 'github') {
    if (scenario.sourceKind === 'review')
      return { id, body, user: { login: actor, type: 'User' }, html_url: `${thread.url}#pullrequestreview-${id}`, submitted_at: at }
    if (scenario.sourceKind === 'review_comment')
      return { id, body, user: { login: actor, type: 'User' }, html_url: `${thread.url}#discussion_r${id}`, created_at: at, updated_at: at }
    return { id, body, user: { login: actor, type: 'User' }, html_url: `${thread.url}#issuecomment-${id}`, created_at: at, updated_at: at }
  }
  return {
    id,
    body,
    author: { username: actor },
    noteable_iid: 1,
    noteable_type: scenario.kind === 'pull' ? 'MergeRequest' : 'Issue',
    created_at: at,
  }
}

async function ingest(fixture: ThreadFixture, scenario: Scenario, body: string, actor = admin) {
  const row = makeComment(fixture, scenario, body, actor)
  const kind = scenario.sourceKind === 'note' ? 'note' : scenario.sourceKind
  await courier.ingest(scenario.platform === 'github' ? githubIngestor : gitlabIngestor, fixture.thread, row, 'comment', baseline, kind)
  return { row, triggerId: `${fixture.thread.id}:${kind}:${row.id}` }
}

describe('gitHub 评论只 @ 其他人时不投递也不唤醒', () => {
  const surfaces: { label: string, kind: ThreadKind, sourceKind: SourceKind }[] = [
    { label: 'issue 评论', kind: 'issue', sourceKind: 'comment' },
    { label: 'PR 会话评论', kind: 'pull', sourceKind: 'comment' },
    { label: 'PR review 评论', kind: 'pull', sourceKind: 'review_comment' },
    { label: 'PR review', kind: 'pull', sourceKind: 'review' },
  ]

  it.each(surfaces)('$label 只 @ 其他成员时拒绝并记录 addressed_elsewhere', async ({ kind, sourceKind }) => {
    const scenario: Scenario = { platform: 'github', kind, sourceKind }
    const fixture = await setupThread('github', kind)
    const body = `@${other} 请看一下这处实现`
    const { row, triggerId } = await ingest(fixture, scenario, body)
    const dispositions = await db.triggerDisposition.listByTrigger(triggerId)
    expect(dispositions).toMatchObject([
      { stage: 'admission', outcome: 'addressed_elsewhere', reason: expect.stringContaining('只 @ 了其他人') },
      { stage: 'evaluation', outcome: 'skipped' },
    ])
    expect(await db.trigger.findById(triggerId)).toMatchObject({ mentioned: 0, human: 1, text: body })
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(item => item.triggerId === triggerId))).toEqual([])
    expect(await db.worker.listByTicket(fixture.ticketId)).toEqual([])
    expect((await db.ticket.findById(fixture.ticketId))?.status).toBe('ready')

    await courier.ingest(githubIngestor, fixture.thread, row, 'comment', baseline, sourceKind)
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toHaveLength(2)
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(item => item.triggerId === triggerId))).toEqual([])
    expect(await db.worker.listByTicket(fixture.ticketId)).toEqual([])
  })

  it('只 @ bot、同时 @ bot 和其他人、普通跟进与代码块引用块里的 @ 都按正常路径处理', async () => {
    const cases = [
      { label: '只 @ bot', body: `@${bot} 请处理`, mentioned: 1 },
      { label: '同时 @ bot 和其他人', body: `@${bot} 和 @${other} 一起看`, mentioned: 1 },
      { label: '不 @ 任何人', body: '请继续检查这里的实现', mentioned: 0 },
      { label: '代码块里 @ 其他人', body: ['```ts', `// @${other} 示例`, '```', '请继续检查'].join('\n'), mentioned: 0 },
      { label: '引用块里 @ 其他人', body: `> @${other} 之前的说法\n\n请继续检查`, mentioned: 0 },
      { label: '行内代码里 @ 其他人', body: `\`@${other}\` 请继续检查`, mentioned: 0 },
    ]
    for (const item of cases) {
      const scenario: Scenario = { platform: 'github', kind: 'pull', sourceKind: 'comment' }
      const fixture = await setupThread('github', 'pull')
      const { triggerId } = await ingest(fixture, scenario, item.body)
      const admission = (await db.triggerDisposition.listByTrigger(triggerId)).find(entry => entry.stage === 'admission')
      expect(admission, item.label).toMatchObject({ outcome: 'admitted' })
      expect(await db.trigger.findById(triggerId), item.label).toMatchObject({ mentioned: item.mentioned })
      expect(await db.inbox.findById(`${triggerId}:inbox:${fixture.projectId}:ticket:${fixture.ticketId}`), item.label).toMatchObject({ status: 'pending', kind: 'trigger', ticketId: fixture.ticketId })
      expect(await db.worker.listByTicket(fixture.ticketId), item.label).toMatchObject([{ status: 'queued', priority: 'human' }])
    }
  })
})

describe('gitLab 评论只 @ 其他人时不投递也不唤醒', () => {
  const surfaces: { label: string, kind: ThreadKind, sourceKind: SourceKind }[] = [
    { label: 'Issue note', kind: 'issue', sourceKind: 'note' },
    { label: 'MR note', kind: 'pull', sourceKind: 'note' },
  ]

  it.each(surfaces)('$label 只 @ 其他成员时拒绝并记录 addressed_elsewhere', async ({ kind, sourceKind }) => {
    const scenario: Scenario = { platform: 'gitlab', kind, sourceKind }
    const fixture = await setupThread('gitlab', kind)
    const body = `@${other} 请看一下这处实现`
    const { triggerId } = await ingest(fixture, scenario, body)
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toMatchObject([
      { stage: 'admission', outcome: 'addressed_elsewhere', reason: expect.stringContaining('只 @ 了其他人') },
      { stage: 'evaluation', outcome: 'skipped' },
    ])
    expect(await db.trigger.findById(triggerId)).toMatchObject({ mentioned: 0, human: 1, text: body })
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(item => item.triggerId === triggerId))).toEqual([])
    expect(await db.worker.listByTicket(fixture.ticketId)).toEqual([])
    expect((await db.ticket.findById(fixture.ticketId))?.status).toBe('ready')
  })

  it('只 @ bot、同时 @ bot 和其他人、普通跟进与代码块引用块里的 @ 都按正常路径处理', async () => {
    const cases = [
      { label: '只 @ bot', body: `@${bot} 请处理`, mentioned: 1 },
      { label: '同时 @ bot 和其他人', body: `@${bot} 和 @${other} 一起看`, mentioned: 1 },
      { label: '不 @ 任何人', body: '请继续检查这里的实现', mentioned: 0 },
      { label: '代码块里 @ 其他人', body: ['```', `@${other} 示例`, '```', '请继续检查'].join('\n'), mentioned: 0 },
      { label: '引用块里 @ 其他人', body: `> @${other} 之前的说法\n\n请继续检查`, mentioned: 0 },
    ]
    for (const item of cases) {
      const scenario: Scenario = { platform: 'gitlab', kind: 'pull', sourceKind: 'note' }
      const fixture = await setupThread('gitlab', 'pull')
      const { triggerId } = await ingest(fixture, scenario, item.body)
      const admission = (await db.triggerDisposition.listByTrigger(triggerId)).find(entry => entry.stage === 'admission')
      expect(admission, item.label).toMatchObject({ outcome: 'admitted' })
      expect(await db.trigger.findById(triggerId), item.label).toMatchObject({ mentioned: item.mentioned })
      expect(await db.inbox.findById(`${triggerId}:inbox:${fixture.projectId}:ticket:${fixture.ticketId}`), item.label).toMatchObject({ status: 'pending', kind: 'trigger', ticketId: fixture.ticketId })
    }
  })
})
