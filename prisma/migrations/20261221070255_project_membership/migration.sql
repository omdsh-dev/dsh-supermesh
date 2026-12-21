-- CreateTable
CREATE TABLE "project_repository" (
    "projectId" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,

    PRIMARY KEY ("projectId", "repositoryId"),
    CONSTRAINT "project_repository_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "project_repository_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "project_repository_repositoryId_idx" ON "project_repository"("repositoryId");

-- CreateIndex
CREATE UNIQUE INDEX "project_repository_projectId_slug_key" ON "project_repository"("projectId", "slug");

INSERT INTO project_repository (projectId, repositoryId, slug, createdAt)
SELECT projectId, id, slug, createdAt FROM repository;

CREATE TRIGGER repository_initial_membership AFTER INSERT ON repository
BEGIN
    INSERT INTO project_repository (projectId, repositoryId, slug, createdAt)
    VALUES (NEW.projectId, NEW.id, NEW.slug, NEW.createdAt);
END;

CREATE TRIGGER repository_primary_membership AFTER UPDATE OF projectId, slug ON repository
BEGIN
    DELETE FROM project_repository WHERE repositoryId = NEW.id AND projectId = OLD.projectId AND OLD.projectId <> NEW.projectId;
    INSERT INTO project_repository (projectId, repositoryId, slug, createdAt)
    VALUES (NEW.projectId, NEW.id, NEW.slug, NEW.updatedAt)
    ON CONFLICT (projectId, repositoryId) DO UPDATE SET slug = excluded.slug;
END;
