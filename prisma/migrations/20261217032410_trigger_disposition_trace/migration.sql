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

-- 旧路由 KV 拆入关系表：routing:* 的 fanout / handback / requeued 写入对应行。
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

-- admission:last_drop 没有触发 ID：优先挂到同一话题、同一作者的已有触发；
-- 找不到时补一条历史过滤记录，保留最后一次被拦住的痕迹。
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
