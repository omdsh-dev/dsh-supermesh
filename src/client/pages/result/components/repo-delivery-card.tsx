import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { Button, IconRightUpOutlineRegular, SegmentedControl, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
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
  ticketClosed,
  merging,
  resolving,
  conflictState,
  onMerge,
  onResolveConflict,
}: {
  repo: ResultRepoItem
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
  const effectiveMethod = methods.includes(selectedMethod) ? selectedMethod : defaultMethod

  const statusMeta = REPO_STATUS_META[repo.status]
  const canMerge = !ticketClosed && repo.status !== 'merged' && repo.status !== 'closed'
  const prUrl = repo.prUrl && /^https?:\/\//i.test(repo.prUrl) ? repo.prUrl : null
  const isPrDelivery = Boolean(prUrl || repo.availableMergeMethods.includes('pr'))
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
            {t(statusMeta.label)}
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
