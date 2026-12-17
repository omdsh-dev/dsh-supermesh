-- CreateTable
CREATE TABLE "source_admin" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "channelId" TEXT NOT NULL,
    "identity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "ticket_authorization" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ticketId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "triggerId" TEXT,
    "threadId" TEXT,
    "actorName" TEXT,
    "actorId" TEXT,
    "basis" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "policyDigest" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    "recheckedAt" TEXT,
    "recheckResult" TEXT,
    "recheckReason" TEXT,
    "revokedAt" TEXT,
    CONSTRAINT "ticket_authorization_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "source_admin_channelId_enabled_idx" ON "source_admin"("channelId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "source_admin_channelId_identity_key" ON "source_admin"("channelId", "identity");

-- CreateIndex
CREATE INDEX "ticket_authorization_ticketId_createdAt_idx" ON "ticket_authorization"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "ticket_authorization_triggerId_idx" ON "ticket_authorization"("triggerId");
