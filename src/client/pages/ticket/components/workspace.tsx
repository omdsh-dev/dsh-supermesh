import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { TicketViewMode } from '@/client/pages/ticket/model'
import { Button, SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useId } from 'react'
import { getApiSupermeshTicketCount } from '@/client/apis'
import { MaximizeIcon, MinimizeIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useDebouncedValue } from '@/client/hooks/use-debounced-value'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Graph } from '@/client/pages/overview/components/graph'
import { StatusTag } from '@/client/pages/overview/components/status-tag'
import { BoardColumn } from '@/client/pages/ticket/components/board-column'
import { Filters } from '@/client/pages/ticket/components/filters'
import { TicketListView } from '@/client/pages/ticket/components/list-view'

const BOARD_COLUMNS = [
  { status: 'queued', label: 'ticketBoardColQueued', color: 'var(--dsw-alias-label-tertiary)' },
  { status: 'running', label: 'ticketBoardColRunning', color: 'var(--dsw-alias-state-business-primary)' },
  { status: 'ready', label: 'ticketBoardColReady', color: 'var(--dsw-alias-state-warn-primary)' },
  { status: 'done', label: 'ticketBoardColDone', color: 'var(--dsw-alias-state-success-primary)' },
] as const

export function TicketWorkspace(): ReactNode {
  const { t } = useTranslation()
  const { filters, viewMode, fullscreen } = useStore(state => state.ticket)
  const graphFullscreen = useStore(state => state.graph.fullscreen)
  const { setTicketViewMode, setTicketFullscreen, setGraphFullscreen } = useActions()
  const debouncedQuery = useDebouncedValue(filters.query.trim())
  const viewTabsId = useId().replaceAll(':', '')
  const isHierarchy = viewMode === 'hierarchy'
  const activeFullscreen = isHierarchy ? graphFullscreen : fullscreen

  const viewTabs: [SegmentedTab<TicketViewMode>, SegmentedTab<TicketViewMode>, SegmentedTab<TicketViewMode>] = [
    { value: 'hierarchy', label: t('ticketViewHierarchy'), id: `${viewTabsId}-hierarchy`, panelId: `${viewTabsId}-hierarchy-panel` },
    { value: 'board', label: t('ticketViewBoard'), id: `${viewTabsId}-board`, panelId: `${viewTabsId}-board-panel` },
    { value: 'list', label: t('ticketViewList'), id: `${viewTabsId}-list`, panelId: `${viewTabsId}-list-panel` },
  ]

  // keep:effect 全屏时监听 Escape 键退出全屏
  useEffect(() => {
    if (isHierarchy || !fullscreen)
      return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape')
        setTicketFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isHierarchy, fullscreen, setTicketFullscreen])

  const filterParams = Object.fromEntries(
    Object.entries({
      query: debouncedQuery || undefined,
      channel: filters.channel === 'all' ? undefined : filters.channel,
      projectId: filters.projectId === 'all' ? undefined : filters.projectId,
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )
  const filterKey = JSON.stringify(filterParams)

  const counts = useQuery({
    queryKey: keys.ticketCountFiltered(filterParams),
    queryFn: () => getApiSupermeshTicketCount(filterParams),
    enabled: !isHierarchy,
    refetchInterval: 4_000,
    placeholderData: keepPreviousData,
  })

  const toggleFullscreen = (): void => {
    if (isHierarchy)
      setGraphFullscreen(!graphFullscreen)
    else
      setTicketFullscreen(!fullscreen)
  }

  const sectionClass = !isHierarchy && fullscreen
    ? '@container supermesh-fullscreen-enter absolute inset-0 z-20 flex min-h-0 flex-col gap-4 overflow-hidden bg-(--dsw-alias-bg-layer-1) px-6 py-5'
    : isHierarchy && graphFullscreen
      ? 'flex min-w-0 flex-col gap-4 pb-10'
      : '@container flex min-w-0 flex-col gap-4 pb-10'

  const content = (
    <div
      id={`${viewTabsId}-${viewMode}-panel`}
      role="tabpanel"
      aria-labelledby={`${viewTabsId}-${viewMode}`}
      className="min-w-0"
    >
      <div key={viewMode} className={activeFullscreen ? 'min-w-0' : 'supermesh-view-enter min-w-0'}>
        {isHierarchy
          ? <Graph />
          : viewMode === 'list'
            ? <TicketListView key={filterKey} filterParams={filterParams} showCancelled={filters.showCancelled} />
            : (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3.5 overflow-x-auto pb-2 @min-[1120px]:grid @min-[1120px]:grid-cols-4 @min-[1120px]:overflow-x-visible">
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
                </div>
              )}
      </div>
    </div>
  )

  return (
    <section className={sectionClass} aria-label={t('tabTickets')}>
      <header className="flex flex-none flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          size="sm"
          value={viewMode}
          onChange={setTicketViewMode}
          items={viewTabs}
          label={t('ticketViewModeLabel')}
          className="w-fit shrink-0"
        />
        <div className="flex items-center gap-2">
          <StatusTag />
          <Button
            size="sm"
            variant="outline"
            title={t(activeFullscreen ? 'ticketExitFullscreen' : 'ticketFullscreen')}
            aria-label={t(activeFullscreen ? 'ticketExitFullscreen' : 'ticketFullscreen')}
            aria-pressed={activeFullscreen}
            onClick={toggleFullscreen}
            icon={activeFullscreen ? <MinimizeIcon width={15} height={15} /> : <MaximizeIcon width={15} height={15} />}
          />
        </div>
      </header>

      {!isHierarchy && (
        <div className="flex-none">
          <Filters cancelledCount={counts.data?.cancelled} />
        </div>
      )}

      {!isHierarchy && counts.error && (
        <p role="alert" className="m-0 flex-none text-xs text-(--dsw-alias-state-error-primary)">
          {counts.error instanceof Error ? counts.error.message : t('commonError')}
        </p>
      )}

      {!isHierarchy && fullscreen
        ? <div className="min-h-0 flex-1 overflow-y-auto pr-1">{content}</div>
        : content}
    </section>
  )
}
