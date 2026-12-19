import type { ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getApiSupermeshTicketCount } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useDebouncedValue } from '@/client/hooks/use-debounced-value'
import { useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { BoardColumn } from '@/client/pages/ticket/components/board-column'
import { Filters } from '@/client/pages/ticket/components/filters'

const BOARD_COLUMNS = [
  { status: 'queued', label: 'ticketBoardColQueued', color: 'var(--dsw-alias-label-tertiary)' },
  { status: 'running', label: 'ticketBoardColRunning', color: 'var(--dsw-alias-state-business-primary)' },
  { status: 'ready', label: 'ticketBoardColReady', color: 'var(--dsw-alias-state-warn-primary)' },
  { status: 'done', label: 'ticketBoardColDone', color: 'var(--dsw-alias-state-success-primary)' },
] as const

export function Ticket(): ReactNode {
  const { t } = useTranslation()
  const filters = useStore(state => state.ticket.filters)
  const debouncedQuery = useDebouncedValue(filters.query.trim())

  const filterParams = Object.fromEntries(
    Object.entries({
      query: debouncedQuery || undefined,
      channel: filters.channel === 'all' ? undefined : filters.channel,
      projectId: filters.projectId === 'all' ? undefined : filters.projectId,
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )

  const counts = useQuery({
    queryKey: keys.ticketCountFiltered(filterParams),
    queryFn: () => getApiSupermeshTicketCount(filterParams),
    refetchInterval: 20_000,
    placeholderData: keepPreviousData,
  })

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('tabTickets')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-base leading-6 font-medium">{t('ticketBoardTitle')}</h2>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('ticketBoardDescription')}</p>
        </div>
      </header>

      <Filters cancelledCount={counts.data?.cancelled} />

      {counts.error && (
        <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
          {counts.error instanceof Error ? counts.error.message : t('commonError')}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 @min-[680px]:grid-cols-2 @min-[1020px]:grid-cols-4">
        {BOARD_COLUMNS.map(column => (
          <BoardColumn
            key={column.status}
            status={column.status}
            title={t(column.label)}
            dotColor={column.color}
            count={counts.data?.[column.status]}
            filterParams={filterParams}
          />
        ))}
      </div>

      {filters.showCancelled && (
        <BoardColumn
          status="cancelled"
          title={t('ticketBoardColCancelled')}
          dotColor="var(--dsw-alias-label-dimmed)"
          count={counts.data?.cancelled}
          filterParams={filterParams}
        />
      )}
    </section>
  )
}
