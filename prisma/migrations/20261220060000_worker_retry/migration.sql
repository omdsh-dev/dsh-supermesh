-- AlterTable
ALTER TABLE "worker" ADD COLUMN "retryAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "worker" ADD COLUMN "retryAt" TEXT;
