import type { ReactNode } from 'react'
import type { TicketBoardStatus } from '@/client/pages/ticket/model'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getApiSupermeshTicket } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { BoardCard } from '@/client/pages/ticket/components/board-card'

const PAGE_SIZE = 20

export function BoardColumn({
  status,
  title,
  dotColor,
  count,
  filterParams,
}: {
  status: TicketBoardStatus
  title: string
  dotColor: string
  count?: number
  filterParams: Record<string, string>
}): ReactNode {
  const { t } = useTranslation()
  const query = useInfiniteQuery({
    queryKey: keys.ticketBoardPages(status, PAGE_SIZE, filterParams),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => getApiSupermeshTicket({
      ...filterParams,
      status,
      page: String(pageParam),
      pageSize: String(PAGE_SIZE),
    }, { signal }),
    getNextPageParam: last => last.data.length > 0 && last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    refetchInterval: status === 'running' || status === 'queued' || status === 'ready' ? 4_000 : 30_000,
  })
  const pages = query.data?.pages ?? []
  const items = [...new Map(pages.flatMap(page => page.data.map(task => [task.id, task] as const))).values()]
  const total = pages.at(-1)?.total ?? count
  const remaining = total === undefined ? 0 : Math.max(0, total - items.length)
  const refreshedAt = query.dataUpdatedAt ? new Date(query.dataUpdatedAt).toISOString() : null

  return (
    <section
      className="flex min-h-0 w-[360px] flex-none flex-col gap-3 overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-3"
      aria-label={title}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-2 shrink-0 rounded-full" style={{ background: dotColor }} aria-hidden="true" />
          <h3 className="m-0 truncate text-xs leading-5 font-semibold text-(--dsw-alias-label-primary)">{title}</h3>
        </div>
        {total !== undefined && <Tag tone={status === 'ready' && total > 0 ? 'warning' : 'quiet'}>{total}</Tag>}
      </header>

      {query.error && (
        <p role="alert" className="m-0 rounded-xl border border-(--dsw-alias-state-error-primary)/40 px-3 py-2 text-xs text-(--dsw-alias-state-error-primary)">
          {query.error instanceof Error ? query.error.message : t('commonError')}
        </p>
      )}
      {query.isLoading && <p role="status" className="m-0 px-2 py-4 text-center text-xs text-(--dsw-alias-label-tertiary)">{t('commonLoading')}</p>}
      {query.isSuccess && items.length === 0 && (
        <p className="m-0 rounded-xl border border-dashed border-(--dsw-alias-border-l3) px-3 py-6 text-center text-xs text-(--dsw-alias-label-tertiary)">
          {t('ticketBoardEmptyColumn')}
        </p>
      )}
      {items.length > 0 && (
        <div className="-mr-2 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-y-contain pr-2 [&>*]:shrink-0">
          {items.map(task => <BoardCard key={task.id} task={task} refreshedAt={refreshedAt} />)}
          {query.hasNextPage && remaining > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={query.isFetching}
              onClick={() => void query.fetchNextPage({ cancelRefetch: false })}
            >
              {query.isFetchingNextPage ? t('commonLoading') : t('ticketBoardLoadMore', { count: remaining })}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
