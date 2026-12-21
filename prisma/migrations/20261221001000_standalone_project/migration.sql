-- Old single-repository projects may have been renamed independently.
UPDATE "project" SET "isGroup" = false
WHERE "id" IN (SELECT "projectId" FROM "repository" GROUP BY "projectId" HAVING COUNT(*) = 1);

ALTER TABLE "repository" ADD COLUMN "standaloneProjectId" TEXT REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "repository_standaloneProjectId_key" ON "repository"("standaloneProjectId");
