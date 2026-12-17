import type { Kysely } from 'kysely'
import type { DB, InboxDeliveryState, InboxStatus } from '@/database/types'

export interface DeliveryAcknowledgement {
  attempts: number
  status: InboxStatus | 'stalled'
  deliveryState?: InboxDeliveryState
  error: string | null
  at: string
}

const PREFIX = 'delivery-ack:'

export class DeliveryAck {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  private name(inboxId: string): string {
    return `${PREFIX}${inboxId}`
  }

  async list(inboxIds: readonly string[]): Promise<Map<string, DeliveryAcknowledgement>> {
    const result = new Map<string, DeliveryAcknowledgement>()
    if (!inboxIds.length)
      return result
    const rows = await this.db
      .selectFrom('source_state')
      .select(['name', 'value', 'updatedAt'])
      .where('name', 'in', inboxIds.map(id => this.name(id)))
      .execute()
    for (const row of rows) {
      if (!row.name.startsWith(PREFIX))
        continue
      try {
        const parsed: unknown = JSON.parse(row.value)
        if (!parsed || typeof parsed !== 'object')
          continue
        const value = parsed as Partial<DeliveryAcknowledgement>
        if (typeof value.attempts !== 'number' || typeof value.status !== 'string')
          continue
        const legacyStalled = value.status === 'stalled' && typeof value.deliveryState !== 'string'
        if (typeof value.deliveryState !== 'string' && !legacyStalled)
          continue
        result.set(row.name.slice(PREFIX.length), {
          attempts: value.attempts,
          status: value.status as InboxStatus | 'stalled',
          deliveryState: legacyStalled ? 'failed' : value.deliveryState as InboxDeliveryState,
          error: typeof value.error === 'string' ? value.error : null,
          at: typeof value.at === 'string' ? value.at : row.updatedAt,
        })
      }
      catch {}
    }
    return result
  }

  async mark(channelId: string, inboxId: string, value: DeliveryAcknowledgement): Promise<void> {
    await this.db
      .insertInto('source_state')
      .values({ channelId, name: this.name(inboxId), value: JSON.stringify(value), updatedAt: value.at })
      .onConflict(oc => oc.columns(['channelId', 'name']).doUpdateSet({ value: JSON.stringify(value), updatedAt: value.at }))
      .execute()
  }

  async clear(inboxId: string): Promise<void> {
    await this.db
      .deleteFrom('source_state')
      .where('name', '=', this.name(inboxId))
      .execute()
  }
}
