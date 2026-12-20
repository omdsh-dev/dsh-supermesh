import type { DB } from '@/database/types'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { Migrator } from 'kysely/migration'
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
import { SourceAdmin } from '@/database/models/source-admin'
import { SourceState } from '@/database/models/source-state'
import { Supervisor } from '@/database/models/supervisor'
import { SupervisorTicket } from '@/database/models/supervisor-ticket'
import { Thread } from '@/database/models/thread'
import { Ticket } from '@/database/models/ticket'
import { TicketAuthorization } from '@/database/models/ticket-authorization'
import { TicketContextThread } from '@/database/models/ticket-context-thread'
import { TicketLink } from '@/database/models/ticket-link'
import { TicketThread } from '@/database/models/ticket-thread'
import { Topic } from '@/database/models/topic'
import { Trigger } from '@/database/models/trigger'
import { TriggerDisposition } from '@/database/models/trigger-disposition'
import { TriggerRoute } from '@/database/models/trigger-route'
import { TriggerThread } from '@/database/models/trigger-thread'
import { Worker } from '@/database/models/worker'
import { MigrationProvider } from '@/database/utils/migration'

const worker = process.env.VITEST_POOL_ID ?? process.env.VITEST_WORKER_ID
const name = worker ? `data.worker-${worker}.db` : 'data.db'
// 桌面版宿主的工作目录是应用依赖目录，应用一更新整目录会被替换，库跟着一起没了；
// 生产库必须放在插件自己的目录。测试留在工作目录，不碰用户数据。
const file = worker ? name : join(DSH_PLUGIN_HOME, name)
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
  sourceState: new SourceState(connection),
  sourceAdmin: new SourceAdmin(connection),
  supervisor: new Supervisor(connection),
  supervisorTicket: new SupervisorTicket(connection),
  thread: new Thread(connection),
  ticket: new Ticket(connection),
  ticketContextThread: new TicketContextThread(connection),
  ticketAuthorization: new TicketAuthorization(connection),
  ticketLink: new TicketLink(connection),
  ticketThread: new TicketThread(connection),
  topic: new Topic(connection),
  trigger: new Trigger(connection),
  triggerDisposition: new TriggerDisposition(connection),
  triggerRoute: new TriggerRoute(connection),
  triggerThread: new TriggerThread(connection),
  worker: new Worker(connection),
})

const migrator = new Migrator({
  db,
  provider: new MigrationProvider(database, migrations),
})
const { error } = await migrator.migrateToLatest()
if (error)
  throw error
