import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'

type RuleMatch = GetApiSupermeshTicketidResponse['ruleMatches'][number]

export function RuleMatches({ matches }: { matches: RuleMatch[] }): ReactNode {
  const { t } = useTranslation()
  if (!matches.length)
    return null
  return (
    <Section title={t('ruleMatchTitle')} meta={<span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{t('ruleMatchCount', { count: matches.length })}</span>}>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {matches.map((match, index) => (
          <li key={`${match.ruleId}-${match.triggerId}-${index}`} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-5">
            <time dateTime={match.at} className="shrink-0 tabular-nums text-(--dsw-alias-label-tertiary)">{new Date(match.at).toLocaleString()}</time>
            <span className="min-w-0 flex-1 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">{match.reason}</span>
          </li>
        ))}
      </ol>
    </Section>
  )
}
