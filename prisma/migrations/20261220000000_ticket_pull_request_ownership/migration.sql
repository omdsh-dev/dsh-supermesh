-- 一张票跟踪多条变更请求：在订阅关系上标记票自己的 PR/MR。
ALTER TABLE "ticket_thread" ADD COLUMN "ownsPullRequest" BOOLEAN NOT NULL DEFAULT false;

-- 既有 prUrl 对应的话题链接归为该票自己的变更请求；来源 PR 话题继续按 source 关系识别。
UPDATE "ticket_thread" SET "ownsPullRequest" = true
WHERE EXISTS (
    SELECT 1 FROM "ticket" JOIN "thread" ON "thread"."url" = "ticket"."prUrl"
    WHERE "ticket"."id" = "ticket_thread"."ticketId"
      AND "thread"."id" = "ticket_thread"."threadId"
      AND "thread"."kind" = 'pull'
);
