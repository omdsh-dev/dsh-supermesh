import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTicketSessions } from '@/client/hooks/use-ticket-sessions'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'

type Execution = GetApiSupermeshTicketidResponse['executions'][number]

const STATUS: Record<Execution['status'], DshSupermeshKey> = {
  queued: 'ticketStatusQueued',
  running: 'ticketStatusRunning',
  ended: 'ticketEnded',
}

const OUTCOME: Record<NonNullable<Execution['endedReason'] | Execution['reportState']>, DshSupermeshKey> = {
  completed: 'ticketStatusDone',
  idle: 'ticketWorkerIdle',
  stopped: 'ticketStopped',
  restarted: 'ticketRestarted',
  failed: 'resultPageVerifyStatusFailed',
  ready: 'ticketReported',
  dropped: 'ticketDropped',
}

export function Executions({ executions, waitingForAnswer = false, closed = false }: { executions: Execution[], waitingForAnswer?: boolean, closed?: boolean }): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const sessions = useTicketSessions()
  return (
    <Section title={t('ticketDetailExecutionsTitle')} meta={executions.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-secondary)">{executions.length}</span>}>
      {!executions.length
        ? <Empty inline title={t('ticketDetailExecutionsEmpty')} />
        : (
            <ol className="m-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
              {[...executions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((exec) => {
                const start = exec.startedAt ?? exec.createdAt
                const sessionId = sessions.get(exec.id)
                const endedReason = !closed && exec.endedReason === 'completed' && !exec.reportState ? 'idle' : exec.endedReason
                const state = endedReason === 'idle' && waitingForAnswer ? 'ticketWorkerWaitingHuman' : endedReason ? OUTCOME[endedReason] : STATUS[exec.status]
                const report = exec.reportState ? OUTCOME[exec.reportState] : null
                const failed = exec.reportState === 'failed' || exec.endedReason === 'failed'
                return (
                  <li key={exec.id} className="py-3 text-xs leading-5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className={`text-[13px] font-medium ${failed ? 'text-(--dsw-alias-state-error-primary)' : ''}`}>
                          {t(state)}
                          {report && report !== state && ` · ${t(report)}`}
                        </span>
                        <span className="tabular-nums text-(--dsw-alias-label-secondary)">
                          <time dateTime={start}>{new Date(start).toLocaleString()}</time>
                          {exec.endedAt && (
                            <>
                              {' – '}
                              <time dateTime={exec.endedAt}>
                                {new Date(start).toDateString() === new Date(exec.endedAt).toDateString() ? new Date(exec.endedAt).toLocaleTimeString() : new Date(exec.endedAt).toLocaleString()}
                              </time>
                            </>
                          )}
                        </span>
                      </div>
                      {sessionId && <Button size="sm" variant="outline" onClick={() => ctx.uiWorkspace.openSession(sessionId)}>{t('overviewOpenSession')}</Button>}
                    </div>
                    <details className="text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">
                      <summary className="w-fit cursor-pointer hover:text-(--dsw-alias-label-primary)">{t('ticketTechnicalDetails')}</summary>
                      <div className="mt-1">
                        {t('ticketSessionId')}
                        {' '}
                        ·
                        {' '}
                        <code>{exec.id}</code>
                      </div>
                      <code>{[exec.status, exec.endedReason, exec.reportState].filter(Boolean).join(' · ')}</code>
                    </details>
                  </li>
                )
              })}
            </ol>
          )}
    </Section>
  )
}
