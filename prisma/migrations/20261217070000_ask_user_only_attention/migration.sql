-- 提问只由 ask_user 创建；历史 replyPurpose=attention 行保留按兼容读取，不清理真实数据。
DROP INDEX IF EXISTS "inbox_attention_pending_dedupe_unique";

-- 新 ask 行不再写 replyPurpose=attention，按 pending ask 的幂等键约束同题防重。
CREATE UNIQUE INDEX "inbox_ask_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "kind" = 'ask' AND "status" = 'pending';
