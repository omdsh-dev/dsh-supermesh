import type { ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getApiSupermeshTicket } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { TasksIcon } from '@/client/components/icons'
import { Pagination } from '@/client/components/pagination'
import { keys } from '@/client/config/query-keys'
import { useDebouncedValue } from '@/client/hooks/use-debounced-value'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Filters } from '@/client/pages/ticket/components/filters'
import { Row } from '@/client/pages/ticket/components/row'
import { Summary } from '@/client/pages/ticket/components/summary'

export const TICKET_PAGE_SIZE = 8

export function Ticket(): ReactNode {
  const { t } = useTranslation()
  const filters = useStore(state => state.ticket.filters)
  const { resetTicketFilters } = useActions()
  const debouncedQuery = useDebouncedValue(filters.query.trim())
  const [page, setPage] = useState(1)
  // keep:effect Reset pagination back to page 1 whenever active ticket filters change.
  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, filters.channel, filters.projectId, filters.status, filters.hasPrOnly])

  const countFilters = {
    query: debouncedQuery || undefined,
    channel: filters.channel === 'all' ? undefined : filters.channel,
    projectId: filters.projectId === 'all' ? undefined : filters.projectId,
    hasPrOnly: filters.hasPrOnly ? 'true' : undefined,
  }
  const query = {
    ...countFilters,
    status: filters.status === 'all' ? undefined : filters.status,
  }
  const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined))
  const ticket = useQuery({
    queryKey: keys.ticketPage(page, TICKET_PAGE_SIZE, query),
    queryFn: () => getApiSupermeshTicket({ ...params, page: String(page), pageSize: String(TICKET_PAGE_SIZE) }),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  })
  const tickets = ticket.data?.data ?? []
  const total = ticket.data?.total ?? 0
  const queue = ticket.data?.queue
  const pageCount = Math.max(1, Math.ceil(total / TICKET_PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const error = ticket.error
  const loading = ticket.isLoading
  const refreshedAt = ticket.dataUpdatedAt ? new Date(ticket.dataUpdatedAt).toISOString() : null
  const filtered = Boolean(debouncedQuery || filters.channel !== 'all' || filters.projectId !== 'all' || filters.status !== 'all' || filters.hasPrOnly)

  let content: ReactNode
  if (error) {
    content = <p role="alert" className="m-0 px-4 py-6 text-xs text-(--dsw-alias-state-error-primary)">{error instanceof Error ? error.message : '任务列表加载失败'}</p>
  }
  else if (loading) {
    content = <p role="status" className="m-0 px-4 py-6 text-xs leading-5 text-(--dsw-alias-label-secondary)">正在载入任务列表…</p>
  }
  else if (total) {
    content = (
      <ul className="m-0 list-none p-0">
        {tickets.map(task => <Row key={task.id} task={task} refreshedAt={refreshedAt} className="px-4" queue={queue} />)}
      </ul>
    )
  }
  else {
    content = (
      <Empty
        className="!min-h-0 !gap-3 !py-6"
        title={t(filtered ? 'ticketFilteredEmpty' : 'overviewTasksEmpty')}
        description={t(filtered ? 'ticketFilteredEmptyDescription' : 'overviewTasksEmptyDescription')}
        icon={<TasksIcon width={24} height={24} />}
      >
        {filtered && <Button size="sm" variant="outline" onClick={resetTicketFilters}>{t('triggerReset')}</Button>}
      </Empty>
    )
  }

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('tabTickets')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-base leading-6 font-medium">{t('ticketTitle')}</h2>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('ticketListDescription')}</p>
        </div>
      </header>
      <Summary filters={countFilters} />
      <div className="flex flex-col gap-3">
        <Filters />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-(--dsw-alias-label-tertiary)">
          <span role="status">{t('ticketResultCount', { count: tickets.length, total })}</span>
          {queue && (
            <span>
              {`${t('ticketQueueOccupied', { running: queue.running, capacity: queue.capacity, reserved: queue.humanReservedSlots })} · ${t('ticketQueueLength', { queued: queue.queued })}`}
            </span>
          )}
        </div>
        <div className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
          {content}
        </div>
        {!error && !loading && total > 0 && <Pagination page={current} pageCount={pageCount} onChange={setPage} />}
      </div>
    </section>
  )
}
