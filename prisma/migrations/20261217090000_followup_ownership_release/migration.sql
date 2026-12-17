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
