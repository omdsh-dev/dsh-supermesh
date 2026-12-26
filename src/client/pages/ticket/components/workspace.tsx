import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { TicketViewMode } from '@/client/pages/ticket/model'
import { Button, SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId } from 'react'
import { getApiSupermeshTicketCount } from '@/client/apis'
import { MaximizeIcon, MinimizeIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useDebouncedValue } from '@/client/hooks/use-debounced-value'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { BoardColumn } from '@/client/pages/ticket/components/board-column'
import { Filters } from '@/client/pages/ticket/components/filters'
import { TicketListView } from '@/client/pages/ticket/components/list-view'
import { TicketSummary } from '@/client/pages/ticket/components/summary'

const BOARD_COLUMNS = [
  { status: 'queued', label: 'ticketBoardColQueued', color: 'var(--dsw-alias-label-tertiary)' },
  { status: 'running', label: 'ticketBoardColRunning', color: 'var(--dsw-alias-state-business-primary)' },
  { status: 'ready', label: 'ticketBoardColReady', color: 'var(--dsw-alias-state-warn-primary)' },
  { status: 'done', label: 'ticketBoardColDone', color: 'var(--dsw-alias-state-success-primary)' },
] as const

export function TicketWorkspace(): ReactNode {
  const { t } = useTranslation()
  const { filters, viewMode: storedViewMode, fullscreen } = useStore(state => state.ticket)
  const viewMode: TicketViewMode = storedViewMode === 'list' ? 'list' : 'board'
  const { setTicketViewMode, setTicketFullscreen } = useActions()
  const debouncedQuery = useDebouncedValue(filters.query.trim())
  const viewTabsId = useId().replaceAll(':', '')

  const viewTabs: [SegmentedTab<TicketViewMode>, SegmentedTab<TicketViewMode>] = [
    { value: 'board', label: t('ticketViewBoard'), id: `${viewTabsId}-board`, panelId: `${viewTabsId}-board-panel` },
    { value: 'list', label: t('ticketViewList'), id: `${viewTabsId}-list`, panelId: `${viewTabsId}-list-panel` },
  ]

  // keep:effect 全屏时监听 Escape 键退出全屏
  useEffect(() => {
    if (!fullscreen)
      return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape')
        setTicketFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen, setTicketFullscreen])

  const filterParams = Object.fromEntries(
    Object.entries({
      query: debouncedQuery || undefined,
      channel: filters.channel === 'all' ? undefined : filters.channel,
      projectId: filters.projectId === 'all' ? undefined : filters.projectId,
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )
  const listFilterParams: Record<string, string> = {
    ...filterParams,
    ...(!filters.showCancelled ? { excludeCancelled: 'true' } : {}),
    ...(filters.status === 'all' ? {} : { status: filters.status }),
  }
  const listFilterKey = JSON.stringify(listFilterParams)

  const counts = useQuery({
    queryKey: keys.ticketCountFiltered(filterParams),
    queryFn: ({ signal }) => getApiSupermeshTicketCount(filterParams, { signal }),
    refetchInterval: 4_000,
  })

  const sectionClass = fullscreen
    ? '@container supermesh-fullscreen-enter absolute inset-0 z-20 flex min-h-0 flex-col gap-4 overflow-hidden bg-(--dsw-alias-bg-layer-1) px-6 py-5'
    : viewMode === 'board'
      ? '@container flex min-h-0 min-w-0 flex-1 flex-col gap-4'
      : '@container flex min-w-0 flex-col gap-4 pb-10'

  const content = (
    <div
      id={`${viewTabsId}-${viewMode}-panel`}
      role="tabpanel"
      aria-labelledby={`${viewTabsId}-${viewMode}`}
      className={viewMode === 'board' ? 'min-h-0 min-w-0 flex-1' : fullscreen ? 'min-h-0 min-w-0 flex-1 overflow-y-auto pr-1' : 'min-w-0'}
    >
      <div key={viewMode} className={`${fullscreen ? '' : 'supermesh-view-enter'} ${viewMode === 'board' ? 'h-full' : ''} min-w-0`}>
        {viewMode === 'list'
          ? <TicketListView key={listFilterKey} filterParams={listFilterParams} />
          : (
              <div key={JSON.stringify(filterParams)} className="flex h-full gap-3.5 overflow-x-auto overflow-y-hidden pb-2">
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
                {filters.showCancelled && (
                  <BoardColumn
                    status="cancelled"
                    title={t('ticketBoardColCancelled')}
                    dotColor="var(--dsw-alias-label-dimmed)"
                    count={counts.data?.cancelled}
                    filterParams={filterParams}
                  />
                )}
              </div>
            )}
      </div>
    </div>
  )

  return (
    <section className={sectionClass} aria-label={t('tabTickets')}>
      <header className="flex flex-none flex-col gap-4">
        {!fullscreen && (
          <div>
            <h2 className="m-0 text-base leading-6 font-medium">{t(viewMode === 'board' ? 'ticketBoardTitle' : 'ticketTitle')}</h2>
            <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(viewMode === 'board' ? 'ticketBoardDescription' : 'ticketListDescription')}</p>
          </div>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <SegmentedTabs
            size="sm"
            value={viewMode}
            onChange={setTicketViewMode}
            items={viewTabs}
            label={t('ticketViewModeLabel')}
            className="w-fit shrink-0"
          />
          {!fullscreen && <Filters cancelledCount={counts.data?.cancelled} />}
          <Button
            className="supermesh-icon-button ml-auto"
            size="sm"
            variant="outline"
            title={t(fullscreen ? 'ticketExitFullscreen' : 'ticketFullscreen')}
            aria-label={t(fullscreen ? 'ticketExitFullscreen' : 'ticketFullscreen')}
            aria-pressed={fullscreen}
            onClick={() => setTicketFullscreen(!fullscreen)}
            icon={fullscreen ? <MinimizeIcon width={15} height={15} /> : <MaximizeIcon width={15} height={15} />}
          />
        </div>
      </header>

      {!fullscreen && viewMode === 'list' && counts.isLoading && (
        <p role="status" className="m-0 flex-none text-xs text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>
      )}

      {!fullscreen && viewMode === 'list' && counts.data && (
        <div className="flex-none">
          <TicketSummary counts={counts.data} />
        </div>
      )}

      {counts.error && (
        <p role="alert" className="m-0 flex-none text-xs text-(--dsw-alias-state-error-primary)">
          {counts.error instanceof Error ? counts.error.message : t('commonError')}
        </p>
      )}

      {content}
    </section>
  )
}
