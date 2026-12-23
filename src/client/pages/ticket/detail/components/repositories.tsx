import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { GitBranchIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { REPO_STATUS_LABELS } from '@/client/pages/ticket/model'

const REPO_SOURCE_KEYS = {
  local: 'repoAddSourceLocal',
  clone: 'repoAddSourceClone',
  init: 'repoAddSourceInit',
} as const

export function Repositories({ repositories }: { repositories: GetApiSupermeshTicketidResponse['repositories'] }): ReactNode {
  const { t } = useTranslation()
  return (
    <Section title={t('ticketDetailRepositoriesTitle')} meta={repositories.length > 0 && <span className="text-xs text-(--dsw-alias-label-tertiary)">{repositories.length}</span>}>
      {repositories.length === 0
        ? <Empty inline title={t('ticketDetailRepositoriesEmpty')} />
        : (
            <ul className="m-0 flex list-none flex-col divide-y divide-(--dsw-alias-border-l3) p-0">
              {repositories.map((repo) => {
                const isNoChanges = repo.status === 'closed' && repo.mergeMethod === 'no_changes'
                const prUrl = repo.prUrl && /^https?:\/\//i.test(repo.prUrl) && URL.canParse(repo.prUrl) ? repo.prUrl : null
                return (
                  <li key={repo.repositoryId} className="flex min-w-0 flex-col gap-1.5 py-3 text-xs first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <GitBranchIcon width={13} height={13} className="shrink-0 text-(--dsw-alias-label-secondary)" />
                      <span className="font-medium">{repo.repositoryName}</span>
                      <span className="text-(--dsw-alias-label-secondary)">{t(REPO_SOURCE_KEYS[repo.sourceKind])}</span>
                      <span className="ml-auto inline-flex shrink-0 items-center gap-2">
                        <span className={repo.mergeError ? 'text-(--dsw-alias-state-error-primary)' : 'text-(--dsw-alias-label-secondary)'}>
                          {t(repo.mergeError ? 'ticketBoardMergeErrorBadge' : isNoChanges ? 'resultPageRepoNoChanges' : REPO_STATUS_LABELS[repo.status])}
                        </span>
                        {prUrl && (
                          <a href={prUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline">
                            <span>{t('overviewOpenPr')}</span>
                            <IconRightUpOutlineRegular size={12} aria-hidden="true" />
                          </a>
                        )}
                      </span>
                    </div>
                    {repo.branch && (
                      <span className="font-mono text-[11px] text-(--dsw-alias-label-secondary)" title={repo.branch}>
                        {repo.baseBranch ? `${repo.branch} → ${repo.baseBranch}` : repo.branch}
                      </span>
                    )}
                    {repo.mergeError && (
                      <span className="break-all font-mono text-[11px] text-(--dsw-alias-state-error-primary)">{repo.mergeError}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
    </Section>
  )
}
