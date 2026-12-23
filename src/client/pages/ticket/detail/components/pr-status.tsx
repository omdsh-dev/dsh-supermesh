import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { PullRequestClosedIcon, PullRequestIcon, PullRequestMergedIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'
import { parseThreadTarget } from '@/utils/display'

const CHECKS = {
  passing: 'resultPageVerifyStatusPassed',
  failing: 'resultPageVerifyStatusFailed',
  running: 'ticketStatusRunning',
  pending: 'resultPageStepStatusPending',
} as const

export function PrStatus({ prSummary }: { prSummary: Pick<GetApiSupermeshTicketidResponse['prSummary'], 'prUrl' | 'prState' | 'ciState'> }): ReactNode {
  const { t } = useTranslation()
  if (!prSummary.prUrl || !/^https?:\/\//i.test(prSummary.prUrl) || !URL.canParse(prSummary.prUrl))
    return null
  const blocked = prSummary.prState === 'open' && prSummary.ciState === 'failing'
  const appearance = {
    open: { Icon: PullRequestIcon, color: 'var(--dsw-alias-state-success-primary)', label: 'ticketPrOpen' },
    blocked: { Icon: PullRequestIcon, color: 'var(--dsw-alias-state-warn-primary)', label: 'ticketPrBlocked' },
    merged: { Icon: PullRequestMergedIcon, color: 'var(--dsw-alias-state-done-primary)', label: 'ticketPrMerged' },
    closed: { Icon: PullRequestClosedIcon, color: 'var(--dsw-alias-state-error-primary)', label: 'ticketPrClosed' },
    unknown: { Icon: PullRequestIcon, color: 'var(--dsw-alias-label-tertiary)', label: null },
  } as const
  const { Icon, color, label } = appearance[blocked ? 'blocked' : prSummary.prState ?? 'unknown']
  const target = parseThreadTarget({ url: prSummary.prUrl })
  const ref = target.type === 'forge' && target.kind === 'pull' ? `${target.symbol === '!' ? 'MR' : 'PR'} ${target.symbol}${target.number}` : 'PR'
  const description = [ref, label ? t(label) : '', prSummary.ciState ? `CI ${t(CHECKS[prSummary.ciState])}` : ''].filter(Boolean).join(' · ')
  return (
    <a href={prSummary.prUrl} target="_blank" rel="noreferrer" aria-label={t('overviewOpenPr')} aria-description={description} title={description} className="inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-(--dsw-alias-card-fill) px-1.5 text-[11px] leading-4 font-medium text-(--dsw-alias-label-primary) no-underline outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) active:bg-(--dsw-alias-interactive-bg-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)">
      <Icon width={12} height={12} style={{ color }} />
      <span className="tabular-nums">{ref}</span>
      {label && <span className={blocked ? 'text-(--dsw-alias-state-warn-primary)' : 'font-normal text-(--dsw-alias-label-secondary)'}>{t(label)}</span>}
    </a>
  )
}
