import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import { Button, IconChevronDownOutlineRegular, IconRightUpOutlineRegular, MarkdownText, Modal, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { getApiSupermeshChannel, getApiSupermeshTicketId, patchApiSupermeshTicketId } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { ActivityIcon, ArrowLeftIcon, ChannelsIcon, GitBranchIcon, GitHubIcon, SupermeshIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Arrivals } from '@/client/pages/ticket/detail/components/arrivals'
import { Authorization } from '@/client/pages/ticket/detail/components/authorization'
import { Contexts } from '@/client/pages/ticket/detail/components/contexts'
import { Followups } from '@/client/pages/ticket/detail/components/followups'
import { Issues } from '@/client/pages/ticket/detail/components/issues'
import { Metric } from '@/client/pages/ticket/detail/components/metric'
import { PendingAskPanel } from '@/client/pages/ticket/detail/components/pending-ask-panel'
import { PrStatus } from '@/client/pages/ticket/detail/components/pr-status'
import { Relations } from '@/client/pages/ticket/detail/components/relations'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { TimelinePanel } from '@/client/pages/ticket/detail/components/timeline-panel'
import { executionFailure, latestExecution, TICKET_DELIVERY_MODE_META, TICKET_STATUS_META } from '@/client/pages/ticket/model'

const REPO_SOURCE_KEYS = {
  local: 'repoAddSourceLocal',
  clone: 'repoAddSourceClone',
  init: 'repoAddSourceInit',
} as const

const REPO_STATUS_META = {
  pending: { label: 'resultPageRepoStatusPending', tone: 'quiet' },
  ready: { label: 'resultPageRepoStatusReady', tone: 'warning' },
  merged: { label: 'resultPageRepoStatusMerged', tone: 'success' },
  closed: { label: 'resultPageRepoStatusClosed', tone: 'quiet' },
  rejected: { label: 'resultPageRepoStatusRejected', tone: 'danger' },
} as const

export function TicketDetail(): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const { go, openResult } = useActions()
  const { ticketId, returnTo } = useStore(state => state.navigation)
  const { data: stored, isLoading, error } = useQuery({
    queryKey: keys.ticketDetail(ticketId ?? ''),
    queryFn: () => getApiSupermeshTicketId({ id: encodeURIComponent(ticketId ?? '') }),
    enabled: Boolean(ticketId),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })
  const { data: channelList } = useQuery({
    queryKey: keys.channel,
    queryFn: getApiSupermeshChannel,
  })

  const client = useQueryClient()
  const pause = useMutation({
    mutationFn: (paused: boolean) => patchApiSupermeshTicketId({ id: encodeURIComponent(ticketId ?? '') }, { paused, reason: paused ? 'paused_by_user' : 'resumed_by_user' }),
    onSettled: () => client.invalidateQueries(),
  })
  const cancel = useMutation({
    mutationFn: () => patchApiSupermeshTicketId({ id: encodeURIComponent(ticketId ?? '') }, { status: 'cancelled', reason: 'cancelled_by_user' }),
    onSettled: () => client.invalidateQueries(),
  })
  const [confirming, setConfirming] = useState(false)

  const common = ctx.locale.bind('common')
  const copyLabel = common('copy')
  const copiedLabel = common('copied')
  const footnotes = common('markdown.footnotes')
  const markdownLabels = useMemo<MarkdownLabels>(() => ({
    code: { copyLabel, copiedLabel },
    footnotes,
  }), [copyLabel, copiedLabel, footnotes])

  const detail = stored?.ticket?.id === ticketId ? stored : null
  const task = detail?.ticket
  const unavailable = stored !== undefined && !detail
  const latest = latestExecution(detail?.executions ?? [])
  const failure = executionFailure(latest)
  const closed = Boolean(task && (task.status === 'done' || task.status === 'cancelled'))
  const active = Boolean(task && !closed)
  const pendingAsks = (detail?.inbox ?? []).filter(message => message.kind === 'ask' && message.status === 'pending')
  const inputImages = (detail?.media ?? []).filter(item => item.role === 'input' && item.kind === 'image' && item.url.startsWith('/api/supermesh/'))
  const hasResultView = Boolean(
    task && (
      task.status === 'ready'
      || task.status === 'done'
      || Boolean(task.resultSummary?.trim())
      || Boolean(detail?.prSummary?.prUrl)
      || (detail?.media ?? []).some(item => item.role === 'output')
    ),
  )
  const channel = channelList?.find(item => item.id === task?.channelId)
  const end = task?.endedAt ?? latest?.endedAt ?? new Date().toISOString()
  const seconds = task?.status !== 'queued' && task?.startedAt ? Math.max(0, Math.floor((new Date(end).getTime() - new Date(task.startedAt).getTime()) / 1000)) : null

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('ticketDetail')}>
      <div>
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go(returnTo)}>
          {t('ticketBack')}
        </Button>
      </div>
      {isLoading && <p role="status" className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>}
      {(error || unavailable) && (
        <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
          {error instanceof Error ? error.message : t('ticketNotFoundDescription')}
        </p>
      )}
      {!task && !isLoading && !error && !unavailable && (
        <Empty title={t('ticketNotFound')} description={t('ticketNotFoundDescription')} icon={<SupermeshIcon width={28} height={28} />} />
      )}
      {task && detail && (
        <>
          <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-(--dsw-alias-label-tertiary)">{task.id}</span>
                <Tag tone={TICKET_STATUS_META[task.status].tone}>{t(TICKET_STATUS_META[task.status].label)}</Tag>
                <Tag tone={TICKET_DELIVERY_MODE_META[task.deliveryMode].tone}>{t(TICKET_DELIVERY_MODE_META[task.deliveryMode].label)}</Tag>
                {detail.needsHuman && <Tag tone="warning">{t('ticketStageNeedsHuman')}</Tag>}
                {Boolean(task.paused) && <Tag tone="warning">{t('ticketStatusPaused')}</Tag>}
              </div>
              <h2 className="m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]">{task.title}</h2>
            </div>
            <div className="flex min-w-0 flex-col items-end gap-1.5">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <PrStatus prSummary={detail.prSummary} />
                {hasResultView && (
                  <Button
                    variant={task.status === 'ready' ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => openResult(task.id)}
                  >
                    {t('ticketDetailViewResult')}
                  </Button>
                )}
                {active && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pause.isPending}
                      onClick={() => pause.mutate(!task.paused)}
                    >
                      {task.paused ? t('ticketResume') : t('ticketPause')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={cancel.isPending}
                      className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
                      onClick={() => setConfirming(true)}
                    >
                      {t('ticketCancel')}
                    </Button>
                  </>
                )}
                {latest?.id && (latest.status === 'running' || latest.startedAt) && (
                  <Button variant="outline" size="sm" onClick={() => ctx.uiWorkspace.openSession(latest.id as SessionId)}>
                    {t('overviewOpenSession')}
                  </Button>
                )}
              </div>
            </div>
          </header>

          <PendingAskPanel ticketId={task.id} asks={pendingAsks} />

          {task.prepareError && (
            <div role="alert" className="flex flex-col gap-1 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
              <span className="font-medium">{t('ticketPrepareFailedTitle')}</span>
              <span className="break-all font-mono">{task.prepareError}</span>
              <span className="text-(--dsw-alias-label-secondary)">{t('ticketPrepareFailedHelp')}</span>
            </div>
          )}
          {pause.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('ticketPauseFailed')}</p>}
          {task.status === 'queued' && detail.queue.position !== null && !task.paused && !task.prepareError && (
            <p role="status" className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              <span className="font-medium text-(--dsw-alias-label-primary)">{t('ticketQueueWaiting')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('ticketQueueOccupied', { running: detail.queue.running, capacity: detail.queue.capacity, reserved: detail.queue.humanReservedSlots })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('ticketQueuePosition', { position: detail.queue.position, queued: detail.queue.queued })}</span>
            </p>
          )}
          {failure && !closed && (
            <div role="alert" className="flex flex-col gap-1 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
              <span className="font-medium">{t('ticketExecutionFailedTitle')}</span>
              <span className="break-all">{failure.report || t('ticketExecutionFailedNoReport')}</span>
              <span className="text-(--dsw-alias-label-secondary)">{t('ticketExecutionFailedHelp')}</span>
            </div>
          )}

          {task.description?.trim() && (
            <Section title={t('ticketDetailDescriptionTitle')}>
              <div className="min-w-0 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                <MarkdownText text={task.description} labels={markdownLabels} />
              </div>
            </Section>
          )}

          {inputImages.length > 0 && (
            <Section title={t('ticketDetailInputMediaTitle')} meta={<Tag tone="quiet">{inputImages.length}</Tag>}>
              <div className="flex flex-wrap gap-2.5">
                {inputImages.map(media => (
                  <a
                    key={media.id}
                    href={media.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex w-36 flex-col overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 no-underline transition-colors hover:border-(--dsw-alias-state-business-primary)"
                  >
                    <img
                      src={media.url}
                      alt={media.caption || media.name}
                      loading="lazy"
                      className="h-24 w-full object-cover"
                    />
                    <span className="truncate border-t border-(--dsw-alias-border-l3) px-2 py-1 text-[11px] text-(--dsw-alias-label-secondary)">
                      {media.caption || media.name}
                    </span>
                  </a>
                ))}
              </div>
            </Section>
          )}

          {(task.resultSummary?.trim() || task.status === 'ready') && (
            <Section
              title={t('ticketDetailResultSummaryTitle')}
              meta={(
                <Button size="sm" variant="outline" className="ml-auto" onClick={() => openResult(task.id)}>
                  {t('ticketDetailViewResult')}
                </Button>
              )}
            >
              {task.resultSummary?.trim()
                ? (
                    <div className="min-w-0 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                      <MarkdownText text={task.resultSummary} labels={markdownLabels} />
                    </div>
                  )
                : <p className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('actionCenterNoSummary')}</p>}
            </Section>
          )}

          <Section
            title={t('ticketDetailRepositoriesTitle')}
            meta={detail.repositories.length > 0 && <Tag tone="quiet">{detail.repositories.length}</Tag>}
          >
            {detail.repositories.length === 0
              ? <Empty inline title={t('ticketDetailRepositoriesEmpty')} />
              : (
                  <ul className="m-0 flex list-none flex-wrap gap-2.5 p-0">
                    {detail.repositories.map((repo) => {
                      const statusMeta = REPO_STATUS_META[repo.status]
                      const isNoChanges = repo.status === 'closed' && repo.mergeMethod === 'no_changes'
                      const prUrl = repo.prUrl && /^https?:\/\//i.test(repo.prUrl) ? repo.prUrl : null
                      return (
                        <li
                          key={repo.repositoryId}
                          className="flex min-w-56 flex-1 flex-col gap-1.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <GitBranchIcon width={13} height={13} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
                            <span className="font-medium text-(--dsw-alias-label-primary)">{repo.repositoryName}</span>
                            <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">{t(REPO_SOURCE_KEYS[repo.sourceKind])}</Tag>
                            <Tag tone={repo.mergeError ? 'danger' : statusMeta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">
                              {t(repo.mergeError ? 'ticketBoardMergeErrorBadge' : isNoChanges ? 'resultPageRepoNoChanges' : statusMeta.label)}
                            </Tag>
                          </div>
                          {repo.branch && (
                            <span className="truncate font-mono text-[11px] text-(--dsw-alias-label-secondary)" title={repo.branch}>
                              {repo.baseBranch ? `${repo.branch} → ${repo.baseBranch}` : repo.branch}
                            </span>
                          )}
                          {prUrl && (
                            <a
                              href={prUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex w-fit items-center gap-0.5 text-[11px] text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline"
                            >
                              <span>{t('overviewOpenPr')}</span>
                              <IconRightUpOutlineRegular size={11} />
                            </a>
                          )}
                          {repo.mergeError && (
                            <span className="break-all font-mono text-[11px] text-(--dsw-alias-state-error-primary)">{repo.mergeError}</span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
          </Section>

          <TimelinePanel ticketId={task.id} timeline={detail.timeline} closed={closed} />

          <dl className="m-0 grid min-w-0 gap-3 @min-[460px]:grid-cols-2 @min-[820px]:grid-cols-4">
            <Metric label={t('ticketProject')} icon={<SupermeshIcon width={17} height={17} />}>
              {detail.project
                ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {task.channelId === 'github' && <GitHubIcon width={14} height={14} className="shrink-0" />}
                      <span className="truncate">{detail.project.name}</span>
                    </span>
                  )
                : <Empty inline title={t('ticketProjectEmpty')} className="font-normal" />}
            </Metric>
            <Metric label={t('ticketChannel')} icon={<ChannelsIcon width={17} height={17} />}>
              {channel?.name ?? task.channelId}
              {channel && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-normal text-(--dsw-alias-label-secondary)">
                  <StateDot state={channel.status === 'online' ? 'done' : 'idle'} size={6} />
                  {t(channel.status === 'online' ? 'ticketChannelConnected' : 'overviewDisconnected')}
                </span>
              )}
            </Metric>
            <Metric label={t(task.status === 'queued' ? 'ticketWaitDuration' : 'ticketExecutionDuration')} icon={<ActivityIcon width={17} height={17} />}>
              {seconds !== null
                ? <span className="tabular-nums">{seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`}</span>
                : <Empty inline title={t('ticketDurationUnknown')} className="font-normal" />}
            </Metric>
            <Metric label={t('ticketExecutionBranch')} icon={<GitBranchIcon width={17} height={17} />}>
              {detail.repositories[0]?.branch
                ? <span className="min-w-0 truncate font-mono text-xs" title={detail.repositories[0].branch}>{detail.repositories[0].branch}</span>
                : <Empty inline title={t('ticketBranchPending')} className="font-normal" />}
            </Metric>
          </dl>

          <details className="group rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0">
                <span className="block text-sm font-medium text-(--dsw-alias-label-primary)">{t('ticketDetailAuditDrawer')}</span>
                <span className="block text-xs text-(--dsw-alias-label-tertiary)">{t('ticketDetailAuditDrawerDesc')}</span>
              </div>
              <IconChevronDownOutlineRegular size={16} className="shrink-0 text-(--dsw-alias-label-tertiary) transition-transform group-open:rotate-180" />
            </summary>

            <div className="mt-4 flex flex-col gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
              <Section title={t('ticketDetailExecutionsTitle')} meta={detail.executions.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{detail.executions.length}</span>}>
                {detail.executions.length === 0
                  ? <Empty inline title={t('ticketDetailExecutionsEmpty')} />
                  : (
                      <ul className="m-0 flex list-none flex-col gap-2 p-0">
                        {detail.executions.map(exec => (
                          <li key={exec.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 px-3 py-2 text-xs">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] text-(--dsw-alias-label-tertiary)">{exec.id}</span>
                              <Tag tone={exec.status === 'running' ? 'info' : exec.reportState === 'failed' || exec.endedReason === 'failed' ? 'danger' : 'quiet'}>{exec.status}</Tag>
                              {exec.reportState && <Tag tone={exec.reportState === 'ready' ? 'success' : 'danger'}>{exec.reportState}</Tag>}
                            </div>
                            <Button size="sm" variant="outline" onClick={() => ctx.uiWorkspace.openSession(exec.id as SessionId)}>
                              {t('overviewOpenSession')}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
              </Section>

              <Section title={t('ticketFollowups')} meta={detail.followups.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{detail.followups.length}</span>}>
                <Followups followups={detail.followups} />
              </Section>

              <div className="grid min-w-0 gap-4 @min-[740px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <div className="flex min-w-0 flex-col gap-4">
                  <Authorization key={task.id} ticketId={task.id} authorizations={detail.authorizations} closed={closed} />
                  <Issues issues={detail.topics.filter(topic => topic.kind === 'issue')} />
                  <Contexts contexts={detail.contexts} />
                  <Section title={t('ticketDependencies')}><Relations links={detail.dependencies.filter(link => link.kind === 'depends')} ticketId={task.id} empty={t('ticketDependenciesEmpty')} clear /></Section>
                  <Section title={t('ticketRelatedTasks')}><Relations links={detail.dependencies.filter(link => link.kind === 'relates')} ticketId={task.id} empty={t('ticketRelatedTasksEmpty')} /></Section>
                </div>
                <Section title={t('ticketArrivals')}><Arrivals key={task.id} triggers={detail.triggers} inbox={detail.inbox} /></Section>
              </div>
            </div>
          </details>
        </>
      )}

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={t('ticketCancelTitle')}
        closeLabel={t('ticketCancelDismiss')}
        description={t('ticketCancelDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={cancel.isPending} onClick={() => setConfirming(false)}>{t('ticketCancelDismiss')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate(undefined, { onSuccess: () => setConfirming(false) })}
            >
              {t(cancel.isPending ? 'ticketCancelling' : 'ticketCancelConfirm')}
            </Button>
          </>
        )}
      />
    </section>
  )
}
