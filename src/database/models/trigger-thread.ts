import type { Kysely, Selectable } from 'kysely'
import type { ContextRelation, TriggerContextThread } from '@/database/models/trigger'
import type { DB, ThreadKind, ThreadTriage, TriggerThreadRelation } from '@/database/types'

export class TriggerThread {
  private readonly db: Kysely<DB>

  constructor(db: Kysely<DB>) {
    this.db = db
  }

  async primaryThreadId(triggerId: string): Promise<string | undefined> {
    const row = await this.db
      .selectFrom('trigger_thread')
      .select('threadId')
      .where('triggerId', '=', triggerId)
      .where('relation', '=', 'primary')
      .executeTakeFirst()
    return row?.threadId
  }

  async find(triggerId: string, threadId: string): Promise<Selectable<DB['trigger_thread']> | undefined> {
    return this.db
      .selectFrom('trigger_thread')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .where('threadId', '=', threadId)
      .executeTakeFirst()
  }

  async listByTrigger(triggerId: string): Promise<Selectable<DB['trigger_thread']>[]> {
    return this.db
      .selectFrom('trigger_thread')
      .selectAll()
      .where('triggerId', '=', triggerId)
      .orderBy('relation', 'desc')
      .orderBy('createdAt')
      .orderBy('threadId')
      .execute()
  }

  async listContextThreads(triggerId: string): Promise<TriggerContextThread[]> {
    const rows = await this.contextBase()
      .where('trigger_thread.triggerId', '=', triggerId)
      .orderBy('trigger_thread.createdAt')
      .orderBy('trigger_thread.threadId')
      .execute()
    return rows.map(toContextThread)
  }

  async listContextThreadsFor(triggerIds: readonly string[]): Promise<TriggerContextThread[]> {
    if (!triggerIds.length)
      return []
    const rows = await this.contextBase()
      .where('trigger_thread.triggerId', 'in', [...triggerIds])
      .orderBy('trigger_thread.createdAt')
      .orderBy('trigger_thread.threadId')
      .execute()
    return rows.map(toContextThread)
  }

  private contextBase() {
    return this.db
      .selectFrom('trigger_thread')
      .innerJoin('thread', 'thread.id', 'trigger_thread.threadId')
      .select([
        'trigger_thread.triggerId as triggerId',
        'trigger_thread.relation as relation',
        'trigger_thread.createdAt as linkCreatedAt',
        'thread.id as id',
        'thread.channelId as channelId',
        'thread.mainAgentId as mainAgentId',
        'thread.projectId as projectId',
        'thread.refId as refId',
        'thread.kind as kind',
        'thread.title as title',
        'thread.url as url',
        'thread.createdAt as threadCreatedAt',
        'thread.updatedAt as threadUpdatedAt',
        'thread.triage as triage',
        'thread.triagedAt as triagedAt',
      ])
      .where('trigger_thread.relation', '!=', 'primary')
  }

  async addContext(triggerId: string, threadId: string, relation: ContextRelation, createdAt: string): Promise<boolean> {
    const result = await this.db
      .insertInto('trigger_thread')
      .values({ triggerId, threadId, relation, createdAt })
      .onConflict(oc => oc.columns(['triggerId', 'threadId']).doNothing())
      .executeTakeFirst()
    return Number(result.numInsertedOrUpdatedRows) > 0
  }

  async removeContext(triggerId: string, threadId: string): Promise<boolean> {
    const result = await this.db
      .deleteFrom('trigger_thread')
      .where('triggerId', '=', triggerId)
      .where('threadId', '=', threadId)
      .where('relation', '!=', 'primary')
      .executeTakeFirst()
    return Number(result.numDeletedRows) > 0
  }

  async relationsOf(triggerId: string): Promise<TriggerThreadRelation[]> {
    const rows = await this.db
      .selectFrom('trigger_thread')
      .select('relation')
      .where('triggerId', '=', triggerId)
      .orderBy('relation')
      .execute()
    return rows.map(row => row.relation)
  }
}

function toContextThread(row: {
  triggerId: string
  relation: TriggerThreadRelation
  linkCreatedAt: string
  id: string
  channelId: string
  mainAgentId: string | null
  projectId: string | null
  refId: string
  kind: ThreadKind
  title: string
  url: string | null
  threadCreatedAt: string
  threadUpdatedAt: string
  triage: ThreadTriage
  triagedAt: string | null
}): TriggerContextThread {
  return {
    triggerId: row.triggerId,
    threadId: row.id,
    relation: row.relation as ContextRelation,
    createdAt: row.linkCreatedAt,
    thread: {
      id: row.id,
      channelId: row.channelId,
      mainAgentId: row.mainAgentId,
      projectId: row.projectId,
      refId: row.refId,
      kind: row.kind,
      title: row.title,
      url: row.url,
      createdAt: row.threadCreatedAt,
      updatedAt: row.threadUpdatedAt,
      triage: row.triage,
      triagedAt: row.triagedAt,
    },
  }
}
