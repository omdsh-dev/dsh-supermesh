import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { Project } from '@/database/models/project'

const now = '2026-01-01T00:00:00.000Z'
const manager = { type: 'manager', projectId: 'project' } as const
let db: Kysely<DB>
let inbox: Inbox

beforeEach(async () => {
  const database = new DatabaseSync(':memory:')
  db = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database }) })
  for (const [, sql] of Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b)))
    database.exec(sql)
  database.exec('PRAGMA foreign_keys = ON')
  inbox = new Inbox(db)
  await new Project(db).upsertWorkspace({ id: 'project', workspaceId: 'workspace', name: 'project', directory: '/project', remoteUrl: null }, now)
})

afterEach(async () => {
  await db.destroy()
})

it('历史提问按新身份筛选、去重、升级和回答，保留原 ID、项目和正文', async () => {
  const id = 'trigger:inbox:main'
  await db.insertInto('inbox').values({ id, seq: 1, type: 'project', projectId: 'project', origin: 'main', kind: 'ask', message: 'main', createdAt: now, readAt: now }).execute()
  const ask = { id, ...manager, origin: 'orchestrator', message: 'main' } as const
  expect(await inbox.listScoped(manager)).toMatchObject([ask])
  expect(await inbox.listScoped({ type: 'manager', projectId: 'other' })).toEqual([])
  expect(await inbox.enqueueAsk({ ...manager, origin: 'orchestrator', message: 'main' })).toMatchObject(ask)
  expect(await inbox.escalateScoped(id, manager, now)).toMatchObject({ ...ask, type: 'orchestrator', readAt: null, escalations: 1 })
  expect(await inbox.countPending('manager')).toBe(0)
  expect(await inbox.listPending('orchestrator')).toMatchObject([{ id, type: 'orchestrator' }])
  await inbox.answerScoped(id, 'project', { type: 'orchestrator' }, now)
  expect(await inbox.findById(id)).toMatchObject({ answer: 'project', answeredBy: 'orchestrator' })
  expect(await db.selectFrom('inbox').selectAll().execute()).toMatchObject([{ id, type: 'main', origin: 'main', answeredBy: 'main', answer: 'project' }])
})

it('历史回答转发给提问角色，重试只投递一次', async () => {
  await db.insertInto('inbox').values({ id: 'ask', seq: 1, type: 'project', projectId: 'project', origin: 'main', kind: 'ask', message: '问题', createdAt: now, status: 'done', answer: '回答', answeredBy: 'project', answeredAt: now }).execute()
  const [answer] = await inbox.listAnswered()
  expect(answer).toMatchObject({ type: 'manager', origin: 'orchestrator', answeredBy: 'manager' })
  await inbox.enqueueAnswer(answer!)
  await inbox.enqueueAnswer(answer!)
  expect(await inbox.listDelivery()).toMatchObject([{ id: 'supermesh:answer:ask', type: 'orchestrator', origin: 'manager', message: '回答' }])
  expect(await db.selectFrom('inbox').select(['type', 'origin']).where('status', '=', 'pending').execute()).toEqual([{ type: 'main', origin: 'project' }])
})
