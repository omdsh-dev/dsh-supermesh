import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { isBlockedDelivery, isDeliveryRetrying } from '@/utils/display'

const MIGRATION = '20261217080000_inbox_delivery_state'
const now = '2026-01-01T00:00:00.000Z'
const future = '2026-01-01T00:00:10.000Z'
const open: DatabaseSync[] = []

afterEach(() => {
  for (const database of open.splice(0)) {
    if (database.isOpen)
      database.close()
  }
})

async function legacyInbox() {
  const native = new DatabaseSync(':memory:')
  open.push(native)
  const ordered = Object.entries(migrations).sort(([left], [right]) => left.localeCompare(right))
  for (const [name, sql] of ordered) {
    if (name < MIGRATION)
      native.exec(sql)
  }
  native.exec(`
    INSERT INTO inbox (id, seq, type, origin, kind, message, createdAt, status, deliveryAttempts, deliveryError, nextRetryAt, doneAt, answer, answeredAt)
    VALUES
      ('legacy-stopped', 1, 'project', 'main', 'notice', '停票', '${now}', 'stalled', 0, '管理员要求停止', NULL, '${now}', NULL, NULL),
      ('legacy-failed', 2, 'user', 'project', 'notice', '发送失败', '${now}', 'stalled', 2, 'remote_rejected', NULL, NULL, NULL, NULL),
      ('legacy-answer', 3, 'project', 'worker', 'ask', '问题', '${now}', 'stalled', 1, 'worker_ended', NULL, '${now}', '是', '${now}'),
      ('legacy-retrying', 4, 'user', 'project', 'notice', '重试中', '${now}', 'pending', 2, 'network', '${future}', NULL, NULL, NULL),
      ('legacy-publishing', 5, 'user', 'project', 'notice', '发送中', '${now}', 'pending', 1, 'publishing', '${now}', NULL, NULL, NULL),
      ('legacy-plain', 6, 'project', 'main', 'notice', '排队', '${now}', 'pending', 0, NULL, NULL, NULL, NULL, NULL)
  `)
  native.exec(`
    UPDATE inbox
    SET replyPurpose = 'notice', dedupeKey = 'notice:legacy', channelId = 'ds-bot', targetType = 'group', targetId = 'room:1'
    WHERE id = 'legacy-plain'
  `)
  native.exec(migrations[MIGRATION]!)
  const connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
  try {
    return { rows: new Inbox(connection), native, close: () => connection.destroy() }
  }
  catch (error) {
    await connection.destroy()
    throw error
  }
}

describe('inbox 生命周期与投递状态迁移', () => {
  it('把旧 stalled 映射到处理状态和 deliveryState，保留尝试次数与重试时间', async () => {
    const { rows, native, close } = await legacyInbox()
    try {
      const stopped = (await rows.findById('legacy-stopped'))!
      expect(stopped).toMatchObject({ status: 'done', deliveryState: 'failed', deliveryAttempts: 0, deliveryError: '管理员要求停止', nextRetryAt: null })
      expect(isBlockedDelivery(stopped)).toBe(false)

      const failed = (await rows.findById('legacy-failed'))!
      expect(failed).toMatchObject({ status: 'pending', deliveryState: 'failed', deliveryAttempts: 2, deliveryError: 'remote_rejected', nextRetryAt: null })
      expect(isBlockedDelivery(failed)).toBe(true)
      expect(isDeliveryRetrying(failed)).toBe(false)

      const answered = (await rows.findById('legacy-answer'))!
      expect(answered).toMatchObject({ status: 'done', answer: '是', deliveryState: 'failed', deliveryError: 'worker_ended' })
      expect(isBlockedDelivery(answered)).toBe(false)

      const retrying = (await rows.findById('legacy-retrying'))!
      expect(retrying).toMatchObject({ status: 'pending', deliveryState: 'failed', deliveryAttempts: 2, deliveryError: 'network', nextRetryAt: future })
      expect(isDeliveryRetrying(retrying)).toBe(true)
      expect(isBlockedDelivery(retrying)).toBe(true)

      expect(await rows.findById('legacy-publishing')).toMatchObject({ status: 'pending', deliveryState: 'sending', deliveryAttempts: 1 })
      expect(await rows.findById('legacy-plain')).toMatchObject({ status: 'pending', deliveryState: 'queued', deliveryError: null, replyPurpose: 'notice', dedupeKey: 'notice:legacy', channelId: 'ds-bot', targetType: 'group', targetId: 'room:1' })
      const indexes = new Set((native.prepare('SELECT name FROM sqlite_master WHERE type = \'index\' AND tbl_name = \'inbox\'').all() as { name: string }[]).map(row => row.name))
      for (const name of [
        'inbox_deliveryState_nextRetryAt_idx',
        'inbox_triggerId_replyPurpose_status_idx',
        'inbox_replyPurpose_status_channelId_idx',
        'inbox_reply_ack_trigger_unique',
        'inbox_reply_answer_trigger_unique',
        'inbox_reply_result_trigger_unique',
        'inbox_reply_dedupe_unique',
        'inbox_reply_notice_dedupe_unique',
        'inbox_ask_pending_dedupe_unique',
      ])
        expect(indexes.has(name), name).toBe(true)
    }
    finally {
      await close()
    }
  })
})
