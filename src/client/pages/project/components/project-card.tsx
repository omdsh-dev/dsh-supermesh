import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import type { GetApiSupermeshMainAgentResponse, GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import type { T } from '@/client/locale'
import { Button, IconPlusOutlineRegular, IconRightUpOutlineRegular, Modal, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useAsyncFn } from '@reause/core'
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
  mainAgents,
  gitlabHost,
  onEditProject,
  onAddRepository,
  onEditRepository,
}: {
  project: ProjectItem
  mainAgents: readonly MainAgentItem[]
  gitlabHost: string
  onEditProject: (project: ProjectItem) => void
  onAddRepository: (projectId: string) => void
  onEditRepository: (repo: RepoItem) => void
}): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const client = useQueryClient()
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false)
  const [unbindTarget, setUnbindTarget] = useState<RepoItem | null>(null)
  const [error, setError] = useState<string | null>(null)

  const toggleProject = useMutation({
    mutationFn: (enabled: boolean) => patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, { enabled }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.project }),
  })

  const deleteProject = useMutation({
    mutationFn: () => deleteApiSupermeshProjectId({ id: encodeURIComponent(project.id) }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.project }),
  })

  const toggleRepo = useMutation({
    mutationFn: (input: { id: string, enabled: boolean }) => patchApiSupermeshRepositoryId({ id: encodeURIComponent(input.id) }, { enabled: input.enabled }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.repository })
    },
  })

  const unbindRepo = useMutation({
    mutationFn: (id: string) => deleteApiSupermeshRepositoryId({ id: encodeURIComponent(id) }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.repository })
    },
  })

  const [openingManager, openManager] = useAsyncFn(async () => {
    const navigation = ctx.layout.beginNavigation()
    const result = await putApiSupermeshProjectIdSession({ id: encodeURIComponent(project.id) })
    if (!result || typeof result.sessionId !== 'string' || !result.sessionId.trim())
      throw new Error(t('openManagerSessionFailed'))
    void client.invalidateQueries({ queryKey: keys.project })
    void client.invalidateQueries({ queryKey: keys.sessionRole })
    if (!navigation.aborted)
      ctx.uiWorkspace.openSession(result.sessionId as SessionId)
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

  return (
    <section className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 truncate text-sm font-semibold text-(--dsw-alias-label-primary)">{project.name}</h3>
            {Boolean(project.isDefault) && <Tag tone="info">{t('projectDefaultBadge')}</Tag>}
            <Tag tone="quiet">{project.repositories.length}</Tag>
            {agentName && <Tag tone="outline">{agentName}</Tag>}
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

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={openingManager.loading}
            onClick={() => void openManager()}
          >
            {t('projectOpenManager')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            icon={<IconPlusOutlineRegular size={13} />}
            onClick={() => onAddRepository(project.id)}
          >
            {t('projectAddRepoButton')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onEditProject(project)}>
            {t('commonEdit')}
          </Button>
          {!project.isDefault && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-(--dsw-alias-state-error-primary)"
              onClick={() => setDeleteProjectOpen(true)}
            >
              {t('commonDelete')}
            </Button>
          )}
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
      </header>

      {(error || openingManager.error) && (
        <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-2.5 text-xs text-(--dsw-alias-state-error-primary)">
          {error ?? openingManager.error?.message}
        </p>
      )}

      {project.repositories.length === 0
        ? (
            <p className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs text-(--dsw-alias-label-tertiary)">
              {t('projectNoRepos')}
            </p>
          )
        : (
            <ul className="m-0 list-none p-0">
              {project.repositories.map((repo) => {
                let parsedRemote: ReturnType<typeof parseRepositoryRemote> | null = null
                if (repo.remoteUrl) {
                  try {
                    parsedRemote = parseRepositoryRemote(repo.remoteUrl, gitlabHost)
                  }
                  catch {}
                }
                const remoteHref = parsedRemote?.webUrl ?? (repo.remoteUrl && /^https?:\/\//i.test(repo.remoteUrl) ? repo.remoteUrl : null)

                return (
                  <li key={repo.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-3.5">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2">
                        <GitBranchIcon width={14} height={14} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
                        <span className="truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{repo.name}</span>
                        <span className="font-mono text-[11px] text-(--dsw-alias-label-tertiary)">{repo.slug}</span>
                        <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">{t(SOURCE_LABELS[repo.sourceKind])}</Tag>
                        {repo.defaultBranch && <Tag tone="outline" className="px-1.5! py-0! font-mono text-[10px]! leading-4!">{repo.defaultBranch}</Tag>}
                        {!repo.remoteUrl && <Tag tone="quiet" className="px-1.5! py-0! text-[10px]! leading-4!">{t('projectRepoLocalOnly')}</Tag>}
                        {repo.available === false && <Tag tone="danger" className="px-1.5! py-0! text-[10px]! leading-4!">{t('projectRepoUnavailable')}</Tag>}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-(--dsw-alias-label-tertiary)">
                        <span className="truncate font-mono text-[11px]" title={repo.directory}>{repo.directory}</span>
                        {remoteHref
                          ? (
                              <a
                                href={remoteHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-mono text-[11px] text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline"
                              >
                                <span className="truncate">
                                  {parsedRemote ? `${parsedRemote.platform}:${parsedRemote.owner}/${parsedRemote.name}` : repo.remoteUrl}
                                </span>
                                <IconRightUpOutlineRegular size={11} className="shrink-0" />
                              </a>
                            )
                          : repo.remoteUrl
                            ? <span className="truncate font-mono text-[11px]">{repo.remoteUrl}</span>
                            : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button type="button" size="sm" variant="ghost" onClick={() => onEditRepository(repo)}>
                        {t('commonEdit')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-(--dsw-alias-state-error-primary)"
                        onClick={() => setUnbindTarget(repo)}
                      >
                        {t('projectRepoUnbindButton')}
                      </Button>
                      <Switch
                        checked={Boolean(repo.enabled)}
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
        open={Boolean(unbindTarget)}
        onClose={() => !unbindRepo.isPending && setUnbindTarget(null)}
        title={t('projectRepoUnbindTitle', { name: unbindTarget?.name ?? '' })}
        description={t('projectRepoUnbindDesc')}
        closeLabel={t('commonCancel')}
        footer={(
          <>
            <Button variant="outline" disabled={unbindRepo.isPending} onClick={() => setUnbindTarget(null)}>{t('commonCancel')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={unbindRepo.isPending}
              onClick={() => {
                if (!unbindTarget)
                  return
                setError(null)
                unbindRepo.mutate(unbindTarget.id, {
                  onSuccess: () => setUnbindTarget(null),
                  onError: (reason) => {
                    setUnbindTarget(null)
                    setError(reason instanceof Error ? reason.message : t('projectRepoUnbindFailed'))
                  },
                })
              }}
            >
              {t(unbindRepo.isPending ? 'commonDeleting' : 'projectRepoUnbindConfirm')}
            </Button>
          </>
        )}
      />
    </section>
  )
}
