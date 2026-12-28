import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import { Button, Modal, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { getApiSupermeshChannel, getApiSupermeshTicketId, patchApiSupermeshTicketId, postApiSupermeshTicketIdRetry } from '@/client/apis'
import { formatActionError } from '@/client/components/action-error'
import { Empty } from '@/client/components/empty'
import { ActivityIcon, ArrowLeftIcon, ChannelsIcon, GitBranchIcon, GitHubIcon, SupermeshIcon } from '@/client/components/icons'
import { InputImages } from '@/client/components/input-images'
import { TicketHeader } from '@/client/components/ticket-header'
import { keys } from '@/client/config/query-keys'
import { refreshTickets } from '@/client/config/refresh'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Arrivals } from '@/client/pages/ticket/detail/components/arrivals'
import { Authorization } from '@/client/pages/ticket/detail/components/authorization'
import { Contexts } from '@/client/pages/ticket/detail/components/contexts'
import { Executions } from '@/client/pages/ticket/detail/components/executions'
import { Issues } from '@/client/pages/ticket/detail/components/issues'
import { Metric } from '@/client/pages/ticket/detail/components/metric'
import { OverviewText } from '@/client/pages/ticket/detail/components/overview-text'
import { PendingAskPanel } from '@/client/pages/ticket/detail/components/pending-ask-panel'
import { Relations } from '@/client/pages/ticket/detail/components/relations'
import { Repositories } from '@/client/pages/ticket/detail/components/repositories'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { Subscriptions } from '@/client/pages/ticket/detail/components/subscriptions'
import { executionAwaitingReport, executionFailure, latestExecution } from '@/client/pages/ticket/model'

export function TicketDetail(): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const { go, openResult } = useActions()
  const { ticketId, returnTo } = useStore(state => state.navigation)
  const { data: stored, isLoading, error } = useQuery({
    queryKey: keys.ticketDetail(ticketId ?? ''),
    queryFn: ({ signal }) => getApiSupermeshTicketId({ id: encodeURIComponent(ticketId ?? '') }, { signal }),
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
    onSettled: () => refreshTickets(client),
  })
  const cancel = useMutation({
    mutationFn: () => patchApiSupermeshTicketId({ id: encodeURIComponent(ticketId ?? '') }, { status: 'cancelled', reason: 'cancelled_by_user' }),
    onSettled: () => refreshTickets(client),
  })
  const retry = useMutation({
    mutationFn: () => postApiSupermeshTicketIdRetry({ id: encodeURIComponent(ticketId ?? '') }),
    onSettled: () => refreshTickets(client),
  })
  const updating = pause.isPending || cancel.isPending || retry.isPending
  const [confirming, setConfirming] = useState(false)
  const [confirmingRetry, setConfirmingRetry] = useState(false)
  const [retryReceipt, setRetryReceipt] = useState<string | null>(null)
  const confirmCancel = () => {
    cancel.reset()
    setConfirming(true)
  }
  const confirmRetry = () => {
    retry.reset()
    setRetryReceipt(null)
    setConfirmingRetry(true)
  }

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
  const awaitingReport = !closed && pendingAsks.length === 0 && executionAwaitingReport(latest)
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
  const start = task?.status === 'queued' ? task.createdAt : task?.startedAt
  const end = task?.status === 'queued' ? null : task?.endedAt ?? latest?.endedAt
  const seconds = start ? Math.max(0, Math.floor(((end ? Date.parse(end) : Date.now()) - Date.parse(start)) / 1000)) : null
  const branches = [...new Set(detail?.repositories.flatMap(repo => repo.branch ? [repo.branch] : []))]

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
          <TicketHeader
            ticketId={task.id}
            ticket={task}
            pr={detail.prSummary}
            sessionId={latest?.status === 'running' || latest?.startedAt ? latest.id : null}
            actions={active
              ? [
                  { id: 'pause', label: t(task.paused ? 'ticketResume' : 'ticketPause'), disabled: updating, run: () => pause.mutate(!task.paused) },
                  { id: 'cancel', label: t('ticketCancel'), danger: true, disabled: updating, run: confirmCancel },
                ]
              : []}
            badges={(
              <>
                {detail.needsHuman && !pendingAsks.length && <Tag tone="quiet">{t('ticketStageNeedsHuman')}</Tag>}
                {Boolean(task.paused) && <Tag tone="warning">{t('ticketStatusPaused')}</Tag>}
              </>
            )}
          >
            {detail.canRetry && (
              <Button variant="outline" size="sm" disabled={updating} onClick={confirmRetry}>
                {t('ticketRetry')}
              </Button>
            )}
            {hasResultView && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => openResult(task.id)}
              >
                {t(task.deliveryMode === 'code' && !closed ? 'ticketDetailViewResult' : 'ticketBoardOpenResult')}
              </Button>
            )}
          </TicketHeader>

          <PendingAskPanel asks={pendingAsks} labels={markdownLabels} />
          {retryReceipt && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-state-success-primary)">{retryReceipt}</p>}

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
          {awaitingReport && (
            <div role="status" className="flex flex-col gap-1 rounded-xl border border-(--dsw-alias-state-warn-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              <span className="font-medium text-(--dsw-alias-label-primary)">{t('ticketExecutionIdleTitle')}</span>
              <span>{t('ticketExecutionIdleHelp')}</span>
            </div>
          )}

          <dl className="m-0 grid min-w-0 gap-3 @min-[460px]:grid-cols-2 @min-[820px]:grid-cols-4">
            <Metric label={t('ticketProject')} icon={<SupermeshIcon width={17} height={17} />}>
              {detail.project
                ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5" title={detail.project.name}>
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
                ? <span className="tabular-nums">{seconds >= 3600 ? t('ticketHourMinute', { hours: Math.floor(seconds / 3600), minutes: Math.floor(seconds / 60) % 60 }) : seconds >= 60 ? t('ticketMinuteSecond', { minutes: Math.floor(seconds / 60), seconds: seconds % 60 }) : t('ticketSeconds', { seconds })}</span>
                : <Empty inline title={t('ticketDurationUnknown')} className="font-normal" />}
            </Metric>
            <Metric label={t('ticketExecutionBranch')} icon={<GitBranchIcon width={17} height={17} />}>
              {!detail.repositories.length && task.deliveryMode === 'task'
                ? <Empty inline title={t('ticketDetailRepositoriesEmpty')} className="font-normal" />
                : branches.length > 0
                  ? <span className="min-w-0 truncate font-mono text-xs" title={branches.join(' · ')}>{branches.length === 1 ? branches[0] : t('ticketBranches', { count: branches.length })}</span>
                  : <Empty inline title={t('ticketBranchPending')} className="font-normal" />}
            </Metric>
          </dl>

          <div className="grid min-w-0 items-start gap-4 @min-[740px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="@container flex min-w-0 flex-col gap-4">
              <Issues issues={detail.topics.filter(topic => topic.kind === 'issue')} />
              {task.description?.trim() && <OverviewText key={`description:${task.id}`} title={t('ticketDetailDescriptionTitle')} text={task.description} labels={markdownLabels} />}
              {task.resultSummary?.trim()
                ? <OverviewText key={`summary:${task.id}`} title={t('ticketDetailResultSummaryTitle')} text={task.resultSummary} labels={markdownLabels} />
                : task.status === 'ready' && <Section title={t('ticketDetailResultSummaryTitle')}><Empty inline title={t('actionCenterNoSummary')} /></Section>}
              <Subscriptions key={`subscriptions:${task.id}`} ticketId={task.id} detail={detail} />
              <Section title={t('ticketDependencies')}>
                <Relations links={detail.dependencies.filter(link => link.kind === 'depends')} ticketId={task.id} empty={t('ticketDependenciesEmpty')} clear />
              </Section>
              <Section title={t('ticketRelatedTasks')}>
                <Relations links={detail.dependencies.filter(link => link.kind === 'relates')} ticketId={task.id} empty={t('ticketRelatedTasksEmpty')} />
              </Section>
              {inputImages.length > 0 && (
                <Section title={t('ticketDetailInputMediaTitle')} meta={<span className="text-xs font-normal text-(--dsw-alias-label-secondary)">{inputImages.length}</span>}>
                  <InputImages images={inputImages} />
                </Section>
              )}
            </div>
            <aside className="@container flex min-w-0 flex-col gap-4">
              <Contexts contexts={detail.contexts} labels={markdownLabels} />
              <Authorization key={`authorization:${task.id}`} ticketId={task.id} authorizations={detail.authorizations} closed={closed} />
              <Arrivals key={task.id} triggers={detail.triggers} inbox={detail.inbox} followups={detail.followups} labels={markdownLabels} />
              {detail.repositories.length > 1 && <Repositories repositories={detail.repositories} />}
              <Executions executions={detail.executions} waitingForAnswer={pendingAsks.length > 0} closed={closed} />
            </aside>
          </div>
        </>
      )}

      <Modal
        open={confirming}
        onClose={() => !cancel.isPending && setConfirming(false)}
        title={t('ticketCancelTitle')}
        closeLabel={t('ticketCancelDismiss')}
        description={t('ticketCancelDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={cancel.isPending} onClick={() => setConfirming(false)}>{t('ticketCancelDismiss')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={cancel.isPending || !active}
              onClick={() => cancel.mutate(undefined, { onSuccess: () => setConfirming(false) })}
            >
              {t(cancel.isPending ? 'ticketCancelling' : 'ticketCancelConfirm')}
            </Button>
          </>
        )}
      >
        {cancel.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{cancel.error.message || t('commonError')}</p>}
      </Modal>
      <Modal
        open={confirmingRetry}
        onClose={() => !retry.isPending && setConfirmingRetry(false)}
        title={t('ticketRetryTitle')}
        closeLabel={t('ticketRetryDismiss')}
        description={t('ticketRetryDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={retry.isPending} onClick={() => setConfirmingRetry(false)}>{t('ticketRetryDismiss')}</Button>
            <Button
              variant="primary"
              disabled={retry.isPending || !active}
              onClick={() => retry.mutate(undefined, {
                onSuccess: (result) => {
                  setConfirmingRetry(false)
                  setRetryReceipt(result.already ? t('ticketRetryAlready') : t('ticketRetrySuccess'))
                },
              })}
            >
              {t(retry.isPending ? 'ticketRetrying' : 'ticketRetryConfirm')}
            </Button>
          </>
        )}
      >
        {retry.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{formatActionError(retry.error, t)}</p>}
      </Modal>
    </section>
  )
}
