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

export const COMPACT_CHIP = 'inline-flex h-5 min-w-0 max-w-full items-center gap-1 rounded-md bg-(--dsw-alias-card-fill) px-1.5 text-[11px] leading-4 font-medium text-(--dsw-alias-label-primary)'

export function PrStatus({ prSummary, compact = false }: { prSummary: Pick<GetApiSupermeshTicketidResponse['prSummary'], 'prUrl' | 'prState' | 'ciState'>, compact?: boolean }): ReactNode {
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
  const pull = target.type === 'forge' && target.kind === 'pull' ? target : null
  const ref = pull ? `${compact ? pull.repo : pull.symbol === '!' ? 'MR ' : 'PR '}${pull.symbol}${pull.number}` : 'PR'
  const description = [ref, label ? t(label) : '', prSummary.ciState ? `CI ${t(CHECKS[prSummary.ciState])}` : ''].filter(Boolean).join(' · ')
  return (
    <a href={prSummary.prUrl} target="_blank" rel="noreferrer" aria-label={compact ? ref : t('overviewOpenPr')} aria-description={description} title={description} className={`${COMPACT_CHIP} shrink-0 cursor-pointer no-underline outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) active:bg-(--dsw-alias-interactive-bg-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)`}>
      <Icon width={12} height={12} className="shrink-0" style={{ color }} />
      <span className="truncate tabular-nums">{ref}</span>
      {!compact && label && <span className={blocked ? 'text-(--dsw-alias-state-warn-primary)' : 'font-normal text-(--dsw-alias-label-secondary)'}>{t(label)}</span>}
    </a>
  )
}
