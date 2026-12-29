import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import type { GetApiSupermeshMainAgentResponse, GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import type { T } from '@/client/locale'
import { Button, IconFolderCloseRegular, IconRightUpOutlineRegular, Menu, Modal, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  deleteApiSupermeshProjectId,
  deleteApiSupermeshRepositoryId,
  patchApiSupermeshProjectId,
  patchApiSupermeshRepositoryId,
  putApiSupermeshProjectIdSession,
} from '@/client/apis'
import { GitBranchIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTranslation } from '@/client/hooks/use-translation'
import { repositoryBadgePlan } from '@/client/pages/project/model'
import { parseRepositoryRemote } from '@/utils/repository'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type RepoItem = ProjectItem['repositories'][number]
type MainAgentItem = GetApiSupermeshMainAgentResponse[number]

const SOURCE_LABELS = {
  local: 'repoAddSourceLocal',
  clone: 'repoAddSourceClone',
  init: 'repoAddSourceInit',
} as const

const COLLECTION_REASONS: Record<string, Parameters<T>[0]> = {
  repository_mismatch: 'settingCollectionReasonRepositoryMismatch',
  invalid_channel_host: 'settingCollectionReasonInvalidHost',
  not_logged_in: 'settingCollectionReasonNotLoggedIn',
  forbidden: 'settingCollectionReasonForbidden',
  not_found: 'settingCollectionReasonNotFound',
  rate_limited: 'settingCollectionReasonRateLimited',
  channel_disabled: 'settingCollectionReasonChannelDisabled',
  unknown_repository: 'settingCollectionReasonUnknownRepository',
  account_mismatch: 'settingCollectionReasonAccountMismatch',
  environment_identity_changed: 'settingCollectionReasonIdentityChanged',
  invalid_response: 'settingCollectionReasonInvalidResponse',
  remote_rejected: 'settingCollectionReasonRemoteRejected',
}

function collectionReason(t: T, code: string): string {
  if (code.startsWith('transport_unknown'))
    return t('settingCollectionReasonTransport')
  const key = COLLECTION_REASONS[code]
  return key ? t(key) : code
}

function transient(code: string): boolean {
  return code.startsWith('transport_unknown') || code === 'interrupted'
}

function collectionFailure(collection: { ok: boolean, reasons: string[] }): string[] {
  if (collection.ok)
    return []
  const reasons = collection.reasons.filter(code => !transient(code))
  return [...new Set(reasons)]
}

export function ProjectCard({
  project,
  repository,
  repositories,
  mainAgents,
  gitlabHost,
  onEditProject,
  onEditRepository,
}: {
  project: ProjectItem
  repository: RepoItem | null
  repositories: readonly { repo: RepoItem, groups: ProjectItem[] }[]
  mainAgents: readonly MainAgentItem[]
  gitlabHost: string
  onEditProject: (project: ProjectItem) => void
  onEditRepository: (repo: RepoItem) => void
}): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const client = useQueryClient()
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false)
  const [deleteRepoTarget, setDeleteRepoTarget] = useState<RepoItem | null>(null)
  const [deleteRepoDirectory, setDeleteRepoDirectory] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)

  const membership = useMutation({
    mutationFn: ({ id, action }: { id: string, action: 'add' | 'remove' }) => patchApiSupermeshRepositoryId(
      { id: encodeURIComponent(id) },
      action === 'add' ? { addProjectId: project.id } : { removeProjectId: project.id },
    ),
    onError: reason => setError(reason instanceof Error ? reason.message : t('commonError')),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
    ]),
  })
  const candidates = moveOpen
    ? repositories.filter(({ repo, groups }) => !groups.some(group => group.id === project.id) && [repo.name, repo.slug, repo.directory, ...groups.map(group => group.name)].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    : []

  const toggleProject = useMutation({
    mutationFn: (enabled: boolean) => patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, { enabled }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.project }),
  })

  const deleteProject = useMutation({
    mutationFn: () => deleteApiSupermeshProjectId({ id: encodeURIComponent(project.id) }),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
      client.invalidateQueries({ queryKey: keys.mainAgent }),
      client.invalidateQueries({ queryKey: keys.sessionRole }),
      client.invalidateQueries({ queryKey: keys.node }),
      client.invalidateQueries({ queryKey: keys.status }),
    ]),
  })

  const deleteRepository = useMutation({
    mutationFn: ({ id, deleteDirectory }: { id: string, deleteDirectory: boolean }) =>
      deleteApiSupermeshRepositoryId({ id: encodeURIComponent(id) }, deleteDirectory ? { deleteDirectory: 'true' } : undefined),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
      client.invalidateQueries({ queryKey: keys.mainAgent }),
      client.invalidateQueries({ queryKey: keys.sessionRole }),
      client.invalidateQueries({ queryKey: keys.node }),
      client.invalidateQueries({ queryKey: keys.status }),
    ]),
  })

  const toggleRepo = useMutation({
    mutationFn: async (input: { id: string, enabled: boolean }) => {
      const updated = await patchApiSupermeshRepositoryId({ id: encodeURIComponent(input.id) }, { enabled: input.enabled })
      if (input.enabled && !project.isGroup && !project.enabled && updated.projectId === project.id)
        await patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, { enabled: true })
    },
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
    ]),
  })

  const openManager = useMutation({
    mutationFn: async () => {
      const navigation = ctx.layout.beginNavigation()
      const result = await putApiSupermeshProjectIdSession({ id: encodeURIComponent(project.id) })
      if (!result || typeof result.sessionId !== 'string' || !result.sessionId.trim())
        throw new Error(t('openManagerSessionFailed'))
      if (!navigation.aborted)
        ctx.uiWorkspace.openSession(result.sessionId as SessionId)
    },
    onMutate: () => setError(null),
    onError: reason => setError(reason instanceof Error ? reason.message : t('openManagerSessionFailed')),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.sessionRole }),
      client.invalidateQueries({ queryKey: keys.node }),
      client.invalidateQueries({ queryKey: keys.status }),
    ]),
  })

  const agentName = project.defaultMainAgentId
    ? (mainAgents.find(item => item.id === project.defaultMainAgentId)?.name ?? project.defaultMainAgentId)
    : null
  const failure = project.collection ? collectionFailure(project.collection) : []
  const collectionStatus = project.collection && (project.collection.ok || failure.length > 0)
    ? (project.collection.ok
        ? t('settingCollectionOk', { time: new Date(project.collection.collectedAt).toLocaleTimeString() })
        : t('settingCollectionFailed', { reasons: failure.map(code => collectionReason(t, code)).join('、'), time: new Date(project.collection.collectedAt).toLocaleTimeString() }))
    : null

  const monitorEffective = project.monitorEffective
  const monitorSourceLabel = monitorEffective?.source === 'project'
    ? t('projectMonitorSourceProject')
    : monitorEffective?.source === 'group'
      ? t('projectMonitorSourceGroup')
      : t('projectMonitorSourceGlobal')
  const monitorBadgeText = monitorEffective && !monitorEffective.enabled
    ? t('projectMonitorOffBadge')
    : monitorEffective && monitorEffective.login && (monitorEffective.source === 'project' || monitorEffective.source === 'group')
      ? t('projectMonitorAccountEffective', { account: monitorEffective.login, source: monitorSourceLabel })
      : null

  return (
    <li className="border-t border-(--dsw-alias-border-l3) first:border-t-0">
      {!repository && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{project.name}</h3>
              <Tag tone="quiet">{project.repositories.length}</Tag>
              {agentName && <Tag tone="outline">{agentName}</Tag>}
              {monitorBadgeText && (
                <Tag tone={monitorEffective?.enabled ? 'info' : 'neutral'}>{monitorBadgeText}</Tag>
              )}
              {project.uiVideoDemo !== null && project.uiVideoDemo !== undefined && (
                <Tag tone={project.uiVideoDemo ? 'info' : 'neutral'}>
                  {t(project.uiVideoDemo ? 'projectUiVideoDemoBadgeOn' : 'projectUiVideoDemoBadgeOff')}
                </Tag>
              )}
            </div>
            {collectionStatus && (
              <p
                title={collectionStatus}
                className={`m-0 mt-0.5 truncate text-[11px] leading-4 ${project.collection?.ok ? 'text-(--dsw-alias-label-tertiary)' : 'text-(--dsw-alias-state-error-primary)'}`}
              >
                {collectionStatus}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={openManager.isPending}
              onClick={() => openManager.mutate()}
            >
              {t('projectOpenManager')}
            </Button>
            <Menu
              open={moveOpen}
              onClose={() => setMoveOpen(false)}
              items={candidates.map(({ repo }) => ({
                id: repo.id,
                label: repo.name,
              }))}
              search={{ label: t('projectMoveIn'), value: search, onChange: setSearch, emptyMessage: t('projectMoveEmpty') }}
              maxVisibleRows={7}
              onSelect={(id) => {
                setMoveOpen(false)
                setError(null)
                membership.mutate({ id, action: 'add' })
              }}
              portal
              dense
              anchor={(
                <Button
                  size="sm"
                  variant="outline"
                  disabled={membership.isPending}
                  onClick={() => {
                    setSearch('')
                    setMoveOpen(open => !open)
                  }}
                >
                  {t('projectMoveIn')}
                </Button>
              )}
            />
            <Button type="button" size="sm" variant="ghost" onClick={() => onEditProject(project)}>
              {t('commonEdit')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-(--dsw-alias-state-error-primary)"
              disabled={membership.isPending || deleteProject.isPending}
              onClick={() => setDeleteProjectOpen(true)}
            >
              {t('commonDelete')}
            </Button>
            <Switch
              checked={Boolean(project.enabled)}
              disabled={toggleProject.isPending}
              label={t('settingSelectProject', { name: project.name })}
              onChange={(enabled) => {
                setError(null)
                toggleProject.mutate(enabled, {
                  onError: reason => setError(reason instanceof Error ? reason.message : t('projectEditFailed')),
                })
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-state-error-primary)/5 px-5 py-2.5 text-xs text-(--dsw-alias-state-error-primary)">
          {error}
        </p>
      )}

      {project.repositories.length === 0
        ? (
            <p className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-3 text-xs text-(--dsw-alias-label-tertiary)">
              {t('projectNoRepos')}
            </p>
          )
        : (
            <ul className="m-0 list-none p-0">
              {(repository ? [repository] : project.repositories).map((repo) => {
                let parsedRemote: ReturnType<typeof parseRepositoryRemote> | null = null
                if (repo.remoteUrl) {
                  try {
                    parsedRemote = parseRepositoryRemote(repo.remoteUrl, gitlabHost)
                  }
                  catch {}
                }
                const remoteHref = parsedRemote?.webUrl ?? (repo.remoteUrl && /^https?:\/\//i.test(repo.remoteUrl) ? repo.remoteUrl : null)
                const badges = repositoryBadgePlan(repo)

                return (
                  <li key={repo.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${repository ? '' : 'border-t border-(--dsw-alias-border-l3)'}`}>
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2">
                        {badges.kind === 'plain'
                          ? <IconFolderCloseRegular size={14} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
                          : <GitBranchIcon width={14} height={14} className="shrink-0 text-(--dsw-alias-label-tertiary)" />}
                        <span className="truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{repo.name}</span>
                        {(!repo.monitorEnabled || (repository && !project.monitorEnabled)) && (
                          <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">{t('projectMonitorOffBadge')}</Tag>
                        )}
                        {repository && monitorBadgeText && monitorEffective?.enabled && (
                          <Tag tone="info" className="px-1.5! py-0! text-[10px]! leading-4!">{monitorBadgeText}</Tag>
                        )}
                        {repository && project.uiVideoDemo !== null && project.uiVideoDemo !== undefined && (
                          <Tag tone={project.uiVideoDemo ? 'info' : 'neutral'} className="px-1.5! py-0! text-[10px]! leading-4!">
                            {t(project.uiVideoDemo ? 'projectUiVideoDemoBadgeOn' : 'projectUiVideoDemoBadgeOff')}
                          </Tag>
                        )}
                        {badges.showSlug && <span className="font-mono text-[11px] text-(--dsw-alias-label-tertiary)">{repo.slug}</span>}
                        {badges.showSource && <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">{t(SOURCE_LABELS[repo.sourceKind])}</Tag>}
                        {badges.showPlain && <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">{t('projectRepoPlainDirectory')}</Tag>}
                        {badges.showBranch && repo.defaultBranch && <Tag tone="outline" className="px-1.5! py-0! font-mono text-[10px]! leading-4!">{repo.defaultBranch}</Tag>}
                        {repo.monorepo && (
                          <span title={repo.monorepo.packages.map(pkg => pkg.name ? `${pkg.path} (${pkg.name})` : pkg.path).join('\n')}>
                            <Tag tone="info" className="px-1.5! py-0! text-[10px]! leading-4!">
                              {t('projectRepoMonorepoBadge', {
                                tool: repo.monorepo.tools.join('+'),
                                count: repo.monorepo.totalPackages,
                              })}
                            </Tag>
                          </span>
                        )}
                        {badges.showLocalOnly && <Tag tone="quiet" className="px-1.5! py-0! text-[10px]! leading-4!">{t('projectRepoLocalOnly')}</Tag>}
                        {badges.showUnavailable && <Tag tone="danger" className="px-1.5! py-0! text-[10px]! leading-4!">{t('projectRepoUnavailable')}</Tag>}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-(--dsw-alias-label-tertiary)">
                        <span className="truncate font-mono text-[11px]" title={repo.directory}>{repo.directory}</span>
                        {remoteHref
                          ? (
                              <a
                                href={remoteHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group/remote inline-flex items-center gap-0.5 font-mono text-[11px] text-(--dsw-alias-state-business-primary) no-underline!"
                              >
                                <span className="truncate underline-offset-2 group-hover/remote:underline group-focus-visible/remote:underline">
                                  {parsedRemote ? `${parsedRemote.platform}:${parsedRemote.owner}/${parsedRemote.name}` : repo.remoteUrl}
                                </span>
                                <IconRightUpOutlineRegular size={11} className="shrink-0" />
                              </a>
                            )
                          : repo.remoteUrl
                            ? <span className="truncate font-mono text-[11px]">{repo.remoteUrl}</span>
                            : null}
                      </div>
                      {repo.monorepo && repo.monorepo.packages.length > 0 && (
                        <p
                          title={repo.monorepo.packages.map(pkg => pkg.name ? `${pkg.path} (${pkg.name})` : pkg.path).join(', ')}
                          className="m-0 mt-1 truncate font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)"
                        >
                          {t('projectRepoMonorepoPackages', {
                            packages: `${repo.monorepo.packages.slice(0, 6).map(pkg => pkg.path).join(', ')}${repo.monorepo.totalPackages > 6 ? ` +${repo.monorepo.totalPackages - 6}` : ''}`,
                          })}
                        </p>
                      )}
                      {badges.kind === 'plain' && (
                        <p className="m-0 mt-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('projectRepoPlainHint')}</p>
                      )}
                    </div>

                    {repository && collectionStatus && (
                      <span title={collectionStatus} className="max-w-44 truncate text-[11px] text-(--dsw-alias-label-tertiary)">{collectionStatus}</span>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      {repository
                        ? <Button type="button" size="sm" variant="outline" disabled={openManager.isPending} onClick={() => openManager.mutate()}>{t('projectOpenManager')}</Button>
                        : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={membership.isPending}
                              onClick={() => {
                                setError(null)
                                membership.mutate({ id: repo.id, action: 'remove' })
                              }}
                            >
                              {t('projectMoveOut')}
                            </Button>
                          )}
                      <Button type="button" size="sm" variant="ghost" onClick={() => onEditRepository(repo)}>
                        {t('commonEdit')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-(--dsw-alias-state-error-primary)"
                        disabled={deleteRepository.isPending}
                        onClick={() => {
                          setDeleteRepoDirectory(false)
                          setDeleteRepoTarget(repo)
                        }}
                      >
                        {t('commonDelete')}
                      </Button>
                      <Switch
                        checked={Boolean(repo.enabled && (project.isGroup || project.enabled))}
                        disabled={toggleRepo.isPending}
                        label={repo.name}
                        onChange={(enabled) => {
                          setError(null)
                          toggleRepo.mutate({ id: repo.id, enabled }, {
                            onError: reason => setError(reason instanceof Error ? reason.message : t('commonError')),
                          })
                        }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

      <Modal
        open={deleteProjectOpen}
        onClose={() => !deleteProject.isPending && setDeleteProjectOpen(false)}
        title={t('projectDeleteTitle', { name: project.name })}
        description={t('projectDeleteDesc')}
        closeLabel={t('commonCancel')}
        footer={(
          <>
            <Button variant="outline" disabled={deleteProject.isPending} onClick={() => setDeleteProjectOpen(false)}>{t('commonCancel')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={deleteProject.isPending}
              onClick={() => {
                setError(null)
                deleteProject.mutate(undefined, {
                  onSuccess: () => setDeleteProjectOpen(false),
                  onError: (reason) => {
                    setDeleteProjectOpen(false)
                    setError(reason instanceof Error ? reason.message : t('projectDeleteFailed'))
                  },
                })
              }}
            >
              {t(deleteProject.isPending ? 'commonDeleting' : 'commonDelete')}
            </Button>
          </>
        )}
      />

      <Modal
        open={Boolean(deleteRepoTarget)}
        onClose={() => !deleteRepository.isPending && setDeleteRepoTarget(null)}
        title={t('projectRepoDeleteTitle', { name: deleteRepoTarget?.name ?? '' })}
        description={t('projectRepoDeleteDesc')}
        closeLabel={t('commonCancel')}
        footer={(
          <>
            <Button variant="outline" disabled={deleteRepository.isPending} onClick={() => setDeleteRepoTarget(null)}>{t('commonCancel')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={deleteRepository.isPending || !deleteRepoTarget}
              onClick={() => {
                if (!deleteRepoTarget)
                  return
                setError(null)
                const canDeleteDir = deleteRepoTarget.sourceKind === 'clone' || deleteRepoTarget.sourceKind === 'init'
                deleteRepository.mutate(
                  { id: deleteRepoTarget.id, deleteDirectory: canDeleteDir && deleteRepoDirectory },
                  {
                    onSuccess: () => setDeleteRepoTarget(null),
                    onError: (reason) => {
                      setDeleteRepoTarget(null)
                      setError(reason instanceof Error ? reason.message : t('projectRepoDeleteFailed'))
                    },
                  },
                )
              }}
            >
              {t(deleteRepository.isPending ? 'commonDeleting' : 'commonDelete')}
            </Button>
          </>
        )}
      >
        {deleteRepoTarget && (deleteRepoTarget.sourceKind === 'clone' || deleteRepoTarget.sourceKind === 'init') && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-(--dsw-alias-label-primary)">
            <input
              type="checkbox"
              checked={deleteRepoDirectory}
              disabled={deleteRepository.isPending}
              onChange={event => setDeleteRepoDirectory(event.currentTarget.checked)}
            />
            <span>{t('projectRepoDeleteDirectory')}</span>
          </label>
        )}
      </Modal>
    </li>
  )
}
