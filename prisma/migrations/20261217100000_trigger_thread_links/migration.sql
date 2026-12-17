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
