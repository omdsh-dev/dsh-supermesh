import type { ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshTicket } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { TasksIcon } from '@/client/components/icons'
import { Pagination } from '@/client/components/pagination'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { Row } from '@/client/pages/ticket/components/row'

const PAGE_SIZE = 20

export function TicketListView({
  filterParams,
  showCancelled,
}: {
  filterParams: Record<string, string>
  showCancelled: boolean
}): ReactNode {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)

  const query = useQuery({
    queryKey: keys.ticketPage(page, PAGE_SIZE, filterParams),
    queryFn: () => getApiSupermeshTicket({
      ...filterParams,
      page: String(page),
      pageSize: String(PAGE_SIZE),
    }),
    refetchInterval: 4_000,
    placeholderData: keepPreviousData,
  })

  if (query.error) {
    return (
      <p role="alert" className="m-0 rounded-xl border border-(--dsw-alias-state-error-primary)/40 px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
        {query.error instanceof Error ? query.error.message : t('commonError')}
      </p>
    )
  }

  if (query.isLoading && !query.data) {
    return <p role="status" className="m-0 py-6 text-center text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('commonLoading')}</p>
  }

  const rawItems = query.data?.data ?? []
  const items = showCancelled ? rawItems : rawItems.filter(item => item.status !== 'cancelled')
  const total = query.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const refreshedAt = query.dataUpdatedAt ? new Date(query.dataUpdatedAt).toISOString() : null

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0
        ? (
            <Empty
              title={t('overviewTasksEmpty')}
              description={t('overviewTasksEmptyDescription')}
              icon={<TasksIcon width={28} height={28} />}
            />
          )
        : (
            <ul className="m-0 list-none overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-0">
              {items.map(task => (
                <Row key={task.id} task={task} refreshedAt={refreshedAt} queue={query.data?.queue} />
              ))}
            </ul>
          )}
      <Pagination page={page} pageCount={pageCount} onChange={setPage} />
    </div>
  )
}
