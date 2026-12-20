import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshPending } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { ActivityCard } from '@/client/pages/overview/components/activity-card'
import { AskCard } from '@/client/pages/overview/components/ask-card'
import { BlockedCard } from '@/client/pages/overview/components/blocked-card'
import { ChannelCard } from '@/client/pages/overview/components/channel-card'
import { ReadyResultsCard } from '@/client/pages/overview/components/ready-results-card'
import { TaskCard } from '@/client/pages/overview/components/task-card'

export function Overview(): ReactNode {
  const { t } = useTranslation()
  const { go: navigate } = useActions()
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

      <BlockedCard />

      <section className="grid grid-cols-1 gap-4 @min-[800px]:grid-cols-3" aria-label={t('actionCenterRuntimeSummary')}>
        <ChannelCard onMore={() => navigate('channel')} />
        <ActivityCard onMore={() => navigate('trigger')} />
        <TaskCard onMore={() => navigate('ticket')} />
      </section>
    </div>
  )
}
