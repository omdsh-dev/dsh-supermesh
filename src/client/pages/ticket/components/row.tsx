import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketResponse } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { GitBranchIcon, TasksIcon } from '@/client/components/icons'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { TimelineInline } from '@/client/pages/ticket/components/timeline-inline'
import { formatTicketDuration, formatTicketTriggerSource, inactiveRunningBadge, TICKET_DELIVERY_MODE_META, TICKET_STATUS_META, ticketPrimaryPrUrl } from '@/client/pages/ticket/model'
import { sanitizeChatTitle } from '@/utils/display'

const MAX_REPO_CHIPS = 4

export function Row({ task, refreshedAt, className = '', queue }: {
  task: GetApiSupermeshTicketResponse['data'][number]
  refreshedAt: string | null
  className?: string
  queue?: GetApiSupermeshTicketResponse['queue']
}): ReactNode {
  const { t } = useTranslation()
  const { openTicket, openResult } = useActions()
  const ctx = useDshContext()
  const statusMeta = TICKET_STATUS_META[task.status]
  const deliveryMeta = TICKET_DELIVERY_MODE_META[task.deliveryMode]
  const sessionId = task.latestWorkerId ?? task.activeSessionId
  const prUrl = ticketPrimaryPrUrl(task.repositories)
  const source = formatTicketTriggerSource(task, t)
  const title = sanitizeChatTitle(task.title, task.title)
  const duration = formatTicketDuration(task, refreshedAt)
  const isReady = task.status === 'ready'
  const isDone = task.status === 'done'
  const isClosed = isDone || task.status === 'cancelled'
  const hasMergeError = task.repositories.some(repo => Boolean(repo.mergeError))
  const lifecycleBadge = inactiveRunningBadge(task)
  const timeline = task.timeline
  const showTimeline = Boolean(timeline && (timeline.tasks.length > 0 || timeline.activeTask || timeline.latestReport || timeline.progress[1] > 0))
  const visibleRepos = task.repositories.slice(0, MAX_REPO_CHIPS)
  const hiddenRepos = task.repositories.slice(MAX_REPO_CHIPS)

  const handlePrimaryClick = (): void => {
    if (isReady)
      openResult(task.id)
    else
      openTicket(task.id)
  }

  return (
    <li className={`flex flex-col gap-2.5 border-b border-(--dsw-alias-border-l3) px-4 py-3.5 transition-colors last:border-b-0 hover:bg-(--dsw-alias-bg-layer-2)/30 ${className}`.trim()}>
      <div className="flex flex-col gap-3 @min-[760px]:flex-row @min-[760px]:items-start @min-[760px]:justify-between @min-[760px]:gap-5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className="mt-0.5 shrink-0 text-(--dsw-alias-label-tertiary)"><TasksIcon width={16} height={16} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="shrink-0 font-mono text-[11px] text-(--dsw-alias-label-tertiary)">{task.id}</span>
              <button
                type="button"
                onClick={handlePrimaryClick}
                className="min-w-0 cursor-pointer border-0 bg-transparent p-0 text-left font-[inherit] text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) [overflow-wrap:anywhere] hover:text-(--dsw-alias-state-business-primary) focus-visible:underline"
              >
                {title}
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              <Tag tone={statusMeta.tone} className="px-1.5! py-0! text-[11px]! leading-5!">{t(statusMeta.label)}</Tag>
              <Tag tone={deliveryMeta.tone} className="px-1.5! py-0! text-[11px]! leading-5!">{t(deliveryMeta.label)}</Tag>
              {!lifecycleBadge && task.needsHuman && !task.prepareError && <Tag tone="warning" className="px-1.5! py-0! text-[11px]! leading-5!">{t('ticketStageNeedsHuman')}</Tag>}
              {lifecycleBadge && <Tag tone={lifecycleBadge.tone} className="px-1.5! py-0! text-[11px]! leading-5!">{t(lifecycleBadge.label)}</Tag>}
              {Boolean(task.paused) && <Tag tone="warning" className="px-1.5! py-0! text-[11px]! leading-5!">{t('ticketStatusPaused')}</Tag>}
              {hasMergeError && <Tag tone="danger" className="px-1.5! py-0! text-[11px]! leading-5!">{t('ticketBoardMergeErrorBadge')}</Tag>}
              {task.prepareError && (
                <>
                  <span className="text-(--dsw-alias-state-error-primary)" title={t('ticketPrepareFailedTitle')}>{task.prepareError}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{`${t('overviewSource')}: ${task.channelName ?? task.channelId}`}</span>
              {task.projectName && (
                <>
                  <span aria-hidden="true">·</span>
                  <Tag tone="outline" className="px-1.5! py-0! text-[11px]! leading-5!">{task.projectName}</Tag>
                </>
              )}
              {visibleRepos.map(repo => (
                <span
                  key={repo.repositoryId}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/55 px-1.5 py-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)"
                  title={repo.branch ? `${repo.repositoryName} (${repo.branch})` : repo.repositoryName}
                >
                  <GitBranchIcon width={11} height={11} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
                  <span className="truncate">{repo.repositoryName}</span>
                </span>
              ))}
              {hiddenRepos.length > 0 && (
                <span
                  className="inline-flex items-center rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/55 px-1.5 py-0.5 font-mono text-[10px] leading-4 text-(--dsw-alias-label-tertiary)"
                  title={hiddenRepos.map(repo => repo.branch ? `${repo.repositoryName} (${repo.branch})` : repo.repositoryName).join(', ')}
                >
                  {t('ticketBoardMoreRepos', { count: hiddenRepos.length })}
                </span>
              )}
              {source && (
                <>
                  <span aria-hidden="true">·</span>
                  {source.href
                    ? (
                        <a
                          href={source.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={source.title}
                          className="whitespace-nowrap text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline"
                        >
                          {source.text}
                        </a>
                      )
                    : (
                        <span title={source.title} className="whitespace-nowrap">
                          {source.text}
                        </span>
                      )}
                </>
              )}
              {task.status === 'queued' && task.queuePosition !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">{`${t('ticketQueueWaiting')} · ${t('ticketQueuePosition', { position: task.queuePosition, queued: queue?.queued ?? task.queuePosition })}`}</span>
                </>
              )}
              {(duration || task.status === 'queued') && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] tabular-nums">{`${t(task.status === 'queued' ? 'ticketWaitDuration' : 'ticketExecutionDuration')}: ${duration ?? t('ticketDurationUnknown')}`}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-6 @min-[760px]:pl-0">
          {prUrl && <Button size="sm" variant="outline" onClick={() => window.open(prUrl, '_blank', 'noopener,noreferrer')}>{t('overviewOpenPr')}</Button>}
          {sessionId && <Button size="sm" variant="outline" onClick={() => ctx.uiWorkspace.openSession(sessionId as SessionId)}>{t('overviewOpenSession')}</Button>}
          {isReady && (
            <Button size="sm" variant="primary" onClick={() => openResult(task.id)}>{t('ticketBoardOpenResult')}</Button>
          )}
          {isDone && (
            <Button size="sm" variant="outline" onClick={() => openResult(task.id)}>{t('ticketBoardOpenResult')}</Button>
          )}
          <Button
            size="sm"
            variant={isReady ? 'outline' : 'ghost'}
            aria-label={`${t('overviewOpenDetails')} ${task.id}`}
            onClick={() => openTicket(task.id)}
          >
            {t('overviewOpenDetails')}
          </Button>
        </div>
      </div>

      {showTimeline && timeline && (
        <div className="pl-6">
          <TimelineInline ticketId={task.id} timeline={timeline} closed={isClosed} compact />
        </div>
      )}
    </li>
  )
}
