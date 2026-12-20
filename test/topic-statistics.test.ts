import { randomUUID } from 'node:crypto'
import { H3 } from 'h3'
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import threadRoute from '@/server/routes/thread.get'
import topicCountRoute from '@/server/routes/topic.count.get'
import topicDetailRoute from '@/server/routes/topic.detail.get'
import topicRoute from '@/server/routes/topic.get'
import triggerRoute from '@/server/routes/trigger.get'
import { topic } from '@/service/topic'
import { admissionReason } from '@/utils/disposition'

const at = '2026-01-01T00:00:00.000Z'
const channelIds: string[] = []
const projectIds: string[] = []

afterEach(async () => {
  while (channelIds.length) {
    const channelId = channelIds.pop()!
    const triggerIds = db.selectFrom('trigger').select('id').where('channelId', '=', channelId)
    const threadIds = db.selectFrom('thread').select('id').where('channelId', '=', channelId)
    await db.deleteFrom('inbox').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('inbox').where('threadId', 'in', threadIds).execute()
    await db.deleteFrom('trigger_disposition').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_route').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_fanout').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_handback').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('ticket_thread').where('threadId', 'in', threadIds).execute()
    await db.deleteFrom('trigger_thread').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_thread').where('threadId', 'in', threadIds).execute()
    await db.deleteFrom('trigger').where('channelId', '=', channelId).execute()
    await db.deleteFrom('thread').where('channelId', '=', channelId).execute()
    await db.deleteFrom('ticket').where('channelId', '=', channelId).execute()
    await db.deleteFrom('channel').where('id', '=', channelId).execute()
  }
  while (projectIds.length) {
    const projectId = projectIds.pop()!
    await db.deleteFrom('ticket').where('projectId', '=', projectId).execute()
    await db.deleteFrom('project').where('id', '=', projectId).execute()
  }
})

interface SeededTopic {
  threadId: string
  triggerId: string
  at: string
}

async function createChannel(prefix: string): Promise<string> {
  const channelId = `${prefix}-${randomUUID().slice(0, 8)}`
  channelIds.push(channelId)
  await db.insertInto('channel').values({ id: channelId, name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  return channelId
}

async function seedTopics(channelId: string, count: number, baseMs = Date.parse('2026-03-01T00:00:00.000Z')): Promise<SeededTopic[]> {
  const rows: SeededTopic[] = []
  const threads = []
  const triggers = []
  const links = []
  for (let index = 0; index < count; index++) {
    const threadId = `${channelId}:thread:${index}`
    const triggerId = `${threadId}:comment:${index}`
    const time = new Date(baseMs + index * 1000).toISOString()
    threads.push({ id: threadId, channelId, mainAgentId: null, projectId: null, refId: `owner/repo:${index}`, kind: 'issue' as const, title: `话题 ${index}`, url: null, createdAt: time, updatedAt: time, triage: 'pending' as const, triagedAt: null })
    triggers.push({ id: triggerId, channelId, kind: 'comment' as const, actorName: 'alice', human: 1, mentioned: 1, text: `消息 ${index}`, url: null, at: time, ref: null })
    links.push({ triggerId, threadId, relation: 'primary' as const, createdAt: time })
    rows.push({ threadId, triggerId, at: time })
  }
  for (let index = 0; index < count; index += 200) {
    await db.insertInto('thread').values(threads.slice(index, index + 200)).execute()
    await db.insertInto('trigger').values(triggers.slice(index, index + 200)).execute()
    await db.insertInto('trigger_thread').values(links.slice(index, index + 200)).execute()
  }
  return rows
}

async function deliver(triggerId: string, threadId: string, id: string, mode: 'pending' | 'stalled' | 'retrying' | 'done' | 'cancelled'): Promise<void> {
  await db.inbox.enqueue({ id, type: 'user', origin: 'manager', kind: 'notice', triggerId, threadId, message: '测试投递' })
  if (mode === 'stalled')
    await db.inbox.markStalled(id, 'remote_rejected[304045] 频率限制：稍后重试')
  else if (mode === 'retrying')
    await db.inbox.recordDeliveryFailure(id, 'remote_rejected[304045] 频率限制：稍后重试', '2099-01-01T00:00:00.000Z')
  else if (mode === 'done')
    await db.inbox.markDone(id, at)
  else if (mode === 'cancelled')
    await db.updateTable('inbox').set({ status: 'cancelled' }).where('id', '=', id).execute()
}

describe('触发页全量统计与分页', () => {
  it('超过 1000 条触发和话题时计数、筛选 total 与分页保持完整', async () => {
    const channelId = await createChannel('topic-full')
    const rows = await seedTopics(channelId, 1050)
    for (let index = 0; index < 200; index++)
      await deliver(rows[index]!.triggerId, rows[index]!.threadId, `${rows[index]!.triggerId}:inbox`, 'pending')
    for (let index = 200; index < 250; index++)
      await deliver(rows[index]!.triggerId, rows[index]!.threadId, `${rows[index]!.triggerId}:inbox`, 'stalled')
    for (let index = 250; index < 350; index++)
      await deliver(rows[index]!.triggerId, rows[index]!.threadId, `${rows[index]!.triggerId}:inbox`, 'done')
    for (let index = 350; index < 390; index++) {
      await db.triggerDisposition.append({
        triggerId: rows[index]!.triggerId,
        stage: 'admission',
        outcome: 'not_mentioned',
        reason: admissionReason('not_mentioned'),
        at: rows[index]!.at,
      })
    }

    expect(await topic.count({ channel: channelId })).toEqual({ all: 1050, pending: 200, done: 100, stalled: 50, filtered: 40 })

    const first = await topic.page({ channel: channelId }, 1, 5)
    expect(first.total).toBe(1050)
    expect(first.page).toBe(1)
    expect(first.pageSize).toBe(5)
    expect(first.data).toHaveLength(5)
    expect(first.data.map(row => row.latest.id)).toEqual(rows.slice(1045).reverse().map(row => row.triggerId))
    expect(first.data.every(row => row.events.length === 1 && row.events[0]!.id === row.latest.id)).toBe(true)

    const middle = await topic.page({ channel: channelId }, 100, 5)
    expect(middle.total).toBe(1050)
    expect(middle.data).toHaveLength(5)
    expect(middle.data[0]!.latest.id).toBe(rows[1050 - 99 * 5 - 1]!.triggerId)

    const last = await topic.page({ channel: channelId }, 210, 5)
    expect(last.total).toBe(1050)
    expect(last.data).toHaveLength(5)
    expect(last.data.at(-1)!.latest.id).toBe(rows[0]!.triggerId)

    const filtered = await topic.page({ channel: channelId, status: 'filtered' }, 1, 10)
    expect(filtered.total).toBe(40)
    expect(filtered.data).toHaveLength(10)
    expect(filtered.data.map(row => row.latest.id)).toEqual(rows.slice(350, 390).reverse().slice(0, 10).map(row => row.triggerId))

    const stalled = await topic.page({ channel: channelId, status: 'stalled' }, 1, 100)
    expect(stalled.total).toBe(50)
    expect(stalled.data).toHaveLength(50)

    expect((await topic.page({ channel: channelId }, 999, 5)).data).toEqual([])
  })

  it('筛选计数覆盖查询词、渠道、类型、提及状态与跨话题的全量匹配', async () => {
    const channelId = await createChannel('topic-filter')
    const rows = await seedTopics(channelId, 1050)
    const countsAll = await topic.count({ channel: channelId })
    expect(countsAll.all).toBe(1050)

    await db.updateTable('trigger').set({ mentioned: 0 }).where('id', 'in', rows.slice(0, 30).map(row => row.triggerId)).execute()
    expect((await topic.count({ channel: channelId, mentionedOnly: true })).all).toBe(1020)

    await db.updateTable('trigger').set({ kind: 'push' }).where('id', 'in', rows.filter((_, index) => index % 3 === 0).map(row => row.triggerId)).execute()
    expect((await topic.count({ channel: channelId, kind: 'push' })).all).toBe(350)
    expect((await topic.page({ channel: channelId, kind: 'push' }, 1, 5)).total).toBe(350)

    expect((await topic.count({ channel: channelId, query: 'owner/repo:777' })).all).toBe(1)
    expect((await topic.page({ channel: channelId, query: 'owner/repo:777' }, 1, 5)).data.map(row => row.latest.id)).toEqual([rows[777]!.triggerId])
    expect((await topic.count({ channel: channelId, query: channelId })).all).toBe(1050)
    expect((await topic.page({ channel: channelId, query: channelId }, 2, 5)).total).toBe(1050)

    expect((await topic.count({ channel: 'no-such-channel' })).all).toBe(0)
  })

  it('派生状态按最新准入、投递受阻、待处理、已处理的优先级计数', async () => {
    const channelId = await createChannel('topic-status')
    const projectId = `topic-status-project-${randomUUID().slice(0, 8)}`
    projectIds.push(projectId)
    await db.insertInto('project').values({ id: projectId, name: `项目-${channelId}`, workspaceId: `ws-${channelId}`, directory: `/tmp/${channelId}`, remoteUrl: `https://github.com/${channelId}`, enabled: 1, orchestratorSessionId: null, defaultMainAgentId: null, createdAt: at, updatedAt: at }).execute()
    const base = Date.parse('2026-04-01T00:00:00.000Z')
    const topics: SeededTopic[] = []
    for (let index = 0; index < 10; index++) {
      const threadId = `${channelId}:topic:${index}`
      const triggerId = `${threadId}:comment:${index}`
      const time = new Date(base + index * 60_000).toISOString()
      topics.push({ threadId, triggerId, at: time })
      await db.thread.record({ id: threadId, channelId, projectId: index < 2 ? projectId : null, refId: `owner/repo:${index}`, kind: 'issue', title: index === 0 ? 'Alpha 话题' : `话题 ${index}`, url: null, createdAt: time, updatedAt: time })
      await db.trigger.ingest({ id: triggerId, channelId, threadId, kind: index === 0 ? 'push' : 'comment', actorName: index === 4 ? 'bob' : 'alice', human: 1, mentioned: index === 0 ? 0 : 1, text: index === 2 ? 'needle-2' : `内容 ${index}`, url: null, at: time, ref: null })
    }
    await deliver(topics[0]!.triggerId, topics[0]!.threadId, `${topics[0]!.triggerId}:inbox:a`, 'stalled')
    await deliver(topics[0]!.triggerId, topics[0]!.threadId, `${topics[0]!.triggerId}:inbox:b`, 'pending')
    await db.triggerDisposition.append({ triggerId: topics[0]!.triggerId, stage: 'admission', outcome: 'not_mentioned', reason: admissionReason('not_mentioned'), at: topics[0]!.at })
    await deliver(topics[1]!.triggerId, topics[1]!.threadId, `${topics[1]!.triggerId}:inbox:a`, 'done')
    await deliver(topics[1]!.triggerId, topics[1]!.threadId, `${topics[1]!.triggerId}:inbox:b`, 'stalled')
    await deliver(topics[2]!.triggerId, topics[2]!.threadId, `${topics[2]!.triggerId}:inbox`, 'pending')
    await deliver(topics[3]!.triggerId, topics[3]!.threadId, `${topics[3]!.triggerId}:inbox`, 'retrying')
    await deliver(topics[4]!.triggerId, topics[4]!.threadId, `${topics[4]!.triggerId}:inbox`, 'done')
    await db.triggerDisposition.append({ triggerId: topics[5]!.triggerId, stage: 'admission', outcome: 'admitted', reason: admissionReason('admitted'), at: topics[5]!.at })
    await deliver(topics[7]!.triggerId, topics[7]!.threadId, `${topics[7]!.triggerId}:inbox:a`, 'pending')
    await deliver(topics[7]!.triggerId, topics[7]!.threadId, `${topics[7]!.triggerId}:inbox:b`, 'done')
    await deliver(topics[8]!.triggerId, topics[8]!.threadId, `${topics[8]!.triggerId}:inbox`, 'cancelled')
    const ticketId = `T-777-${channelId}`
    await db.insertInto('ticket').values({ id: ticketId, projectId, channelId, mainAgentId: null, title: '关联任务', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
    await db.ticketThread.link(ticketId, topics[9]!.threadId, at, 'source')
    await deliver(topics[9]!.triggerId, topics[9]!.threadId, `${topics[9]!.triggerId}:inbox`, 'done')

    expect(await topic.count({ channel: channelId })).toEqual({ all: 10, pending: 3, done: 3, stalled: 1, filtered: 1 })
    expect((await topic.page({ channel: channelId, status: 'pending' }, 1, 10)).data.map(row => row.latest.thread.id).sort()).toEqual([topics[2]!.threadId, topics[3]!.threadId, topics[7]!.threadId].sort())
    expect((await topic.page({ channel: channelId, status: 'done' }, 1, 10)).data.map(row => row.latest.thread.id).sort()).toEqual([topics[4]!.threadId, topics[8]!.threadId, topics[9]!.threadId].sort())
    expect((await topic.page({ channel: channelId, status: 'filtered' }, 1, 10)).data.map(row => row.latest.thread.id)).toEqual([topics[0]!.threadId])
    expect((await topic.page({ channel: channelId, status: 'stalled' }, 1, 10)).data.map(row => row.latest.thread.id)).toEqual([topics[1]!.threadId])
    expect((await topic.page({ channel: channelId, status: 'not-delivered' }, 1, 10)).data.map(row => row.latest.thread.id).sort()).toEqual([topics[5]!.threadId, topics[6]!.threadId].sort())

    expect((await topic.count({ channel: channelId, kind: 'push' })).all).toBe(1)
    expect((await topic.count({ channel: channelId, mentionedOnly: true })).all).toBe(9)
    expect((await topic.count({ channel: channelId, query: 'Alpha 话题' })).all).toBe(1)
    expect((await topic.count({ channel: channelId, query: 'T-777' })).all).toBe(1)
    expect((await topic.page({ channel: channelId, query: 'T-777' }, 1, 10)).data.map(row => row.latest.thread.id)).toEqual([topics[9]!.threadId])
    expect((await topic.count({ channel: channelId, query: 'needle-2' })).all).toBe(1)
    expect((await topic.count({ channel: channelId, query: 'bob' })).all).toBe(1)
    expect((await topic.count({ channel: channelId, query: `项目-${channelId}` })).all).toBe(2)
    expect((await topic.count({ channel: channelId, query: 'no-such-text' })).all).toBe(0)
  })
})

describe('触发详情按话题直接读取完整历史', () => {
  it('超过 1000 条新触发/话题后旧话题仍返回完整事件、投递、处置、路由与上下文', async () => {
    const channelId = await createChannel('topic-detail')
    const recent = await seedTopics(channelId, 1100)
    const projectId = `topic-detail-project-${randomUUID().slice(0, 8)}`
    projectIds.push(projectId)
    await db.insertInto('project').values({ id: projectId, name: `旧项目-${channelId}`, workspaceId: `ws-${channelId}`, directory: `/tmp/${channelId}-old`, remoteUrl: `https://github.com/${channelId}`, enabled: 1, orchestratorSessionId: null, defaultMainAgentId: null, createdAt: at, updatedAt: at }).execute()
    const targetThreadId = `${channelId}:thread:old`
    const base = Date.parse('2026-02-01T00:00:00.000Z')
    const times = [0, 1, 2].map(offset => new Date(base - (offset + 1) * 3_600_000).toISOString())
    await db.thread.record({ id: targetThreadId, channelId, projectId, refId: 'owner/old:9', kind: 'issue', title: '旧话题标题', url: 'https://github.com/owner/old/issues/9', createdAt: times[2]!, updatedAt: times[0]! })
    const triggerIds: string[] = []
    for (const [index, time] of times.entries()) {
      const triggerId = `${targetThreadId}:comment:${index}`
      triggerIds.push(triggerId)
      await db.trigger.ingest({ id: triggerId, channelId, threadId: targetThreadId, kind: 'comment', actorName: 'old-user', human: 1, mentioned: 1, text: `旧消息 ${index}`, url: null, at: time, ref: null })
    }
    const [newestTrigger, , oldestTrigger] = triggerIds as [string, string, string]
    for (let index = 0; index < 120; index++)
      await deliver(oldestTrigger, targetThreadId, `${oldestTrigger}:inbox:${index}`, 'done')
    const ticketId1 = `T-OLD-1-${channelId}`
    const ticketId2 = `T-OLD-2-${channelId}`
    await db.insertInto('ticket').values({ id: ticketId1, projectId, channelId, mainAgentId: null, title: '旧任务', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
    await db.insertInto('ticket').values({ id: ticketId2, projectId, channelId, mainAgentId: null, title: '旧任务二', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
    const admissionAt = new Date(base - 2.9 * 3_600_000).toISOString()
    await db.triggerDisposition.append({ triggerId: oldestTrigger, stage: 'admission', outcome: 'admitted', reason: '通过', at: admissionAt })
    await db.triggerDisposition.append({ triggerId: oldestTrigger, stage: 'evaluation', outcome: 'entered', reason: '进入评估', at: admissionAt })
    await db.triggerDisposition.append({ triggerId: oldestTrigger, stage: 'delivery', outcome: 'queued', reason: '发给工单 T-OLD-1', at: admissionAt, ticketId: ticketId1 })
    await db.triggerDisposition.append({ triggerId: oldestTrigger, stage: 'ticket', outcome: 'created', reason: '已创建工单 T-OLD-1', at: admissionAt, ticketId: ticketId1 })
    await db.triggerDisposition.append({ triggerId: oldestTrigger, stage: 'handback', outcome: 'handed_back', reason: '交回重评', at: admissionAt, ticketId: ticketId1 })
    await db.triggerRoute.ensureFanout(oldestTrigger, [{ ticketId: ticketId1, role: 'follow' }, { ticketId: ticketId2, role: 'revive' }], admissionAt)
    await db.triggerRoute.recordHandback(oldestTrigger, ticketId2, '不属于该票', admissionAt)
    await db.ticketThread.link(ticketId1, targetThreadId, at, 'source')
    await db.triggerThread.addContext(oldestTrigger, recent[0]!.threadId, 'correlation', admissionAt)
    await db.triggerThread.addContext(oldestTrigger, recent[1]!.threadId, 'context', admissionAt)
    await deliver(newestTrigger, targetThreadId, `${newestTrigger}:inbox:0`, 'pending')

    const events = await topic.detail(targetThreadId)
    expect(events.map(event => event.id)).toEqual([newestTrigger, triggerIds[1], oldestTrigger])
    expect(events.every(event => event.thread.project === `旧项目-${channelId}`)).toBe(true)
    expect(events[0]!.tickets).toEqual([ticketId1])
    const oldest = events[2]!
    expect(oldest.deliveries).toHaveLength(120)
    expect(oldest.deliveries.every(item => item.status === 'done')).toBe(true)
    expect(oldest.dispositions.map(item => item.stage)).toEqual(['admission', 'evaluation', 'delivery', 'ticket', 'handback'])
    expect(oldest.dispositions[4]).toMatchObject({ outcome: 'handed_back', reason: '交回重评', ticketId: ticketId1 })
    expect(oldest.route.requeued).toBe(false)
    expect(oldest.route.fanout).toEqual([
      { ticketId: ticketId1, role: 'follow', createdAt: admissionAt },
      { ticketId: ticketId2, role: 'revive', createdAt: admissionAt },
    ])
    expect(oldest.route.handbacks).toEqual([{ ticketId: ticketId2, reason: '不属于该票', at: admissionAt }])
    expect(oldest.contexts.map(context => [context.thread.id, context.relation])).toEqual([
      [recent[0]!.threadId, 'correlation'],
      [recent[1]!.threadId, 'context'],
    ])

    const detailApp = new H3().get('/topic/detail', topicDetailRoute)
    const detailResponse = await detailApp.fetch(new Request(`http://localhost/topic/detail?id=${encodeURIComponent(targetThreadId)}`))
    expect(detailResponse.status).toBe(200)
    const fromRoute = await detailResponse.json() as typeof events
    expect(fromRoute.map(event => event.id)).toEqual([newestTrigger, triggerIds[1], oldestTrigger])
    expect(fromRoute[2]!.deliveries).toHaveLength(120)
    expect(fromRoute[2]!.dispositions).toHaveLength(5)
    expect(fromRoute[2]!.route.fanout).toHaveLength(2)
    expect((await (await detailApp.fetch(new Request('http://localhost/topic/detail?id=missing'))).json() as unknown[])).toEqual([])

    const pageApp = new H3().get('/topic', topicRoute).get('/topic/count', topicCountRoute)
    const pageResponse = await pageApp.fetch(new Request(`http://localhost/topic?channel=${encodeURIComponent(channelId)}&page=1&pageSize=5`))
    expect(pageResponse.status).toBe(200)
    const page = await pageResponse.json() as { data: unknown[], total: number, page: number, pageSize: number }
    expect(page.total).toBe(1101)
    expect(page.data).toHaveLength(5)
    expect(page.pageSize).toBe(5)
    const countResponse = await pageApp.fetch(new Request(`http://localhost/topic/count?channel=${encodeURIComponent(channelId)}`))
    expect(await countResponse.json()).toEqual({ all: 1101, pending: 1, done: 0, stalled: 0, filtered: 0 })

    const boundedApp = new H3().get('/trigger', triggerRoute).get('/thread', threadRoute)
    const recentTriggers = await (await boundedApp.fetch(new Request('http://localhost/trigger'))).json() as { id: string }[]
    expect(recentTriggers.length).toBeLessThanOrEqual(100)
    expect(recentTriggers.some(item => item.id === oldestTrigger)).toBe(false)
    const recentThreads = await (await boundedApp.fetch(new Request('http://localhost/thread'))).json() as { id: string }[]
    expect(recentThreads.length).toBeLessThanOrEqual(1000)
    expect(recentThreads.some(item => item.id === targetThreadId)).toBe(false)
  })
})
