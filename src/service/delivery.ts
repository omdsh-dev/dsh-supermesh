import type { InboxRow } from '@/database/inbox-roles'
import type { DeliveryAcknowledgement } from '@/database/models/delivery-ack'
import { db } from '@/database'
import { isBlockedDelivery } from '@/utils/display'
import { defineService } from '@/utils/service'

export type DeliveryRow = InboxRow & { deliveryAcknowledged: boolean }

export function deliveryAcknowledged(
  row: Pick<InboxRow, 'deliveryAttempts' | 'status' | 'deliveryState' | 'deliveryError'>,
  ack: DeliveryAcknowledgement | undefined,
): boolean {
  const legacyStalled = ack?.status === 'stalled' && row.status === 'pending' && row.deliveryState === 'failed'
  return ack !== undefined
    && ack.attempts === row.deliveryAttempts
    && (ack.status === row.status || legacyStalled)
    && ack.deliveryState === row.deliveryState
    && (ack.error ?? null) === (row.deliveryError ?? null)
}

async function channelOf(row: InboxRow): Promise<string | undefined> {
  const [thread, trigger] = await Promise.all([
    row.threadId ? db.thread.findById(row.threadId) : undefined,
    row.triggerId ? db.trigger.findById(row.triggerId) : undefined,
  ])
  return thread?.channelId ?? trigger?.channelId
}

async function listRecent(limit = 100): Promise<DeliveryRow[]> {
  const rows = await db.inbox.listRecent(limit)
  const blocked = rows.filter(row => isBlockedDelivery(row))
  const acks = await db.deliveryAck.list(blocked.map(row => row.id))
  return rows.map(row => ({
    ...row,
    deliveryAcknowledged: isBlockedDelivery(row) && deliveryAcknowledged(row, acks.get(row.id)),
  }))
}

export const delivery = defineService({
  listRecent,
  async acknowledge(ids: readonly string[]): Promise<number> {
    const now = new Date().toISOString()
    let acknowledged = 0
    for (const id of new Set(ids.map(value => value.trim()).filter(Boolean))) {
      const row = await db.inbox.findById(id)
      if (!row || !isBlockedDelivery(row))
        continue
      const channelId = await channelOf(row)
      if (!channelId)
        continue
      await db.deliveryAck.mark(channelId, id, {
        attempts: row.deliveryAttempts,
        status: row.status,
        deliveryState: row.deliveryState,
        error: row.deliveryError ?? null,
        at: now,
      })
      acknowledged++
    }
    return acknowledged
  },
})
