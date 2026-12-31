import type { ReactNode } from 'react'
import type { GetApiSupermeshPendingResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

type PendingAskItem = GetApiSupermeshPendingResponse['pendingAsks'][number]
type RepoAction = NonNullable<PendingAskItem['repoAction']>
const SOURCE_KEYS = { local: 'repoAddSourceLocal', clone: 'repoAddSourceClone', init: 'repoAddSourceInit' } as const

function RepoDetails({ repo, reason }: { repo: RepoAction, reason: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-xs">
      {repo.projectName && (
        <div className="flex gap-2">
          <span className="text-(--dsw-alias-label-tertiary)">目标项目</span>
          <span className="font-medium text-(--dsw-alias-label-primary)">{repo.projectName}</span>
        </div>
      )}
      {repo.name && (
        <div className="flex gap-2">
          <span className="text-(--dsw-alias-label-tertiary)">仓库名称</span>
          <span className="font-mono text-(--dsw-alias-label-primary)">{repo.name}</span>
        </div>
      )}
      {repo.directory && (
        <div className="flex gap-2">
          <span className="text-(--dsw-alias-label-tertiary)">目录路径</span>
          <span className="break-all font-mono text-(--dsw-alias-label-primary)">{repo.directory}</span>
        </div>
      )}
      {repo.url && (
        <div className="flex gap-2">
          <span className="text-(--dsw-alias-label-tertiary)">远端地址</span>
          <span className="break-all font-mono text-(--dsw-alias-label-primary)">{repo.url}</span>
        </div>
      )}
      {repo.defaultBranch && (
        <div className="flex gap-2">
          <span className="text-(--dsw-alias-label-tertiary)">默认分支</span>
          <span className="font-mono text-(--dsw-alias-label-primary)">{repo.defaultBranch}</span>
        </div>
      )}
      {reason && <p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{reason}</p>}
    </div>
  )
}

export function RepoCard({ item, onSubmit, busy, failure }: { item: PendingAskItem, onSubmit: (body: PostApiSupermeshAskidAnswerBody) => void, busy: boolean, failure?: string }): ReactNode {
  const [detailOpen, setDetailOpen] = useState(false)
  const repo = item.repoAction!
  const { t } = useTranslation()
  const reason = repo.reason || item.message.split('\n').find(line => line.startsWith('- 说明：'))?.slice(5).trim() || ''
  return (
    <li className="@container flex min-w-0 flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4 [overflow-wrap:anywhere]">
      <header className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)">
        <Tag tone="info">{t('askRepoBadge')}</Tag>
        <span>{t(SOURCE_KEYS[repo.sourceKind])}</span>
        <span className="ml-auto text-[11px] tabular-nums">{new Date(item.createdAt).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
      </header>
      <h3 className="m-0 text-[14px] leading-5 font-medium">{repo.projectName || repo.name || t(SOURCE_KEYS[repo.sourceKind])}</h3>
      {repo.name && repo.projectName !== repo.name && <p className="m-0 font-mono text-xs text-(--dsw-alias-label-secondary)">{repo.name}</p>}
      <p className="m-0 truncate font-mono text-xs text-(--dsw-alias-label-secondary)">{repo.directory || repo.url}</p>
      {!detailOpen && reason && <p className="m-0 line-clamp-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">{reason}</p>}
      {detailOpen && <div className="rounded-lg bg-(--dsw-alias-bg-layer-2) p-3"><RepoDetails repo={repo} reason={reason} /></div>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setDetailOpen(open => !open)}>{t(detailOpen ? 'commonCollapse' : 'commonExpand')}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onSubmit({ decision: 'dismiss' })}>{t('askDismissButton')}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onSubmit({ decision: 'reject', answer: '拒绝' })}>{t('repoAddRejectButton')}</Button>
        <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => onSubmit({ decision: 'approve', answer: '批准' })}>{t('repoAddApproveButton')}</Button>
      </div>
      {failure && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
    </li>
  )
}
