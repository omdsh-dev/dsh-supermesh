import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { Empty } from '@/client/components/empty'
import { IssueClosedIcon, IssueOpenIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { sourceHref } from '@/client/pages/trigger/model'
import { isOpaqueIdentifier, parseThreadTarget } from '@/utils/display'

export function Issues({ issues }: { issues: GetApiSupermeshTicketidResponse['topics'] }): ReactNode {
  const { t } = useTranslation()
  return (
    <Section title={t('ticketIssues')}>
      {issues.length
        ? (
            <ul className="m-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
              {issues.map((issue) => {
                const target = parseThreadTarget(issue)
                const ref = target.type === 'forge' ? `${target.symbol}${target.number}` : null
                const href = sourceHref(issue.channelId, issue.url ?? undefined)
                const Icon = issue.issueState === 'closed' ? IssueClosedIcon : IssueOpenIcon
                const state = t(issue.issueState === 'closed' ? 'ticketIssueClosed' : issue.issueState === 'open' ? 'ticketIssueOpen' : 'ticketIssueUnknown')
                const title = !issue.title || isOpaqueIdentifier(issue.title) ? t('ticketIssueUntitled') : issue.title.trim()
                const label = ref && !title.startsWith(ref) ? `${ref} ${title}` : title
                const content = (
                  <>
                    <span title={state} role="img" aria-label={state} className="mt-0.5 shrink-0">
                      <Icon aria-hidden="true" width={16} height={16} className={issue.issueState === 'closed' ? 'text-(--dsw-alias-state-done-primary)' : issue.issueState === 'open' ? 'text-(--dsw-alias-state-success-primary)' : 'text-(--dsw-alias-label-secondary)'} />
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
                  </>
                )
                return (
                  <li key={issue.id} className="py-2.5 text-[13px] leading-5 first:pt-0 last:pb-0">
                    {href
                      ? <a href={href} target="_blank" rel="noreferrer" className="flex w-fit items-start gap-2 font-medium text-inherit no-underline underline-offset-4 hover:text-(--dsw-alias-state-business-primary) hover:underline focus-visible:underline">{content}</a>
                      : <div className="flex items-start gap-2 font-medium">{content}</div>}
                    {(!ref || isOpaqueIdentifier(issue.title)) && (
                      <details className="mt-1 text-xs text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">
                        <summary className="w-fit cursor-pointer">{t('ticketTechnicalDetails')}</summary>
                        <code>{[issue.refId, isOpaqueIdentifier(issue.title) && issue.title].filter(Boolean).join(' · ')}</code>
                      </details>
                    )}
                  </li>
                )
              })}
            </ul>
          )
        : <Empty inline title={t('ticketIssuesEmpty')} />}
    </Section>
  )
}
