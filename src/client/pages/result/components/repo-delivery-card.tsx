import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, IconRightUpOutlineRegular, SegmentedControl, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { GitBranchIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'

export type MergeMethod = 'merge' | 'squash' | 'pr'
export type ResultRepoItem = GetApiSupermeshTicketidResultResponse['repositories'][number]

export interface RepoConflictState {
  conflict: boolean
  conflictFiles: string[]
  error: string | null
}

const REPO_STATUS_META = {
  pending: { label: 'resultPageRepoStatusPending', tone: 'quiet' },
  ready: { label: 'resultPageRepoStatusReady', tone: 'warning' },
  merged: { label: 'resultPageRepoStatusMerged', tone: 'success' },
  closed: { label: 'resultPageRepoStatusClosed', tone: 'quiet' },
  rejected: { label: 'resultPageRepoStatusRejected', tone: 'danger' },
} as const

const METHOD_LABELS: Record<MergeMethod, 'resultPageMergeMethodSquash' | 'resultPageMergeMethodMerge' | 'resultPageMergeMethodPr'> = {
  squash: 'resultPageMergeMethodSquash',
  merge: 'resultPageMergeMethodMerge',
  pr: 'resultPageMergeMethodPr',
}

export function RepoDeliveryCard({
  repo,
  isTask = false,
  ticketClosed,
  merging,
  resolving,
  conflictState,
  onMerge,
  onResolveConflict,
}: {
  repo: ResultRepoItem
  isTask?: boolean
  ticketClosed: boolean
  merging: boolean
  resolving: boolean
  conflictState?: RepoConflictState
  onMerge: (repositoryId: string, method: MergeMethod) => void
  onResolveConflict: (repositoryId: string, conflictFiles: string[], errorText: string | null) => void
}): ReactNode {
  const { t } = useTranslation()
  const controlId = useId()
  const methods: MergeMethod[] = repo.availableMergeMethods.length > 0 ? repo.availableMergeMethods : ['squash', 'merge']
  const defaultMethod: MergeMethod = methods.includes('pr') ? 'pr' : methods.includes('squash') ? 'squash' : methods[0]!
  const [selectedMethod, setSelectedMethod] = useState<MergeMethod>(defaultMethod)
  const [diffExpanded, setDiffExpanded] = useState(false)
  const effectiveMethod = methods.includes(selectedMethod) ? selectedMethod : defaultMethod

  const statusMeta = REPO_STATUS_META[repo.status]
  const prUrl = repo.prUrl && /^https?:\/\//i.test(repo.prUrl) ? repo.prUrl : null
  const isNoChanges = (repo.status === 'closed' && repo.mergeMethod === 'no_changes')
    || (!repo.diff.error && repo.diff.filesChanged === 0 && repo.diff.aheadCommits === 0 && !repo.diff.uncommittedChanges && !prUrl && repo.status !== 'pending')
  const canMerge = !isTask && !isNoChanges && !ticketClosed && repo.status !== 'merged' && repo.status !== 'closed'
  const isPrDelivery = Boolean(prUrl || repo.availableMergeMethods.includes('pr'))
  const hasDiffSummary = repo.diff.filesChanged > 0 || repo.diff.aheadCommits > 0
  const conflictFiles = conflictState?.conflictFiles ?? []
  const errorText = conflictState?.error ?? repo.mergeError
  const hasConflictOrError = Boolean(conflictState?.conflict || conflictFiles.length > 0 || errorText)

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <GitBranchIcon width={14} height={14} className="shrink-0 text-(--dsw-alias-label-secondary)" />
          <span className="text-[13px] font-semibold text-(--dsw-alias-label-primary)">{repo.repositoryName}</span>
          <Tag tone={isPrDelivery ? 'info' : 'neutral'} className="px-1.5! py-0! text-[10px]! leading-4!">
            {t(isPrDelivery ? 'resultPageRepoKindPr' : 'resultPageRepoKindLocal')}
          </Tag>
          {repo.branch && (
            <span className="truncate font-mono text-[11px] text-(--dsw-alias-label-secondary)">
              {repo.baseBranch ? `${repo.branch} → ${repo.baseBranch}` : repo.branch}
            </span>
          )}
          <Tag tone={statusMeta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">
            {t(isNoChanges ? 'resultPageRepoNoChanges' : statusMeta.label)}
          </Tag>
          {prUrl && (
            <a
              href={prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline"
            >
              <span>{t('overviewOpenPr')}</span>
              <IconRightUpOutlineRegular size={12} />
            </a>
          )}
        </div>

        {canMerge && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {methods.length > 1 && (
              <SegmentedControl
                id={`${controlId}-method`}
                label={t('resultPageMergeRepo')}
                value={effectiveMethod}
                onChange={value => setSelectedMethod(value as MergeMethod)}
                options={methods.map(method => ({ value: method, label: t(METHOD_LABELS[method]) }))}
              />
            )}
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={merging || resolving}
              onClick={() => onMerge(repo.repositoryId, effectiveMethod)}
            >
              {t(merging ? 'resultPageMerging' : 'resultPageMergeRepo')}
            </Button>
          </div>
        )}
      </div>

      {hasDiffSummary && (
        <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-(--dsw-alias-label-secondary)">
              {repo.diff.aheadCommits > 0 && <span>{t('resultPageDiffAheadCommits', { count: repo.diff.aheadCommits })}</span>}
              {repo.diff.filesChanged > 0 && <span>{t('resultPageDiffSummary', { files: repo.diff.filesChanged })}</span>}
              {(repo.diff.additions > 0 || repo.diff.deletions > 0) && (
                <span>
                  <span className="text-(--dsw-alias-state-success-primary)">{`+${repo.diff.additions}`}</span>
                  {' '}
                  <span className="text-(--dsw-alias-state-error-primary)">{`-${repo.diff.deletions}`}</span>
                </span>
              )}
            </div>
            {repo.diff.files.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6! px-2! text-[11px]!"
                aria-expanded={diffExpanded}
                onClick={() => setDiffExpanded(open => !open)}
              >
                <span>{t(diffExpanded ? 'resultPageDiffCollapse' : 'resultPageDiffExpand')}</span>
                <IconChevronDownOutlineRegular size={12} className={`transition-transform ${diffExpanded ? 'rotate-180' : ''}`} />
              </Button>
            )}
          </div>

          {diffExpanded && repo.diff.files.length > 0 && (
            <div className="flex flex-col gap-2">
              {repo.diff.truncated && (
                <p className="m-0 text-[11px] text-(--dsw-alias-label-tertiary)">{t('resultPageDiffTruncated')}</p>
              )}
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {repo.diff.files.map(file => (
                  <li key={`${file.status}:${file.path}`} className="overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-[11px]">
                      <span className="min-w-0 truncate text-(--dsw-alias-label-primary)" title={file.path}>
                        {file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                        <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">{file.status}</Tag>
                        {file.binary
                          ? <span className="text-(--dsw-alias-label-tertiary)">{t('resultPageDiffBinary')}</span>
                          : (
                              <span>
                                <span className="text-(--dsw-alias-state-success-primary)">{`+${file.additions}`}</span>
                                {' '}
                                <span className="text-(--dsw-alias-state-error-primary)">{`-${file.deletions}`}</span>
                              </span>
                            )}
                      </div>
                    </div>
                    {file.patch && (
                      <pre className="m-0 max-h-64 overflow-auto border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-2.5 font-mono text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                        {file.patch}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {hasConflictOrError && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-(--dsw-alias-state-error-primary)/50 bg-(--dsw-alias-state-error-primary)/5 px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-(--dsw-alias-state-error-primary)">
              {t(conflictState?.conflict || conflictFiles.length > 0 ? 'resultPageConflictTitle' : 'resultPageMergeErrorTitle')}
            </span>
            {!ticketClosed && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={resolving || merging}
                className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
                onClick={() => onResolveConflict(repo.repositoryId, conflictFiles, errorText)}
              >
                {t(resolving ? 'resultPageResolvingConflict' : 'resultPageResolveConflict')}
              </Button>
            )}
          </div>
          {conflictFiles.length > 0 && (
            <>
              <p className="m-0 text-(--dsw-alias-label-secondary)">{t('resultPageConflictDesc')}</p>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {conflictFiles.map(file => (
                  <li key={file} className="rounded-md border border-(--dsw-alias-state-error-primary)/40 bg-(--dsw-alias-bg-layer-1) px-2 py-0.5 font-mono text-[11px] text-(--dsw-alias-state-error-primary)">
                    {file}
                  </li>
                ))}
              </ul>
            </>
          )}
          {errorText && (
            <p className="m-0 break-all font-mono text-[11px] text-(--dsw-alias-state-error-primary)">
              {errorText}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
