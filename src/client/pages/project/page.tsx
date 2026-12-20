import type { ReactNode } from 'react'
import type { GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import { Button, IconPlusOutlineRegular, IconRefreshOutlineRegular, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshChannel, getApiSupermeshMainAgent, getApiSupermeshProject, postApiSupermeshProjectSync } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { Layers2Icon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { AddRepositoryModal } from '@/client/pages/project/components/add-repository-modal'
import { EditRepositoryModal } from '@/client/pages/project/components/edit-repository-modal'
import { ProjectCard } from '@/client/pages/project/components/project-card'
import { ProjectModal } from '@/client/pages/project/components/project-modal'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type RepoItem = ProjectItem['repositories'][number]

export function Project(): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const projectsQuery = useQuery({ queryKey: keys.project, queryFn: () => getApiSupermeshProject() })
  const channelsQuery = useQuery({ queryKey: keys.channel, queryFn: () => getApiSupermeshChannel() })
  const mainAgentsQuery = useQuery({ queryKey: keys.mainAgent, queryFn: () => getApiSupermeshMainAgent() })

  const [query, setQuery] = useState('')
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [projectModalState, setProjectModalState] = useState<{ open: boolean, project: ProjectItem | null }>({ open: false, project: null })
  const [addRepoState, setAddRepoState] = useState<{ open: boolean, projectId: string | null }>({ open: false, projectId: null })
  const [editRepoTarget, setEditRepoTarget] = useState<RepoItem | null>(null)

  const syncMutation = useMutation({
    mutationFn: () => postApiSupermeshProjectSync(),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.repository })
    },
  })

  const handleSync = async (): Promise<void> => {
    setSyncNotice(null)
    setSyncError(null)
    try {
      await syncMutation.mutateAsync()
      setSyncNotice(t('projectSyncSuccess'))
    }
    catch (reason) {
      setSyncError(reason instanceof Error ? reason.message : t('projectSyncFailed'))
    }
  }

  const allProjects = projectsQuery.data ?? []
  const totalRepos = allProjects.reduce((sum, item) => sum + item.repositories.length, 0)
  const normalized = query.trim().toLocaleLowerCase()
  const visibleProjects = normalized
    ? allProjects.filter((project) => {
        if (project.name.toLocaleLowerCase().includes(normalized))
          return true
        return project.repositories.some(repo =>
          [repo.name, repo.slug, repo.directory, repo.remoteUrl ?? ''].join(' ').toLocaleLowerCase().includes(normalized),
        )
      })
    : allProjects

  const gitlabHost = channelsQuery.data?.find(channel => channel.id === 'gitlab')?.host ?? 'https://gitlab.com'
  const mainAgents = mainAgentsQuery.data ?? []

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('tabProjects')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-base leading-6 font-medium text-(--dsw-alias-label-primary)">{t('projectPageTitle')}</h2>
            <Tag tone="quiet">{t('projectCountBadge', { projects: allProjects.length, repos: totalRepos })}</Tag>
          </div>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('projectPageDescription')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            icon={<IconPlusOutlineRegular size={14} />}
            onClick={() => setAddRepoState({ open: true, projectId: null })}
          >
            {t('projectAddRepoButton')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            icon={<IconPlusOutlineRegular size={14} />}
            onClick={() => setProjectModalState({ open: true, project: null })}
          >
            {t('projectCreateButton')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            icon={<IconRefreshOutlineRegular size={14} />}
            disabled={syncMutation.isPending}
            onClick={() => void handleSync()}
          >
            {t(syncMutation.isPending ? 'projectSyncing' : 'projectSyncButton')}
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={query}
          placeholder={t('projectSearchPlaceholder')}
          aria-label={t('projectSearchPlaceholder')}
          onChange={event => setQuery(event.currentTarget.value)}
          className="min-w-52 flex-1 !text-xs @min-[640px]:max-w-sm"
        />
        {query && <Button size="sm" variant="ghost" onClick={() => setQuery('')}>{t('settingClearSearch')}</Button>}
        {syncNotice && <span role="status" className="text-xs text-(--dsw-alias-label-secondary)">{syncNotice}</span>}
      </div>

      {(projectsQuery.error || syncError) && (
        <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
          {syncError ?? (projectsQuery.error instanceof Error ? projectsQuery.error.message : t('commonError'))}
        </p>
      )}

      {projectsQuery.isLoading
        ? <p role="status" className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>
        : visibleProjects.length === 0
          ? (
              <Empty
                title={t(normalized ? 'settingNoMatchingProjects' : 'projectEmptyTitle')}
                description={t(normalized ? 'settingNoMatchingProjectsHelp' : 'projectEmptyDesc')}
                icon={<Layers2Icon width={28} height={28} />}
              >
                {normalized
                  ? <Button size="sm" variant="outline" onClick={() => setQuery('')}>{t('settingClearSearch')}</Button>
                  : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="primary" onClick={() => setAddRepoState({ open: true, projectId: null })}>{t('projectAddRepoButton')}</Button>
                        <Button size="sm" variant="outline" onClick={() => setProjectModalState({ open: true, project: null })}>{t('projectCreateButton')}</Button>
                      </div>
                    )}
              </Empty>
            )
          : (
              <div className="flex flex-col gap-4">
                {visibleProjects.map(project => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    mainAgents={mainAgents}
                    gitlabHost={gitlabHost}
                    onEditProject={item => setProjectModalState({ open: true, project: item })}
                    onAddRepository={projectId => setAddRepoState({ open: true, projectId })}
                    onEditRepository={repo => setEditRepoTarget(repo)}
                  />
                ))}
              </div>
            )}

      <ProjectModal
        open={projectModalState.open}
        project={projectModalState.project}
        mainAgents={mainAgents}
        onClose={() => setProjectModalState({ open: false, project: null })}
      />

      <AddRepositoryModal
        open={addRepoState.open}
        defaultProjectId={addRepoState.projectId}
        projects={allProjects}
        onClose={() => setAddRepoState({ open: false, projectId: null })}
      />

      <EditRepositoryModal
        open={Boolean(editRepoTarget)}
        repository={editRepoTarget}
        projects={allProjects}
        onClose={() => setEditRepoTarget(null)}
      />
    </section>
  )
}
