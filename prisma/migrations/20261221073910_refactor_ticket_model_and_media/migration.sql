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

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "orchestratorSessionId" TEXT,
    "defaultMainAgentId" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    CONSTRAINT "project_defaultMainAgentId_fkey" FOREIGN KEY ("defaultMainAgentId") REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_project" ("createdAt", "defaultMainAgentId", "enabled", "id", "name", "orchestratorSessionId", "updatedAt") SELECT "createdAt", "defaultMainAgentId", "enabled", "id", "name", "orchestratorSessionId", "updatedAt" FROM "project";
DROP TABLE "project";
ALTER TABLE "new_project" RENAME TO "project";
CREATE INDEX "project_defaultMainAgentId_idx" ON "project"("defaultMainAgentId");
CREATE TABLE "new_ticket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "mainAgentId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL,
    "deliveryMode" TEXT NOT NULL DEFAULT 'code',
    "resultSummary" TEXT,
    "workspaceDir" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "startedAt" TEXT,
    "endedAt" TEXT,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "prepareError" TEXT,
    CONSTRAINT "ticket_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ticket_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ticket_mainAgentId_fkey" FOREIGN KEY ("mainAgentId") REFERENCES "main_agent" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ticket" ("channelId", "createdAt", "description", "endedAt", "id", "mainAgentId", "paused", "prepareError", "projectId", "resultSummary", "startedAt", "status", "title", "updatedAt", "workspaceDir") SELECT "channelId", "createdAt", "description", "endedAt", "id", "mainAgentId", "paused", "prepareError", "projectId", "resultSummary", "startedAt", "status", "title", "updatedAt", "workspaceDir" FROM "ticket";
DROP TABLE "ticket";
ALTER TABLE "new_ticket" RENAME TO "ticket";
CREATE INDEX "ticket_projectId_status_idx" ON "ticket"("projectId", "status");
CREATE INDEX "ticket_mainAgentId_status_idx" ON "ticket"("mainAgentId", "status");
CREATE INDEX "ticket_status_updatedAt_idx" ON "ticket"("status", "updatedAt");
CREATE TABLE "new_worker" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ticketId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'background',
    "createdAt" TEXT NOT NULL,
    "startedAt" TEXT,
    "endedAt" TEXT,
    "title" TEXT,
    "endedReason" TEXT,
    "workspaceDir" TEXT,
    "directCheckout" BOOLEAN NOT NULL DEFAULT false,
    "reportState" TEXT,
    "report" TEXT,
    "reportAt" TEXT,
    "backgroundUntil" TEXT,
    "recoveryNote" TEXT,
    CONSTRAINT "worker_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_worker" ("backgroundUntil", "createdAt", "directCheckout", "endedAt", "endedReason", "id", "priority", "recoveryNote", "report", "reportAt", "reportState", "startedAt", "status", "ticketId", "title", "workspaceDir") SELECT "backgroundUntil", "createdAt", CASE WHEN "branch" = '' THEN 1 ELSE 0 END, "endedAt", "endedReason", "id", "priority", "recoveryNote", "report", "reportAt", "reportState", "startedAt", "status", "ticketId", "title", "workspaceDir" FROM "worker";
DROP TABLE "worker";
ALTER TABLE "new_worker" RENAME TO "worker";
CREATE INDEX "worker_ticketId_createdAt_idx" ON "worker"("ticketId", "createdAt");
CREATE INDEX "worker_status_priority_createdAt_idx" ON "worker"("status", "priority", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ticket_media_ticketId_role_createdAt_idx" ON "ticket_media"("ticketId", "role", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_media_ticketId_role_path_key" ON "ticket_media"("ticketId", "role", "path");
