import type { ReactNode } from 'react'
import type { TicketStatusFilter } from '@/client/pages/ticket/model'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getApiSupermeshTicketCount } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

export interface TicketFiltersForCount {
  query?: string
  channel?: string
  projectId?: string
  hasPrOnly?: string
}

export function Summary({ filters }: { filters: TicketFiltersForCount }): ReactNode {
  const { t } = useTranslation()
  const { setTicketFilters } = useActions()
  const selected = useStore(state => state.ticket.filters.status)
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''))
  const counts = useQuery({
    queryKey: keys.ticketCountFiltered(params),
    queryFn: () => getApiSupermeshTicketCount(params),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  })
  const data = counts.data
  const cards: { value: TicketStatusFilter, label: string, count: number, color: string }[] = [
    { value: 'all', label: t('ticketSummaryAll'), count: data?.all ?? 0, color: 'var(--dsw-alias-label-primary)' },
    { value: 'in_progress', label: t('overviewInProgress'), count: data?.inProgress ?? 0, color: 'var(--dsw-alias-state-business-primary)' },
    { value: 'completed', label: t('overviewCompleted'), count: data?.completed ?? 0, color: 'var(--dsw-alias-state-success-primary)' },
    { value: 'blocked', label: t('overviewBlocked'), count: data?.blocked ?? 0, color: 'var(--dsw-alias-state-error-primary)' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 @min-[740px]:grid-cols-4" role="group" aria-label={t('ticketSummary')}>
      {cards.map(card => (
        <button key={card.value} type="button" aria-pressed={selected === card.value} onClick={() => setTicketFilters({ status: card.value })} className={`flex min-w-0 cursor-pointer flex-col gap-2 rounded-2xl border bg-(--dsw-alias-bg-layer-1) px-4 py-3.5 text-left outline-none transition-colors hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${selected === card.value ? 'border-(--dsw-alias-state-business-primary)' : 'border-(--dsw-alias-border-l3)'}`}>
          <span className="flex items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            <span className="size-1.5 rounded-full" style={{ background: card.color }} />
            {card.label}
          </span>
          <span className="text-[26px] leading-8 font-semibold tracking-tight tabular-nums">
            {card.count}
            <span className="ml-2 text-xs font-normal text-(--dsw-alias-label-tertiary)">{t('ticketItemsUnit')}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
