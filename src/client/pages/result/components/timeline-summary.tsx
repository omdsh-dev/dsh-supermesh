import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { IconChevronDownOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useTranslation } from '@/client/hooks/use-translation'

type ResultTimeline = NonNullable<GetApiSupermeshTicketidResultResponse['timeline']>

const TASK_STATUS_META = {
  pending: { label: 'ticketDetailTimelineTaskPending', tone: 'quiet' },
  active: { label: 'ticketDetailTimelineTaskActive', tone: 'info' },
  done: { label: 'ticketDetailTimelineTaskDone', tone: 'success' },
  paused: { label: 'ticketDetailTimelineTaskPaused', tone: 'warning' },
  blocked: { label: 'ticketDetailTimelineTaskBlocked', tone: 'danger' },
  retired: { label: 'ticketDetailTimelineTaskRetired', tone: 'quiet' },
} as const

export function TimelineSummary({ timeline }: { timeline: ResultTimeline | null }): ReactNode {
  const { t } = useTranslation()
  if (!timeline || (timeline.tasks.length === 0 && timeline.reports.length === 0))
    return null

  const [doneCount, totalCount] = timeline.progress
  const latestReport = timeline.reports.at(-1)

  return (
    <details className="group rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs font-medium text-(--dsw-alias-label-secondary) [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <span className="text-(--dsw-alias-label-primary)">{t('resultPageTimelineTitle')}</span>
          {totalCount > 0 && (
            <Tag tone="quiet">{t('ticketBoardTimelineProgress', { done: doneCount, total: totalCount })}</Tag>
          )}
        </span>
        <IconChevronDownOutlineRegular size={14} className="shrink-0 text-(--dsw-alias-label-tertiary) transition-transform group-open:rotate-180" />
      </summary>

      <div className="mt-3 flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-3 text-xs">
        {timeline.tasks.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {timeline.tasks.map((task) => {
              const meta = TASK_STATUS_META[task.status]
              return (
                <li key={task.id} className="flex flex-wrap items-center gap-2">
                  <Tag tone={meta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">{t(meta.label)}</Tag>
                  <span className="min-w-0 flex-1 text-(--dsw-alias-label-primary)">{task.title}</span>
                  {task.priority && <Tag tone="info" className="px-1! py-0! text-[10px]! leading-4!">{task.priority}</Tag>}
                </li>
              )
            })}
          </ul>
        )}
        {latestReport && (latestReport.summary.progress.length > 0 || latestReport.summary.uncertainties.length > 0) && (
          <div className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-3">
            {latestReport.summary.progress.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-(--dsw-alias-label-secondary)">{t('ticketDetailTimelineReportProgress')}</span>
                <ul className="m-0 list-disc pl-4 text-(--dsw-alias-label-primary)">
                  {latestReport.summary.progress.map((line, index) => <li key={index}>{line}</li>)}
                </ul>
              </div>
            )}
            {latestReport.summary.uncertainties.length > 0 && (
              <div className="mt-2 flex flex-col gap-1">
                <span className="text-[11px] font-medium text-(--dsw-alias-state-warn-primary)">{t('ticketDetailTimelineReportUncertainties')}</span>
                <ul className="m-0 list-disc pl-4 text-(--dsw-alias-label-secondary)">
                  {latestReport.summary.uncertainties.map((line, index) => <li key={index}>{line}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
