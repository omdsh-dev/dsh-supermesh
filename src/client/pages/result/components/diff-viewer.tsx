import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

type RepoDiff = GetApiSupermeshTicketidResultResponse['repositories'][number]['diff']
type DiffFile = RepoDiff['files'][number]

const FILE_STATUS_META: Record<DiffFile['status'], { label: 'resultPageDiffStatusAdded' | 'resultPageDiffStatusModified' | 'resultPageDiffStatusDeleted' | 'resultPageDiffStatusRenamed' | 'resultPageDiffStatusCopied' | 'resultPageDiffStatusUntracked', tone: 'success' | 'info' | 'danger' | 'warning' | 'neutral' }> = {
  added: { label: 'resultPageDiffStatusAdded', tone: 'success' },
  modified: { label: 'resultPageDiffStatusModified', tone: 'info' },
  deleted: { label: 'resultPageDiffStatusDeleted', tone: 'danger' },
  renamed: { label: 'resultPageDiffStatusRenamed', tone: 'warning' },
  copied: { label: 'resultPageDiffStatusCopied', tone: 'neutral' },
  untracked: { label: 'resultPageDiffStatusUntracked', tone: 'success' },
}

function diffLineClass(line: string): string {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git') || line.startsWith('index '))
    return 'bg-(--dsw-alias-bg-layer-2)/70 text-(--dsw-alias-label-tertiary)'
  if (line.startsWith('@@'))
    return 'bg-(--dsw-alias-state-business-primary)/10 text-(--dsw-alias-state-business-primary)'
  if (line.startsWith('+'))
    return 'bg-(--dsw-alias-state-success-primary)/12 text-(--dsw-alias-state-success-primary)'
  if (line.startsWith('-'))
    return 'bg-(--dsw-alias-state-error-primary)/12 text-(--dsw-alias-state-error-primary)'
  return 'text-(--dsw-alias-label-primary)'
}

export function DiffViewer({ diff }: { diff: RepoDiff }): ReactNode {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(
    diff.files.length <= 3
      ? diff.files.filter(file => !file.binary && file.patch.length > 0).map(file => file.path)
      : [],
  ))

  const toggleFile = (filePath: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(filePath))
        next.delete(filePath)
      else
        next.add(filePath)
      return next
    })
  }

  const expandAll = (): void => {
    setExpanded(new Set(diff.files.filter(file => !file.binary && file.patch.length > 0).map(file => file.path)))
  }

  const collapseAll = (): void => {
    setExpanded(new Set())
  }

  if (diff.error) {
    return (
      <p role="alert" className="m-0 rounded-lg border border-(--dsw-alias-state-error-primary)/40 bg-(--dsw-alias-state-error-primary)/5 px-3 py-2 text-xs text-(--dsw-alias-state-error-primary)">
        {diff.error}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-(--dsw-alias-label-secondary)">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-(--dsw-alias-label-primary)">{t('resultPageDiffTitle')}</span>
          <span className="tabular-nums">
            {t('resultPageTotalChanges', { files: diff.filesChanged, additions: diff.additions, deletions: diff.deletions })}
          </span>
          {diff.aheadCommits > 0 && <Tag tone="neutral">{t('resultPageDiffAhead', { count: diff.aheadCommits })}</Tag>}
          {diff.uncommittedChanges && <Tag tone="warning">{t('resultPageDiffUncommitted')}</Tag>}
          {diff.truncated && <Tag tone="warning">{t('resultPageDiffTruncated')}</Tag>}
        </div>
        {diff.files.length > 0 && (
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={expandAll}>{t('resultPageDiffExpandAll')}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={collapseAll}>{t('resultPageDiffCollapseAll')}</Button>
          </div>
        )}
      </div>

      {diff.files.length === 0
        ? (
            <p className="m-0 rounded-lg border border-dashed border-(--dsw-alias-border-l3) px-3.5 py-3 text-xs text-(--dsw-alias-label-tertiary)">
              {t('resultPageDiffEmpty')}
            </p>
          )
        : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {diff.files.map((file) => {
                const isOpen = expanded.has(file.path)
                const meta = FILE_STATUS_META[file.status]
                const hasPatch = !file.binary && file.patch.length > 0
                const lines = isOpen && hasPatch ? file.patch.split('\n') : []

                return (
                  <li key={file.path} className="overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
                    <button
                      type="button"
                      disabled={!hasPatch}
                      aria-expanded={hasPatch ? isOpen : undefined}
                      onClick={() => hasPatch && toggleFile(file.path)}
                      className={`flex w-full items-center justify-between gap-3 border-0 bg-(--dsw-alias-bg-layer-2)/50 px-3 py-2 text-left font-[inherit] text-xs outline-none ${hasPatch ? 'cursor-pointer hover:bg-(--dsw-alias-interactive-bg-hover)' : 'cursor-default'}`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {hasPatch && (
                          <IconChevronDownOutlineRegular
                            size={13}
                            className={`shrink-0 text-(--dsw-alias-label-tertiary) transition-transform ${isOpen ? '' : '-rotate-90'}`}
                          />
                        )}
                        <Tag tone={meta.tone} className="shrink-0 px-1.5! py-0! text-[10px]! leading-4!">{t(meta.label)}</Tag>
                        <span className="min-w-0 truncate font-mono text-[12px] text-(--dsw-alias-label-primary)" title={file.path}>
                          {file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}
                        </span>
                        {file.binary && <Tag tone="quiet">{t('resultPageDiffBinary')}</Tag>}
                        {file.truncated && <Tag tone="warning">{t('resultPageDiffTruncated')}</Tag>}
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
                        <span className="text-(--dsw-alias-state-success-primary)">{`+${file.additions}`}</span>
                        <span className="text-(--dsw-alias-state-error-primary)">{`-${file.deletions}`}</span>
                      </span>
                    </button>

                    {isOpen && hasPatch && (
                      <div className="max-h-112 overflow-auto border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) font-mono text-[11px] leading-[18px]">
                        <pre className="m-0 min-w-fit py-1.5">
                          {lines.map((line, idx) => (
                            <div key={`${file.path}:${idx}`} className={`px-3 whitespace-pre ${diffLineClass(line)}`}>
                              {line || ' '}
                            </div>
                          ))}
                        </pre>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
    </div>
  )
}
