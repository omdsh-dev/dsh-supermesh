import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { ActivitySubTab } from '@/client/store'
import { SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Chat } from '@/client/pages/chat/page'
import { Trigger } from '@/client/pages/trigger/page'

export function Activity(): ReactNode {
  const { t } = useTranslation()
  const subTab = useStore(state => state.activity.subTab)
  const { setActivitySubTab } = useActions()
  const tabsId = useId().replaceAll(':', '')
  const tabs: [SegmentedTab<ActivitySubTab>, SegmentedTab<ActivitySubTab>] = [
    { value: 'trigger', label: t('tabTriggers'), id: `${tabsId}-trigger`, panelId: `${tabsId}-trigger-panel` },
    { value: 'chat', label: t('tabChats'), id: `${tabsId}-chat`, panelId: `${tabsId}-chat-panel` },
  ]

  return (
    <section className="@container flex min-w-0 flex-col gap-5" aria-label={t('tabActivity')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs
          size="sm"
          value={subTab}
          onChange={setActivitySubTab}
          items={tabs}
          label={t('activityViewsLabel')}
          className="w-fit"
        />
      </div>
      <div
        id={`${tabsId}-${subTab}-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-${subTab}`}
        className="min-w-0"
      >
        <div key={subTab} className="supermesh-view-enter min-w-0">
          {subTab === 'chat' ? <Chat /> : <Trigger />}
        </div>
      </div>
    </section>
  )
}
