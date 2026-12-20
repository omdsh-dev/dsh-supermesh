import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import { Button, Modal, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshChannel, getApiSupermeshGroup, getApiSupermeshTicketId, patchApiSupermeshTicketId } from '@/client/apis'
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
import { PrStatus } from '@/client/pages/ticket/detail/components/pr-status'
import { Relations } from '@/client/pages/ticket/detail/components/relations'
import { RuleMatches } from '@/client/pages/ticket/detail/components/rule-matches'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { executionFailure, latestExecution, ticketStageMeta } from '@/client/pages/ticket/model'

export function TicketDetail(): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const { go } = useActions()
  const { ticketId, returnTo } = useStore(state => state.navigation)
  const { data: stored, isLoading, error } = useQuery({
    queryKey: keys.ticketDetail(ticketId ?? ''),
    queryFn: () => getApiSupermeshTicketId({ id: ticketId ?? '' }),
    enabled: Boolean(ticketId),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })
  const { data: channelList } = useQuery({
    queryKey: keys.channel,
    queryFn: getApiSupermeshChannel,
  })

  const { data: groupList } = useQuery({
    queryKey: keys.group,
    queryFn: getApiSupermeshGroup,
    refetchInterval: 15_000,
  })

  const client = useQueryClient()
  const pause = useMutation({
    mutationFn: (paused: boolean) => patchApiSupermeshTicketId({ id: ticketId ?? '' }, { paused, reason: paused ? 'paused_by_user' : 'resumed_by_user' }),
    onSettled: () => client.invalidateQueries(),
  })
  const cancel = useMutation({
    mutationFn: () => patchApiSupermeshTicketId({ id: ticketId ?? '' }, { status: 'cancelled', reason: 'cancelled_by_user' }),
    onSettled: () => client.invalidateQueries(),
  })
  const [confirming, setConfirming] = useState(false)
  const detail = stored?.ticket?.id === ticketId ? stored : null
  const task = detail?.ticket
  const unavailable = stored !== undefined && !detail
  const latest = latestExecution(detail?.executions ?? [])
  const failure = executionFailure(latest)
  const closed = Boolean(task && ['done', 'completed', 'cancelled'].includes(task.status))
  const stage = detail?.stage
  const stageMeta = stage ? ticketStageMeta(stage) : null
  const active = Boolean(stage && stage !== 'ended' && stage !== 'cancelled')
  const pendingAsk = detail?.inbox.find(message => message.kind === 'ask' && message.status === 'pending')
  const channel = channelList?.find(channel => channel.id === task?.channelId)
  const end = task?.endedAt ?? latest?.endedAt ?? new Date().toISOString()
  const seconds = task?.status !== 'queued' && task?.startedAt ? Math.max(0, Math.floor((new Date(end).getTime() - new Date(task.startedAt).getTime()) / 1000)) : null
  const supervisors = [...new Set(detail?.inbox.map(message => message.supervisorId).filter((id): id is string => Boolean(id)))].map(id => ({ id, group: groupList?.find(group => group.id === `supervisor:${id}`) }))
  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('ticketDetail')}>
      <div><Button variant="ghost" size="sm" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go(returnTo)}>{t('ticketBack')}</Button></div>
      {isLoading && <p role="status">加载中…</p>}
      {(error || unavailable) && <p role="alert">{error instanceof Error ? error.message : '任务不存在或无法读取'}</p>}
      {!task && !isLoading && !error && !unavailable && <Empty title={t('ticketNotFound')} description={t('ticketNotFoundDescription')} icon={<SupermeshIcon width={28} height={28} />} />}
      {task && detail && (
        <>
          <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-3">
                <span className="text-xs text-(--dsw-alias-label-tertiary)">{task.id}</span>
                {stageMeta && <Tag tone={stageMeta.tone}>{t(stageMeta.label)}</Tag>}
                {Boolean(task.paused) && <Tag tone="warning">{t('ticketStatusPaused')}</Tag>}
              </div>
              <h2 className="m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]">{task.title}</h2>
            </div>
            <div className="flex min-w-0 flex-col items-end gap-1.5">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <PrStatus ticket={task} />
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
                {latest?.id && (latest.status === 'running' || latest.startedAt) && <Button variant="outline" size="sm" onClick={() => ctx.uiWorkspace.openSession(latest.id as SessionId)}>{t('overviewOpenSession')}</Button>}

              </div>
            </div>
          </header>
          {pendingAsk && (
            <div role="status" className="flex flex-col gap-1 rounded-xl border border-(--dsw-alias-state-warn-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-warn-primary)">
              <span className="font-medium">{t('ticketPendingAskTitle')}</span>
              <span className="whitespace-pre-wrap break-all">{pendingAsk.message}</span>
            </div>
          )}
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
          <dl className="m-0 grid min-w-0 gap-3 @min-[460px]:grid-cols-2 @min-[820px]:grid-cols-4">
            <Metric label={t('ticketProject')} icon={<SupermeshIcon width={17} height={17} />}>
              {detail.project
                ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5" title={detail.project.directory}>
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
            <Metric label={t(task.status === 'queued' ? 'ticketWaitDuration' : 'ticketExecutionDuration')} icon={<ActivityIcon width={17} height={17} />}>{seconds !== null ? <span className="tabular-nums">{seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`}</span> : <Empty inline title={t('ticketDurationUnknown')} className="font-normal" />}</Metric>
            <Metric label={t('ticketExecutionBranch')} icon={<GitBranchIcon width={17} height={17} />}>{latest?.branch ? <span className="min-w-0 truncate font-mono text-xs" title={latest.branch}>{latest.branch}</span> : <Empty inline title={t('ticketBranchPending')} className="font-normal" />}</Metric>
          </dl>
          <Section title={t('ticketFollowups')} meta={detail.followups.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{detail.followups.length}</span>}>
            <Followups followups={detail.followups} />
          </Section>
          <div className="grid min-w-0 gap-4 @min-[740px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Authorization key={task.id} ticketId={task.id} authorizations={detail.authorizations} closed={closed} />
              <RuleMatches matches={detail.ruleMatches} />
              <Issues issues={detail.topics.filter(topic => topic.kind === 'issue')} />
              <Contexts contexts={detail.contexts} />
              <Section title={t('ticketDependencies')}><Relations links={detail.dependencies.filter(link => link.kind === 'depends')} ticketId={task.id} empty={t('ticketDependenciesEmpty')} clear /></Section>
              <Section title={t('ticketRelatedTasks')}><Relations links={detail.dependencies.filter(link => link.kind === 'relates')} ticketId={task.id} empty={t('ticketRelatedTasksEmpty')} /></Section>
            </div>
            <div className="grid min-w-0 grid-rows-[auto_1fr] gap-4">
              <Section title={t('graphSupervisor')}>
                {supervisors.length
                  ? (
                      <ul className="m-0 flex list-none flex-col gap-2 p-0">
                        {supervisors.map(({ id, group }) => (
                          <li key={id} className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 text-[13px] [overflow-wrap:anywhere]">{group?.label ?? id}</span>
                            {group?.sessionId && <Button size="sm" variant="outline" onClick={() => ctx.uiWorkspace.openSession(group.sessionId as SessionId)}>{t('overviewOpenSession')}</Button>}
                          </li>
                        ))}
                      </ul>
                    )
                  : <Empty inline title={t('ticketSupervisorEmpty')} />}
              </Section>
              <Section title={t('ticketArrivals')}><Arrivals key={task.id} triggers={detail.triggers} inbox={detail.inbox} /></Section>
            </div>
          </div>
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
