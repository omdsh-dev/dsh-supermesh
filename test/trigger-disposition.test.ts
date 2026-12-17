import type { ThreadRow } from '@/channel/_shared/types'
import type { DB } from '@/database/types'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { TriggerDisposition } from '@/database/models/trigger-disposition'
import { TriggerRoute } from '@/database/models/trigger-route'

const at = '2026-12-16T00:00:00.000Z'
const baseline = '2026-12-16T01:00:00.000Z'

let db: typeof import('@/database').db
let courier: typeof import('@/service/courier').courier
let ingestor: ReturnType<typeof import('@/channel/github/service/binding').binding.of>['ingestor']
let recordThread: typeof import('@/channel/_shared/thread').recordThread
let administrator: typeof import('@/service/administrator').administrator
let triggerRouting: typeof import('@/service/trigger-routing').triggerRouting
let tempHome: string
let previousHome: string | undefined
const createdProjects: string[] = []
const createdThreads: string[] = []
const createdTickets: string[] = []

beforeAll(async () => {
  const root = resolve('.temp')
  await mkdir(root, { recursive: true })
  tempHome = await mkdtemp(join(root, 'trigger-disposition-'))
  previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = tempHome
  const [{ db: connection }, { courier: courierService }, { github }, { binding }, { recordThread: record }, { administrator: administratorService }, { triggerRouting: routing }] = await Promise.all([
    import('@/database'),
    import('@/service/courier'),
    import('@/channel/github/channel'),
    import('@/channel/github/service/binding'),
    import('@/channel/_shared/thread'),
    import('@/service/administrator'),
    import('@/service/trigger-routing'),
  ])
  db = connection
  courier = courierService
  ingestor = binding.of(github).ingestor
  recordThread = record
  administrator = administratorService
  triggerRouting = routing
  await administrator.setForChannel('github', ['admin'])
  await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.insertInto('channel_account').values({ id: 'github:meshbot', channelId: 'github', role: 'bot', name: 'meshbot', avatar: null, status: 'online', createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
})

afterAll(async () => {
  if (db) {
    for (const projectId of createdProjects)
      await db.deleteFrom('ticket').where('projectId', '=', projectId).execute()
    for (const threadId of createdThreads) {
      await db.deleteFrom('inbox').where('threadId', '=', threadId).execute()
      await db.deleteFrom('trigger').where('id', 'in', db.selectFrom('trigger_thread').select('triggerId').where('threadId', '=', threadId)).execute()
      await db.deleteFrom('ticket_thread').where('threadId', '=', threadId).execute()
      await db.deleteFrom('thread').where('id', '=', threadId).execute()
    }
    for (const projectId of createdProjects)
      await db.deleteFrom('project').where('id', '=', projectId).execute()
    await administrator.setForChannel('github', [])
    await db.sourceState.remove('github', 'admission:last_drop')
    await db.destroy()
  }
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  const root = `${resolve('.temp')}`
  if (tempHome && (resolve(tempHome).startsWith(`${root}\\`) || resolve(tempHome).startsWith(`${root}/`)))
    await rm(tempHome, { recursive: true, force: true })
})

async function newThread(projectId: string | null = null, triage: 'pending' | 'claimed' | 'ignored' = 'pending'): Promise<ThreadRow> {
  const suffix = randomUUID().slice(0, 8)
  const thread = await recordThread({
    channel: 'github',
    refId: `owner/trace-${suffix}:9`,
    kind: 'issue',
    title: `触发去向 ${suffix}`,
    url: `https://github.com/owner/trace-${suffix}/issues/9`,
    createdAt: at,
    updatedAt: at,
    projectId,
  })
  createdThreads.push(thread.id)
  if (triage !== 'pending')
    await db.updateTable('thread').set({ triage, ...(triage === 'ignored' ? { triagedAt: at } : {}) }).where('id', '=', thread.id).execute()
  return thread
}

function comment(id: number, login: string, body: string, createdAt = '2026-12-16T02:00:00.000Z') {
  return {
    id,
    body,
    user: { login, type: 'User' },
    html_url: `https://github.com/owner/trace/issues/9#issuecomment-${id}`,
    created_at: createdAt,
    updated_at: createdAt,
  }
}

async function ingest(thread: ThreadRow, row: ReturnType<typeof comment>, kind: 'open' | 'comment' = 'comment'): Promise<string> {
  await courier.ingest(ingestor, thread, row, kind, baseline, kind)
  return `${thread.id}:${kind}:${row.id}`
}

describe('触发去向关系表迁移', () => {
  it('把旧 routing 与 last_drop 拆入关系表并清理 KV 键', async () => {
    const targetMigration = '20261217032410_trigger_disposition_trace'
    const native = new DatabaseSync(':memory:')
    for (const name of Object.keys(migrations).sort().filter(name => name < targetMigration))
      native.exec(migrations[name]!)
    const threadId = 'github:owner/legacy:1'
    const ticketId = 'T-198'
    const triggerId = `${threadId}:comment:1`
    native.exec(`INSERT INTO channel (id, name, enabled, host, createdAt) VALUES ('github', 'GitHub', 0, NULL, '${at}'), ('qq', 'QQ', 0, NULL, '${at}')`)
    native.exec(`INSERT INTO project (id, name, workspaceId, directory, remoteUrl, enabled, orchestratorSessionId, createdAt, updatedAt) VALUES ('p-legacy', 'Legacy', 'ws-legacy', '/legacy', 'https://github.com/owner/legacy', 1, NULL, '${at}', '${at}')`)
    native.exec(`INSERT INTO thread (id, channelId, projectId, refId, kind, title, url, createdAt, updatedAt, triage, triagedAt) VALUES ('${threadId}', 'github', 'p-legacy', 'owner/legacy:1', 'issue', 'Legacy', 'https://github.com/owner/legacy/issues/1', '${at}', '${at}', 'claimed', '${at}')`)
    native.exec(`INSERT INTO ticket (id, projectId, channelId, title, description, status, createdAt, updatedAt, startedAt, endedAt, prUrl, prState, ciState, paused, prepareError) VALUES ('${ticketId}', 'p-legacy', 'github', 'Legacy ticket', NULL, 'queued', '${at}', '${at}', NULL, NULL, NULL, NULL, NULL, 0, NULL)`)
    native.exec(`INSERT INTO trigger (id, channelId, threadId, kind, actorName, human, mentioned, text, url, at, ref) VALUES ('${triggerId}', 'github', '${threadId}', 'comment', 'alice', 1, 1, '旧消息', 'https://github.com/owner/legacy/issues/1#issuecomment-1', '${at}', NULL)`)
    const routingAt = '2026-12-16T10:00:00.000Z'
    const dropAt = '2026-12-16T10:05:00.000Z'
    const routing = JSON.stringify({
      fanout: [ticketId, 'T-missing'],
      handbacks: [{ ticketId, reason: '不属于本票', at: routingAt }],
      requeued: true,
      at: routingAt,
    })
    const drop = JSON.stringify({ reason: 'not_administrator', actor: 'alice', threadId, at: dropAt })
    const chatDrop = JSON.stringify({ reason: 'user_not_allowed', actor: 'Guest', senderId: 'u_1', threadId: 'qq:group:legacy', at: dropAt })
    native.prepare('INSERT INTO source_state (channelId, name, value, updatedAt) VALUES (?, ?, ?, ?)').run('github', `routing:${triggerId}`, routing, routingAt)
    native.prepare('INSERT INTO source_state (channelId, name, value, updatedAt) VALUES (?, ?, ?, ?)').run('github', 'admission:last_drop', drop, dropAt)
    native.prepare('INSERT INTO source_state (channelId, name, value, updatedAt) VALUES (?, ?, ?, ?)').run('qq', 'admission:last_drop', chatDrop, dropAt)

    native.exec(migrations[targetMigration]!)
    const connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
    try {
      const route = await new TriggerRoute(connection).find(triggerId)
      expect(route).toMatchObject({
        fanout: [ticketId],
        fanouts: [{ ticketId, role: 'follow', createdAt: routingAt }],
        handbacks: [{ ticketId, reason: '不属于本票', at: routingAt }],
        requeued: true,
        requeuedAt: routingAt,
        createdAt: routingAt,
      })
      expect(await new TriggerDisposition(connection).listByTrigger(triggerId)).toMatchObject([
        { triggerId, stage: 'admission', outcome: 'not_administrator', reason: expect.stringContaining('管理员名单'), at: dropAt },
      ])
      const legacyChat = await new TriggerDisposition(connection).listByTrigger('legacy-drop:qq')
      expect(legacyChat).toMatchObject([
        { triggerId: 'legacy-drop:qq', stage: 'admission', outcome: 'user_not_allowed', reason: expect.stringContaining('允许名单'), at: dropAt },
      ])
      const placeholder = await connection.selectFrom('thread').selectAll().where('id', '=', 'qq:group:legacy').executeTakeFirst()
      expect(placeholder).toMatchObject({ channelId: 'qq', kind: 'chat', refId: 'group:legacy' })
      const legacyTrigger = await connection.selectFrom('trigger').selectAll().where('id', '=', 'legacy-drop:qq').executeTakeFirst()
      expect(legacyTrigger).toMatchObject({ threadId: 'qq:group:legacy', actorName: 'Guest', mentioned: 1 })
      const remaining = await connection.selectFrom('source_state').select('name').where(eb => eb.or([eb('name', 'like', 'routing:%'), eb('name', '=', 'admission:last_drop')])).execute()
      expect(remaining).toEqual([])
    }
    finally {
      await connection.destroy()
    }
  })
})

describe('来源准入与评估去向', () => {
  it('管理员、非管理员、历史消息、自动忽略和未点名都留下可读原因，且被拦住的触发不投递', async () => {
    const thread = await newThread()
    const guest = await ingest(thread, comment(101, 'guest', '@meshbot 帮我看一下'))
    expect(await db.triggerDisposition.listByTrigger(guest)).toMatchObject([
      { stage: 'admission', outcome: 'not_administrator', reason: expect.stringContaining('管理员名单') },
      { stage: 'evaluation', outcome: 'skipped', reason: expect.stringContaining('未进入评估') },
    ])
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.triggerId === guest))).toEqual([])

    const unmentioned = await ingest(thread, comment(102, 'admin', '补充一条测试说明'))
    expect(await db.triggerDisposition.listByTrigger(unmentioned)).toMatchObject([
      { stage: 'admission', outcome: 'not_mentioned', reason: expect.stringContaining('未 @ 提及') },
      { stage: 'evaluation', outcome: 'skipped' },
    ])
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.triggerId === unmentioned))).toEqual([])

    const historical = await ingest(thread, comment(103, 'admin', '@meshbot 很久以前的消息', '2026-12-16T00:30:00.000Z'))
    expect(await db.triggerDisposition.listByTrigger(historical)).toMatchObject([
      { stage: 'admission', outcome: 'historical', reason: expect.stringContaining('历史消息') },
      { stage: 'evaluation', outcome: 'skipped' },
    ])
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.triggerId === historical))).toEqual([])

    await db.updateTable('thread').set({ triage: 'ignored', triagedAt: at }).where('id', '=', thread.id).execute()
    const ignored = await ingest((await db.thread.findById(thread.id))!, comment(104, 'admin', '已忽略话题里的普通消息'))
    expect(await db.triggerDisposition.listByTrigger(ignored)).toMatchObject([
      { stage: 'admission', outcome: 'ignored_thread', reason: expect.stringContaining('话题已忽略') },
      { stage: 'evaluation', outcome: 'skipped' },
    ])
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.triggerId === ignored))).toEqual([])

    const mentioned = await ingest(thread, comment(105, 'admin', '@meshbot 这条请处理', '2026-12-16T02:05:00.000Z'))
    expect(await db.triggerDisposition.listByTrigger(mentioned)).toMatchObject([
      { stage: 'admission', outcome: 'admitted', reason: '管理员 @ 提及，进入评估' },
      { stage: 'evaluation', outcome: 'entered', reason: '进入评估：主编排' },
      { stage: 'delivery', outcome: 'queued', ticketId: null, reason: '发给主编排评估归属' },
    ])
    const mail = await db.inbox.findById(`${mentioned}:inbox:main`)
    expect(mail).toMatchObject({ type: 'orchestrator', ticketId: null, triggerId: mentioned, status: 'pending' })
    expect(await db.sourceState.listByChannel('github').then(rows => rows.filter(row => row.name === 'admission:last_drop' || row.name.startsWith('routing:')))).toEqual([])
  })

  it('同话题多票各自收到投递，全部交回后重评，重挂后只保留新归属', async () => {
    const suffix = randomUUID().slice(0, 8)
    const projectId = `trace-project-${suffix}`
    createdProjects.push(projectId)
    await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: `trace-ws-${suffix}`, directory: `/trace/${suffix}`, remoteUrl: `https://github.com/owner/trace-${suffix}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    const thread = await newThread(projectId, 'claimed')
    await db.updateTable('thread').set({ projectId }).where('id', '=', thread.id).execute()
    const ticketA = await db.ticket.createWithThreads(projectId, '任务 A', [thread.id])
    const ticketB = await db.ticket.createWithThreads(projectId, '任务 B', [thread.id])
    createdTickets.push(ticketA.id, ticketB.id)
    const threadRow = (await db.thread.findById(thread.id))!
    const triggerId = await ingest(threadRow, comment(201, 'admin', '@meshbot 请并行判断这两个任务'), 'comment')
    const before = await db.triggerDisposition.listByTrigger(triggerId)
    await ingest(threadRow, comment(201, 'admin', '@meshbot 请并行判断这两个任务'), 'comment')
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toHaveLength(before.length)
    expect(before).toMatchObject([
      { stage: 'admission', outcome: 'admitted', reason: '已订阅话题上的管理员 @ 提及跟进' },
      { stage: 'evaluation', outcome: 'entered', reason: expect.stringContaining(ticketA.id) },
      { stage: 'delivery', outcome: 'queued', ticketId: ticketA.id },
      { stage: 'delivery', outcome: 'queued', ticketId: ticketB.id },
    ])
    expect(await db.triggerRoute.find(triggerId)).toMatchObject({
      fanout: [ticketA.id, ticketB.id],
      fanouts: [
        { ticketId: ticketA.id, role: 'follow' },
        { ticketId: ticketB.id, role: 'follow' },
      ],
    })
    expect(await db.inbox.findById(`${triggerId}:inbox:${projectId}:ticket:${ticketA.id}`)).toMatchObject({ status: 'pending', ticketId: ticketA.id })
    expect(await db.inbox.findById(`${triggerId}:inbox:${projectId}:ticket:${ticketB.id}`)).toMatchObject({ status: 'pending', ticketId: ticketB.id })

    const first = await triggerRouting.handback(ticketA.id, triggerId, '这不属于任务 A')
    expect(first).toMatchObject({ handedBack: true, queued: false, owners: [ticketB.id] })
    const second = await triggerRouting.handback(ticketB.id, triggerId, '也不属于任务 B')
    expect(second).toMatchObject({ handedBack: true, queued: true, owners: [] })
    expect(await db.triggerRoute.find(triggerId)).toMatchObject({ requeued: true, requeuedAt: expect.any(String) })
    expect(await db.inbox.findById(`${triggerId}:inbox:main:reassess`)).toMatchObject({ type: 'orchestrator', ticketId: null, status: 'pending' })
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ stage: 'handback', outcome: 'handed_back', ticketId: ticketA.id, reason: '这不属于任务 A' }),
      expect.objectContaining({ stage: 'reassess', outcome: 'waiting', reason: expect.stringContaining(ticketB.id) }),
      expect.objectContaining({ stage: 'handback', outcome: 'handed_back', ticketId: ticketB.id, reason: '也不属于任务 B' }),
      expect.objectContaining({ stage: 'reassess', outcome: 'queued', reason: expect.stringContaining('重新评估') }),
    ]))

    const attached = await triggerRouting.attach(ticketA.id, triggerId, '重评后确认归任务 A')
    expect(attached).toMatchObject({ ticketId: ticketA.id, triggerId, reopened: true })
    expect(await db.triggerRoute.find(triggerId)).toMatchObject({
      requeued: false,
      fanouts: expect.arrayContaining([expect.objectContaining({ ticketId: ticketA.id, role: 'attach' })]),
    })
    expect(await triggerRouting.owners(triggerId)).toEqual([ticketA.id])
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ stage: 'attach', outcome: 'reattached', ticketId: ticketA.id, reason: expect.stringContaining('重评后确认归任务 A') }),
    ]))
  })

  it('重读编辑消息只追加一次状态变化，补上点名后重新投递且不写重复副本', async () => {
    const thread = await newThread()
    const row = comment(301, 'admin', '补充复现步骤')
    const triggerId = await ingest(thread, row)
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toMatchObject([
      { stage: 'admission', outcome: 'not_mentioned' },
      { stage: 'evaluation', outcome: 'skipped' },
    ])
    await ingest(thread, row)
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toHaveLength(2)

    const edited = comment(301, 'admin', '@meshbot 补充复现步骤', '2026-12-16T02:10:00.000Z')
    await ingest(thread, edited)
    await ingest(thread, edited)
    const dispositions = await db.triggerDisposition.listByTrigger(triggerId)
    expect(dispositions.filter(row => row.stage === 'admission')).toMatchObject([
      { outcome: 'not_mentioned' },
      { outcome: 'admitted', reason: '管理员 @ 提及，进入评估' },
    ])
    expect(dispositions.filter(row => row.stage === 'delivery')).toHaveLength(1)
    expect(dispositions.filter(row => row.stage === 'evaluation')).toMatchObject([
      { outcome: 'skipped' },
      { outcome: 'entered' },
    ])
    expect(await db.trigger.listByThread(thread.id)).toHaveLength(1)
    expect((await db.trigger.findById(triggerId))?.text).toContain('@meshbot 补充复现步骤')
    expect(await db.inbox.listRecent(1000).then(rows => rows.filter(row => row.triggerId === triggerId && row.kind === 'trigger'))).toMatchObject([
      { id: `${triggerId}:inbox:main`, type: 'orchestrator', status: 'pending' },
    ])
  })

  it('建票结果记在来源触发的处置记录里', async () => {
    const suffix = randomUUID().slice(0, 8)
    const projectId = `trace-ticket-project-${suffix}`
    createdProjects.push(projectId)
    await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: `trace-ticket-ws-${suffix}`, directory: `/trace-ticket/${suffix}`, remoteUrl: `https://github.com/owner/trace-${suffix}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    const thread = await newThread(projectId)
    await db.updateTable('thread').set({ projectId }).where('id', '=', thread.id).execute()
    const triggerId = await ingest(thread, comment(401, 'admin', '@meshbot 请建票'))
    const ticket = await db.ticket.createWithThreads(projectId, '建票结果', [thread.id])
    createdTickets.push(ticket.id)
    await triggerRouting.recordTicket(triggerId, ticket.id, '2026-12-16T02:20:00.000Z')
    expect(await db.triggerDisposition.listByTrigger(triggerId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ stage: 'ticket', outcome: 'created', ticketId: ticket.id, reason: `已创建工单 ${ticket.id}` }),
    ]))
  })
})
