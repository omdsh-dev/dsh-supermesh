import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { H3 } from 'h3'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const at = '2026-01-01T00:00:00.000Z'
let db: typeof import('@/database').db
let delivery: typeof import('@/service/delivery').delivery
let statusHandler: typeof import('@/server/routes/status.get').default
let blockedHandler: typeof import('@/server/routes/delivery.blocked.get').default
let recentHandler: typeof import('@/server/routes/delivery.get').default
let tempHome: string
let previousHome: string | undefined

beforeAll(async () => {
  const root = resolve('.temp')
  await mkdir(root, { recursive: true })
  tempHome = await mkdtemp(join(root, 'delivery-blocked-'))
  previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = tempHome
  const [database, deliveryService, status, blocked, recent] = await Promise.all([
    import('@/database'),
    import('@/service/delivery'),
    import('@/server/routes/status.get'),
    import('@/server/routes/delivery.blocked.get'),
    import('@/server/routes/delivery.get'),
  ])
  db = database.db
  delivery = deliveryService.delivery
  statusHandler = status.default
  blockedHandler = blocked.default
  recentHandler = recent.default
})

afterAll(async () => {
  if (db)
    await db.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  const root = resolve('.temp')
  if (tempHome && (resolve(tempHome).startsWith(`${root}\\`) || resolve(tempHome).startsWith(`${root}/`)))
    await rm(tempHome, { recursive: true, force: true })
})

describe('全量受阻投递', () => {
  it('超过最近 100 条 inbox 的旧受阻投递仍出现在受阻列表、路由和顶部状态', async () => {
    const suffix = randomUUID().slice(0, 8)
    const channelId = 'github'
    const threadId = `github:owner/delivery-${suffix}:9`
    const triggerId = `${threadId}:comment:old`
    const oldId = `old-blocked-${suffix}`
    const error = `remote_rejected[304045] 频率限制：稍后重试 ${suffix}`
    await db.insertInto('channel').values({ id: channelId, name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.thread.record({ id: threadId, channelId, refId: `owner/delivery-${suffix}:9`, kind: 'issue', title: `旧受阻话题 ${suffix}`, url: `https://github.com/owner/delivery-${suffix}/issues/9`, createdAt: at, updatedAt: at })
    await db.trigger.ingest({ id: triggerId, channelId, threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '旧消息', url: null, at, ref: null })
    await db.inbox.enqueue({ id: oldId, type: 'user', origin: 'manager', kind: 'notice', threadId, triggerId, message: '旧受阻投递' })
    await db.inbox.markStalled(oldId, error)
    await db.updateTable('inbox').set({ createdAt: '2500-01-01T00:00:00.000Z' }).where('id', '=', oldId).execute()
    const newerIds: string[] = []
    for (let index = 0; index < 150; index++)
      newerIds.push(`new-${suffix}-${index}`)
    for (const id of newerIds)
      await db.inbox.enqueue({ id, type: 'user', origin: 'manager', kind: 'notice', projectId: null, message: `新消息 ${id}` })
    await db.updateTable('inbox').set({ createdAt: '2500-01-02T00:00:00.000Z' }).where('id', 'in', newerIds).execute()

    const recent = await delivery.listRecent()
    expect(recent).toHaveLength(100)
    expect(recent.some(row => row.id === oldId)).toBe(false)

    const blocked = await delivery.listBlocked()
    const old = blocked.find(row => row.id === oldId)
    expect(old).toMatchObject({ id: oldId, deliveryAcknowledged: false, deliveryError: error, status: 'pending', deliveryState: 'failed' })
    expect(old?.thread).toMatchObject({ id: threadId, title: `旧受阻话题 ${suffix}`, channelId, refId: `owner/delivery-${suffix}:9`, kind: 'issue' })

    const app = new H3().get('/delivery/blocked', blockedHandler).get('/delivery', recentHandler).get('/status', statusHandler)
    const blockedResponse = await app.fetch(new Request('http://localhost/delivery/blocked'))
    expect(blockedResponse.status).toBe(200)
    const blockedRows = await blockedResponse.json() as { id: string, thread: { title: string } | null }[]
    expect(blockedRows.find(row => row.id === oldId)?.thread?.title).toBe(`旧受阻话题 ${suffix}`)

    const recentResponse = await app.fetch(new Request('http://localhost/delivery'))
    const recentRows = await recentResponse.json() as { id: string }[]
    expect(recentRows).toHaveLength(100)
    expect(recentRows.some(row => row.id === oldId)).toBe(false)

    const statusResponse = await app.fetch(new Request('http://localhost/status'))
    expect(statusResponse.status).toBe(200)
    const status = await statusResponse.json() as { state: string, reason: string | null }
    expect(status.state).toBe('delivery_failed')
    expect(status.reason).toContain(`频率限制：稍后重试 ${suffix}`)
    expect(status.reason).toContain(`GitHub issue owner/delivery-${suffix}:9`)

    expect(await delivery.acknowledge([oldId])).toBe(1)
    expect((await delivery.listBlocked()).some(row => row.id === oldId)).toBe(false)
    const afterStatus = await (await app.fetch(new Request('http://localhost/status'))).json() as { state: string, reason: string | null }
    expect(afterStatus.reason ?? '').not.toContain(suffix)
    expect(await db.inbox.findById(oldId)).toMatchObject({ status: 'pending', deliveryState: 'failed', deliveryError: error })
  })
})
