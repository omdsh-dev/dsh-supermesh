import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketResponse } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { TasksIcon } from '@/client/components/icons'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatTicketTriggerSource } from '@/client/pages/ticket/model'
import { sanitizeChatTitle } from '@/utils/display'

export function Row({ task, refreshedAt, className = '', queue }: {
  task: GetApiSupermeshTicketResponse['data'][number]
  refreshedAt: string | null
  className?: string
  queue?: GetApiSupermeshTicketResponse['queue']
}): ReactNode {
  const { t } = useTranslation()
  const { openTicket } = useActions()
  const ctx = useDshContext()
  const status = {
    queued: { label: 'ticketStatusQueued', tone: 'quiet' },
    running: { label: 'overviewStatusRunning', tone: 'info' },
    idle: { label: 'ticketStatusIdle', tone: 'quiet' },
    review: { label: 'overviewStatusReview', tone: 'warning' },
    done: { label: 'overviewCompleted', tone: 'success' },
    completed: { label: 'overviewCompleted', tone: 'success' },
    cancelled: { label: 'ticketStatusCancelled', tone: 'quiet' },
  } as const
  const intervention = Boolean(task.prepareError || task.paused) && !['done', 'completed', 'cancelled'].includes(task.status)
  const prUrl = task.prUrl && /^https?:\/\//i.test(task.prUrl) ? task.prUrl : null
  const source = formatTicketTriggerSource(task, t)
  const title = sanitizeChatTitle(task.title, task.title)
  const start = task.status === 'queued' ? null : task.startedAt
  const end = task.endedAt ?? (start ? refreshedAt : null)
  const seconds = start && end ? Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 1000)) : Number.NaN
  const duration = Number.isFinite(seconds) ? `${seconds >= 3600 ? `${Math.floor(seconds / 3600)}h ` : ''}${seconds >= 60 ? `${Math.floor(seconds / 60) % 60}m ` : ''}${seconds % 60}s` : null
  return (
    <li className={`flex flex-col gap-3 border-b border-(--dsw-alias-border-l3) py-5 last:border-b-0 @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:justify-between @min-[640px]:gap-5 ${className}`.trim()}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 text-(--dsw-alias-label-tertiary)"><TasksIcon width={17} height={17} /></span>
        <div className="min-w-0">
          <h3 className="text-[13px] leading-5 font-medium [overflow-wrap:anywhere] m-0">
            <span className="mr-2 text-xs font-normal text-(--dsw-alias-label-tertiary)">{task.id}</span>
            {title}
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            <Tag tone={intervention ? 'danger' : status[task.status].tone}>{t(intervention ? (task.paused ? 'ticketStatusPaused' : 'overviewStatusIntervention') : status[task.status].label)}</Tag>
            {intervention
              ? <span>{task.prepareError ?? t('ticketStatusPaused')}</span>
              : (
                  <>
                    <span>{`${t('overviewSource')}: ${task.channelName ?? task.channelId}`}</span>
                    {task.projectName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{task.projectName}</span>
                      </>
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
                    {task.status === 'idle' && task.activeSessionStatus === 'running' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{t('overviewTriggerRunning')}</span>
                      </>
                    )}
                    {task.status === 'queued' && task.queuePosition !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{`${t('ticketQueueWaiting')} · ${t('ticketQueuePosition', { position: task.queuePosition, queued: queue?.queued ?? task.queuePosition })}`}</span>
                      </>
                    )}
                    {(duration || task.status === 'queued') && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{`${t(task.status === 'queued' ? 'ticketWaitDuration' : 'ticketExecutionDuration')}: ${duration ?? t('ticketDurationUnknown')}`}</span>
                      </>
                    )}
                  </>
                )}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-[29px] @min-[640px]:pl-0">
        {prUrl && <Button size="sm" variant="outline" onClick={() => window.open(prUrl, '_blank', 'noopener,noreferrer')}>{t('overviewOpenPr')}</Button>}
        {task.activeSessionId && <Button size="sm" variant="outline" onClick={() => ctx.uiWorkspace.openSession(task.activeSessionId as SessionId)}>{t('overviewOpenSession')}</Button>}
        <Button size="sm" variant="primary" aria-label={`${t('overviewOpenDetails')} ${task.id}`} onClick={() => openTicket(task.id)}>{t('overviewOpenDetails')}</Button>
      </div>
    </li>
  )
}
