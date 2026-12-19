import type { Kysely } from 'kysely'
import type { DB } from '@/database/types'
import { sql } from 'kysely'
import { Model } from 'kysely-model'

export class Reference extends Model<DB, 'trigger'> {
  constructor(db: Kysely<DB>) {
    super(db, 'trigger', 'id')
  }

  async listCandidates(afterTrigger: number, afterMail: number) {
    const cursor = sql<number>`rowid`
    const [threads, triggers, projects, workers, supervisors, assignments, mail, pending] = await Promise.all([
      this.db.selectFrom('thread').select(['id', 'kind', 'channelId', 'refId']).execute(),
      this.db
        .selectFrom('trigger')
        .innerJoin('trigger_thread', join => join
          .onRef('trigger_thread.triggerId', '=', 'trigger.id')
          .on('trigger_thread.relation', '=', 'primary'))
        .select(['trigger.id as id', 'trigger_thread.threadId as threadId', 'trigger.ref as ref', sql<number>`trigger.rowid`.as('cursor')])
        .where(sql<number>`trigger.rowid`, '>', afterTrigger)
        .execute(),
      this.db.selectFrom('project').select(['id', 'orchestratorSessionId']).execute(),
      this.db.selectFrom('worker').innerJoin('ticket', 'ticket.id', 'worker.ticketId').select(['worker.id', 'ticket.projectId']).execute(),
      this.db.selectFrom('supervisor').select(['id', 'sessionId']).execute(),
      this.db.selectFrom('supervisor_ticket').innerJoin('ticket', 'ticket.id', 'supervisor_ticket.ticketId').select(['supervisorId', 'projectId']).execute(),
      this.db.selectFrom('inbox').select(['id', cursor.as('cursor')]).where(cursor, '>', afterMail).execute(),
      this.db.selectFrom('inbox').select(['id', 'type', 'origin', 'kind', 'status', 'deliveryState', 'nextRetryAt', 'mainAgentId', 'projectId', 'supervisorId']).where('status', '=', 'pending').execute(),
    ])
    return { threads, triggers, projects, workers, supervisors, assignments, mail, pending }
  }
}
