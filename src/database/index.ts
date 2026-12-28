import type { DB } from '@/database/types'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { migrations } from '@/database/migrations'
import { Channel } from '@/database/models/channel'
import { ChannelAccount } from '@/database/models/channel-account'
import { CiWatch } from '@/database/models/ci-watch'
import { DeliveryAck } from '@/database/models/delivery-ack'
import { Inbox } from '@/database/models/inbox'
import { MainAgent } from '@/database/models/main-agent'
import { Project } from '@/database/models/project'
import { Reference } from '@/database/models/reference'
import { Repository } from '@/database/models/repository'
import { SourceAdmin } from '@/database/models/source-admin'
import { SourceState } from '@/database/models/source-state'
import { Thread } from '@/database/models/thread'
import { Ticket } from '@/database/models/ticket'
import { TicketAuthorization } from '@/database/models/ticket-authorization'
import { TicketLink } from '@/database/models/ticket-link'
import { TicketMedia } from '@/database/models/ticket-media'
import { TicketRepository } from '@/database/models/ticket-repository'
import { TicketThread } from '@/database/models/ticket-thread'
import { Topic } from '@/database/models/topic'
import { Trigger } from '@/database/models/trigger'
import { TriggerDisposition } from '@/database/models/trigger-disposition'
import { TriggerRoute } from '@/database/models/trigger-route'
import { TriggerThread } from '@/database/models/trigger-thread'
import { Worker } from '@/database/models/worker'
import { createMigrator } from '@/database/utils/migration'

const worker = process.env.VITEST_POOL_ID ?? process.env.VITEST_WORKER_ID
const name = worker ? `data.worker-${worker}.db` : 'data.db'
const file = worker ? (process.env.SUPERMESH_TEST_DB_FILE ?? name) : join(DSH_PLUGIN_HOME, name)
if (!worker) {
  mkdirSync(DSH_PLUGIN_HOME, { recursive: true })
  const legacy = join(process.cwd(), name)
  if (!existsSync(file) && existsSync(legacy))
    copyFileSync(legacy, file)
}
const database = new DatabaseSync(file)
database.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;')

const connection = new Kysely<DB>({
  dialect: new NodeSqliteDialect({ database }),
})

export const db = Object.assign(connection, {
  channel: new Channel(connection),
  channelAccount: new ChannelAccount(connection),
  ciWatch: new CiWatch(connection),
  deliveryAck: new DeliveryAck(connection),
  inbox: new Inbox(connection),
  mainAgent: new MainAgent(connection),
  project: new Project(connection),
  reference: new Reference(connection),
  repository: new Repository(connection),
  sourceState: new SourceState(connection),
  sourceAdmin: new SourceAdmin(connection),
  thread: new Thread(connection),
  ticket: new Ticket(connection),
  ticketAuthorization: new TicketAuthorization(connection),
  ticketLink: new TicketLink(connection),
  ticketMedia: new TicketMedia(connection),
  ticketRepository: new TicketRepository(connection),
  ticketThread: new TicketThread(connection),
  topic: new Topic(connection),
  trigger: new Trigger(connection),
  triggerDisposition: new TriggerDisposition(connection),
  triggerRoute: new TriggerRoute(connection),
  triggerThread: new TriggerThread(connection),
  worker: new Worker(connection),
})

const migrator = createMigrator(connection, database, migrations)
const { error } = await migrator.migrateToLatest()
if (error)
  throw error

if (worker && process.env.SUPERMESH_TEST_DB_FILE) {
  Reflect.set(globalThis, Symbol.for('supermesh.unit-database-close'), () => connection.destroy().catch(() => undefined))
}
