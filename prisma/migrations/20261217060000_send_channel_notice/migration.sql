-- AlterTable
ALTER TABLE "inbox" ADD COLUMN "channelId" TEXT;
ALTER TABLE "inbox" ADD COLUMN "targetType" TEXT;
ALTER TABLE "inbox" ADD COLUMN "targetId" TEXT;

-- CreateIndex
CREATE INDEX "inbox_replyPurpose_status_channelId_idx" ON "inbox"("replyPurpose", "status", "channelId");

-- 同一目标、目的与正文或调用方幂等键只允许一条单向通知
CREATE UNIQUE INDEX "inbox_reply_notice_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'notice';
