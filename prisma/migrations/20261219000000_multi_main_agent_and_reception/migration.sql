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
