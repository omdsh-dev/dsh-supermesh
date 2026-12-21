import type { ReactNode } from 'react'
import type { TimelineReportHighlight } from '@/client/pages/ticket/model'
import { useTranslation } from '@/client/hooks/use-translation'

export function TicketLastProgress({ highlight }: { highlight: TimelineReportHighlight | null }): ReactNode {
  const { t } = useTranslation()
  if (!highlight)
    return null
  const colorClass = highlight.kind === 'uncertainty'
    ? 'text-(--dsw-alias-state-warn-primary)'
    : highlight.kind === 'action'
      ? 'text-(--dsw-alias-state-business-primary)'
      : 'text-(--dsw-alias-label-tertiary)'
  const prefix = t(
    highlight.kind === 'uncertainty'
      ? 'ticketTimelineReportUncertaintyPrefix'
      : highlight.kind === 'action'
        ? 'ticketTimelineReportActionPrefix'
        : 'ticketTimelineReportProgressPrefix',
  )
  return (
    <p
      className={`m-0 min-w-0 max-w-full truncate text-[11px] leading-4 ${colorClass}`}
      title={`${prefix}: ${highlight.text}`}
    >
      <span className="mr-1 font-medium">
        {prefix}
        :
      </span>
      {highlight.text}
    </p>
  )
}
