-- CreateTable
CREATE TABLE "main_agent_project" (
    "mainAgentId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,

    PRIMARY KEY ("mainAgentId", "projectId"),
    CONSTRAINT "main_agent_project_mainAgentId_fkey" FOREIGN KEY ("mainAgentId") REFERENCES "main_agent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "main_agent_project_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "main_agent_project_projectId_idx" ON "main_agent_project"("projectId");

-- AlterTable
ALTER TABLE "project" ADD COLUMN "monitorEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "project" ADD COLUMN "monitorAccountId" TEXT;
ALTER TABLE "project" ADD COLUMN "worktreeHooks" TEXT;

-- AlterTable
ALTER TABLE "repository" ADD COLUMN "monitorEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Backfill existing project visibility into main_agent_project
INSERT OR IGNORE INTO "main_agent_project" ("mainAgentId", "projectId", "createdAt")
SELECT
    COALESCE(
        CASE
            WHEN p."defaultMainAgentId" IS NOT NULL
             AND EXISTS (SELECT 1 FROM "main_agent" m WHERE m."id" = p."defaultMainAgentId")
            THEN p."defaultMainAgentId"
            ELSE NULL
        END,
        (SELECT m."id" FROM "main_agent" m WHERE m."isDefault" = 1 ORDER BY m."createdAt" ASC LIMIT 1),
        (SELECT m."id" FROM "main_agent" m WHERE m."id" = 'default' LIMIT 1)
    ),
    p."id",
    p."createdAt"
FROM "project" p
WHERE p."isDefault" = 0
  AND COALESCE(
        CASE
            WHEN p."defaultMainAgentId" IS NOT NULL
             AND EXISTS (SELECT 1 FROM "main_agent" m WHERE m."id" = p."defaultMainAgentId")
            THEN p."defaultMainAgentId"
            ELSE NULL
        END,
        (SELECT m."id" FROM "main_agent" m WHERE m."isDefault" = 1 ORDER BY m."createdAt" ASC LIMIT 1),
        (SELECT m."id" FROM "main_agent" m WHERE m."id" = 'default' LIMIT 1)
    ) IS NOT NULL;
