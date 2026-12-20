import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshTriggerStats } from '@/client/apis'
import { ActivityIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { ActivityChart } from '@/client/pages/overview/components/activity-chart'
import { SummaryCard } from '@/client/pages/overview/components/summary-card'

export function ActivityCard({ onMore }: { onMore: () => void }): ReactNode {
  const { t } = useTranslation()
  const statsQuery = useQuery({ queryKey: keys.triggerStats, queryFn: () => getApiSupermeshTriggerStats(), refetchInterval: 30_000 })
  const stats = statsQuery.data
  const metrics = { received: stats?.received ?? 0, filtered: stats?.filtered ?? 0, rate: stats?.rate ?? 0 }
  return (
    <SummaryCard
      title={t('overviewReceived')}
      meta={t('overviewLastDay')}
      icon={<ActivityIcon width={18} height={18} className="shrink-0" />}
      actionLabel={t('overviewMoreActivity')}
      onMore={onMore}
      background={statsQuery.error ? undefined : <ActivityChart buckets={stats?.buckets ?? []} />}
    >
      {statsQuery.error
        ? <p role="alert" className="mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">{statsQuery.error instanceof Error ? statsQuery.error.message : '触发记录加载失败'}</p>
        : statsQuery.isLoading
          ? <p role="status" className="mt-auto text-xs leading-5 text-(--dsw-alias-label-tertiary)">加载中…</p>
          : (
              <>
                <p aria-label={`${t('overviewReceived')} ${metrics.rate}${t('overviewPerHour')}`} className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-[32px] leading-10 font-semibold tracking-tight">{metrics.rate}</span>
                  <span className="text-sm text-(--dsw-alias-label-secondary)">{t('overviewPerHour')}</span>
                </p>
                <dl className="mt-auto flex flex-col gap-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                  <div className="flex gap-2">
                    <dt>{t('overviewTotalMessages')}</dt>
                    <dd className="tabular-nums">{`${metrics.received} ${t('overviewItems')}`}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt>{t('overviewFiltered')}</dt>
                    <dd className="tabular-nums">{`${metrics.filtered} ${t('overviewItems')}`}</dd>
                  </div>
                </dl>
              </>
            )}
    </SummaryCard>
  )
}
