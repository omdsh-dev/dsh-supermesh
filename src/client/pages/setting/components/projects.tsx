import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { T } from '@/client/locale'
import type { SettingNotice } from '@/client/pages/setting/page'
import { Button, IconChevronDownOutlineRegular, IconRefreshOutlineRegular, IconRightUpOutlineRegular, Input, Menu, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { getApiSupermeshChannel, getApiSupermeshMainAgent, getApiSupermeshProject, patchApiSupermeshProjectId, postApiSupermeshProject } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { AddRepository } from '@/client/pages/setting/components/add-repository'
import { parseRepositoryRemote } from '@/utils/repository'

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

export function Projects({ onNotice }: { onNotice: (notice: SettingNotice | null) => void }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const projects = useQuery({ queryKey: keys.project, queryFn: () => getApiSupermeshProject() })
  const channels = useQuery({ queryKey: keys.channel, queryFn: () => getApiSupermeshChannel() })
  const mainAgents = useQuery({ queryKey: keys.mainAgent, queryFn: () => getApiSupermeshMainAgent() })
  const toggleProject = useMutation({
    mutationFn: (input: { id: string, enabled?: boolean, defaultMainAgentId?: string | null }) =>
      patchApiSupermeshProjectId(
        { id: encodeURIComponent(input.id) },
        {
          ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
          ...(input.defaultMainAgentId !== undefined ? { defaultMainAgentId: input.defaultMainAgentId } : {}),
        },
      ),
    onSettled: () => client.invalidateQueries({ queryKey: keys.project }),
  })
  const [openAgentMenuId, setOpenAgentMenuId] = useState<string | null>(null)
  const refreshProject = useMutation({
    mutationFn: () => postApiSupermeshProject(),
    onSettled: () => client.invalidateQueries({ queryKey: keys.project }),
  })
  const gitlabHost = channels.data?.find(channel => channel.id === 'gitlab')?.host ?? 'https://gitlab.com'
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null)
  const [error, setError] = useState('')
  const saving = toggleProject.isPending
  const refreshing = refreshProject.isPending

  const toggle = async (projectId: string, enabled: boolean): Promise<void> => {
    onNotice(null)
    setError('')
    try {
      const updated = await toggleProject.mutateAsync({ id: projectId, enabled })
      if (!updated || updated.id !== projectId)
        throw new Error(updated && 'message' in updated && typeof updated.message === 'string' ? updated.message : '项目设置保存失败')
      onNotice('project')
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : '项目设置保存失败')
    }
  }

  const assignMainAgent = async (projectId: string, defaultMainAgentId: string | null): Promise<void> => {
    onNotice(null)
    setError('')
    try {
      const updated = await toggleProject.mutateAsync({ id: projectId, defaultMainAgentId })
      if (!updated || updated.id !== projectId)
        throw new Error(t('settingSaveFailed'))
      onNotice('project')
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : t('settingSaveFailed'))
    }
  }

  const refresh = async (): Promise<void> => {
    onNotice(null)
    setError('')
    try {
      await refreshProject.mutateAsync()
      setRefreshedAt(new Date().toISOString())
      onNotice('refreshed')
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : '项目发现失败')
    }
  }

  const id = useId()
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLocaleLowerCase()
  const candidates = (projects.data ?? []).filter(project => project.remoteUrl && project.available !== false).map((project) => {
    let repository: ReturnType<typeof parseRepositoryRemote> | null = null
    try {
      repository = parseRepositoryRemote(project.remoteUrl!, gitlabHost)
    }
    catch {}
    return { ...project, repository }
  }).filter(project => project.repository)
  const visible = candidates.filter(project => !normalized || [project.name, project.repository!.platform, project.repository!.owner, project.repository!.name].join(' ').toLocaleLowerCase().includes(normalized))
  const enabled = candidates.filter(project => Boolean(project.enabled)).length
  const loadError = projects.error ?? channels.error
  const agentList = mainAgents.data ?? []
  const showMainAgentPicker = agentList.length >= 2
  const agentMenuItems: MenuEntry[] = [
    { id: '__auto__', label: t('settingProjectMainAgentAuto') },
    ...agentList.map(agent => ({ id: agent.id, label: agent.name })),
  ]

  return (
    <section className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-labelledby={id}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={id} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingProjects')}</h3>
            <Tag tone="quiet">{t('settingEnabledCount', { enabled, total: candidates.length })}</Tag>
          </div>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingProjectsDescription')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AddRepository />
          <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={14} />} disabled={refreshing || saving} onClick={() => void refresh()}>{t('settingRefresh')}</Button>
        </div>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-3">
        <Input type="search" aria-label={t('settingSearchProjects')} placeholder={t('settingSearchProjects')} value={query} onChange={event => setQuery(event.currentTarget.value)} className="min-w-44 flex-1 !text-xs @min-[620px]:max-w-xs" />
        {refreshedAt && (
          <time dateTime={refreshedAt} title={refreshedAt} className="text-[11px] text-(--dsw-alias-label-tertiary)">
            {t('settingLastSynced')}
            {' '}
            {new Date(refreshedAt).toLocaleTimeString()}
          </time>
        )}
      </div>
      {(error || loadError) && <p role="alert" className="m-0 px-5 pb-3 text-xs text-(--dsw-alias-state-error-primary)">{error || loadError?.message}</p>}
      {projects.isLoading
        ? <p role="status" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs leading-5 text-(--dsw-alias-label-secondary)">正在载入项目列表…</p>
        : visible.length
          ? (
              <ul className="m-0 list-none p-0">
                {visible.map((project) => {
                  const failure = project.collection ? collectionFailure(project.collection) : []
                  const status = project.collection && (project.collection.ok || failure.length > 0)
                    ? (project.collection.ok
                        ? t('settingCollectionOk', { time: new Date(project.collection.collectedAt).toLocaleTimeString() })
                        : t('settingCollectionFailed', { reasons: failure.map(code => collectionReason(t, code)).join('、'), time: new Date(project.collection.collectedAt).toLocaleTimeString() }))
                    : null
                  return (
                    <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-(--dsw-alias-border-l3) px-5 py-3.5">
                      <div className="min-w-0 flex-1 basis-52">
                        <div className="truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{project.name}</div>
                        <a
                          href={project.repository!.webUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${t('settingOpenRepository')} ${project.name}`}
                          title={project.repository!.webUrl}
                          className="mt-0.5 inline-flex max-w-full items-center gap-0.5 text-xs leading-4 text-(--dsw-alias-label-tertiary) no-underline transition-colors hover:text-(--dsw-alias-label-primary) focus-visible:rounded focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary)"
                        >
                          <span className="truncate font-mono">{`${project.repository!.platform}:${project.repository!.owner}/${project.repository!.name}`}</span>
                          <IconRightUpOutlineRegular size={12} className="shrink-0" />
                        </a>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {showMainAgentPicker && (
                          <Menu
                            open={openAgentMenuId === project.id}
                            onClose={() => setOpenAgentMenuId(null)}
                            items={agentMenuItems}
                            selectedId={project.defaultMainAgentId ?? '__auto__'}
                            onSelect={(selected) => {
                              setOpenAgentMenuId(null)
                              void assignMainAgent(project.id, selected === '__auto__' ? null : selected)
                            }}
                            align="end"
                            side="bottom"
                            portal
                            dense
                            anchor={(
                              <button
                                type="button"
                                disabled={saving || refreshing}
                                aria-haspopup="menu"
                                aria-expanded={openAgentMenuId === project.id}
                                aria-label={t('settingProjectMainAgent')}
                                onClick={() => setOpenAgentMenuId(prev => prev === project.id ? null : project.id)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) px-2 text-[11px] leading-4 text-(--dsw-alias-label-secondary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover)"
                              >
                                <span className="max-w-28 truncate">
                                  {project.defaultMainAgentId
                                    ? (agentList.find(item => item.id === project.defaultMainAgentId)?.name ?? project.defaultMainAgentId)
                                    : t('settingProjectMainAgentAuto')}
                                </span>
                                <IconChevronDownOutlineRegular size={12} />
                              </button>
                            )}
                          />
                        )}
                        {status && (
                          <span
                            title={status}
                            className={`max-w-72 truncate text-right text-xs leading-4 ${project.collection?.ok ? 'text-(--dsw-alias-label-tertiary)' : 'text-(--dsw-alias-state-error-primary)'}`}
                          >
                            {status}
                          </span>
                        )}
                        <Switch
                          disabled={saving || refreshing || (!project.remoteUrl && !project.enabled)}
                          checked={Boolean(project.enabled)}
                          label={t('settingSelectProject', { name: project.name })}
                          onChange={next => void toggle(project.id, next)}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )
          : (
              <Empty compact className="items-center !gap-2 border-t border-(--dsw-alias-border-l3) px-4 py-8 !text-center [&>p:first-of-type]:text-xs [&>p:first-of-type]:leading-4 [&>p:first-of-type]:font-medium [&>p:first-of-type]:text-(--dsw-alias-label-primary) [&>p:nth-of-type(2)]:text-(--dsw-alias-label-secondary)" title={t(normalized ? 'settingNoMatchingProjects' : 'settingNoProjects')} description={t(normalized ? 'settingNoMatchingProjectsHelp' : 'settingNoProjectsHelp')}>
                {normalized && <Button size="sm" variant="ghost" onClick={() => setQuery('')}>{t('settingClearSearch')}</Button>}
              </Empty>
            )}
    </section>
  )
}
