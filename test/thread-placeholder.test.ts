import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { recordThread } from '@/channel/_shared/thread'
import { placeholderThread } from '@/channel/_shared/thread-id'
import { db } from '@/database'
import { registerMissingThreads } from '@/service/admission'
import { courier } from '@/service/courier'

const at = '2026-01-01T00:00:00.000Z'
let projectId: string
let repository: string
let threadIds: string[]
let ticketIds: string[]

beforeEach(async () => {
  const suffix = randomUUID().slice(0, 8)
  projectId = `p-placeholder-${suffix}`
  repository = `acme/widgets-${suffix}`
  threadIds = []
  ticketIds = []
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('channel').values({ id: 'gitlab', name: 'GitLab', enabled: 1, host: 'https://gitlab.com', createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: `w-${suffix}`, directory: `/repo/${suffix}`, remoteUrl: `https://github.com/${repository}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
})

afterEach(async () => {
  if (ticketIds.length) {
    await db.deleteFrom('ticket_thread').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('inbox').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket').where('id', 'in', ticketIds).execute()
  }
  if (threadIds.length)
    await db.deleteFrom('thread').where('id', 'in', threadIds).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
})

describe('未入库话题的占位登记', () => {
  it('按规范的 GitHub/GitLab threadId 推导可回复的占位话题', () => {
    expect(placeholderThread('github:acme/widgets:1225', at)).toMatchObject({
      id: 'github:acme/widgets:1225',
      channelId: 'github',
      projectId: null,
      refId: 'acme/widgets:1225',
      kind: 'issue',
      title: '#1225',
      url: 'https://github.com/acme/widgets/issues/1225',
      triage: 'pending',
      triagedAt: null,
    })
    expect(placeholderThread('gitlab:https://gitlab.com/acme/widgets:issue:42', at)).toMatchObject({
      id: 'gitlab:https://gitlab.com/acme/widgets:issue:42',
      channelId: 'gitlab',
      refId: 'https://gitlab.com/acme/widgets:issue:42',
      kind: 'issue',
      title: '#42',
      url: 'https://gitlab.com/acme/widgets/issues/42',
    })
    expect(placeholderThread('gitlab:http://gitlab.example.com/team/app:pull:43', at)).toMatchObject({
      refId: 'http://gitlab.example.com/team/app:pull:43',
      kind: 'pull',
      title: '!43',
      url: 'http://gitlab.example.com/team/app/merge_requests/43',
    })
  })

  it('拒绝采集侧不会生成、因而无法复用的形式', () => {
    for (const id of ['github:acme/widgets', 'github:acme/widgets:0', 'github:acme/widgets:12x', 'github:ci:main', 'thread-1', 'gitlab:gitlab.example.com/team/app:pull:43', 'gitlab:https://gitlab.example.com/team/app:mr:1', 'gitlab:https://gitlab.example.com/team:issue:1'])
      expect(placeholderThread(id, at)).toBeNull()
  })

  it('auto 模式登记缺失话题，重复调用与采集回写都复用同一行', async () => {
    const id = `github:${repository}:1225`
    threadIds.push(id)
    await registerMissingThreads([id, id], 'auto')
    expect(await db.thread.findById(id)).toMatchObject({ channelId: 'github', refId: `${repository}:1225`, kind: 'issue', triage: 'pending', projectId: null })

    await registerMissingThreads([id], 'auto')
    const count = await db.selectFrom('thread').select(db.fn.countAll<number>().as('count')).where('id', '=', id).executeTakeFirstOrThrow()
    expect(Number(count.count)).toBe(1)

    const recorded = await recordThread({ channel: 'github', refId: `${repository}:1225`, kind: 'pull', title: '真实标题', url: `https://github.com/${repository}/pull/1225`, createdAt: at, updatedAt: '2026-01-02T00:00:00.000Z', projectId })
    expect(recorded).toMatchObject({ id, kind: 'pull', title: '真实标题', url: `https://github.com/${repository}/pull/1225`, triage: 'pending', projectId })
  }, 30_000)

  it('非 auto 模式不登记未入库话题，建票仍拒绝', async () => {
    for (const inferred of ['off', 'observe'] as const) {
      const id = `github:${repository}:1226`
      await registerMissingThreads([id], inferred)
      expect(await db.thread.findById(id)).toBeUndefined()
      await expect(db.ticket.createWithThreads(projectId, '未入库', [id])).rejects.toThrow('来源话题不存在')
    }
  }, 30_000)

  it('auto 模式只登记形式合法的话题', async () => {
    const id = `github:${repository}:bogus`
    await registerMissingThreads([id], 'auto')
    expect(await db.thread.findById(id)).toBeUndefined()
  }, 30_000)

  it('auto 模式登记后建票，后续触发会投给这张票', async () => {
    const id = `github:${repository}:1227`
    threadIds.push(id)
    await registerMissingThreads([id], 'auto')
    const ticket = await db.ticket.createWithThreads(projectId, '处理未入库 PR', [id])
    ticketIds.push(ticket.id)

    const thread = (await db.thread.findById(id))!
    expect(thread).toMatchObject({ projectId, triage: 'claimed' })
    expect(await db.ticketThread.listFollowers(id)).toEqual([{ ticketId: ticket.id, status: 'queued' }])
    expect(courier.recipients({ thread, tickets: [ticket], human: true, mentioned: true, fresh: true })).toMatchObject({
      follow: [{ ticket, target: { key: `${projectId}:ticket:${ticket.id}`, type: 'manager', projectId, ticketId: ticket.id } }],
      revive: [],
      fallback: null,
    })
  }, 30_000)
})
