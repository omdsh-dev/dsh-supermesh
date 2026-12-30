import type { ReactNode } from 'react'
import type { GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import { Button, IconPlusOutlineRegular, IconRefreshOutlineRegular, Input, SegmentedControl, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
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

  const id = useId()
  const [view, setView] = useState<'repositories' | 'groups'>('repositories')
  const grouped = view === 'groups'
  const [query, setQuery] = useState('')
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [projectModalState, setProjectModalState] = useState<{ open: boolean, project: ProjectItem | null }>({ open: false, project: null })
  const [addRepoOpen, setAddRepoOpen] = useState(false)
  const [editRepoTarget, setEditRepoTarget] = useState<{ repo: RepoItem, project: ProjectItem | null } | null>(null)

  const syncMutation = useMutation({
    mutationFn: () => postApiSupermeshProjectSync(),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
      client.invalidateQueries({ queryKey: keys.ticket }),
      client.invalidateQueries({ queryKey: keys.pending }),
      client.invalidateQueries({ queryKey: keys.topic }),
      client.invalidateQueries({ queryKey: keys.thread }),
    ]),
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
  const groups = allProjects.filter(project => project.isGroup === 1)
  const repositories = new Map<string, { repo: RepoItem, groups: ProjectItem[] }>()
  for (const project of allProjects) {
    for (const repo of project.repositories) {
      const entry = repositories.get(repo.id)
      if (!entry)
        repositories.set(repo.id, { repo, groups: project.isGroup ? [project] : [] })
      else if (project.isGroup)
        entry.groups.push(project)
    }
  }
  const candidates = [...repositories.values()]
  const normalized = query.trim().toLocaleLowerCase()
  const matchesRepo = (repo: RepoItem): boolean => [repo.name, repo.slug, repo.directory, repo.remoteUrl ?? ''].join(' ').toLocaleLowerCase().includes(normalized)
  const visibleGroups = groups.filter(project => project.name.toLocaleLowerCase().includes(normalized) || project.repositories.some(matchesRepo))
  const visibleRepos = allProjects.filter(project => !project.isGroup).flatMap(project => project.repositories
    .filter(repo => !repositories.get(repo.id)?.groups.length && matchesRepo(repo))
    .map(repo => ({ repo, project })))
  const empty = grouped ? !visibleGroups.length : !visibleRepos.length

  const gitlabHost = channelsQuery.data?.find(channel => channel.id === 'gitlab')?.host ?? 'https://gitlab.com'
  const githubAccounts = channelsQuery.data?.find(channel => channel.id === 'github')?.githubPool?.accounts ?? []
  const mainAgents = mainAgentsQuery.data ?? []

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('tabProjects')}>
      <div className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <header className="flex flex-none flex-wrap items-center justify-between gap-3 px-5 py-2">
          <div className="min-w-0">
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-[13px] font-medium text-(--dsw-alias-label-primary)">{t('projectPageTitle')}</h2>
              <Tag tone="quiet">{t('projectCountBadge', { projects: groups.length, repos: repositories.size })}</Tag>
            </div>
            <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('projectPageDescription')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              icon={<IconPlusOutlineRegular size={14} />}
              onClick={() => grouped ? setProjectModalState({ open: true, project: null }) : setAddRepoOpen(true)}
            >
              {t(grouped ? 'projectCreateButton' : 'projectAddRepoButton')}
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

        <div className="flex flex-wrap items-center gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-3">
          <Input
            type="text"
            value={query}
            placeholder={t(grouped ? 'projectSearchPlaceholder' : 'projectRepoSearchPlaceholder')}
            aria-label={t(grouped ? 'projectSearchPlaceholder' : 'projectRepoSearchPlaceholder')}
            onChange={event => setQuery(event.currentTarget.value)}
            className="min-w-52 flex-1 !text-xs @min-[640px]:max-w-sm"
          />
          {query && <Button size="sm" variant="ghost" onClick={() => setQuery('')}>{t('settingClearSearch')}</Button>}
          {syncNotice && <span role="status" className="text-xs text-(--dsw-alias-label-secondary)">{syncNotice}</span>}
          <div className="ml-auto shrink-0">
            <SegmentedControl
              id={id}
              label={t('projectPageTitle')}
              value={view}
              onChange={(value) => {
                setView(value)
                setQuery('')
              }}
              options={[
                { value: 'repositories', label: t('projectRepositoriesTab') },
                { value: 'groups', label: t('projectGroupsTab') },
              ]}
            />
          </div>
        </div>

        {(projectsQuery.error || syncError) && (
          <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-3 text-xs text-(--dsw-alias-state-error-primary)">
            {syncError ?? (projectsQuery.error instanceof Error ? projectsQuery.error.message : t('commonError'))}
          </p>
        )}

        {!(projectsQuery.error && !projectsQuery.data) && (projectsQuery.isLoading
          ? <p role="status" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>
          : empty
            ? (
                <Empty
                  className="border-t border-(--dsw-alias-border-l3)"
                  title={t(normalized ? 'settingNoMatchingProjects' : grouped ? 'projectEmptyTitle' : 'projectEmptyRepos')}
                  description={t(normalized ? 'settingNoMatchingProjectsHelp' : grouped ? 'projectEmptyDesc' : 'projectAddRepoDesc')}
                  icon={<Layers2Icon width={28} height={28} />}
                >
                  {normalized
                    ? <Button size="sm" variant="outline" onClick={() => setQuery('')}>{t('settingClearSearch')}</Button>
                    : grouped
                      ? <Button size="sm" variant="primary" onClick={() => setProjectModalState({ open: true, project: null })}>{t('projectCreateButton')}</Button>
                      : <Button size="sm" variant="primary" onClick={() => setAddRepoOpen(true)}>{t('projectAddRepoButton')}</Button>}
                </Empty>
              )
            : (
                <ul className="m-0 list-none p-0">
                  {(grouped ? visibleGroups.map(project => ({ project, repo: null })) : visibleRepos).map(({ project, repo }) => (
                    <ProjectCard
                      key={repo ? `repo:${repo.id}` : `group:${project.id}`}
                      repository={repo}
                      repositories={candidates}
                      project={project}
                      mainAgents={mainAgents}
                      gitlabHost={gitlabHost}
                      onEditProject={item => setProjectModalState({ open: true, project: item })}
                      onEditRepository={target => setEditRepoTarget({ repo: target, project: repo ? project : null })}
                    />
                  ))}
                </ul>
              ))}
      </div>

      <ProjectModal
        open={projectModalState.open}
        project={projectModalState.project}
        mainAgents={mainAgents}
        githubAccounts={githubAccounts}
        onClose={() => setProjectModalState({ open: false, project: null })}
      />

      {addRepoOpen && (
        <AddRepositoryModal
          gitlabHost={gitlabHost}
          onClose={() => setAddRepoOpen(false)}
          onAdded={() => {
            setAddRepoOpen(false)
            setSyncError(null)
            setSyncNotice(t('settingRepositoryCreated'))
          }}
        />
      )}

      <EditRepositoryModal
        open={Boolean(editRepoTarget)}
        repository={editRepoTarget?.repo ?? null}
        project={editRepoTarget?.project ?? null}
        githubAccounts={githubAccounts}
        onClose={() => setEditRepoTarget(null)}
      />
    </section>
  )
}
