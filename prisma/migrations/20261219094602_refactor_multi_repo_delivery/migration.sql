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
