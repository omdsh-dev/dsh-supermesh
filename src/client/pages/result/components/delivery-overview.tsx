import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { useTranslation } from '@/client/hooks/use-translation'
import { ChangeOverview } from './change-overview'

export function DeliveryOverview({ data, labels, reports, children }: {
  data: GetApiSupermeshTicketidResultResponse
  labels: MarkdownLabels
  reports: ReactNode
  children: ReactNode
}): ReactNode {
  const { t } = useTranslation()
  const { deliverables } = data
  const summary = data.resultSummary?.trim() || data.latestWorkerReport?.trim() || ''
  const headline = deliverables?.headline.trim()
  const title = headline && headline !== data.title ? headline : ''
  const highlights = [...new Set(deliverables?.highlights.map(item => item.trim()).filter(item => item && item !== title && item !== data.title))]
  const brief = data.deliveryMode === 'code' && highlights.length > 0
  const metrics = (deliverables?.metrics ?? []).filter(item => item.label.trim() && item.value.trim())
  const steps = (deliverables?.steps ?? []).filter(item => item.title.trim())
  const overview = deliverables?.changeOverview
  const hasChanges = steps.length || overview?.dimensions.length || overview?.modules.length || overview?.verifications.length
  const hasSummary = Boolean(title || summary || highlights.length)
  return (
    <ChangeOverview overview={overview} steps={steps} reports={reports}>
      {children}
      {(hasSummary || metrics.length > 0) && (
        <section className="min-w-0 overflow-x-auto rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4 text-[13px] leading-6 [overflow-wrap:anywhere] [&_h1]:text-sm! [&_h2]:text-sm! [&_h3]:text-sm!">
          <h3 className="m-0 mb-2 text-sm font-semibold">{title && (brief || !summary.includes(title)) ? title : t(hasSummary ? 'resultPageSummaryTitle' : 'resultPageMetricsTitle')}</h3>
          {hasSummary && (brief || !summary
            ? <MarkdownText text={highlights.map(point => `- ${point}`).join('\n')} labels={labels} />
            : <MarkdownText text={summary} labels={labels} />)}
          {metrics.length > 0 && (
            <dl className={`m-0 grid min-w-0 grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-5 gap-y-1.5 leading-5 ${hasSummary ? 'mt-3 border-t border-(--dsw-alias-border-l3) pt-3' : ''}`} aria-label={t('resultPageMetricsTitle')}>
              {metrics.map((item, index) => (
                <div key={index} className="col-span-full grid grid-cols-subgrid items-baseline">
                  <dt className="text-(--dsw-alias-label-secondary)">{item.label}</dt>
                  <dd className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2 tabular-nums">
                    {item.before && <span className="text-(--dsw-alias-label-secondary)">{`${item.before} →`}</span>}
                    <strong className="font-semibold">{item.value}</strong>
                    {item.delta && <span className="text-xs text-(--dsw-alias-label-secondary)">{item.delta}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      )}
      {!hasSummary && !metrics.length && !hasChanges && !data.repositories.length && !reports && <Empty inline title={t('resultPageSummaryEmpty')} />}
    </ChangeOverview>
  )
}
