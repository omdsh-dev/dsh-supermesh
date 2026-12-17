/**
 * 由 `pnpm run prisma:migrate` 从 `prisma/migrations` 搬运，不要手改。
 *
 * 一个键就是一个 Prisma 迁移目录，值是它 `migration.sql` 的全文。
 */
/* eslint-disable */

export const migrations: Record<string, string> = {
  '20261113135519': `
    -- CreateTable
    CREATE TABLE "channel" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT false,
        "host" TEXT,
        "createdAt" TEXT NOT NULL
    );

    -- CreateTable
    CREATE TABLE "channel_account" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "role" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "avatar" TEXT,
        "status" TEXT NOT NULL DEFAULT 'offline',
        "createdAt" TEXT NOT NULL,
        CONSTRAINT "channel_account_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ci_watch" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "ref" TEXT NOT NULL,
        "fingerprint" TEXT NOT NULL,
        "revision" INTEGER NOT NULL DEFAULT 0,
        "head" TEXT,
        "updatedAt" TEXT NOT NULL,
        CONSTRAINT "ci_watch_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "source_state" (
        "channelId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "value" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,

        PRIMARY KEY ("channelId", "name"),
        CONSTRAINT "source_state_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "inbox" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "seq" BIGINT NOT NULL,
        "type" TEXT NOT NULL,
        "projectId" TEXT,
        "supervisorId" TEXT,
        "origin" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "kind" TEXT NOT NULL,
        "title" TEXT,
        "message" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "doneAt" TEXT,
        "deliveryAttempts" INTEGER NOT NULL DEFAULT 0,
        "deliveryError" TEXT,
        "nextRetryAt" TEXT,
        "readAt" TEXT,
        "escalations" INTEGER NOT NULL DEFAULT 0,
        "lastEscalatedAt" TEXT,
        "answer" TEXT,
        "answeredBy" TEXT,
        "answeredAt" TEXT,
        "triggerId" TEXT,
        "threadId" TEXT,
        "ticketId" TEXT,
        "workerId" TEXT,
        CONSTRAINT "inbox_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "supervisor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "project" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "workspaceId" TEXT NOT NULL,
        "directory" TEXT NOT NULL,
        "orchestratorSessionId" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        CONSTRAINT "project_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "setting" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "maxWorkers" INTEGER NOT NULL DEFAULT 4,
        "backgroundLimitMinutes" INTEGER NOT NULL DEFAULT 30,
        "autoMerge" BOOLEAN NOT NULL DEFAULT false,
        "autoMergeMaxLines" INTEGER NOT NULL DEFAULT 200,
        "deliveryMaxAttempts" INTEGER NOT NULL DEFAULT 3,
        "deliveryRetryCeilingSeconds" INTEGER NOT NULL DEFAULT 60,
        "updatedAt" TEXT NOT NULL
    );

    -- CreateTable
    CREATE TABLE "supervisor" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "sessionId" TEXT,
        "title" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'active',
        "createdAt" TEXT NOT NULL,
        "closedAt" TEXT
    );

    -- CreateTable
    CREATE TABLE "supervisor_ticket" (
        "supervisorId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("supervisorId", "ticketId"),
        CONSTRAINT "supervisor_ticket_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "supervisor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "supervisor_ticket_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "thread" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "projectId" TEXT,
        "refId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "url" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        "triage" TEXT NOT NULL DEFAULT 'pending',
        "triagedAt" TEXT,
        CONSTRAINT "thread_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "thread_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "actorName" TEXT,
        "human" BOOLEAN NOT NULL DEFAULT true,
        "mentioned" BOOLEAN NOT NULL DEFAULT false,
        "text" TEXT NOT NULL,
        "url" TEXT,
        "at" TEXT NOT NULL,
        "ref" TEXT,
        CONSTRAINT "trigger_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "trigger_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "projectId" TEXT NOT NULL,
        "channelId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "description" TEXT,
        "status" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        "startedAt" TEXT,
        "endedAt" TEXT,
        "prUrl" TEXT,
        "prState" TEXT,
        "ciState" TEXT,
        "paused" BOOLEAN NOT NULL DEFAULT false,
        "prepareError" TEXT,
        CONSTRAINT "ticket_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket_thread" (
        "ticketId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "threadId"),
        CONSTRAINT "ticket_thread_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket_link" (
        "ticketId" TEXT NOT NULL,
        "relatedId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "relatedId", "kind"),
        CONSTRAINT "ticket_link_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_link_relatedId_fkey" FOREIGN KEY ("relatedId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "worker" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "ticketId" TEXT NOT NULL,
        "status" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "startedAt" TEXT,
        "endedAt" TEXT,
        "title" TEXT,
        "endedReason" TEXT,
        "branch" TEXT,
        "worktree" TEXT,
        "reportState" TEXT,
        "report" TEXT,
        "reportAt" TEXT,
        "backgroundUntil" TEXT,
        "recoveryNote" TEXT,
        CONSTRAINT "worker_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "channel_account_channelId_role_idx" ON "channel_account"("channelId", "role");

    -- CreateIndex
    CREATE UNIQUE INDEX "channel_account_channelId_role_name_key" ON "channel_account"("channelId", "role", "name");

    -- CreateIndex
    CREATE UNIQUE INDEX "ci_watch_channelId_kind_ref_key" ON "ci_watch"("channelId", "kind", "ref");

    -- CreateIndex
    CREATE INDEX "source_state_updatedAt_idx" ON "source_state"("updatedAt");

    -- CreateIndex
    CREATE INDEX "inbox_type_projectId_status_idx" ON "inbox"("type", "projectId", "status");

    -- CreateIndex
    CREATE INDEX "inbox_type_status_createdAt_idx" ON "inbox"("type", "status", "createdAt");

    -- CreateIndex
    CREATE INDEX "inbox_status_createdAt_idx" ON "inbox"("status", "createdAt");

    -- CreateIndex
    CREATE INDEX "inbox_ticketId_seq_idx" ON "inbox"("ticketId", "seq");

    -- CreateIndex
    CREATE INDEX "inbox_status_nextRetryAt_idx" ON "inbox"("status", "nextRetryAt");

    -- CreateIndex
    CREATE UNIQUE INDEX "project_workspaceId_key" ON "project"("workspaceId");

    -- CreateIndex
    CREATE UNIQUE INDEX "project_channelId_name_key" ON "project"("channelId", "name");

    -- CreateIndex
    CREATE INDEX "supervisor_status_idx" ON "supervisor"("status");

    -- CreateIndex
    CREATE INDEX "supervisor_ticket_ticketId_idx" ON "supervisor_ticket"("ticketId");

    -- CreateIndex
    CREATE INDEX "thread_updatedAt_idx" ON "thread"("updatedAt");

    -- CreateIndex
    CREATE INDEX "thread_projectId_idx" ON "thread"("projectId");

    -- CreateIndex
    CREATE INDEX "thread_triage_idx" ON "thread"("triage");

    -- CreateIndex
    CREATE UNIQUE INDEX "thread_channelId_refId_key" ON "thread"("channelId", "refId");

    -- CreateIndex
    CREATE INDEX "trigger_threadId_at_idx" ON "trigger"("threadId", "at");

    -- CreateIndex
    CREATE INDEX "trigger_channelId_at_idx" ON "trigger"("channelId", "at");

    -- CreateIndex
    CREATE INDEX "trigger_at_idx" ON "trigger"("at");

    -- CreateIndex
    CREATE INDEX "trigger_ref_idx" ON "trigger"("ref");

    -- CreateIndex
    CREATE INDEX "ticket_projectId_status_idx" ON "ticket"("projectId", "status");

    -- CreateIndex
    CREATE INDEX "ticket_status_updatedAt_idx" ON "ticket"("status", "updatedAt");

    -- CreateIndex
    CREATE INDEX "ticket_thread_ticketId_createdAt_idx" ON "ticket_thread"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "ticket_thread_threadId_idx" ON "ticket_thread"("threadId");

    -- CreateIndex
    CREATE INDEX "ticket_link_relatedId_idx" ON "ticket_link"("relatedId");

    -- CreateIndex
    CREATE INDEX "worker_ticketId_createdAt_idx" ON "worker"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "worker_status_idx" ON "worker"("status");
  `,

  '20261117170000_project_workspace': `
    -- RedefineTables
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_project" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "workspaceId" TEXT NOT NULL,
        "directory" TEXT NOT NULL,
        "remoteUrl" TEXT,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "orchestratorSessionId" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL
    );
    INSERT INTO "new_project" ("createdAt", "directory", "id", "name", "orchestratorSessionId", "updatedAt", "workspaceId") SELECT "createdAt", "directory", "id", "name", "orchestratorSessionId", "updatedAt", "workspaceId" FROM "project";
    DROP TABLE "project";
    ALTER TABLE "new_project" RENAME TO "project";
    CREATE UNIQUE INDEX "project_workspaceId_key" ON "project"("workspaceId");
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;
  `,

  '20261124160208_answer_relayed_at': `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "answerRelayedAt" TEXT;

    -- 已经答过、也早已被消费的历史答案不算待投递：不补这一列，升级后第一轮就会把它们
    -- 当成新答案重新播报一遍。
    UPDATE "inbox" SET "answerRelayedAt" = COALESCE("answeredAt", "doneAt", "createdAt") WHERE "answer" IS NOT NULL;
  `,

  '20261124230000_ticket_stage': `
    -- 票的阶段与官方对齐：waiting 拆成 queued（还没派工）与 idle（跑过一轮、等新触发）。
    -- 有 Worker 记录说明已经派过工，其余是还没派工的新票。
    UPDATE "ticket" SET "status" = 'idle' WHERE "status" = 'waiting' AND EXISTS (SELECT 1 FROM "worker" WHERE "worker"."ticketId" = "ticket"."id");
    UPDATE "ticket" SET "status" = 'queued' WHERE "status" = 'waiting';
  `,

  '20261217032838_followup_ownership_release': `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "claimedAt" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releaseReason" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releasedAt" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releasedTo" TEXT;

    -- CreateTable
    CREATE TABLE "trigger_route" (
        "triggerId" TEXT NOT NULL PRIMARY KEY,
        "requeuedAt" TEXT,
        "createdAt" TEXT NOT NULL,
        CONSTRAINT "trigger_route_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger_fanout" (
        "triggerId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "relation" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "ticketId"),
        CONSTRAINT "trigger_fanout_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_fanout_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger_handback" (
        "triggerId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "at" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "ticketId"),
        CONSTRAINT "trigger_handback_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_handback_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- RedefineTables
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_ticket_thread" (
        "ticketId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "relation" TEXT NOT NULL DEFAULT 'followed',
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "threadId"),
        CONSTRAINT "ticket_thread_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
    INSERT INTO "new_ticket_thread" ("createdAt", "threadId", "ticketId") SELECT "createdAt", "threadId", "ticketId" FROM "ticket_thread";
    DROP TABLE "ticket_thread";
    ALTER TABLE "new_ticket_thread" RENAME TO "ticket_thread";
    CREATE INDEX "ticket_thread_ticketId_createdAt_idx" ON "ticket_thread"("ticketId", "createdAt");
    CREATE INDEX "ticket_thread_threadId_idx" ON "ticket_thread"("threadId");
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;

    -- CreateIndex
    CREATE INDEX "trigger_fanout_ticketId_createdAt_idx" ON "trigger_fanout"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "trigger_handback_ticketId_at_idx" ON "trigger_handback"("ticketId", "at");

    -- CreateIndex
    CREATE INDEX "inbox_triggerId_ticketId_idx" ON "inbox"("triggerId", "ticketId");

    -- CreateIndex
    CREATE INDEX "inbox_ticketId_createdAt_idx" ON "inbox"("ticketId", "createdAt");

    -- 同票最早一条订阅是触发来源，其余保留为显式跟进订阅。
    UPDATE "ticket_thread" SET "relation" = 'source'
    WHERE NOT EXISTS (
      SELECT 1 FROM "ticket_thread" AS "prior"
      WHERE "prior"."ticketId" = "ticket_thread"."ticketId"
        AND ("prior"."createdAt" < "ticket_thread"."createdAt"
          OR ("prior"."createdAt" = "ticket_thread"."createdAt" AND "prior"."threadId" < "ticket_thread"."threadId"))
    );

    -- 旧版把路由状态存在 source_state JSON：迁入关系表后不再写入 KV。
    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT substr("source_state"."name", 9),
           CASE WHEN json_extract("source_state"."value", '$.requeued') = 1
             THEN COALESCE(json_extract("source_state"."value", '$.at'), "source_state"."updatedAt")
             ELSE NULL END,
           COALESCE(json_extract("source_state"."value", '$.at'), "source_state"."updatedAt")
    FROM "source_state"
    WHERE "source_state"."name" LIKE 'routing:%'
      AND json_valid("source_state"."value")
      AND json_type("source_state"."value", '$.fanout') = 'array'
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9));

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "relation", "createdAt")
    SELECT substr("source_state"."name", 9),
           "fanout"."value",
           COALESCE((
             SELECT "ticket_thread"."relation" FROM "ticket_thread"
             WHERE "ticket_thread"."ticketId" = "fanout"."value"
               AND "ticket_thread"."threadId" = (SELECT "threadId" FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9))
           ), 'followed'),
           COALESCE(json_extract("source_state"."value", '$.at'), "source_state"."updatedAt")
    FROM "source_state", json_each("source_state"."value", '$.fanout') AS "fanout"
    WHERE "source_state"."name" LIKE 'routing:%'
      AND json_valid("source_state"."value")
      AND json_type("source_state"."value", '$.fanout') = 'array'
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" WHERE "ticket"."id" = "fanout"."value");

    INSERT OR IGNORE INTO "trigger_handback" ("triggerId", "ticketId", "reason", "at")
    SELECT substr("source_state"."name", 9),
           json_extract("handback"."value", '$.ticketId'),
           COALESCE(json_extract("handback"."value", '$.reason'), ''),
           COALESCE(json_extract("handback"."value", '$.at'), "source_state"."updatedAt")
    FROM "source_state", json_each("source_state"."value", '$.handbacks') AS "handback"
    WHERE "source_state"."name" LIKE 'routing:%'
      AND json_valid("source_state"."value")
      AND json_type("source_state"."value", '$.handbacks') = 'array'
      AND json_extract("handback"."value", '$.ticketId') IS NOT NULL
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" WHERE "ticket"."id" = json_extract("handback"."value", '$.ticketId'));

    DELETE FROM "source_state" WHERE "name" LIKE 'routing:%';

    -- 更早版本直接投给票的触发邮件没有路由行，按票订阅关系补出扇出事实。
    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT "inbox"."triggerId", NULL, MIN("inbox"."createdAt")
    FROM "inbox"
    WHERE "inbox"."kind" = 'trigger'
      AND "inbox"."ticketId" IS NOT NULL
      AND "inbox"."triggerId" IS NOT NULL
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = "inbox"."triggerId")
    GROUP BY "inbox"."triggerId";

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "relation", "createdAt")
    SELECT "inbox"."triggerId",
           "inbox"."ticketId",
           COALESCE("ticket_thread"."relation", 'followed'),
           MIN("inbox"."createdAt")
    FROM "inbox"
    JOIN "trigger" ON "trigger"."id" = "inbox"."triggerId"
    JOIN "ticket" ON "ticket"."id" = "inbox"."ticketId"
    LEFT JOIN "ticket_thread" ON "ticket_thread"."ticketId" = "inbox"."ticketId"
      AND "ticket_thread"."threadId" = "trigger"."threadId"
    WHERE "inbox"."kind" = 'trigger'
      AND "inbox"."ticketId" IS NOT NULL
      AND "inbox"."triggerId" IS NOT NULL
    GROUP BY "inbox"."triggerId", "inbox"."ticketId";
  `,
}
