-- AlterTable
ALTER TABLE "worker" ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'background';

-- DropIndex
DROP INDEX "worker_status_idx";

-- CreateIndex
CREATE INDEX "worker_status_priority_createdAt_idx" ON "worker"("status", "priority", "createdAt");
