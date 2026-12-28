import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { Button, IconFolderCloseRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { GitBranchIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'
import { MergeMethodSelect } from '@/client/pages/result/components/merge-method-select'
import { RepositoryChecks } from '@/client/pages/result/components/repository-checks'
import { REPO_STATUS_LABELS } from '@/client/pages/ticket/model'

export type MergeMethod = 'merge' | 'squash' | 'pr'
export type ResultRepoItem = GetApiSupermeshTicketidResultResponse['repositories'][number]

export interface RepoConflictState {
  conflict: boolean
  conflictFiles: string[]
  error: string | null
}

export function isNoChangeRepo(repo: ResultRepoItem): boolean {
  return (repo.status === 'closed' && repo.mergeMethod === 'no_changes')
    || (repo.status !== 'merged' && !repo.mergeError && !repo.diff.error && !repo.diff.filesChanged && !repo.diff.aheadCommits && !repo.diff.uncommittedChanges && !repo.prUrl && repo.status !== 'pending')
}

export function resultRepositoryKindLabel(gitAvailable: boolean, hasPrUrl: boolean, isPrDelivery: boolean): 'resultPageRepoKindPr' | 'resultPageRepoKindLocal' | null {
  if (!gitAvailable || hasPrUrl)
    return null
  return isPrDelivery ? 'resultPageRepoKindPr' : 'resultPageRepoKindLocal'
}

export function RepoDeliveryCard({
  repo,
  isTask = false,
  ticketClosed,
  primary,
  busy,
  merging,
  resolving,
  conflictState,
  onMerge,
  onResolveConflict,
}: {
  repo: ResultRepoItem
  isTask?: boolean
  ticketClosed: boolean
  primary: boolean
  busy: boolean
  merging: boolean
  resolving: boolean
  conflictState?: RepoConflictState
  onMerge: (repositoryId: string, method: MergeMethod) => void
  onResolveConflict: (repositoryId: string, conflictFiles: string[], errorText: string | null) => void
}): ReactNode {
  const { t } = useTranslation()
  const methods: MergeMethod[] = repo.availableMergeMethods.length > 0 ? (['squash', 'merge', 'pr'] as const).filter(method => repo.availableMergeMethods.includes(method)) : ['squash', 'merge']
  const defaultMethod: MergeMethod = methods.includes('pr') ? 'pr' : methods.includes('squash') ? 'squash' : methods[0]!
  const [selectedMethod, setSelectedMethod] = useState<MergeMethod>(defaultMethod)
  const effectiveMethod = methods.includes(selectedMethod) ? selectedMethod : defaultMethod

  const prUrl = repo.prUrl && /^https?:\/\//i.test(repo.prUrl) ? repo.prUrl : null
  const isNoChanges = isNoChangeRepo(repo)
  const canMerge = repo.gitAvailable && repo.availableMergeMethods.length > 0 && !isTask && !isNoChanges && !ticketClosed && repo.status !== 'merged' && repo.status !== 'closed'
  const statusLabel = t(repo.gitAvailable
    ? (isNoChanges ? 'resultPageRepoNoChanges' : REPO_STATUS_LABELS[repo.status])
    : (repo.status === 'ready' ? 'resultPageRepoPlainReady' : REPO_STATUS_LABELS[repo.status]))
  const isPrDelivery = Boolean(prUrl || repo.availableMergeMethods.includes('pr'))
  const kindLabel = resultRepositoryKindLabel(repo.gitAvailable, Boolean(prUrl), isPrDelivery)
  const conflictFiles = conflictState?.conflictFiles ?? []
  const errorText = conflictState?.error ?? repo.mergeError
  const hasConflictOrError = !merging && repo.status !== 'merged' && Boolean(conflictState?.conflict || conflictFiles.length > 0 || errorText)

  return (
    <div className="flex min-w-0 flex-col gap-3 p-4 text-xs [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 text-(--dsw-alias-label-secondary)">
            {repo.gitAvailable
              ? <GitBranchIcon width={15} height={15} className="shrink-0" />
              : <IconFolderCloseRegular size={15} className="shrink-0" />}
            <span className="text-[13px] font-semibold text-(--dsw-alias-label-primary)">{repo.repositoryName}</span>
            {kindLabel && <span>{t(kindLabel)}</span>}
            <RepositoryChecks checks={repo} />
            <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-(--dsw-alias-card-fill) px-1.5 text-[11px] leading-4">
              {statusLabel}
            </span>
          </div>
          {(repo.branch || repo.baseBranch) && (
            <span className="font-mono text-xs text-(--dsw-alias-label-secondary)">
              {[repo.branch, repo.baseBranch].filter(Boolean).join(' → ')}
            </span>
          )}
          {!repo.gitAvailable && <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('resultPagePlainDirectoryHint')}</p>}
        </div>

        {canMerge && (
          <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
            <MergeMethodSelect
              scope={repo.repositoryName}
              methods={methods}
              value={effectiveMethod}
              disabled={busy}
              onChange={setSelectedMethod}
            />
            <Button
              type="button"
              size="sm"
              variant={primary && !hasConflictOrError ? 'primary' : 'outline'}
              disabled={busy}
              onClick={() => onMerge(repo.repositoryId, effectiveMethod)}
            >
              {t(merging ? 'resultPageMerging' : 'resultPageMergeRepo')}
            </Button>
          </div>
        )}
      </div>

      {repo.diff.uncommittedChanges && <p className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('resultUncommitted')}</p>}

      {hasConflictOrError && (
        <div role="alert" className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-3 text-[13px] leading-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-(--dsw-alias-state-error-primary)">
              {t(conflictState?.conflict || conflictFiles.length > 0 ? 'resultPageConflictTitle' : 'resultPageMergeErrorTitle')}
            </span>
            {!ticketClosed && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={busy}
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
                  <li key={file} className="font-mono text-xs text-(--dsw-alias-label-secondary)">
                    {file}
                  </li>
                ))}
              </ul>
            </>
          )}
          {errorText && (
            <p className="m-0 break-all font-mono text-xs text-(--dsw-alias-label-secondary)">
              {errorText}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
