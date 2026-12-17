import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { Empty } from '@/client/components/empty'
import { FollowupStateBadge, FollowupSummary } from '@/client/components/followup'
import { useTranslation } from '@/client/hooks/use-translation'
import { sanitizeChatText } from '@/utils/display'

export function Followups({ followups }: { followups: GetApiSupermeshTicketidResponse['followups'] }): ReactNode {
  const { t } = useTranslation()
  if (!followups.length)
    return <Empty inline title={t('ticketFollowupsEmpty')} />
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {followups.map(item => (
        <li key={item.id} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3 py-2.5">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-5 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">{sanitizeChatText(item.message)}</span>
            <FollowupStateBadge followup={item.followup} />
          </div>
          <FollowupSummary followup={item.followup} />
        </li>
      ))}
    </ul>
  )
}
