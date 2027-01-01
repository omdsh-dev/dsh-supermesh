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
  const [menuOpen, setMenuOpen] = useState(false)
  const repo = item.repoAction!
  const { t } = useTranslation()
  const reason = repo.reason || item.message.split('\n').find(line => line.startsWith('- 说明：'))?.slice(5).trim() || ''
  const target = repo.directory || repo.url || ''
  const title = repo.name || repo.projectName || t(SOURCE_KEYS[repo.sourceKind])
  const meta = [repo.projectName && repo.projectName !== title ? repo.projectName : '', repo.defaultBranch ? `默认分支 ${repo.defaultBranch}` : ''].filter(Boolean).join(' · ')
  return (
    <li className="@container flex min-w-0 flex-col gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3.5 py-2 [overflow-wrap:anywhere]">
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="m-0 text-[14px] leading-5 font-medium">{title}</h3>
            <Tag tone="info">{t(SOURCE_KEYS[repo.sourceKind])}</Tag>
          </div>
          {meta && <p className="mb-0 mt-0.5 text-[11px] text-(--dsw-alias-label-tertiary)">{meta}</p>}
          {target && <p className="mb-0 mt-1 truncate font-mono text-[11px] text-(--dsw-alias-label-secondary)" title={target}>{target}</p>}
          {reason && <p className="mb-0 mt-1 line-clamp-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{reason}</p>}
        </div>
        <time dateTime={item.createdAt} className="shrink-0 text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">{new Date(item.createdAt).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
        <Button type="button" size="sm" variant="ghost" disabled={busy} className="h-5! shrink-0 px-1 text-[11px]! text-(--dsw-alias-label-tertiary)!" onClick={() => onSubmit({ decision: 'dismiss' })}>{t('askDismissCompact')}</Button>
      </div>
      {detailOpen && <div className="rounded-lg bg-(--dsw-alias-bg-layer-2) p-2.5"><RepoDetails repo={repo} reason={reason} /></div>}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center gap-1">
          {reason && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setDetailOpen(open => !open)}>{t(detailOpen ? 'commonCollapse' : 'askDetailsButton')}</Button>}
          <div className="relative">
            <Button type="button" size="sm" variant="ghost" disabled={busy} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>{t('askMoreButton')}</Button>
            {menuOpen && (
              <div role="menu" className="absolute left-0 top-full z-20 mt-1 flex min-w-28 flex-col rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-1 shadow-lg">
                <button
                  type="button"
                  role="menuitem"
                  disabled={busy}
                  className="cursor-pointer rounded-md border-0 bg-transparent px-2 py-1.5 text-left text-xs text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-bg-layer-2)"
                  onClick={() => {
                    setMenuOpen(false)
                    onSubmit({ decision: 'dismiss' })
                  }}
                >
                  {t('askDismissButton')}
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onSubmit({ decision: 'reject', answer: '拒绝' })}>{t('repoAddRejectButton')}</Button>
          <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => onSubmit({ decision: 'approve', answer: '批准' })}>{t('repoAddApproveButton')}</Button>
        </div>
      </div>
      {failure && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
    </li>
  )
}
