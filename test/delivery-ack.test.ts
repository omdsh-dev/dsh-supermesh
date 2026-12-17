import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/database'
import { delivery } from '@/service/delivery'
import { isBlockedDelivery } from '@/utils/display'

const at = '2026-01-01T00:00:00.000Z'
let suffix: string
let channelId: string
let threadId: string
let triggerId: string
let inboxId: string

beforeEach(async () => {
  suffix = randomUUID().slice(0, 8)
  channelId = `delivery-ack-${suffix}`
  threadId = `${channelId}:group:${suffix}`
  triggerId = `${threadId}:msg:ack`
  inboxId = `delivery-ack-inbox-${suffix}`
  await db.insertInto('channel').values({ id: channelId, name: 'QQ', enabled: 1, host: null, createdAt: at }).execute()
  await db.thread.record({ id: threadId, channelId, refId: `group:${suffix}`, kind: 'chat', title: '测试群', url: null, createdAt: at, updatedAt: at })
  await db.trigger.ingest({ id: triggerId, channelId, threadId, kind: 'comment', actorName: 'hairy', human: 1, mentioned: 1, text: '测试', url: null, at, ref: null })
  await db.inbox.enqueue({ id: inboxId, type: 'user', origin: 'manager', kind: 'notice', projectId: null, threadId, triggerId, message: '测试投递' })
})

afterEach(async () => {
  await db.deleteFrom('source_state').where('channelId', '=', channelId).execute()
  await db.deleteFrom('inbox').where('id', '=', inboxId).execute()
  await db.deleteFrom('trigger').where('id', '=', triggerId).execute()
  await db.deleteFrom('thread').where('id', '=', threadId).execute()
  await db.deleteFrom('channel').where('id', '=', channelId).execute()
})

async function recentRow() {
  return (await delivery.listRecent(1000)).find(row => row.id === inboxId)
}

describe('受阻投递确认状态', () => {
  it('确认后持久隐藏概览提示但保留投递失败状态和历史错误，新失败尝试重新提示', async () => {
    const raw = 'remote_rejected[40034105] API Error [/v2/groups/0AA47ACF54FCEF133435869D422E5214/messages]: 消息发送失败，群聊主动消息需要群主在群机器人资料卡中打开“机器人主动在群聊内发言”开关'
    const future = '2026-01-01T00:00:10.000Z'
    await db.inbox.recordDeliveryFailure(inboxId, raw, future)

    const blocked = await recentRow()
    expect(blocked).toMatchObject({ deliveryAttempts: 1, deliveryError: raw, status: 'pending', deliveryState: 'failed', deliveryAcknowledged: false })
    expect(isBlockedDelivery(blocked!)).toBe(true)

    expect(await delivery.acknowledge([inboxId, inboxId])).toBe(1)
    const acknowledged = await recentRow()
    expect(acknowledged?.deliveryAcknowledged).toBe(true)
    expect(isBlockedDelivery(acknowledged!)).toBe(false)
    expect(await db.inbox.findById(inboxId)).toMatchObject({ status: 'pending', deliveryState: 'failed', deliveryAttempts: 1, deliveryError: raw })

    await db.inbox.recordDeliveryFailure(inboxId, 'remote_rejected[304045] 频率限制：稍后重试', future)
    const retried = await recentRow()
    expect(retried).toMatchObject({ deliveryAttempts: 2, deliveryState: 'failed', deliveryError: 'remote_rejected[304045] 频率限制：稍后重试', deliveryAcknowledged: false })
    expect(isBlockedDelivery(retried!)).toBe(true)

    expect(await delivery.acknowledge([inboxId])).toBe(1)
    await db.inbox.markStalled(inboxId, 'remote_rejected[304045] 频率限制：稍后重试')
    const stalled = await recentRow()
    expect(stalled).toMatchObject({ status: 'pending', deliveryState: 'failed', nextRetryAt: null, deliveryError: 'remote_rejected[304045] 频率限制：稍后重试', deliveryAcknowledged: false })
    expect(isBlockedDelivery(stalled!)).toBe(true)
  })
})
