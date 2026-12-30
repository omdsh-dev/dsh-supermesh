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

  '20261217032146_authorization_snapshot': `
    -- CreateTable
    CREATE TABLE "source_admin" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "identity" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TEXT NOT NULL
    );

    -- CreateTable
    CREATE TABLE "ticket_authorization" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "ticketId" TEXT NOT NULL,
        "channelId" TEXT NOT NULL,
        "triggerId" TEXT,
        "threadId" TEXT,
        "actorName" TEXT,
        "actorId" TEXT,
        "basis" TEXT NOT NULL,
        "scope" TEXT NOT NULL,
        "policyDigest" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "recheckedAt" TEXT,
        "recheckResult" TEXT,
        "recheckReason" TEXT,
        "revokedAt" TEXT,
        CONSTRAINT "ticket_authorization_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "source_admin_channelId_enabled_idx" ON "source_admin"("channelId", "enabled");

    -- CreateIndex
    CREATE UNIQUE INDEX "source_admin_channelId_identity_key" ON "source_admin"("channelId", "identity");

    -- CreateIndex
    CREATE INDEX "ticket_authorization_ticketId_createdAt_idx" ON "ticket_authorization"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "ticket_authorization_triggerId_idx" ON "ticket_authorization"("triggerId");
  `,

  '20261217032356_worker_priority': `
    -- AlterTable
    ALTER TABLE "worker" ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'background';

    -- DropIndex
    DROP INDEX "worker_status_idx";

    -- CreateIndex
    CREATE INDEX "worker_status_priority_createdAt_idx" ON "worker"("status", "priority", "createdAt");
  `,

  '20261217032410_trigger_disposition_trace': `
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
        "role" TEXT NOT NULL,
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

    -- CreateTable
    CREATE TABLE "trigger_disposition" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "triggerId" TEXT NOT NULL,
        "stage" TEXT NOT NULL,
        "outcome" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "at" TEXT NOT NULL,
        "ticketId" TEXT,
        CONSTRAINT "trigger_disposition_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_disposition_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "trigger_fanout_ticketId_idx" ON "trigger_fanout"("ticketId");

    -- CreateIndex
    CREATE INDEX "trigger_handback_ticketId_idx" ON "trigger_handback"("ticketId");

    -- CreateIndex
    CREATE INDEX "trigger_disposition_triggerId_at_idx" ON "trigger_disposition"("triggerId", "at");

    -- CreateIndex
    CREATE INDEX "trigger_disposition_ticketId_idx" ON "trigger_disposition"("ticketId");

    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT substr("name", 9),
           CASE WHEN json_extract("value", '$.requeued') IN (1, 'true') THEN COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt") ELSE NULL END,
           COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt")
    FROM "source_state"
    WHERE "name" LIKE 'routing:%'
      AND json_valid("value")
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9));

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "role", "createdAt")
    SELECT substr(ss."name", 9),
           CAST(f."value" AS TEXT),
           'follow',
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.fanout') f
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(f."value" AS TEXT));

    INSERT OR IGNORE INTO "trigger_handback" ("triggerId", "ticketId", "reason", "at")
    SELECT substr(ss."name", 9),
           CAST(json_extract(h."value", '$.ticketId') AS TEXT),
           COALESCE(CAST(json_extract(h."value", '$.reason') AS TEXT), ''),
           COALESCE(CAST(json_extract(h."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.handbacks') h
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(json_extract(h."value", '$.ticketId') AS TEXT));

    -- admission:last_drop 没有触发 ID：匹配已有触发，匹配不到时补历史过滤记录。
    INSERT OR IGNORE INTO "thread" ("id", "channelId", "projectId", "refId", "kind", "title", "url", "createdAt", "updatedAt", "triage", "triagedAt")
    SELECT CAST(json_extract(ss."value", '$.threadId') AS TEXT),
           ss."channelId",
           NULL,
           CASE
             WHEN substr(CAST(json_extract(ss."value", '$.threadId') AS TEXT), length(ss."channelId") + 2) <> ''
               THEN substr(CAST(json_extract(ss."value", '$.threadId') AS TEXT), length(ss."channelId") + 2)
             ELSE CAST(json_extract(ss."value", '$.threadId') AS TEXT)
           END,
           CASE WHEN ss."channelId" IN ('feishu', 'qq', 'wechat', 'ds-bot') THEN 'chat' ELSE 'issue' END,
           '历史过滤记录',
           NULL,
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           'pending',
           NULL
    FROM "source_state" ss
    WHERE ss."name" = 'admission:last_drop'
      AND json_valid(ss."value")
      AND json_extract(ss."value", '$.threadId') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "thread" th WHERE th."id" = CAST(json_extract(ss."value", '$.threadId') AS TEXT))
      AND EXISTS (SELECT 1 FROM "channel" c WHERE c."id" = ss."channelId");

    INSERT OR IGNORE INTO "trigger" ("id", "channelId", "threadId", "kind", "actorName", "human", "mentioned", "text", "url", "at", "ref")
    SELECT 'legacy-drop:' || ss."channelId",
           ss."channelId",
           CAST(json_extract(ss."value", '$.threadId') AS TEXT),
           'comment',
           COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown'),
           1,
           1,
           '',
           NULL,
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           NULL
    FROM "source_state" ss
    WHERE ss."name" = 'admission:last_drop'
      AND json_valid(ss."value")
      AND json_extract(ss."value", '$.threadId') IS NOT NULL
      AND EXISTS (SELECT 1 FROM "thread" th WHERE th."id" = CAST(json_extract(ss."value", '$.threadId') AS TEXT))
      AND NOT EXISTS (
        SELECT 1 FROM "trigger" t
        WHERE t."channelId" = ss."channelId"
          AND t."threadId" = CAST(json_extract(ss."value", '$.threadId') AS TEXT)
          AND t."actorName" = COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown')
      );

    INSERT OR IGNORE INTO "trigger_disposition" ("id", "triggerId", "stage", "outcome", "reason", "at", "ticketId")
    SELECT 'legacy-drop:' || ss."channelId",
           (
             SELECT t."id" FROM "trigger" t
             WHERE t."channelId" = ss."channelId"
               AND t."threadId" = CAST(json_extract(ss."value", '$.threadId') AS TEXT)
               AND t."actorName" = COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown')
             ORDER BY t."at" DESC, t."id" DESC
             LIMIT 1
           ),
           'admission',
           COALESCE(CAST(json_extract(ss."value", '$.reason') AS TEXT), 'rejected'),
           CASE CAST(json_extract(ss."value", '$.reason') AS TEXT)
             WHEN 'not_administrator' THEN '发送者不在管理员名单中；请由管理员发起，或将其加入管理员名单'
             WHEN 'user_not_allowed' THEN '发送者不在允许名单中；请由管理员将其加入渠道允许名单'
             WHEN 'user_denied' THEN '发送者已被加入黑名单；请调整渠道黑名单后再试'
             ELSE '未通过来源准入'
           END,
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           NULL
    FROM "source_state" ss
    WHERE ss."name" = 'admission:last_drop'
      AND json_valid(ss."value")
      AND json_extract(ss."value", '$.threadId') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "trigger" t
        WHERE t."id" = (
          SELECT t2."id" FROM "trigger" t2
          WHERE t2."channelId" = ss."channelId"
            AND t2."threadId" = CAST(json_extract(ss."value", '$.threadId') AS TEXT)
            AND t2."actorName" = COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown')
          ORDER BY t2."at" DESC, t2."id" DESC
          LIMIT 1
        )
      );

    DELETE FROM "source_state" WHERE "name" LIKE 'routing:%' OR "name" = 'admission:last_drop';
  `,

  '20261217032626_reply_purpose': `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "dedupeKey" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "replyPurpose" TEXT;

    -- 历史 ask 行沿用 attention，历史 notice 不根据正文猜目的。
    UPDATE "inbox" SET "replyPurpose" = 'attention' WHERE "kind" = 'ask';

    -- CreateIndex
    CREATE INDEX "inbox_triggerId_replyPurpose_status_idx" ON "inbox"("triggerId", "replyPurpose", "status");

    -- 同一触发下 ack / answer / result 各占一个位置，互不阻挡。
    CREATE UNIQUE INDEX "inbox_reply_ack_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'ack' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_answer_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'answer' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_result_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'result' AND "triggerId" IS NOT NULL;

    -- 首次发送与重试共用一个幂等键；attention 的同题防重只约束 pending 行。
    CREATE UNIQUE INDEX "inbox_reply_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" IN ('ack', 'answer', 'result');
    CREATE UNIQUE INDEX "inbox_attention_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'attention' AND "status" = 'pending';
  `,

  '20261217060000_send_channel_notice': `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "channelId" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "targetType" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "targetId" TEXT;

    -- CreateIndex
    CREATE INDEX "inbox_replyPurpose_status_channelId_idx" ON "inbox"("replyPurpose", "status", "channelId");

    -- 同一目标、目的与正文或调用方幂等键只允许一条单向通知
    CREATE UNIQUE INDEX "inbox_reply_notice_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'notice';
  `,

  '20261217070000_ask_user_only_attention': `
    -- 提问只由 ask_user 创建；历史 replyPurpose=attention 行保留按兼容读取，不清理真实数据。
    DROP INDEX IF EXISTS "inbox_attention_pending_dedupe_unique";

    -- 新 ask 行不再写 replyPurpose=attention，按 pending ask 的幂等键约束同题防重。
    CREATE UNIQUE INDEX "inbox_ask_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "kind" = 'ask' AND "status" = 'pending';
  `,

  '20261217080000_inbox_delivery_state': `
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_inbox" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "seq" BIGINT NOT NULL,
        "type" TEXT NOT NULL,
        "projectId" TEXT,
        "supervisorId" TEXT,
        "origin" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "deliveryState" TEXT NOT NULL DEFAULT 'none',
        "kind" TEXT NOT NULL,
        "replyPurpose" TEXT,
        "dedupeKey" TEXT,
        "channelId" TEXT,
        "targetType" TEXT,
        "targetId" TEXT,
        "title" TEXT,
        "message" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "doneAt" TEXT,
        "closedAt" TEXT,
        "closedReason" TEXT,
        "deliveryAttempts" INTEGER NOT NULL DEFAULT 0,
        "deliveryError" TEXT,
        "nextRetryAt" TEXT,
        "deliveredAt" TEXT,
        "readAt" TEXT,
        "escalations" INTEGER NOT NULL DEFAULT 0,
        "lastEscalatedAt" TEXT,
        "answer" TEXT,
        "answeredBy" TEXT,
        "answeredAt" TEXT,
        "answerRelayedAt" TEXT,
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
    INSERT INTO "new_inbox" ("answer", "answerRelayedAt", "answeredAt", "answeredBy", "channelId", "createdAt", "dedupeKey", "deliveryAttempts", "deliveryError", "doneAt", "escalations", "id", "kind", "lastEscalatedAt", "message", "nextRetryAt", "origin", "projectId", "readAt", "replyPurpose", "seq", "status", "supervisorId", "targetId", "targetType", "threadId", "ticketId", "title", "triggerId", "type", "workerId") SELECT "answer", "answerRelayedAt", "answeredAt", "answeredBy", "channelId", "createdAt", "dedupeKey", "deliveryAttempts", "deliveryError", "doneAt", "escalations", "id", "kind", "lastEscalatedAt", "message", "nextRetryAt", "origin", "projectId", "readAt", "replyPurpose", "seq", "status", "supervisorId", "targetId", "targetType", "threadId", "ticketId", "title", "triggerId", "type", "workerId" FROM "inbox";

    UPDATE "new_inbox" SET
        "status" = CASE WHEN "doneAt" IS NOT NULL OR "answer" IS NOT NULL THEN 'done' ELSE 'pending' END,
        "deliveryState" = 'failed'
    WHERE "status" = 'stalled';

    UPDATE "new_inbox" SET "deliveryState" = CASE
        WHEN "deliveryError" = 'publishing' THEN 'sending'
        WHEN "deliveryError" IS NOT NULL OR "deliveryAttempts" > 0 THEN 'failed'
        ELSE 'queued'
    END
    WHERE "status" = 'pending';

    DROP TABLE "inbox";
    ALTER TABLE "new_inbox" RENAME TO "inbox";
    CREATE INDEX "inbox_type_projectId_status_idx" ON "inbox"("type", "projectId", "status");
    CREATE INDEX "inbox_type_status_createdAt_idx" ON "inbox"("type", "status", "createdAt");
    CREATE INDEX "inbox_status_createdAt_idx" ON "inbox"("status", "createdAt");
    CREATE INDEX "inbox_ticketId_seq_idx" ON "inbox"("ticketId", "seq");
    CREATE INDEX "inbox_deliveryState_nextRetryAt_idx" ON "inbox"("deliveryState", "nextRetryAt");
    CREATE INDEX "inbox_triggerId_replyPurpose_status_idx" ON "inbox"("triggerId", "replyPurpose", "status");
    CREATE INDEX "inbox_replyPurpose_status_channelId_idx" ON "inbox"("replyPurpose", "status", "channelId");
    CREATE UNIQUE INDEX "inbox_reply_ack_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'ack' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_answer_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'answer' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_result_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'result' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" IN ('ack', 'answer', 'result');
    CREATE UNIQUE INDEX "inbox_reply_notice_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'notice';
    CREATE UNIQUE INDEX "inbox_ask_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "kind" = 'ask' AND "status" = 'pending';
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;
  `,

  '20261217090000_followup_ownership_release': `
    -- 任务与话题的订阅关系：source 是触发来源，followed 是显式跟进订阅，context 只投递上下文。
    ALTER TABLE "ticket_thread" ADD COLUMN "relation" TEXT NOT NULL DEFAULT 'followed';
    UPDATE "ticket_thread" SET "relation" = 'source'
    WHERE NOT EXISTS (
      SELECT 1 FROM "ticket_thread" AS "prior"
      WHERE "prior"."ticketId" = "ticket_thread"."ticketId"
        AND ("prior"."createdAt" < "ticket_thread"."createdAt"
          OR ("prior"."createdAt" = "ticket_thread"."createdAt" AND "prior"."threadId" < "ticket_thread"."threadId"))
    );

    -- 扇出事实保留投递时的订阅关系快照。
    ALTER TABLE "trigger_fanout" ADD COLUMN "relation" TEXT NOT NULL DEFAULT 'followed';

    -- 兼容尚未经过 20261217032410 的路由快照（已迁移的数据库为空操作）。
    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT substr("name", 9),
           CASE WHEN json_extract("value", '$.requeued') IN (1, 'true') THEN COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt") ELSE NULL END,
           COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt")
    FROM "source_state"
    WHERE "name" LIKE 'routing:%'
      AND json_valid("value")
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9));

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "role", "relation", "createdAt")
    SELECT substr(ss."name", 9),
           CAST(f."value" AS TEXT),
           'follow',
           'followed',
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.fanout') f
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(f."value" AS TEXT));

    INSERT OR IGNORE INTO "trigger_handback" ("triggerId", "ticketId", "reason", "at")
    SELECT substr(ss."name", 9),
           CAST(json_extract(h."value", '$.ticketId') AS TEXT),
           COALESCE(CAST(json_extract(h."value", '$.reason') AS TEXT), ''),
           COALESCE(CAST(json_extract(h."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.handbacks') h
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(json_extract(h."value", '$.ticketId') AS TEXT));

    DELETE FROM "source_state" WHERE "name" LIKE 'routing:%';

    UPDATE "trigger_fanout" SET "relation" = COALESCE((
      SELECT "ticket_thread"."relation" FROM "ticket_thread"
      JOIN "trigger" ON "trigger"."id" = "trigger_fanout"."triggerId"
      WHERE "ticket_thread"."ticketId" = "trigger_fanout"."ticketId"
        AND "ticket_thread"."threadId" = "trigger"."threadId"
    ), 'followed');

    -- 跟进归属与释放记录。
    ALTER TABLE "inbox" ADD COLUMN "claimedAt" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releasedAt" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releaseReason" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releasedTo" TEXT;

    CREATE INDEX "trigger_fanout_ticketId_createdAt_idx" ON "trigger_fanout"("ticketId", "createdAt");
    CREATE INDEX "trigger_handback_ticketId_at_idx" ON "trigger_handback"("ticketId", "at");
    CREATE INDEX "inbox_triggerId_ticketId_idx" ON "inbox"("triggerId", "ticketId");
    CREATE INDEX "inbox_ticketId_createdAt_idx" ON "inbox"("ticketId", "createdAt");

    -- 更早版本直接投给票的触发邮件没有路由行，按票订阅关系补出扇出事实。
    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT "inbox"."triggerId", NULL, MIN("inbox"."createdAt")
    FROM "inbox"
    WHERE "inbox"."kind" = 'trigger'
      AND "inbox"."ticketId" IS NOT NULL
      AND "inbox"."triggerId" IS NOT NULL
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = "inbox"."triggerId")
    GROUP BY "inbox"."triggerId";

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "role", "relation", "createdAt")
    SELECT "inbox"."triggerId",
           "inbox"."ticketId",
           'follow',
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

  '20261217100000_trigger_thread_links': `
    -- 多话题关联只作上下文：触发来源与附带关系拆到 trigger_thread，工单上下文单存。
    -- 既有 setting 表是历史遗留，不属于本次关联变更，不删除。

    -- CreateTable
    CREATE TABLE "trigger_thread" (
        "triggerId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "relation" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "threadId"),
        CONSTRAINT "trigger_thread_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket_context_thread" (
        "ticketId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "threadId"),
        CONSTRAINT "ticket_context_thread_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_context_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- Backfill：现有 Trigger.threadId 就是唯一来源，全部回填为 primary。
    INSERT INTO "trigger_thread" ("triggerId", "threadId", "relation", "createdAt")
    SELECT "id", "threadId", 'primary', "at" FROM "trigger";

    -- RedefineTables
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_trigger" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "actorName" TEXT,
        "human" BOOLEAN NOT NULL DEFAULT true,
        "mentioned" BOOLEAN NOT NULL DEFAULT false,
        "text" TEXT NOT NULL,
        "url" TEXT,
        "at" TEXT NOT NULL,
        "ref" TEXT,
        CONSTRAINT "trigger_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );
    INSERT INTO "new_trigger" ("actorName", "at", "channelId", "human", "id", "kind", "mentioned", "ref", "text", "url") SELECT "actorName", "at", "channelId", "human", "id", "kind", "mentioned", "ref", "text", "url" FROM "trigger";
    DROP TABLE "trigger";
    ALTER TABLE "new_trigger" RENAME TO "trigger";
    CREATE INDEX "trigger_channelId_at_idx" ON "trigger"("channelId", "at");
    CREATE INDEX "trigger_at_idx" ON "trigger"("at");
    CREATE INDEX "trigger_ref_idx" ON "trigger"("ref");
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;

    -- CreateIndex
    CREATE INDEX "trigger_thread_threadId_idx" ON "trigger_thread"("threadId");

    -- CreateIndex
    CREATE INDEX "ticket_context_thread_threadId_idx" ON "ticket_context_thread"("threadId");
  `,

  '20261219000000_multi_main_agent_and_reception': `
    -- 多主代理与前台接待双会话隔离：新增 main_agent 表与关联列
    CREATE TABLE "main_agent" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL DEFAULT '',
        "isDefault" BOOLEAN NOT NULL DEFAULT false,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "persona" TEXT NOT NULL DEFAULT '',
        "orchestratorSessionId" TEXT,
        "receptionSessionId" TEXT,
        "modelOverrides" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL
    );

    INSERT OR IGNORE INTO "main_agent" ("id", "name", "description", "isDefault", "createdAt", "updatedAt")
    VALUES ('default', '默认主代理', '默认全局主代理，承接未单独分配的渠道与项目。', true, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

    ALTER TABLE "channel" ADD COLUMN "kind" TEXT;
    ALTER TABLE "channel" ADD COLUMN "mainAgentId" TEXT REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE INDEX "channel_mainAgentId_idx" ON "channel"("mainAgentId");

    ALTER TABLE "inbox" ADD COLUMN "mainAgentId" TEXT REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE INDEX "inbox_type_mainAgentId_status_idx" ON "inbox"("type", "mainAgentId", "status");

    ALTER TABLE "project" ADD COLUMN "defaultMainAgentId" TEXT REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE INDEX "project_defaultMainAgentId_idx" ON "project"("defaultMainAgentId");

    ALTER TABLE "thread" ADD COLUMN "mainAgentId" TEXT REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE INDEX "thread_mainAgentId_idx" ON "thread"("mainAgentId");

    ALTER TABLE "ticket" ADD COLUMN "mainAgentId" TEXT REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE INDEX "ticket_mainAgentId_idx" ON "ticket"("mainAgentId");
    CREATE INDEX "ticket_mainAgentId_status_idx" ON "ticket"("mainAgentId", "status");

    UPDATE "channel" SET "kind" = "id" WHERE "kind" IS NULL;
    UPDATE "channel" SET "mainAgentId" = 'default' WHERE "mainAgentId" IS NULL AND "id" IN ('feishu', 'qq', 'wechat', 'ds-bot');
  `,

  '20261219094602_refactor_multi_repo_delivery': `
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;

    -- 1. Create repository table and migrate existing project rows into repositories
    CREATE TABLE "repository" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "projectId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "workspaceId" TEXT,
        "directory" TEXT NOT NULL,
        "remoteUrl" TEXT,
        "defaultBranch" TEXT,
        "sourceKind" TEXT NOT NULL DEFAULT 'local',
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        CONSTRAINT "repository_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    INSERT INTO "repository" (
        "id",
        "projectId",
        "name",
        "slug",
        "workspaceId",
        "directory",
        "remoteUrl",
        "defaultBranch",
        "sourceKind",
        "enabled",
        "createdAt",
        "updatedAt"
    )
    SELECT
        'repo_' || "id",
        "id",
        "name",
        CASE
            WHEN trim(replace(replace(replace(replace(lower(coalesce(nullif(trim("name"), ''), "id")), ' ', '-'), '/', '-'), char(92), '-'), ':', '-'), '-.') IN ('', '.', '..')
            THEN lower("id")
            ELSE trim(replace(replace(replace(replace(lower(coalesce(nullif(trim("name"), ''), "id")), ' ', '-'), '/', '-'), char(92), '-'), ':', '-'), '-.')
        END,
        NULLIF(trim(coalesce("workspaceId", '')), ''),
        "directory",
        NULLIF(trim(coalesce("remoteUrl", '')), ''),
        NULL,
        CASE WHEN "remoteUrl" IS NOT NULL AND trim("remoteUrl") != '' THEN 'clone' ELSE 'local' END,
        "enabled",
        "createdAt",
        "updatedAt"
    FROM (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY "directory" ORDER BY "enabled" DESC, "createdAt" ASC, "id" ASC) AS "rn"
        FROM "project"
    )
    WHERE "rn" = 1;

    -- 2. Merge ticket_context_thread into ticket_thread(relation = 'context') and drop legacy table
    INSERT OR IGNORE INTO "ticket_thread" ("ticketId", "threadId", "relation", "createdAt")
    SELECT "ticketId", "threadId", 'context', "createdAt"
    FROM "ticket_context_thread";

    DROP INDEX IF EXISTS "ticket_context_thread_threadId_idx";
    DROP TABLE "ticket_context_thread";

    -- 3. Update ticket and worker columns and normalize legacy statuses
    DROP INDEX IF EXISTS "ticket_mainAgentId_idx";
    ALTER TABLE "ticket" ADD COLUMN "resultSummary" TEXT;
    ALTER TABLE "ticket" ADD COLUMN "workspaceDir" TEXT;

    UPDATE "ticket" SET "status" = 'ready' WHERE "status" = 'review';
    UPDATE "ticket" SET "status" = 'done' WHERE "status" = 'completed';
    UPDATE "ticket" SET "status" = 'running' WHERE "status" = 'idle';

    ALTER TABLE "worker" ADD COLUMN "workspaceDir" TEXT;
    UPDATE "worker" SET "reportState" = NULL WHERE "reportState" = 'progress';

    -- 4. Create ticket_repository and backfill from existing tickets and latest worker
    CREATE TABLE "ticket_repository" (
        "ticketId" TEXT NOT NULL,
        "repositoryId" TEXT NOT NULL,
        "worktreePath" TEXT,
        "branch" TEXT,
        "baseBranch" TEXT,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "prUrl" TEXT,
        "prState" TEXT,
        "ciState" TEXT,
        "mergeMethod" TEXT,
        "mergedAt" TEXT,
        "mergeError" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "repositoryId"),
        CONSTRAINT "ticket_repository_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_repository_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    INSERT OR IGNORE INTO "ticket_repository" (
        "ticketId",
        "repositoryId",
        "worktreePath",
        "branch",
        "baseBranch",
        "status",
        "prUrl",
        "prState",
        "ciState",
        "mergeMethod",
        "mergedAt",
        "mergeError",
        "createdAt",
        "updatedAt"
    )
    SELECT
        t."id",
        r."id",
        w."worktree",
        w."branch",
        r."defaultBranch",
        CASE
            WHEN t."prState" = 'merged' THEN 'merged'
            WHEN t."prState" = 'closed' OR t."status" = 'cancelled' THEN 'closed'
            WHEN t."status" = 'done' THEN CASE WHEN w."reportState" = 'dropped' THEN 'closed' ELSE 'merged' END
            WHEN t."status" = 'ready' THEN 'ready'
            ELSE 'pending'
        END,
        t."prUrl",
        t."prState",
        t."ciState",
        CASE WHEN t."prState" = 'merged' THEN 'pr' ELSE NULL END,
        CASE WHEN t."prState" = 'merged' OR t."status" = 'done' THEN coalesce(t."endedAt", t."updatedAt") ELSE NULL END,
        NULL,
        t."createdAt",
        t."updatedAt"
    FROM "ticket" t
    INNER JOIN "repository" r ON r."id" = 'repo_' || t."projectId"
    LEFT JOIN (
        SELECT
            "ticketId",
            "branch",
            "worktree",
            "reportState",
            ROW_NUMBER() OVER (PARTITION BY "ticketId" ORDER BY "createdAt" DESC, "id" DESC) AS "rn"
        FROM "worker"
    ) w ON w."ticketId" = t."id" AND w."rn" = 1
    WHERE t."prUrl" IS NOT NULL
       OR w."branch" IS NOT NULL
       OR w."worktree" IS NOT NULL;

    -- 5. Rebuild inbox without supervisorId, clean supervisor enum values, add delivery/action tracking fields
    CREATE TABLE "new_inbox" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "seq" BIGINT NOT NULL,
        "type" TEXT NOT NULL,
        "mainAgentId" TEXT,
        "projectId" TEXT,
        "origin" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "deliveryState" TEXT NOT NULL DEFAULT 'none',
        "kind" TEXT NOT NULL,
        "replyPurpose" TEXT,
        "dedupeKey" TEXT,
        "channelId" TEXT,
        "targetType" TEXT,
        "targetId" TEXT,
        "externalMessageId" TEXT,
        "actionKind" TEXT,
        "actionPayload" TEXT,
        "title" TEXT,
        "message" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "doneAt" TEXT,
        "closedAt" TEXT,
        "closedReason" TEXT,
        "deliveryAttempts" INTEGER NOT NULL DEFAULT 0,
        "deliveryError" TEXT,
        "nextRetryAt" TEXT,
        "deliveredAt" TEXT,
        "readAt" TEXT,
        "claimedAt" TEXT,
        "releasedAt" TEXT,
        "releaseReason" TEXT,
        "releasedTo" TEXT,
        "escalations" INTEGER NOT NULL DEFAULT 0,
        "lastEscalatedAt" TEXT,
        "answer" TEXT,
        "answeredBy" TEXT,
        "answeredAt" TEXT,
        "answerRelayedAt" TEXT,
        "triggerId" TEXT,
        "threadId" TEXT,
        "ticketId" TEXT,
        "workerId" TEXT,
        CONSTRAINT "inbox_mainAgentId_fkey" FOREIGN KEY ("mainAgentId") REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    INSERT INTO "new_inbox" (
        "answer",
        "answerRelayedAt",
        "answeredAt",
        "answeredBy",
        "channelId",
        "claimedAt",
        "closedAt",
        "closedReason",
        "createdAt",
        "dedupeKey",
        "deliveredAt",
        "deliveryAttempts",
        "deliveryError",
        "deliveryState",
        "doneAt",
        "escalations",
        "id",
        "kind",
        "lastEscalatedAt",
        "mainAgentId",
        "message",
        "nextRetryAt",
        "origin",
        "projectId",
        "readAt",
        "releaseReason",
        "releasedAt",
        "releasedTo",
        "replyPurpose",
        "seq",
        "status",
        "targetId",
        "targetType",
        "threadId",
        "ticketId",
        "title",
        "triggerId",
        "type",
        "workerId"
    )
    SELECT
        "answer",
        "answerRelayedAt",
        "answeredAt",
        CASE WHEN "answeredBy" = 'supervisor' THEN 'main' ELSE "answeredBy" END,
        "channelId",
        "claimedAt",
        CASE WHEN "type" = 'supervisor' AND "status" = 'pending' THEN coalesce("closedAt", "createdAt") ELSE "closedAt" END,
        CASE WHEN "type" = 'supervisor' AND "status" = 'pending' THEN coalesce("closedReason", 'supervisor_removed') ELSE "closedReason" END,
        "createdAt",
        "dedupeKey",
        "deliveredAt",
        "deliveryAttempts",
        CASE WHEN "type" = 'supervisor' AND "status" = 'pending' AND "deliveryState" IN ('queued', 'sending', 'failed') THEN NULL ELSE "deliveryError" END,
        CASE WHEN "type" = 'supervisor' AND "status" = 'pending' AND "deliveryState" IN ('queued', 'sending', 'failed') THEN 'cancelled' ELSE "deliveryState" END,
        "doneAt",
        "escalations",
        "id",
        "kind",
        "lastEscalatedAt",
        "mainAgentId",
        "message",
        CASE WHEN "type" = 'supervisor' AND "status" = 'pending' AND "deliveryState" IN ('queued', 'sending', 'failed') THEN NULL ELSE "nextRetryAt" END,
        CASE WHEN "origin" = 'supervisor' THEN 'main' ELSE "origin" END,
        "projectId",
        "readAt",
        "releaseReason",
        "releasedAt",
        "releasedTo",
        "replyPurpose",
        "seq",
        CASE WHEN "type" = 'supervisor' AND "status" = 'pending' THEN 'cancelled' ELSE "status" END,
        "targetId",
        "targetType",
        "threadId",
        "ticketId",
        "title",
        "triggerId",
        CASE WHEN "type" = 'supervisor' THEN 'main' ELSE "type" END,
        "workerId"
    FROM "inbox";

    DROP TABLE "inbox";
    ALTER TABLE "new_inbox" RENAME TO "inbox";

    CREATE INDEX "inbox_type_projectId_status_idx" ON "inbox"("type", "projectId", "status");
    CREATE INDEX "inbox_type_mainAgentId_status_idx" ON "inbox"("type", "mainAgentId", "status");
    CREATE INDEX "inbox_type_status_createdAt_idx" ON "inbox"("type", "status", "createdAt");
    CREATE INDEX "inbox_status_createdAt_idx" ON "inbox"("status", "createdAt");
    CREATE INDEX "inbox_ticketId_seq_idx" ON "inbox"("ticketId", "seq");
    CREATE INDEX "inbox_triggerId_ticketId_idx" ON "inbox"("triggerId", "ticketId");
    CREATE INDEX "inbox_ticketId_createdAt_idx" ON "inbox"("ticketId", "createdAt");
    CREATE INDEX "inbox_deliveryState_nextRetryAt_idx" ON "inbox"("deliveryState", "nextRetryAt");
    CREATE INDEX "inbox_triggerId_replyPurpose_status_idx" ON "inbox"("triggerId", "replyPurpose", "status");
    CREATE INDEX "inbox_replyPurpose_status_channelId_idx" ON "inbox"("replyPurpose", "status", "channelId");
    CREATE UNIQUE INDEX "inbox_reply_ack_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'ack' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_answer_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'answer' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_result_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'result' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" IN ('ack', 'answer', 'result');
    CREATE UNIQUE INDEX "inbox_reply_notice_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'notice';
    CREATE UNIQUE INDEX "inbox_ask_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "kind" = 'ask' AND "status" = 'pending';

    -- 6. Rebuild project without workspaceId, directory, remoteUrl
    CREATE TABLE "new_project" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "orchestratorSessionId" TEXT,
        "defaultMainAgentId" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        CONSTRAINT "project_defaultMainAgentId_fkey" FOREIGN KEY ("defaultMainAgentId") REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    INSERT INTO "new_project" ("createdAt", "defaultMainAgentId", "enabled", "id", "name", "orchestratorSessionId", "updatedAt")
    SELECT "createdAt", "defaultMainAgentId", "enabled", "id", "name", "orchestratorSessionId", "updatedAt" FROM "project";

    DROP TABLE "project";
    ALTER TABLE "new_project" RENAME TO "project";
    CREATE INDEX "project_defaultMainAgentId_idx" ON "project"("defaultMainAgentId");

    -- 7. Reconcile trigger_fanout table definition
    CREATE TABLE "new_trigger_fanout" (
        "triggerId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "role" TEXT NOT NULL,
        "relation" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "ticketId"),
        CONSTRAINT "trigger_fanout_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_fanout_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    INSERT INTO "new_trigger_fanout" ("createdAt", "relation", "role", "ticketId", "triggerId")
    SELECT "createdAt", "relation", "role", "ticketId", "triggerId" FROM "trigger_fanout";

    DROP TABLE "trigger_fanout";
    ALTER TABLE "new_trigger_fanout" RENAME TO "trigger_fanout";
    CREATE INDEX "trigger_fanout_ticketId_idx" ON "trigger_fanout"("ticketId");
    CREATE INDEX "trigger_fanout_ticketId_createdAt_idx" ON "trigger_fanout"("ticketId", "createdAt");

    -- 8. Drop removed legacy tables
    DROP INDEX IF EXISTS "supervisor_ticket_ticketId_idx";
    DROP INDEX IF EXISTS "supervisor_status_idx";
    DROP TABLE IF EXISTS "supervisor_ticket";
    DROP TABLE IF EXISTS "supervisor";
    DROP TABLE IF EXISTS "setting";

    -- 9. Create indexes for repository, ticket_repository, and main_agent
    CREATE UNIQUE INDEX "repository_workspaceId_key" ON "repository"("workspaceId");
    CREATE UNIQUE INDEX "repository_directory_key" ON "repository"("directory");
    CREATE INDEX "repository_projectId_idx" ON "repository"("projectId");
    CREATE INDEX "repository_remoteUrl_idx" ON "repository"("remoteUrl");
    CREATE UNIQUE INDEX "repository_projectId_slug_key" ON "repository"("projectId", "slug");

    CREATE INDEX "ticket_repository_repositoryId_idx" ON "ticket_repository"("repositoryId");
    CREATE INDEX "ticket_repository_status_idx" ON "ticket_repository"("status");
    CREATE INDEX "ticket_repository_prUrl_idx" ON "ticket_repository"("prUrl");

    CREATE INDEX IF NOT EXISTS "main_agent_isDefault_idx" ON "main_agent"("isDefault");

    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;
  `,

  '20261220000000_ticket_pull_request_ownership': `
    -- 一张票跟踪多条变更请求：在订阅关系上标记票自己的 PR/MR。
    ALTER TABLE "ticket_thread" ADD COLUMN "ownsPullRequest" BOOLEAN NOT NULL DEFAULT false;

    -- 既有 prUrl 对应的话题链接归为该票自己的变更请求；来源 PR 话题继续按 source 关系识别。
    UPDATE "ticket_thread" SET "ownsPullRequest" = true
    WHERE EXISTS (
        SELECT 1 FROM "ticket" JOIN "thread" ON "thread"."url" = "ticket"."prUrl"
        WHERE "ticket"."id" = "ticket_thread"."ticketId"
          AND "thread"."id" = "ticket_thread"."threadId"
          AND "thread"."kind" = 'pull'
    );
  `,

  '20261220060000_worker_retry': `
    -- AlterTable
    ALTER TABLE "worker" ADD COLUMN "retryAttempts" INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE "worker" ADD COLUMN "retryAt" TEXT;
  `,

  '20261221000000_repository_groups': `
    ALTER TABLE "project" ADD COLUMN "isGroup" BOOLEAN NOT NULL DEFAULT false;

    UPDATE "project" SET "isGroup" = true
    WHERE "id" IN (SELECT "projectId" FROM "repository" GROUP BY "projectId" HAVING COUNT(*) > 1)
       OR ("id" GLOB 'proj_*' AND NOT EXISTS (
         SELECT 1 FROM "repository" WHERE "repository"."projectId" = "project"."id" AND "repository"."name" = "project"."name"
       ));
  `,

  '20261221001000_standalone_project': `
    -- Old single-repository projects may have been renamed independently.
    UPDATE "project" SET "isGroup" = false
    WHERE "id" IN (SELECT "projectId" FROM "repository" GROUP BY "projectId" HAVING COUNT(*) = 1);

    ALTER TABLE "repository" ADD COLUMN "standaloneProjectId" TEXT REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE UNIQUE INDEX "repository_standaloneProjectId_key" ON "repository"("standaloneProjectId");
  `,

  '20261221070255_project_membership': `
    -- CreateTable
    CREATE TABLE "project_repository" (
        "projectId" TEXT NOT NULL,
        "repositoryId" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("projectId", "repositoryId"),
        CONSTRAINT "project_repository_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE NO ACTION ON UPDATE CASCADE,
        CONSTRAINT "project_repository_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "project_repository_repositoryId_idx" ON "project_repository"("repositoryId");

    -- CreateIndex
    CREATE UNIQUE INDEX "project_repository_projectId_slug_key" ON "project_repository"("projectId", "slug");

    INSERT INTO project_repository (projectId, repositoryId, slug, createdAt)
    SELECT projectId, id, slug, createdAt FROM repository;

    CREATE TRIGGER repository_initial_membership AFTER INSERT ON repository
    BEGIN
        INSERT INTO project_repository (projectId, repositoryId, slug, createdAt)
        VALUES (NEW.projectId, NEW.id, NEW.slug, NEW.createdAt);
    END;

    CREATE TRIGGER repository_primary_membership AFTER UPDATE OF projectId, slug ON repository
    BEGIN
        DELETE FROM project_repository WHERE repositoryId = NEW.id AND projectId = OLD.projectId AND OLD.projectId <> NEW.projectId;
        INSERT INTO project_repository (projectId, repositoryId, slug, createdAt)
        VALUES (NEW.projectId, NEW.id, NEW.slug, NEW.updatedAt)
        ON CONFLICT (projectId, repositoryId) DO UPDATE SET slug = excluded.slug;
    END;
  `,

  '20261221073910_refactor_ticket_model_and_media': `
    -- Backfill ticket PR/CI and worker branch/worktree into ticket_repository before dropping redundant columns
    UPDATE "ticket_repository"
    SET
        "prUrl" = COALESCE("prUrl", (SELECT "t"."prUrl" FROM "ticket" AS "t" WHERE "t"."id" = "ticket_repository"."ticketId")),
        "prState" = COALESCE("prState", (SELECT "t"."prState" FROM "ticket" AS "t" WHERE "t"."id" = "ticket_repository"."ticketId")),
        "ciState" = COALESCE("ciState", (SELECT "t"."ciState" FROM "ticket" AS "t" WHERE "t"."id" = "ticket_repository"."ticketId"))
    WHERE "prUrl" IS NULL
      AND EXISTS (
        SELECT 1 FROM "ticket" AS "t"
        WHERE "t"."id" = "ticket_repository"."ticketId" AND "t"."prUrl" IS NOT NULL
      )
      AND NOT EXISTS (
        SELECT 1 FROM "ticket_repository" AS "other"
        WHERE "other"."ticketId" = "ticket_repository"."ticketId"
          AND "other"."prUrl" = (SELECT "t"."prUrl" FROM "ticket" AS "t" WHERE "t"."id" = "ticket_repository"."ticketId")
      )
      AND "ticket_repository"."repositoryId" = (
        SELECT "first"."repositoryId" FROM "ticket_repository" AS "first"
        WHERE "first"."ticketId" = "ticket_repository"."ticketId"
        ORDER BY "first"."createdAt" ASC, "first"."repositoryId" ASC
        LIMIT 1
      );

    UPDATE "ticket_repository"
    SET
        "branch" = COALESCE("branch", (
          SELECT "w"."branch" FROM "worker" AS "w"
          WHERE "w"."ticketId" = "ticket_repository"."ticketId" AND "w"."branch" IS NOT NULL AND "w"."branch" != ''
          ORDER BY "w"."createdAt" DESC, "w"."id" DESC
          LIMIT 1
        )),
        "worktreePath" = COALESCE("worktreePath", (
          SELECT "w"."worktree" FROM "worker" AS "w"
          WHERE "w"."ticketId" = "ticket_repository"."ticketId" AND "w"."worktree" IS NOT NULL AND "w"."worktree" != ''
          ORDER BY "w"."createdAt" DESC, "w"."id" DESC
          LIMIT 1
        ))
    WHERE "branch" IS NULL
      AND EXISTS (
        SELECT 1 FROM "worker" AS "w"
        WHERE "w"."ticketId" = "ticket_repository"."ticketId" AND "w"."branch" IS NOT NULL AND "w"."branch" != ''
      );

    -- CreateTable
    CREATE TABLE "ticket_media" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "ticketId" TEXT NOT NULL,
        "role" TEXT NOT NULL,
        "kind" TEXT NOT NULL DEFAULT 'image',
        "name" TEXT NOT NULL,
        "mimeType" TEXT,
        "path" TEXT NOT NULL,
        "caption" TEXT,
        "sourceTriggerId" TEXT,
        "createdAt" TEXT NOT NULL,
        CONSTRAINT "ticket_media_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- AlterTable
    ALTER TABLE "project" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;

    -- AlterTable
    ALTER TABLE "ticket" ADD COLUMN "deliveryMode" TEXT NOT NULL DEFAULT 'code';
    ALTER TABLE "ticket" DROP COLUMN "prUrl";
    ALTER TABLE "ticket" DROP COLUMN "prState";
    ALTER TABLE "ticket" DROP COLUMN "ciState";

    -- AlterTable
    ALTER TABLE "worker" ADD COLUMN "directCheckout" BOOLEAN NOT NULL DEFAULT false;
    UPDATE "worker" SET "directCheckout" = 1 WHERE "branch" = '';
    ALTER TABLE "worker" DROP COLUMN "branch";
    ALTER TABLE "worker" DROP COLUMN "worktree";

    -- CreateIndex
    CREATE INDEX "ticket_media_ticketId_role_createdAt_idx" ON "ticket_media"("ticketId", "role", "createdAt");

    -- CreateIndex
    CREATE UNIQUE INDEX "ticket_media_ticketId_role_path_key" ON "ticket_media"("ticketId", "role", "path");
  `,

  '20261221153316_add_project_ui_video_demo': `
    -- AlterTable
    ALTER TABLE "project" ADD COLUMN "uiVideoDemo" BOOLEAN;
  `,

  '20261229083457_main_agent_scope_monitor_hooks': `
    -- CreateTable
    CREATE TABLE "main_agent_project" (
        "mainAgentId" TEXT NOT NULL,
        "projectId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("mainAgentId", "projectId"),
        CONSTRAINT "main_agent_project_mainAgentId_fkey" FOREIGN KEY ("mainAgentId") REFERENCES "main_agent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "main_agent_project_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "main_agent_project_projectId_idx" ON "main_agent_project"("projectId");

    -- AlterTable
    ALTER TABLE "project" ADD COLUMN "monitorEnabled" BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE "project" ADD COLUMN "monitorAccountId" TEXT;
    ALTER TABLE "project" ADD COLUMN "worktreeHooks" TEXT;

    -- AlterTable
    ALTER TABLE "repository" ADD COLUMN "monitorEnabled" BOOLEAN NOT NULL DEFAULT true;

    -- Backfill existing project visibility into main_agent_project
    INSERT OR IGNORE INTO "main_agent_project" ("mainAgentId", "projectId", "createdAt")
    SELECT
        COALESCE(
            CASE
                WHEN p."defaultMainAgentId" IS NOT NULL
                 AND EXISTS (SELECT 1 FROM "main_agent" m WHERE m."id" = p."defaultMainAgentId")
                THEN p."defaultMainAgentId"
                ELSE NULL
            END,
            (SELECT m."id" FROM "main_agent" m WHERE m."isDefault" = 1 ORDER BY m."createdAt" ASC LIMIT 1),
            (SELECT m."id" FROM "main_agent" m WHERE m."id" = 'default' LIMIT 1)
        ),
        p."id",
        p."createdAt"
    FROM "project" p
    WHERE p."isDefault" = 0
      AND COALESCE(
            CASE
                WHEN p."defaultMainAgentId" IS NOT NULL
                 AND EXISTS (SELECT 1 FROM "main_agent" m WHERE m."id" = p."defaultMainAgentId")
                THEN p."defaultMainAgentId"
                ELSE NULL
            END,
            (SELECT m."id" FROM "main_agent" m WHERE m."isDefault" = 1 ORDER BY m."createdAt" ASC LIMIT 1),
            (SELECT m."id" FROM "main_agent" m WHERE m."id" = 'default' LIMIT 1)
        ) IS NOT NULL;
  `,
}
