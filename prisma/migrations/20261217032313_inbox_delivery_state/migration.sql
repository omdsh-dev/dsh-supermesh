-- 邮箱处理生命周期与投递状态分离。
-- 保留原 inbox 行与索引，只新增字段并回填状态：
--   status 只表达处理生命周期（pending|done|cancelled）；
--   deliveryState 只表达投递状态（none|queued|sending|sent|failed|cancelled）。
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
INSERT INTO "new_inbox" ("answer", "answerRelayedAt", "answeredAt", "answeredBy", "createdAt", "deliveryAttempts", "deliveryError", "doneAt", "escalations", "id", "kind", "lastEscalatedAt", "message", "nextRetryAt", "origin", "projectId", "readAt", "seq", "status", "supervisorId", "threadId", "ticketId", "title", "triggerId", "type", "workerId") SELECT "answer", "answerRelayedAt", "answeredAt", "answeredBy", "createdAt", "deliveryAttempts", "deliveryError", "doneAt", "escalations", "id", "kind", "lastEscalatedAt", "message", "nextRetryAt", "origin", "projectId", "readAt", "seq", "status", "supervisorId", "threadId", "ticketId", "title", "triggerId", "type", "workerId" FROM "inbox";

-- 旧的 stalled 是投递失败，不应继续作为处理状态：
-- 已回答或已带完成时间的行保留为 done，其余回到 pending 并携带 deliveryState=failed。
-- 历史停票误标（doneAt 非空）由此在读取受阻投递时自然隐藏，不清理真实数据库。
UPDATE "new_inbox" SET
    "status" = CASE WHEN "doneAt" IS NOT NULL OR "answer" IS NOT NULL THEN 'done' ELSE 'pending' END,
    "deliveryState" = 'failed'
WHERE "status" = 'stalled';

-- 旧 pending 的投递字段回填到投递状态；保留尝试次数与重试时间。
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
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
