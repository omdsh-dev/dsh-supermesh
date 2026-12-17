import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { Empty } from '@/client/components/empty'
import { IssueClosedIcon, IssueOpenIcon } from '@/client/components/icons'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { sourceHref } from '@/client/pages/trigger/model'
import { parseThreadTarget } from '@/utils/display'

export function Issues({ issues }: { issues: GetApiSupermeshTicketidResponse['topics'] }): ReactNode {
  const { t } = useTranslation()
  const { openThread } = useActions()
  return (
    <Section
      title={t('ticketIssues')}
      meta={issues.length > 0 && (
        <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">
          {t('ticketSourceSubscription')}
          {' '}
          ·
          {' '}
          {issues.length}
        </span>
      )}
    >
      {issues.length
        ? (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {issues.map((issue) => {
                const target = parseThreadTarget(issue)
                const ref = target.type === 'forge' ? `#${target.number}` : issue.refId
                const href = sourceHref(issue.channelId, issue.url ?? undefined)
                const Icon = issue.issueState === 'closed' ? IssueClosedIcon : IssueOpenIcon
                return (
                  <li key={issue.id} className="flex items-start gap-2 text-[13px] leading-5 text-(--dsw-alias-label-secondary)">
                    <Icon aria-hidden="true" width={14} height={14} className="mt-0.5 shrink-0" />
                    {href ? <a href={href} target="_blank" rel="noreferrer" className="shrink-0 text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline">{ref}</a> : <span>{ref}</span>}
                    <button type="button" className="min-w-0 flex-1 cursor-pointer rounded-md border-0 bg-transparent p-0 text-left font-[inherit] text-inherit underline-offset-4 outline-none [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)" onClick={() => openThread(issue.id)}>{issue.title}</button>
                    <span className="shrink-0 text-xs leading-5">{t(issue.issueState === 'closed' ? 'ticketIssueClosed' : issue.issueState === 'open' ? 'ticketIssueOpen' : 'ticketIssueUnknown')}</span>
                  </li>
                )
              })}
            </ul>
          )
        : <Empty inline title={t('ticketIssuesEmpty')} />}
    </Section>
  )
}
