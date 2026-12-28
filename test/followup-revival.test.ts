import type { ChannelId } from '@/channel/_shared/types'
import type { ThreadRow } from '@/service/courier.types'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { createGitBinding, github, githubProvider, gitlab, gitlabProvider } from '@/channel/git'
import { db } from '@/database'
import { authorization } from '@/service/authorization'
import { courier } from '@/service/courier'
import { deleteProjectRows } from './__setup__/delete-project'

const at = '2026-12-20T10:00:00.000Z'
const endedAt = '2026-12-20T09:30:00.000Z'
const baseline = '1970-01-01T00:00:00.000Z'
const githubIngestor = createGitBinding(githubProvider, github).ingestor
const gitlabIngestor = createGitBinding(gitlabProvider, gitlab).ingestor

let rowId = 900_000
let caseId = 0
const projectIds = new Set<string>()
const accountIds = new Set<string>()
const adminIds = new Set<string>()

afterEach(async () => {
  await deleteProjectRows([...projectIds])
  projectIds.clear()
  if (accountIds.size)
    await db.deleteFrom('channel_account').where('id', 'in', [...accountIds]).execute()
  accountIds.clear()
  if (adminIds.size)
    await db.deleteFrom('source_admin').where('id', 'in', [...adminIds]).execute()
  adminIds.clear()
})

function nextId(): number {
  rowId += 1
  return rowId
}

async function setupGit(channelId: 'github' | 'gitlab') {
  const tag = `${channelId}-${++caseId}-${randomUUID().slice(0, 8)}`
  const bot = `revival-bot-${tag}`
  const admin = `revival-admin-${tag}`
  const projectId = `project-${tag}`
  const repository = `owner/${tag}`
  projectIds.add(projectId)
  accountIds.add(`${channelId}:${bot}`)
  adminIds.add(`${channelId}:${admin}`)
  await db.insertInto('channel').values({ id: channelId, name: channelId === 'github' ? 'GitHub' : 'GitLab', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('channel_account').values({ id: `${channelId}:${bot}`, channelId, role: 'bot', name: bot, avatar: null, status: 'online', createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('source_admin').values({ id: `${channelId}:${admin}`, channelId, identity: admin.toLowerCase(), name: admin, enabled: 1, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: tag, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
  const url = channelId === 'github' ? `https://github.com/${repository}/issues/1` : `https://gitlab.com/${repository}/-/issues/1`
  const thread = await db.thread.record({
    id: `${channelId}:${repository}:1`,
    channelId,
    refId: `${repository}:1`,
    kind: 'issue',
    title: `Follow-up ${tag}`,
    url,
    createdAt: at,
    updatedAt: at,
    projectId,
    triage: 'claimed',
    triagedAt: at,
  })
  return { tag, channelId, bot, admin, projectId, repository, url, thread }
}

async function createTicket(thread: ThreadRow, projectId: string, id: string, status: 'queued' | 'done' | 'cancelled') {
  await db.ticket.create({
    id,
    projectId,
    channelId: thread.channelId,
    title: id,
    description: null,
    status,
    createdAt: at,
    updatedAt: at,
    startedAt: status === 'cancelled' ? null : at,
    endedAt: status === 'done' || status === 'cancelled' ? endedAt : null,
    paused: 0,
    prepareError: null,
  })
  await db.ticketThread.link(id, thread.id, at)
}

async function seedManualGrant(ticketId: string, channelId: ChannelId, projectId: string, threadId: string) {
  const prepared = await authorization.prepareGrant({
    channelId,
    basis: 'manual',
    projectId,
    threadIds: [threadId],
    triggerId: null,
    threadId,
    actorName: 'owner',
    actorId: 'owner',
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
}

async function seedAdminMentionGrant(ticketId: string, thread: ThreadRow, projectId: string, admin: string) {
  const triggerId = `${thread.id}:seed:${ticketId}`
  await db.trigger.ingest({
    id: triggerId,
    channelId: thread.channelId,
    threadId: thread.id,
    kind: 'comment',
    actorName: admin,
    human: 1,
    mentioned: 1,
    text: '请开始处理',
    url: thread.url,
    at: endedAt,
    ref: null,
  })
  const prepared = await authorization.prepareGrant({
    channelId: thread.channelId,
    basis: 'admin_mention',
    projectId,
    threadIds: [thread.id],
    triggerId,
    threadId: thread.id,
    actorName: admin,
    actorId: admin,
  })
  await db.ticketAuthorization.append({
    id: randomUUID(),
    ticketId,
    ...prepared,
    createdAt: endedAt,
    recheckedAt: null,
    recheckResult: null,
    recheckReason: null,
    revokedAt: null,
  })
}

function githubComment(login: string, body: string, options: { type?: string, createdAt?: string } = {}) {
  const id = nextId()
  const createdAt = options.createdAt ?? at
  return { id, body, user: { login, type: options.type ?? 'User' }, html_url: `https://github.com/comment/${id}`, created_at: createdAt, updated_at: createdAt }
}

function gitlabNote(username: string, body: string, options: { bot?: boolean, system?: boolean, createdAt?: string } = {}) {
  const id = nextId()
  const createdAt = options.createdAt ?? at
  return {
    id,
    body,
    author: { id, username, name: username, ...(options.bot ? { bot: true } : {}) },
    system: options.system ?? false,
    created_at: createdAt,
    updated_at: createdAt,
    web_url: `https://gitlab.com/note/${id}`,
  }
}

describe('git 渠道已结束工单的人类后续', () => {
  it('gitHub 单张完成票收到非 @ 人类评论即恢复执行并保留已结束运行记录，重读不重复派工', async () => {
    const { admin, projectId, repository, thread, tag } = await setupGit('github')
    const ticketId = `T-done-${tag}`
    await createTicket(thread, projectId, ticketId, 'queued')
    const oldWorker = await db.worker.queue(ticketId, projectId, undefined, false, 'background')
    await db.worker.setReport(oldWorker.id, 'ready', '旧一轮交付摘要', endedAt)
    await db.worker.end(oldWorker.id, 'completed', endedAt)
    await db.ticket.finish(ticketId, 'done', endedAt, endedAt)
    await seedAdminMentionGrant(ticketId, { ...thread, url: thread.url ?? `https://github.com/${repository}/issues/1` }, projectId, admin)

    const comment = githubComment(admin, '还有一处遗留，继续处理一下')
    await courier.ingest(githubIngestor, thread, comment, 'comment', baseline, 'comment')
    const triggerId = `${thread.id}:comment:${comment.id}`
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'queued', endedAt: null })
    const workers = await db.worker.listByTicket(ticketId)
    expect(workers).toHaveLength(2)
    expect(workers[0]).toMatchObject({ id: oldWorker.id, status: 'ended', endedReason: 'completed', endedAt, reportState: 'ready', report: '旧一轮交付摘要', reportAt: endedAt })
    const resumed = workers[1]!
    expect(resumed.id).not.toBe(oldWorker.id)
    expect(resumed).toMatchObject({ status: 'queued', priority: 'human' })
    expect(await db.inbox.findById(`${triggerId}:inbox:${projectId}:ticket:${ticketId}`)).toMatchObject({
      type: 'manager',
      ticketId,
      triggerId,
      message: comment.body,
      kind: 'trigger',
    })
    expect(await db.inbox.findById(`${triggerId}:inbox:main`)).toBeUndefined()
    const route = await db.triggerRoute.find(triggerId)
    expect(route?.fanouts).toEqual([expect.objectContaining({ ticketId, role: 'revive' })])

    await courier.ingest(githubIngestor, thread, comment, 'comment', baseline, 'comment')
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'queued' })
    expect(await db.worker.listByTicket(ticketId)).toHaveLength(2)
    expect((await db.inbox.listByTicket(ticketId)).filter(item => item.triggerId === triggerId)).toHaveLength(1)
  })

  it('gitHub 同话题两张完成票按票号分别恢复，指不清时交主编排而不是总唤醒最后一张', async () => {
    const { admin, projectId, thread, tag } = await setupGit('github')
    const firstId = `T-one-${tag}`
    const secondId = `T-two-${tag}`
    await createTicket(thread, projectId, firstId, 'done')
    await createTicket(thread, projectId, secondId, 'done')
    await seedAdminMentionGrant(firstId, thread, projectId, admin)
    await seedAdminMentionGrant(secondId, thread, projectId, admin)

    const ambiguous = githubComment(admin, '这两张都还有后续，继续处理')
    await courier.ingest(githubIngestor, thread, ambiguous, 'comment', baseline, 'comment')
    const ambiguousTrigger = `${thread.id}:comment:${ambiguous.id}`
    expect((await db.ticket.findById(firstId))?.status).toBe('done')
    expect((await db.ticket.findById(secondId))?.status).toBe('done')
    expect(await db.worker.listByTicket(firstId)).toEqual([])
    expect(await db.worker.listByTicket(secondId)).toEqual([])
    expect(await db.inbox.findById(`${ambiguousTrigger}:inbox:main`)).toMatchObject({ type: 'orchestrator', ticketId: null, message: ambiguous.body })

    const firstComment = githubComment(admin, `${firstId} 这边还有遗留`)
    await courier.ingest(githubIngestor, thread, firstComment, 'comment', baseline, 'comment')
    const firstTrigger = `${thread.id}:comment:${firstComment.id}`
    expect(await db.ticket.findById(firstId)).toMatchObject({ status: 'queued' })
    expect((await db.ticket.findById(secondId))?.status).toBe('done')
    expect(await db.worker.listByTicket(firstId)).toMatchObject([{ status: 'queued', priority: 'human' }])
    expect(await db.worker.listByTicket(secondId)).toEqual([])
    expect(await db.inbox.findById(`${firstTrigger}:inbox:${projectId}:ticket:${firstId}`)).toMatchObject({ ticketId: firstId })
    expect(await db.inbox.findById(`${firstTrigger}:inbox:main`)).toBeUndefined()

    const secondComment = githubComment(admin, `看下 ${secondId} 这边，也继续处理`)
    await courier.ingest(githubIngestor, thread, secondComment, 'comment', baseline, 'comment')
    const secondTrigger = `${thread.id}:comment:${secondComment.id}`
    expect(await db.ticket.findById(firstId)).toMatchObject({ status: 'queued' })
    expect(await db.ticket.findById(secondId)).toMatchObject({ status: 'queued' })
    expect(await db.worker.listByTicket(secondId)).toMatchObject([{ status: 'queued', priority: 'human' }])
    expect(await db.inbox.findById(`${secondTrigger}:inbox:${projectId}:ticket:${secondId}`)).toMatchObject({ ticketId: secondId })
    expect(await db.inbox.findById(`${secondTrigger}:inbox:${projectId}:ticket:${firstId}`)).toMatchObject({ ticketId: firstId })
    expect(await db.inbox.findById(`${secondTrigger}:inbox:main`)).toBeUndefined()
  })

  it('gitHub 机器人评论不恢复完成票，只有已取消票的话题也不会误恢复', async () => {
    const { admin, bot, projectId, thread, tag } = await setupGit('github')
    const doneId = `T-done-${tag}`
    await createTicket(thread, projectId, doneId, 'done')
    await seedAdminMentionGrant(doneId, thread, projectId, admin)
    const botComment = githubComment('github-actions[bot]', `@${bot} 检查结果已更新`, { type: 'Bot' })
    await courier.ingest(githubIngestor, thread, botComment, 'comment', baseline, 'comment')
    const botTrigger = `${thread.id}:comment:${botComment.id}`
    expect((await db.ticket.findById(doneId))?.status).toBe('done')
    expect(await db.worker.listByTicket(doneId)).toEqual([])
    expect(await db.inbox.findById(`${botTrigger}:inbox:${projectId}:ticket:${doneId}`)).toBeUndefined()
    expect(await db.inbox.findById(`${botTrigger}:inbox:main`)).toBeUndefined()

    const cancelledThread = await db.thread.record({
      id: `${thread.id}:cancelled`,
      channelId: 'github',
      refId: `${thread.refId}:cancelled`,
      kind: 'issue',
      title: `Cancelled ${tag}`,
      url: thread.url,
      createdAt: at,
      updatedAt: at,
      projectId,
      triage: 'claimed',
      triagedAt: at,
    })
    const cancelledId = `T-cancelled-${tag}`
    await createTicket(cancelledThread, projectId, cancelledId, 'cancelled')
    const humanComment = githubComment(admin, '这个还能继续吗')
    await courier.ingest(githubIngestor, cancelledThread, humanComment, 'comment', baseline, 'comment')
    const cancelledTrigger = `${cancelledThread.id}:comment:${humanComment.id}`
    expect((await db.ticket.findById(cancelledId))?.status).toBe('cancelled')
    expect(await db.worker.listByTicket(cancelledId)).toEqual([])
    expect(await db.inbox.findById(`${cancelledTrigger}:inbox:${projectId}:ticket:${cancelledId}`)).toBeUndefined()
    expect(await db.inbox.findById(`${cancelledTrigger}:inbox:main`)).toMatchObject({ type: 'orchestrator', ticketId: null })
  })

  it('gitLab 完成票收到非 @ 人类评论恢复并唤醒，机器人与系统事件保持结束', async () => {
    const { admin, projectId, thread, tag } = await setupGit('gitlab')
    const ticketId = `T-gitlab-${tag}`
    await createTicket(thread, projectId, ticketId, 'done')
    await seedManualGrant(ticketId, 'gitlab', projectId, thread.id)

    const note = gitlabNote(admin, '这边还有遗留，继续处理一下')
    await courier.ingest(gitlabIngestor, thread, note, 'comment', baseline, 'note')
    const triggerId = `${thread.id}:note:${note.id}`
    expect(await db.ticket.findById(ticketId)).toMatchObject({ status: 'queued', endedAt: null })
    expect(await db.worker.listByTicket(ticketId)).toMatchObject([{ status: 'queued', priority: 'human' }])
    expect(await db.inbox.findById(`${triggerId}:inbox:${projectId}:ticket:${ticketId}`)).toMatchObject({ type: 'manager', ticketId, message: note.body })
    expect(await db.inbox.findById(`${triggerId}:inbox:main`)).toBeUndefined()

    await courier.ingest(gitlabIngestor, thread, note, 'comment', baseline, 'note')
    expect(await db.worker.listByTicket(ticketId)).toHaveLength(1)
    expect((await db.inbox.listByTicket(ticketId)).filter(item => item.triggerId === triggerId)).toHaveLength(1)

    const nextThread = await db.thread.record({
      id: `${thread.id}:next`,
      channelId: 'gitlab',
      refId: `${thread.refId}:next`,
      kind: 'issue',
      title: `GitLab bot boundary ${tag}`,
      url: thread.url,
      createdAt: at,
      updatedAt: at,
      projectId,
      triage: 'claimed',
      triagedAt: at,
    })
    const guardedId = `T-gitlab-guard-${tag}`
    await createTicket(nextThread, projectId, guardedId, 'done')
    await seedManualGrant(guardedId, 'gitlab', projectId, nextThread.id)
    const botNote = gitlabNote('ci-runner', '流水线重新执行', { bot: true })
    const systemNote = gitlabNote(admin, 'marked this issue as done', { system: true })
    for (const [kind, row] of [['bot', botNote], ['system', systemNote]] as const) {
      await courier.ingest(gitlabIngestor, nextThread, row, 'comment', baseline, 'note')
      const triggerIdForRow = `${nextThread.id}:note:${row.id}`
      expect((await db.ticket.findById(guardedId))?.status, kind).toBe('done')
      expect(await db.worker.listByTicket(guardedId), kind).toEqual([])
      expect(await db.inbox.findById(`${triggerIdForRow}:inbox:${projectId}:ticket:${guardedId}`), kind).toBeUndefined()
      expect(await db.inbox.findById(`${triggerIdForRow}:inbox:main`), kind).toBeUndefined()
    }
    expect((await db.ticket.findById(ticketId))?.status).toBe('queued')
  })

  it('gitLab 同话题两张完成票分别点名时各自恢复，非 @ 且无指向时交主编排分诊', async () => {
    const { admin, projectId, thread, tag } = await setupGit('gitlab')
    const firstId = `T-gitlab-one-${tag}`
    const secondId = `T-gitlab-two-${tag}`
    await createTicket(thread, projectId, firstId, 'done')
    await createTicket(thread, projectId, secondId, 'done')
    await seedManualGrant(firstId, 'gitlab', projectId, thread.id)
    await seedManualGrant(secondId, 'gitlab', projectId, thread.id)

    const ambiguous = gitlabNote(admin, '这两张还有后续，继续处理一下')
    await courier.ingest(gitlabIngestor, thread, ambiguous, 'comment', baseline, 'note')
    expect((await db.ticket.findById(firstId))?.status).toBe('done')
    expect((await db.ticket.findById(secondId))?.status).toBe('done')
    expect(await db.inbox.findById(`${thread.id}:note:${ambiguous.id}:inbox:main`)).toMatchObject({ type: 'orchestrator', ticketId: null, message: ambiguous.body })

    const firstNote = gitlabNote(admin, `${firstId} 这边还有遗留`)
    await courier.ingest(gitlabIngestor, thread, firstNote, 'comment', baseline, 'note')
    expect(await db.ticket.findById(firstId)).toMatchObject({ status: 'queued' })
    expect((await db.ticket.findById(secondId))?.status).toBe('done')
    expect(await db.worker.listByTicket(firstId)).toMatchObject([{ status: 'queued', priority: 'human' }])
    expect(await db.worker.listByTicket(secondId)).toEqual([])
    expect(await db.inbox.findById(`${thread.id}:note:${firstNote.id}:inbox:${projectId}:ticket:${firstId}`)).toMatchObject({ type: 'manager', ticketId: firstId, message: firstNote.body })

    const secondNote = gitlabNote(admin, `看下 ${secondId}，也继续处理`)
    await courier.ingest(gitlabIngestor, thread, secondNote, 'comment', baseline, 'note')
    expect((await db.ticket.findById(firstId))?.status).toBe('queued')
    expect(await db.ticket.findById(secondId)).toMatchObject({ status: 'queued' })
    expect(await db.worker.listByTicket(secondId)).toMatchObject([{ status: 'queued', priority: 'human' }])
    expect(await db.inbox.findById(`${thread.id}:note:${secondNote.id}:inbox:${projectId}:ticket:${secondId}`)).toMatchObject({ ticketId: secondId })
    expect(await db.inbox.findById(`${thread.id}:note:${secondNote.id}:inbox:main`)).toBeUndefined()
  })
})
