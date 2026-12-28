import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { OverviewView } from '@/client/types'
import { Button, Modal, SegmentedTabs, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { getApiSupermeshPending, getApiSupermeshProcessing, postApiSupermeshProcessing } from '@/client/apis'
import { formatActionError } from '@/client/components/action-error'
import { keys } from '@/client/config/query-keys'
import { refreshTickets } from '@/client/config/refresh'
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
  const client = useQueryClient()
  const view = useStore(state => state.overview.view)
  const { go: navigate, setOverviewView } = useActions()
  const tabsId = useId().replaceAll(':', '')
  const tabs: [SegmentedTab<OverviewView>, SegmentedTab<OverviewView>] = [
    { value: 'needs-action', label: t('overviewNeedsAction'), id: `${tabsId}-needs-action`, panelId: `${tabsId}-needs-action-panel` },
    { value: 'hierarchy', label: t('overviewHierarchy'), id: `${tabsId}-hierarchy`, panelId: `${tabsId}-hierarchy-panel` },
  ]
  const pending = useQuery({
    queryKey: keys.pending,
    queryFn: ({ signal }) => getApiSupermeshPending({ signal, cache: 'no-store' }),
    refetchOnMount: 'always',
    refetchInterval: 15_000,
  })
  const pendingAsks = pending.data?.pendingAsks ?? []
  const readyResults = pending.data?.readyResults ?? []
  const pendingError = pending.error instanceof Error
    ? pending.error
    : pending.error
      ? new Error(String(pending.error))
      : null
  const processing = useQuery({
    queryKey: keys.processing,
    queryFn: ({ signal }) => getApiSupermeshProcessing({ signal }),
    refetchOnMount: 'always',
    refetchInterval: 15_000,
  })
  const [confirmingPause, setConfirmingPause] = useState(false)
  const [processingReceipt, setProcessingReceipt] = useState<string | null>(null)
  const paused = Boolean(processing.data?.paused)
  const toggleProcessing = useMutation({
    mutationFn: () => postApiSupermeshProcessing({ paused: !paused }),
    onSuccess: (result) => {
      setConfirmingPause(false)
      setProcessingReceipt(result.paused
        ? t('processingPausedReceipt')
        : t('processingResumedReceipt', { count: result.resumedTriggers }))
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.processing }),
        refreshTickets(client),
      ])
    },
  })

  return (
    <div className="@container flex flex-col gap-5 pb-10" aria-label={t('actionCenterTitle')}>
      <section className="grid grid-cols-1 gap-4 @min-[800px]:grid-cols-3" aria-label={t('actionCenterRuntimeSummary')}>
        <ChannelCard onMore={() => navigate('channel')} />
        <ActivityCard onMore={() => navigate('trigger')} />
        <TaskCard onMore={() => navigate('ticket')} />
      </section>

      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-4 py-3" aria-label={t('processingControl')}>
        <Tag tone={paused ? 'warning' : 'success'} className="shrink-0">{t(paused ? 'processingPaused' : 'processingRunning')}</Tag>
        <span className="min-w-0 flex-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('processingHint')}</span>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0"
          disabled={!processing.data || toggleProcessing.isPending || processing.isLoading}
          onClick={() => {
            toggleProcessing.reset()
            setProcessingReceipt(null)
            setConfirmingPause(true)
          }}
        >
          {t(toggleProcessing.isPending ? (paused ? 'processingResuming' : 'processingPausing') : (paused ? 'processingResume' : 'processingPause'))}
        </Button>
      </section>
      {processing.error && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{formatActionError(processing.error, t)}</p>}
      {processingReceipt && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-state-success-primary)">{processingReceipt}</p>}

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

                <div className="grid grid-cols-1 items-start gap-4 @min-[920px]:grid-cols-2">
                  <AskCard
                    asks={pendingAsks}
                    loading={pending.isLoading}
                    error={pendingError}
                  />
                  <ReadyResultsCard
                    results={readyResults}
                    loading={pending.isLoading}
                    error={pendingError}
                  />
                </div>

                <BlockedCard />
              </>
            )}
      </div>
      <Modal
        open={confirmingPause}
        onClose={() => !toggleProcessing.isPending && setConfirmingPause(false)}
        title={t(paused ? 'processingResumeTitle' : 'processingPauseTitle')}
        closeLabel={t('processingDismiss')}
        description={t(paused ? 'processingResumeDescription' : 'processingPauseDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={toggleProcessing.isPending} onClick={() => setConfirmingPause(false)}>{t('processingDismiss')}</Button>
            <Button
              variant="primary"
              disabled={toggleProcessing.isPending}
              onClick={() => toggleProcessing.mutate()}
            >
              {t(toggleProcessing.isPending ? (paused ? 'processingResuming' : 'processingPausing') : (paused ? 'processingResume' : 'processingPause'))}
            </Button>
          </>
        )}
      >
        {toggleProcessing.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{formatActionError(toggleProcessing.error, t)}</p>}
      </Modal>
    </div>
  )
}
