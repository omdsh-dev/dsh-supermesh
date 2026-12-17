-- AlterTable
ALTER TABLE "inbox" ADD COLUMN "dedupeKey" TEXT;
ALTER TABLE "inbox" ADD COLUMN "replyPurpose" TEXT;

-- 历史 ask 行沿用 attention，历史 notice 不根据正文猜目的。
UPDATE "inbox" SET "replyPurpose" = 'attention' WHERE "kind" = 'ask';

-- CreateIndex
CREATE INDEX "inbox_triggerId_replyPurpose_status_idx" ON "inbox"("triggerId", "replyPurpose", "status");

-- 同一触发下 ack / answer / result 各占一个位置，互不阻挡。
CREATE UNIQUE INDEX "inbox_reply_ack_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'ack' AND "triggerId" IS NOT NULL;
CREATE UNIQUE INDEX "inbox_reply_answer_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'answer' AND "triggerId" IS NOT NULL;
CREATE UNIQUE INDEX "inbox_reply_result_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'result' AND "triggerId" IS NOT NULL;

-- 首次发送与重试共用一个幂等键；attention 的同题防重只约束 pending 行。
CREATE UNIQUE INDEX "inbox_reply_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" IN ('ack', 'answer', 'result');
CREATE UNIQUE INDEX "inbox_attention_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'attention' AND "status" = 'pending';
