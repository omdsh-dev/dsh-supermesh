ALTER TABLE "project" ADD COLUMN "isGroup" BOOLEAN NOT NULL DEFAULT false;

UPDATE "project" SET "isGroup" = true
WHERE "id" IN (SELECT "projectId" FROM "repository" GROUP BY "projectId" HAVING COUNT(*) > 1)
   OR ("id" GLOB 'proj_*' AND NOT EXISTS (
     SELECT 1 FROM "repository" WHERE "repository"."projectId" = "project"."id" AND "repository"."name" = "project"."name"
   ));
