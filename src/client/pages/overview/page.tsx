import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { OverviewView } from '@/client/types'
import { SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { getApiSupermeshPending } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { ActivityCard } from '@/client/pages/overview/components/activity-card'
import { AskCard } from '@/client/pages/overview/components/ask-card'
import { BlockedCard } from '@/client/pages/overview/components/blocked-card'
import { ChannelCard } from '@/client/pages/overview/components/channel-card'
import { Graph } from '@/client/pages/overview/components/graph'
import { ReadyResultsCard } from '@/client/pages/overview/components/ready-results-card'
import { StatusTag } from '@/client/pages/overview/components/status-tag'
import { TaskCard } from '@/client/pages/overview/components/task-card'

export function Overview(): ReactNode {
  const { t } = useTranslation()
  const view = useStore(state => state.overview.view)
  const { go: navigate, setOverviewView } = useActions()
  const tabsId = useId().replaceAll(':', '')
  const tabs: [SegmentedTab<OverviewView>, SegmentedTab<OverviewView>] = [
    { value: 'needs-action', label: t('overviewNeedsAction'), id: `${tabsId}-needs-action`, panelId: `${tabsId}-needs-action-panel` },
    { value: 'hierarchy', label: t('overviewHierarchy'), id: `${tabsId}-hierarchy`, panelId: `${tabsId}-hierarchy-panel` },
  ]
  const pending = useQuery({
    queryKey: keys.pending,
    queryFn: () => getApiSupermeshPending(),
    refetchInterval: 15_000,
  })
  const pendingAsks = pending.data?.pendingAsks ?? []
  const readyResults = pending.data?.readyResults ?? []
  const hasAsks = pendingAsks.length > 0
  const hasResults = readyResults.length > 0
  const pendingError = pending.error instanceof Error
    ? pending.error
    : pending.error
      ? new Error(String(pending.error))
      : null

  return (
    <div className="@container flex flex-col gap-5 pb-10" aria-label={t('actionCenterTitle')}>
      <section className="grid grid-cols-1 gap-4 @min-[800px]:grid-cols-3" aria-label={t('actionCenterRuntimeSummary')}>
        <ChannelCard onMore={() => navigate('channel')} />
        <ActivityCard onMore={() => navigate('trigger')} />
        <TaskCard onMore={() => navigate('ticket')} />
      </section>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          size="sm"
          value={view}
          onChange={setOverviewView}
          items={tabs}
          label={t('overviewTaskViews')}
          className="w-fit shrink-0"
        />
        <StatusTag />
      </header>

      <div
        id={`${tabsId}-${view}-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-${view}`}
        tabIndex={0}
        className="flex min-w-0 flex-col gap-5 rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)"
      >
        {view === 'hierarchy'
          ? <Graph />
          : (
              <>
                {pendingError && (
                  <p role="alert" className="m-0 rounded-xl border border-(--dsw-alias-state-error-primary)/40 bg-(--dsw-alias-state-error-primary)/5 px-3.5 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                    {pendingError.message || t('commonError')}
                  </p>
                )}

                {pending.isLoading && !pending.data && (
                  <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">
                    {t('commonLoading')}
                  </p>
                )}

                {(hasAsks || hasResults) && (
                  <div className={`grid grid-cols-1 gap-4 ${hasAsks && hasResults ? '@min-[920px]:grid-cols-2' : ''}`}>
                    {hasAsks && (
                      <AskCard
                        asks={pendingAsks}
                        loading={pending.isLoading}
                        error={pendingError}
                      />
                    )}
                    {hasResults && (
                      <ReadyResultsCard
                        results={readyResults}
                        loading={pending.isLoading}
                        error={pendingError}
                      />
                    )}
                  </div>
                )}

                <BlockedCard showEmpty={pending.isSuccess && !hasAsks && !hasResults} />
              </>
            )}
      </div>
    </div>
  )
}
