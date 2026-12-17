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
