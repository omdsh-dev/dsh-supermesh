import type { ReactNode } from 'react'
import type { GetApiSupermeshPendingResponse } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshTicketIdAccept, postApiSupermeshTicketIdMerge } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { GitBranchIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

type ReadyResultItem = GetApiSupermeshPendingResponse['readyResults'][number]

const REPO_STATUS_META = {
  pending: { label: 'resultPageRepoStatusPending', tone: 'quiet' },
  ready: { label: 'resultPageRepoStatusReady', tone: 'warning' },
  merged: { label: 'resultPageRepoStatusMerged', tone: 'success' },
  closed: { label: 'resultPageRepoStatusClosed', tone: 'quiet' },
  rejected: { label: 'resultPageRepoStatusRejected', tone: 'danger' },
} as const

export function ReadyResultsCard({
  results,
  loading,
  error,
}: {
  results: readonly ReadyResultItem[]
  loading: boolean
  error: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { openResult, openTicket } = useActions()
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null)
  const [feedbackByTicket, setFeedbackByTicket] = useState<Record<string, { tone: 'error' | 'warning', text: string }>>({})

  const mergeAll = useMutation({
    mutationFn: (ticketId: string) => postApiSupermeshTicketIdMerge({ id: encodeURIComponent(ticketId) }, {}),
    onSettled: (_data, _err, ticketId) => {
      void client.invalidateQueries({ queryKey: keys.pending })
      void client.invalidateQueries({ queryKey: keys.ticket })
      void client.invalidateQueries({ queryKey: keys.ticketCount })
      void client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
    },
  })

  const acceptTicket = useMutation({
    mutationFn: (ticketId: string) => postApiSupermeshTicketIdAccept({ id: encodeURIComponent(ticketId) }),
    onSettled: (_data, _err, ticketId) => {
      void client.invalidateQueries({ queryKey: keys.pending })
      void client.invalidateQueries({ queryKey: keys.ticket })
      void client.invalidateQueries({ queryKey: keys.ticketCount })
      void client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
    },
  })

  const handleQuickMerge = async (ticketId: string): Promise<void> => {
    setBusyTicketId(ticketId)
    setFeedbackByTicket((current) => {
      const next = { ...current }
      delete next[ticketId]
      return next
    })
    try {
      const outcome = await mergeAll.mutateAsync(ticketId)
      if (!outcome.ok) {
        const hasConflict = outcome.results.some(item => item.conflict)
        const firstError = outcome.results.find(item => !item.ok)?.error
        setFeedbackByTicket(current => ({
          ...current,
          [ticketId]: {
            tone: hasConflict ? 'warning' : 'error',
            text: hasConflict
              ? t('actionCenterMergeConflictNotice')
              : t('actionCenterMergePartialFailed', { error: firstError ?? t('commonError') }),
          },
        }))
      }
    }
    catch (reason) {
      setFeedbackByTicket(current => ({
        ...current,
        [ticketId]: {
          tone: 'error',
          text: reason instanceof Error ? reason.message : t('commonError'),
        },
      }))
    }
    finally {
      setBusyTicketId(current => current === ticketId ? null : current)
    }
  }

  const handleQuickAccept = async (ticketId: string): Promise<void> => {
    setBusyTicketId(ticketId)
    setFeedbackByTicket((current) => {
      const next = { ...current }
      delete next[ticketId]
      return next
    })
    try {
      await acceptTicket.mutateAsync(ticketId)
    }
    catch (reason) {
      setFeedbackByTicket(current => ({
        ...current,
        [ticketId]: {
          tone: 'error',
          text: reason instanceof Error ? reason.message : t('commonError'),
        },
      }))
    }
    finally {
      setBusyTicketId(current => current === ticketId ? null : current)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5" aria-label={t('actionCenterReadyResults')}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-sm leading-5 font-semibold text-(--dsw-alias-label-primary)">{t('actionCenterReadyResults')}</h2>
            <Tag tone={results.length > 0 ? 'success' : 'quiet'}>{results.length}</Tag>
          </div>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('actionCenterReadyResultsDesc')}</p>
        </div>
      </header>

      {error && (
        <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
          {error.message || t('resultPageLoadFailed')}
        </p>
      )}

      {loading && !results.length
        ? <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('commonLoading')}</p>
        : !results.length
            ? (
                <Empty
                  compact
                  className="!min-h-0 !gap-1 rounded-xl border border-dashed border-(--dsw-alias-border-l3) px-4 py-5"
                  title={t('actionCenterReadyResultsEmpty')}
                  description={t('actionCenterReadyResultsEmptyDesc')}
                />
              )
            : (
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {results.map((item) => {
                    const busy = busyTicketId === item.ticketId && (mergeAll.isPending || acceptTicket.isPending)
                    const hasMergeableRepos = item.repositories.some(repo => repo.status !== 'merged' && repo.status !== 'closed')
                    const feedback = feedbackByTicket[item.ticketId]

                    return (
                      <li key={item.ticketId} className="flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-(--dsw-alias-label-tertiary)">{item.ticketId}</span>
                              <Tag tone="outline">{item.projectName}</Tag>
                              {item.hasMergeError && <Tag tone="danger">{t('ticketBoardMergeErrorBadge')}</Tag>}
                            </div>
                            <h3 className="m-0 mt-1 text-[14px] leading-5 font-medium text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                              {item.title}
                            </h3>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() => openResult(item.ticketId)}
                            >
                              {t('actionCenterViewResultAndMerge')}
                            </Button>
                            {hasMergeableRepos
                              ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => void handleQuickMerge(item.ticketId)}
                                  >
                                    {t(busy ? 'actionCenterQuickMerging' : 'actionCenterQuickMerge')}
                                  </Button>
                                )
                              : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => void handleQuickAccept(item.ticketId)}
                                  >
                                    {t(busy ? 'actionCenterQuickAccepting' : 'actionCenterQuickAccept')}
                                  </Button>
                                )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openTicket(item.ticketId)}
                            >
                              {t('actionCenterOpenTicket')}
                            </Button>
                          </div>
                        </div>

                        <p className="m-0 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">
                          {item.resultSummary?.trim() || t('actionCenterNoSummary')}
                        </p>

                        {item.repositories.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {item.repositories.map((repo) => {
                              const statusMeta = REPO_STATUS_META[repo.status]
                              return (
                                <span
                                  key={repo.repositoryId}
                                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1 text-xs"
                                >
                                  <GitBranchIcon width={12} height={12} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
                                  <span className="truncate font-medium text-(--dsw-alias-label-primary)">{repo.repositoryName}</span>
                                  {repo.branch && (
                                    <span className="hidden truncate font-mono text-[11px] text-(--dsw-alias-label-tertiary) @min-[520px]:inline">
                                      {repo.branch}
                                    </span>
                                  )}
                                  <Tag tone={repo.mergeError ? 'danger' : statusMeta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">
                                    {t(repo.mergeError ? 'ticketBoardMergeErrorBadge' : statusMeta.label)}
                                  </Tag>
                                </span>
                              )
                            })}
                          </div>
                        )}

                        {feedback && (
                          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--dsw-alias-state-error-primary)/40 bg-(--dsw-alias-state-error-primary)/5 px-3 py-2 text-xs text-(--dsw-alias-state-error-primary)">
                            <span>{feedback.text}</span>
                            <Button size="sm" variant="outline" onClick={() => openResult(item.ticketId)}>
                              {t('actionCenterViewResultAndMerge')}
                            </Button>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
    </section>
  )
}
