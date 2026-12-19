import type { Selectable } from 'kysely'
import type { DB, InboxReplyPurpose } from '@/database/types'

type StoredInbox = Selectable<DB['inbox']>

export const roles = {
  reception: 'reception',
  main: 'orchestrator',
  project: 'manager',
  supervisor: 'supervisor',
  worker: 'worker',
  user: 'user',
  channel: 'channel',
  system: 'system',
} as const

export type InboxTarget = typeof roles[StoredInbox['type']]
export type InboxOrigin = typeof roles[StoredInbox['origin']]
export type InboxAnsweredBy = typeof roles[NonNullable<StoredInbox['answeredBy']>]
export type InboxRow = Omit<StoredInbox, 'type' | 'origin' | 'answeredBy' | 'replyPurpose'> & {
  type: InboxTarget
  origin: InboxOrigin
  answeredBy: InboxAnsweredBy | null
  replyPurpose: InboxReplyPurpose | 'attention' | null
}

export const storedRole = {
  reception: 'reception',
  orchestrator: 'main',
  manager: 'project',
  supervisor: 'supervisor',
  worker: 'worker',
  user: 'user',
  channel: 'channel',
  system: 'system',
} as const satisfies { [K in keyof typeof roles as typeof roles[K]]: K }

export function inboxRow(row: StoredInbox): InboxRow {
  return { ...row, type: roles[row.type], origin: roles[row.origin], answeredBy: row.answeredBy && roles[row.answeredBy] }
}

export function isPermanentDeliveryFailure(row: Pick<InboxRow, 'deliveryState' | 'nextRetryAt'>): boolean {
  return row.deliveryState === 'failed' && row.nextRetryAt === null
}

export function isOpenAsk(row: Pick<InboxRow, 'kind' | 'status' | 'deliveryState' | 'nextRetryAt'>): boolean {
  return row.kind === 'ask' && row.status === 'pending' && !isPermanentDeliveryFailure(row)
}
