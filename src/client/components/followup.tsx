import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { useTranslation } from '@/client/hooks/use-translation'

export type FollowupInfo = GetApiSupermeshTicketidResponse['followups'][number]['followup']

const STATE_KEYS = {
  'delivered': 'mailboxFollowupStateDelivered',
  'read': 'mailboxFollowupStateRead',
  'claimed': 'mailboxFollowupStateClaimed',
  'handed-back': 'mailboxFollowupStateHandedBack',
  'released': 'mailboxFollowupStateReleased',
  'returned': 'mailboxFollowupStateReturned',
  'context': 'mailboxFollowupStateContext',
  'resolved': 'mailboxFollowupStateResolved',
} as const satisfies Record<FollowupInfo['state'], string>

const RELATION_KEYS = {
  source: 'mailboxFollowupRelationSource',
  followed: 'mailboxFollowupRelationFollowed',
  context: 'mailboxFollowupRelationContext',
} as const satisfies Record<NonNullable<FollowupInfo['relation']>, string>

function stateColor(followup: FollowupInfo): string {
  return followup.needsAction
    ? 'text-(--dsw-alias-state-warn-primary)'
    : followup.state === 'claimed' || followup.state === 'read'
      ? 'text-(--dsw-alias-state-business-primary)'
      : 'text-(--dsw-alias-label-tertiary)'
}

function stateBorder(followup: FollowupInfo): string {
  return followup.needsAction
    ? 'border-(--dsw-alias-state-warn-primary)'
    : followup.state === 'claimed' || followup.state === 'read'
      ? 'border-(--dsw-alias-state-business-primary)'
      : 'border-(--dsw-alias-border-l2)'
}

export function FollowupStateBadge({ followup }: { followup: FollowupInfo }): ReactNode {
  const { t } = useTranslation()
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-px text-[11px] leading-4 font-medium ${stateBorder(followup)} ${stateColor(followup)}`}>
      {t(STATE_KEYS[followup.state])}
    </span>
  )
}

export function FollowupStateText({ followup }: { followup: FollowupInfo }): ReactNode {
  const { t } = useTranslation()
  return (
    <span className={`shrink-0 text-[11px] leading-4 ${stateColor(followup)}`}>
      {t(STATE_KEYS[followup.state])}
    </span>
  )
}

export function FollowupSummary({ followup }: { followup: FollowupInfo }): ReactNode {
  const { t } = useTranslation()
  const role = followup.ownerRole
    ? t(followup.ownerRole === 'orchestrator' ? 'mailboxFollowupRoleOrchestrator' : 'mailboxFollowupRoleManager')
    : null
  const owner = followup.owner?.role === 'manager' && followup.owner.ticketId
    ? `${followup.owner.ticketId} · ${role}`
    : followup.owner
      ? role
      : followup.owners.length
        ? `${t('mailboxFollowupPendingOwner')} · ${followup.owners.map(item => item.ticketId).join('、')}（${t('mailboxFollowupRoleManager')}）`
        : t('mailboxFollowupNone')
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
      <span className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">
        <span>{t('mailboxFollowupOwner')}</span>
        <span className="font-medium text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">{owner}</span>
      </span>
      <span className="whitespace-nowrap">{t(followup.read ? 'mailboxFollowupRead' : 'mailboxFollowupUnread')}</span>
      <span className="whitespace-nowrap">{t(followup.claimed ? 'mailboxFollowupClaimed' : 'mailboxFollowupUnclaimed')}</span>
      <span className={`whitespace-nowrap ${followup.needsAction ? 'font-medium text-(--dsw-alias-state-warn-primary)' : ''}`}>
        {t(followup.needsAction ? 'mailboxFollowupNeedsAction' : 'mailboxFollowupNoAction')}
      </span>
      {followup.relation && <span className="whitespace-nowrap">{t(RELATION_KEYS[followup.relation])}</span>}
    </div>
  )
}
