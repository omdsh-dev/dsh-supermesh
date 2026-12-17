import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshTrigger, getApiSupermeshTriggerDisposition } from '@/client/apis'
import { ActivityIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { ActivityChart } from '@/client/pages/overview/components/activity-chart'
import { SummaryCard } from '@/client/pages/overview/components/summary-card'

export function ActivityCard({ onMore }: { onMore: () => void }): ReactNode {
  const { t } = useTranslation()
  const triggerQuery = useQuery({ queryKey: keys.trigger, queryFn: () => getApiSupermeshTrigger(), refetchInterval: 30_000 })
  const traceQuery = useQuery({ queryKey: keys.triggerDisposition, queryFn: () => getApiSupermeshTriggerDisposition(), refetchInterval: 30_000 })
  const { data: triggers } = triggerQuery
  const isLoading = triggerQuery.isLoading || traceQuery.isLoading
  const error = triggerQuery.error ?? traceQuery.error
  const now = Date.now()
  const recent = (triggers ?? []).filter(trigger => Date.parse(trigger.at) >= now - 86400000 && Date.parse(trigger.at) <= now)
  const traceById = new Map((traceQuery.data ?? []).map(trace => [trace.triggerId, trace]))
  const filteredReasons = new Map<string, { reason: string, count: number }>()
  let filtered = 0
  for (const trigger of recent) {
    const admission = traceById.get(trigger.id)?.dispositions.filter(item => item.stage === 'admission').at(-1)
    if (!admission || admission.outcome === 'admitted')
      continue
    filtered++
    const key = `${admission.outcome}\u0000${admission.reason}`
    const current = filteredReasons.get(key)
    if (current)
      current.count++
    else
      filteredReasons.set(key, { reason: admission.reason, count: 1 })
  }
  const topReasons = [...filteredReasons.values()].sort((left, right) => right.count - left.count || left.reason.localeCompare(right.reason)).slice(0, 2)
  const metrics = { received: recent.length, filtered, rate: recent.filter(trigger => Date.parse(trigger.at) >= now - 3600000).length }
  return (
    <SummaryCard
      title={t('overviewReceived')}
      meta={t('overviewLastDay')}
      icon={<ActivityIcon width={18} height={18} className="shrink-0" />}
      actionLabel={t('overviewMoreActivity')}
      onMore={onMore}
      background={error ? undefined : <ActivityChart triggers={triggers ?? []} />}
    >
      {error
        ? <p role="alert" className="mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">{error instanceof Error ? error.message : '触发记录加载失败'}</p>
        : isLoading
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
                  {topReasons.length > 0 && (
                    <div className="flex flex-col gap-0.5 pt-0.5">
                      {topReasons.map(item => (
                        <div key={item.reason} className="flex gap-2">
                          <dt className="min-w-0 flex-1 text-[11px] leading-4 [overflow-wrap:anywhere]">{item.reason}</dt>
                          <dd className="shrink-0 tabular-nums text-[11px] leading-4">{`${item.count} ${t('overviewItems')}`}</dd>
                        </div>
                      ))}
                    </div>
                  )}
                </dl>
              </>
            )}
    </SummaryCard>
  )
}
