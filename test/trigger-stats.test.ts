import { randomUUID } from 'node:crypto'
import { H3 } from 'h3'
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import triggerStatsRoute from '@/server/routes/trigger.stats.get'
import { admissionReason } from '@/utils/disposition'

const channels: string[] = []

afterEach(async () => {
  while (channels.length) {
    const channelId = channels.pop()!
    const triggerIds = db.selectFrom('trigger').select('id').where('channelId', '=', channelId)
    await db.deleteFrom('trigger_disposition').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_thread').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger').where('channelId', '=', channelId).execute()
    await db.deleteFrom('thread').where('channelId', '=', channelId).execute()
    await db.deleteFrom('channel').where('id', '=', channelId).execute()
  }
})

interface SeedTrigger {
  id: string
  threadId: string
  at: string
}

async function seedChannel(prefix: string): Promise<{ channelId: string, threadId: string }> {
  const suffix = randomUUID().slice(0, 8)
  const channelId = `${prefix}-${suffix}`
  const threadId = `${channelId}:topic:1`
  channels.push(channelId)
  const at = '2026-01-01T00:00:00.000Z'
  await db.insertInto('channel').values({ id: channelId, name: 'GitHub', enabled: 1, host: null, createdAt: at }).execute()
  await db.thread.record({ id: threadId, channelId, refId: 'owner/repo:1', kind: 'issue', title: '统计话题', url: null, createdAt: at, updatedAt: at })
  return { channelId, threadId }
}

async function insertTriggers(channelId: string, threadId: string, items: { at: string }[]): Promise<SeedTrigger[]> {
  const rows: SeedTrigger[] = items.map((item, index) => ({
    id: `${channelId}:trigger:${randomUUID().slice(0, 8)}:${index}`,
    threadId,
    at: item.at,
  }))
  for (let index = 0; index < rows.length; index += 200) {
    const chunk = rows.slice(index, index + 200)
    await db.insertInto('trigger').values(chunk.map(row => ({
      id: row.id,
      channelId,
      kind: 'comment' as const,
      actorName: 'alice',
      human: 1,
      mentioned: 1,
      text: '统计消息',
      url: null,
      at: row.at,
      ref: null,
    }))).execute()
    await db.insertInto('trigger_thread').values(chunk.map(row => ({
      triggerId: row.id,
      threadId: row.threadId,
      relation: 'primary' as const,
      createdAt: row.at,
    }))).execute()
  }
  return rows
}

async function appendAdmission(triggerId: string, outcome: string, at: string): Promise<void> {
  await db.triggerDisposition.append({
    triggerId,
    stage: 'admission',
    outcome,
    reason: admissionReason(outcome),
    at,
  })
}

describe('概览时间窗口聚合', () => {
  it('statsSince 对完整数据集返回 24h 总量、最近 1h、最新准入过滤分组与 24 个本地小时桶', async () => {
    const { channelId, threadId } = await seedChannel('trigger-stats')
    const now = new Date('2026-12-20T05:37:41.123Z')
    const since = new Date(now.getTime() - 86_400_000)
    const currentHour = new Date(now.getTime())
    currentHour.setMinutes(0, 0, 0)
    const bucketStarts = Array.from({ length: 24 }, (_, index) => new Date(currentHour.getTime() - (24 - index) * 3_600_000))
    const before = await db.trigger.statsSince(since.toISOString(), now)

    const items: { at: string }[] = []
    for (let index = 0; index < 1000; index++) {
      const bucket = index % 24
      const minute = 1 + Math.floor(index / 24)
      items.push({ at: new Date(bucketStarts[bucket]!.getTime() + minute * 60_000).toISOString() })
    }
    const bucketRows = await insertTriggers(channelId, threadId, items.slice())
    for (let index = 0; index < 120; index++)
      items.push({ at: new Date(now.getTime() - (index + 1) * 30_000).toISOString() })
    items.push({ at: bucketStarts[5]!.toISOString() })
    items.push({ at: new Date(bucketStarts[12]!.getTime() - 1).toISOString() })
    items.push({ at: currentHour.toISOString() })
    items.push({ at: since.toISOString() })
    items.push({ at: now.toISOString() })
    items.push({ at: new Date(now.getTime() + 1).toISOString() })
    items.push({ at: new Date(since.getTime() - 1).toISOString() })
    items.push({ at: new Date(bucketStarts[0]!.getTime() - 1).toISOString() })
    const extras = await insertTriggers(channelId, threadId, items.slice(1000))
    const safeRows = bucketRows.slice(200, 320).filter((_, offset) => (200 + offset) % 24 !== 0)

    for (let index = 0; index < 50; index++)
      await appendAdmission(safeRows[index]!.id, 'not_mentioned', new Date(now.getTime() - 60_000).toISOString())
    await appendAdmission(safeRows[50]!.id, 'not_mentioned', '2026-12-19T10:00:00.000Z')
    await appendAdmission(safeRows[50]!.id, 'admitted', '2026-12-19T11:00:00.000Z')
    for (let index = 251; index < 266; index++) {
      await appendAdmission(safeRows[index - 200]!.id, 'admitted', '2026-12-19T10:00:00.000Z')
      await appendAdmission(safeRows[index - 200]!.id, 'historical', '2026-12-19T11:00:00.000Z')
    }
    for (let index = 266; index < 281; index++) {
      await appendAdmission(safeRows[index - 200]!.id, 'not_mentioned', '2026-12-19T10:00:00.000Z')
      await appendAdmission(safeRows[index - 200]!.id, 'admitted', '2026-12-19T11:00:00.000Z')
    }
    await appendAdmission(safeRows[81]!.id, 'admitted', '2026-12-19T10:00:00.000Z')
    await appendAdmission(safeRows[81]!.id, 'not_mentioned', '2026-12-19T10:00:00.000Z')
    await appendAdmission(safeRows[82]!.id, 'not_mentioned', '2026-12-19T10:00:00.000Z')
    await appendAdmission(safeRows[82]!.id, 'admitted', '2026-12-19T10:00:00.000Z')
    await appendAdmission(extras[123]!.id, 'not_mentioned', new Date(now.getTime() - 60_000).toISOString())
    await appendAdmission(extras[125]!.id, 'not_mentioned', new Date(now.getTime() - 60_000).toISOString())
    await appendAdmission(extras[126]!.id, 'not_mentioned', new Date(now.getTime() - 60_000).toISOString())
    await appendAdmission(extras[127]!.id, 'not_mentioned', new Date(now.getTime() - 60_000).toISOString())

    const after = await db.trigger.statsSince(since.toISOString(), now)
    const timestamps = items.map(item => Date.parse(item.at))
    const expectedReceived = timestamps.filter(at => at >= since.getTime() && at <= now.getTime()).length
    const expectedRate = timestamps.filter(at => at >= now.getTime() - 3_600_000 && at <= now.getTime()).length
    const expectedBuckets = bucketStarts.map((start) => {
      const end = new Date(start.getTime() + 3_600_000)
      return timestamps.filter(at => at >= start.getTime() && at < end.getTime()).length
    })

    expect(after.received - before.received).toBe(expectedReceived)
    expect(after.rate - before.rate).toBe(expectedRate)
    expect(expectedReceived).toBeGreaterThan(1000)
    expect(expectedRate).toBeGreaterThanOrEqual(120)
    expect(after.filtered - before.filtered).toBe(67)
    expect(after.buckets).toHaveLength(24)
    expect(after.buckets.map(bucket => bucket.start)).toEqual(bucketStarts.map(start => start.toISOString()))
    expect(after.buckets.map(bucket => bucket.end)).toEqual(bucketStarts.map(start => new Date(start.getTime() + 3_600_000).toISOString()))
    expect(after.buckets.map((bucket, index) => bucket.count - before.buckets[index]!.count)).toEqual(expectedBuckets)
    const deltaReasons = new Map(after.filterReasons.map(row => [`${row.outcome}\0${row.reason}`, row.count]))
    for (const row of before.filterReasons)
      deltaReasons.set(`${row.outcome}\0${row.reason}`, (deltaReasons.get(`${row.outcome}\0${row.reason}`) ?? 0) - row.count)
    expect(deltaReasons.get(`not_mentioned\0${admissionReason('not_mentioned')}`)).toBe(52)
    expect(deltaReasons.get(`historical\0${admissionReason('historical')}`)).toBe(15)
    expect([...deltaReasons.values()].filter(count => count !== 0)).toEqual(expect.arrayContaining([52, 15]))
  })

  it('trigger/stats 路由返回服务端聚合结果且不再受最近 100 条限制', async () => {
    const { channelId, threadId } = await seedChannel('trigger-stats-route')
    const app = new H3().get('/trigger/stats', triggerStatsRoute)
    const now = Date.now()
    const before = await db.trigger.statsSince(new Date(now - 86_400_000).toISOString())
    const rows = await insertTriggers(channelId, threadId, Array.from({ length: 130 }, (_, index) => ({ at: new Date(now - 60_000 - index * 1000).toISOString() })))
    for (let index = 0; index < 12; index++)
      await appendAdmission(rows[index]!.id, 'not_mentioned', new Date(now - 30_000).toISOString())
    const response = await app.fetch(new Request('http://localhost/trigger/stats'))
    expect(response.status).toBe(200)
    const stats = await response.json() as { received: number, rate: number, filtered: number, filterReasons: { outcome: string, reason: string, count: number }[], buckets: { start: string, end: string, count: number }[] }
    expect(stats.received - before.received).toBeGreaterThanOrEqual(130)
    expect(stats.rate).toBeGreaterThanOrEqual(130)
    expect(stats.filtered - before.filtered).toBeGreaterThanOrEqual(12)
    expect(stats.buckets).toHaveLength(24)
    expect(stats.filterReasons.find(row => row.outcome === 'not_mentioned')?.count).toBeGreaterThanOrEqual(12)
    expect(stats.received).toBeGreaterThan(100)
  })
})
