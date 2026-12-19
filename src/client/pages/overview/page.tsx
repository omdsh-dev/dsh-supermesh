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
import { TaskViewCard } from '@/client/pages/overview/components/task-view-card'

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

  return (
    <div className="@container flex flex-col gap-6 pb-10" aria-label={t('actionCenterTitle')}>
      <div className="grid grid-cols-1 gap-5 @min-[920px]:grid-cols-2">
        <AskCard
          asks={pendingAsks}
          loading={pending.isLoading}
          error={pending.error instanceof Error ? pending.error : null}
        />
        <ReadyResultsCard
          results={readyResults}
          loading={pending.isLoading}
          error={pending.error instanceof Error ? pending.error : null}
        />
      </div>

      <BlockedCard />

      <section className="flex flex-col gap-3" aria-label={t('actionCenterRuntimeSummary')}>
        <h3 className="m-0 text-xs font-medium text-(--dsw-alias-label-secondary)">{t('actionCenterRuntimeSummary')}</h3>
        <div className="grid grid-cols-1 gap-4 @min-[800px]:grid-cols-3">
          <ChannelCard onMore={() => navigate('channel')} />
          <ActivityCard onMore={() => navigate('trigger')} />
          <TaskCard onMore={() => navigate('ticket')} />
        </div>
      </section>

      <TaskViewCard />
    </div>
  )
}
