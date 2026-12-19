import type { DB } from '@/database/types'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Inbox } from '@/database/models/inbox'
import { Project } from '@/database/models/project'
import { Repository } from '@/database/models/repository'
import { Ticket } from '@/database/models/ticket'
import { TicketRepository } from '@/database/models/ticket-repository'
import { TicketThread } from '@/database/models/ticket-thread'
import { Worker } from '@/database/models/worker'

const TARGET_MIGRATION = '20261219094602_refactor_multi_repo_delivery'
const now = '2026-12-18T12:00:00.000Z'
const later = '2026-12-18T13:00:00.000Z'
const openDbs: DatabaseSync[] = []

afterEach(() => {
  for (const native of openDbs.splice(0)) {
    if (native.isOpen)
      native.close()
  }
})

function prepareLegacyDatabase(): DatabaseSync {
  const native = new DatabaseSync(':memory:')
  openDbs.push(native)
  native.exec('PRAGMA foreign_keys = ON;')
  const ordered = Object.entries(migrations).sort(([left], [right]) => left.localeCompare(right))
  for (const [name, sql] of ordered) {
    if (name < TARGET_MIGRATION)
      native.exec(sql)
  }

  native.exec(`
    INSERT INTO channel (id, name, enabled, host, createdAt) VALUES
      ('github', 'GitHub', 1, 'github.com', '${now}'),
      ('feishu', 'Feishu', 1, NULL, '${now}');

    INSERT INTO project (id, name, workspaceId, directory, remoteUrl, enabled, orchestratorSessionId, defaultMainAgentId, createdAt, updatedAt) VALUES
      ('proj-remote', 'Core App', 'ws-remote', '/srv/repos/core-app', 'https://github.com/acme/core-app', 1, 'sess-mgr-remote', NULL, '${now}', '${now}'),
      ('proj-local', 'Local Tool', 'ws-local', '/srv/repos/local-tool', NULL, 1, NULL, NULL, '${now}', '${now}'),
      ('proj-dup-disabled', 'Core App Legacy', 'ws-dup', '/srv/repos/core-app', 'https://github.com/acme/core-app', 0, NULL, NULL, '${later}', '${later}');

    INSERT INTO supervisor (id, sessionId, title, reason, status, createdAt, closedAt) VALUES
      ('sv-legacy-1', 'sess-sv-1', 'Cross-repo sync', 'Coordinate API change', 'active', '${now}', NULL);

    INSERT INTO thread (id, channelId, projectId, refId, kind, title, url, createdAt, updatedAt, triage, triagedAt) VALUES
      ('github:acme/core-app:10', 'github', 'proj-remote', 'acme/core-app:10', 'issue', 'Fix login', 'https://github.com/acme/core-app/issues/10', '${now}', '${now}', 'claimed', '${now}'),
      ('github:acme/core-app:99', 'github', 'proj-remote', 'acme/core-app:99', 'issue', 'Related spec', 'https://github.com/acme/core-app/issues/99', '${now}', '${now}', 'claimed', '${now}'),
      ('feishu:group:oc_local', 'feishu', 'proj-local', 'group:oc_local', 'chat', 'Dev Group', NULL, '${now}', '${now}', 'claimed', '${now}');

    INSERT INTO ticket (id, projectId, channelId, mainAgentId, title, description, status, createdAt, updatedAt, startedAt, endedAt, prUrl, prState, ciState, paused, prepareError) VALUES
      ('T-review', 'proj-remote', 'github', NULL, 'Review ticket', 'Needs human review', 'review', '${now}', '${later}', '${now}', NULL, 'https://github.com/acme/core-app/pull/101', 'open', 'passing', 0, NULL),
      ('T-completed', 'proj-remote', 'github', NULL, 'Completed ticket', 'Already merged', 'completed', '${now}', '${later}', '${now}', '${later}', 'https://github.com/acme/core-app/pull/102', 'merged', 'passing', 0, NULL),
      ('T-idle', 'proj-local', 'feishu', NULL, 'Idle local ticket', 'Local work in progress', 'idle', '${now}', '${later}', '${now}', NULL, NULL, NULL, NULL, 0, NULL),
      ('T-cancelled', 'proj-local', 'feishu', NULL, 'Cancelled ticket', NULL, 'cancelled', '${now}', '${later}', '${now}', '${later}', NULL, NULL, NULL, 0, NULL);

    INSERT INTO supervisor_ticket (supervisorId, ticketId, createdAt) VALUES
      ('sv-legacy-1', 'T-review', '${now}');

    INSERT INTO ticket_thread (ticketId, threadId, relation, createdAt) VALUES
      ('T-review', 'github:acme/core-app:10', 'source', '${now}'),
      ('T-idle', 'feishu:group:oc_local', 'source', '${now}');

    INSERT INTO ticket_context_thread (ticketId, threadId, createdAt) VALUES
      ('T-review', 'github:acme/core-app:99', '${later}'),
      ('T-review', 'github:acme/core-app:10', '${later}');

    INSERT INTO worker (id, ticketId, status, priority, createdAt, startedAt, endedAt, title, endedReason, branch, worktree, reportState, report, reportAt) VALUES
      ('w-review', 'T-review', 'ended', 'background', '${now}', '${now}', '${later}', 'Review run', 'completed', 'dsh/fix-login', '/tmp/wt/review', 'ready', 'PR opened', '${later}'),
      ('w-completed', 'T-completed', 'ended', 'background', '${now}', '${now}', '${later}', 'Completed run', 'completed', 'dsh/old-pr', '/tmp/wt/done', 'ready', 'Merged', '${later}'),
      ('w-progress', 'T-idle', 'running', 'human', '${now}', '${now}', NULL, 'Local run', NULL, 'dsh/local-tool', '/tmp/wt/local', 'progress', 'Working on it', '${later}');

    INSERT INTO inbox (id, seq, type, projectId, supervisorId, origin, status, deliveryState, kind, replyPurpose, dedupeKey, channelId, title, message, createdAt, doneAt, answer, answeredBy, answeredAt, ticketId) VALUES
      ('in-sv-pending', 1, 'supervisor', 'proj-remote', 'sv-legacy-1', 'supervisor', 'pending', 'queued', 'notice', NULL, NULL, NULL, 'Sync check', 'Coordinate release', '${now}', NULL, NULL, NULL, NULL, 'T-review'),
      ('in-sv-answered', 2, 'project', 'proj-remote', 'sv-legacy-1', 'supervisor', 'done', 'delivered', 'ask', NULL, NULL, NULL, 'Decision', 'Use v2 schema?', '${now}', '${later}', 'Yes', 'supervisor', '${later}', 'T-review'),
      ('in-normal-reply', 3, 'user', 'proj-local', NULL, 'main', 'pending', 'queued', 'notice', 'ack', 'ack:feishu:1', 'feishu', 'Ack', 'Received', '${now}', NULL, NULL, NULL, NULL, 'T-idle');
  `)

  return native
}

describe('20261219094602_refactor_multi_repo_delivery 平滑迁移', () => {
  it('将历史单仓项目、Supervisor、旧工单状态、progress 报告与上下文表平滑升级且外键零异常', async () => {
    const native = prepareLegacyDatabase()
    native.exec(migrations[TARGET_MIGRATION]!)

    const fkErrors = native.prepare('PRAGMA foreign_key_check').all()
    expect(fkErrors).toEqual([])

    const tables = new Set(
      (native.prepare('SELECT name FROM sqlite_master WHERE type = \'table\'').all() as { name: string }[])
        .map(row => row.name),
    )
    expect(tables.has('repository')).toBe(true)
    expect(tables.has('ticket_repository')).toBe(true)
    expect(tables.has('supervisor')).toBe(false)
    expect(tables.has('supervisor_ticket')).toBe(false)
    expect(tables.has('ticket_context_thread')).toBe(false)
    expect(tables.has('setting')).toBe(false)

    const projectCols = new Set(
      (native.prepare('PRAGMA table_info("project")').all() as { name: string }[]).map(col => col.name),
    )
    expect(projectCols.has('workspaceId')).toBe(false)
    expect(projectCols.has('directory')).toBe(false)
    expect(projectCols.has('remoteUrl')).toBe(false)

    const inboxCols = new Set(
      (native.prepare('PRAGMA table_info("inbox")').all() as { name: string }[]).map(col => col.name),
    )
    expect(inboxCols.has('supervisorId')).toBe(false)
    expect(inboxCols.has('externalMessageId')).toBe(true)
    expect(inboxCols.has('actionKind')).toBe(true)
    expect(inboxCols.has('actionPayload')).toBe(true)

    const connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
    try {
      const projects = new Project(connection)
      const repos = new Repository(connection)
      const tickets = new Ticket(connection)
      const ticketRepos = new TicketRepository(connection)
      const ticketThreads = new TicketThread(connection)
      const workers = new Worker(connection)
      const inbox = new Inbox(connection)

      expect((await projects.listAll()).map(item => item.id).sort()).toEqual([
        'proj-dup-disabled',
        'proj-local',
        'proj-remote',
      ])

      const allRepos = await repos.listAll()
      expect(allRepos).toHaveLength(2)
      expect(await repos.findById('repo_proj-remote')).toMatchObject({
        projectId: 'proj-remote',
        slug: 'core-app',
        workspaceId: 'ws-remote',
        directory: '/srv/repos/core-app',
        remoteUrl: 'https://github.com/acme/core-app',
        sourceKind: 'clone',
        enabled: 1,
      })
      expect(await repos.findById('repo_proj-local')).toMatchObject({
        projectId: 'proj-local',
        slug: 'local-tool',
        workspaceId: 'ws-local',
        directory: '/srv/repos/local-tool',
        remoteUrl: null,
        sourceKind: 'local',
        enabled: 1,
      })
      expect(await repos.findById('repo_proj-dup-disabled')).toBeUndefined()

      expect((await tickets.findById('T-review'))?.status).toBe('ready')
      expect((await tickets.findById('T-completed'))?.status).toBe('done')
      expect((await tickets.findById('T-idle'))?.status).toBe('running')
      expect((await tickets.findById('T-cancelled'))?.status).toBe('cancelled')

      expect((await workers.findById('w-progress'))?.reportState).toBeNull()
      expect((await workers.findById('w-review'))?.reportState).toBe('ready')

      const reviewThreads = await ticketThreads.listByTicket('T-review')
      expect(reviewThreads.map(item => ({ threadId: item.threadId, relation: item.relation }))).toEqual([
        { threadId: 'github:acme/core-app:10', relation: 'source' },
        { threadId: 'github:acme/core-app:99', relation: 'context' },
      ])

      expect(await ticketRepos.find('T-review', 'repo_proj-remote')).toMatchObject({
        status: 'ready',
        branch: 'dsh/fix-login',
        worktreePath: '/tmp/wt/review',
        prUrl: 'https://github.com/acme/core-app/pull/101',
        prState: 'open',
      })
      expect(await ticketRepos.find('T-completed', 'repo_proj-remote')).toMatchObject({
        status: 'merged',
        mergeMethod: 'pr',
        mergedAt: later,
        branch: 'dsh/old-pr',
        prUrl: 'https://github.com/acme/core-app/pull/102',
      })
      expect(await ticketRepos.find('T-idle', 'repo_proj-local')).toMatchObject({
        status: 'pending',
        branch: 'dsh/local-tool',
        worktreePath: '/tmp/wt/local',
        prUrl: null,
      })

      expect(await inbox.findById('in-sv-pending')).toMatchObject({
        type: 'orchestrator',
        origin: 'orchestrator',
        status: 'cancelled',
        closedReason: 'supervisor_removed',
        deliveryState: 'cancelled',
      })
      expect(await inbox.findById('in-sv-answered')).toMatchObject({
        type: 'manager',
        origin: 'orchestrator',
        status: 'done',
        answeredBy: 'orchestrator',
        answer: 'Yes',
      })
      expect(await inbox.findById('in-normal-reply')).toMatchObject({
        type: 'user',
        origin: 'orchestrator',
        status: 'pending',
        deliveryState: 'queued',
        replyPurpose: 'ack',
      })

      const inboxIndexes = new Set(
        (native.prepare('SELECT name FROM sqlite_master WHERE type = \'index\' AND tbl_name = \'inbox\'').all() as { name: string }[])
          .map(row => row.name),
      )
      for (const indexName of [
        'inbox_reply_ack_trigger_unique',
        'inbox_reply_answer_trigger_unique',
        'inbox_reply_result_trigger_unique',
        'inbox_reply_dedupe_unique',
        'inbox_reply_notice_dedupe_unique',
        'inbox_ask_pending_dedupe_unique',
      ]) {
        expect(inboxIndexes.has(indexName), indexName).toBe(true)
      }
    }
    finally {
      await connection.destroy()
    }
  })
})
