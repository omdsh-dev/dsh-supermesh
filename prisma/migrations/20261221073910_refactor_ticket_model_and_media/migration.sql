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
