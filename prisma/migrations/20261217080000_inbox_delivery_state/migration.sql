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
