import type { TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshPendingResponse } from '@/client/apis/index.type'
import type { ChangeRadarDimension, ChangeRadarStatus, DeliveryChangeOverview } from '@/service/deliverable.types'
import { Button, Modal, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshTicketIdAccept, postApiSupermeshTicketIdMerge } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { GitBranchIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { TICKET_DELIVERY_MODE_META } from '@/client/pages/ticket/model'

type ReadyResultItem = GetApiSupermeshPendingResponse['readyResults'][number]
type ReadyResultDeliverables = NonNullable<ReadyResultItem['deliverables']> & {
  changeOverview?: DeliveryChangeOverview
}
type PreviewMetric = ReadyResultDeliverables['metrics'][number]

const RADAR_PREVIEW_PRIORITY: Record<ChangeRadarStatus, number> = {
  risk: 0,
  changed: 1,
  unchanged: 2,
}

const RADAR_PREVIEW_META: Record<ChangeRadarStatus, {
  label: 'resultPageRadarStatusChanged' | 'resultPageRadarStatusUnchanged' | 'resultPageRadarStatusRisk'
  tone: TagTone
}> = {
  risk: { label: 'resultPageRadarStatusRisk', tone: 'warning' },
  changed: { label: 'resultPageRadarStatusChanged', tone: 'info' },
  unchanged: { label: 'resultPageRadarStatusUnchanged', tone: 'quiet' },
}

function selectPreviewRadarDimensions(dimensions: readonly ChangeRadarDimension[]): ChangeRadarDimension[] {
  return [...dimensions]
    .sort((a, b) => RADAR_PREVIEW_PRIORITY[a.status] - RADAR_PREVIEW_PRIORITY[b.status])
    .slice(0, 3)
}

function safePreviewUrl(url: string | undefined | null): string | null {
  if (!url)
    return null
  const trimmed = url.trim()
  if (trimmed.startsWith('/api/supermesh/') || /^https?:\/\//i.test(trimmed))
    return trimmed
  return null
}

function metricDeltaClass(tone: PreviewMetric['tone']): string {
  if (tone === 'good')
    return 'text-(--dsw-alias-state-success-primary)'
  if (tone === 'warn')
    return 'text-(--dsw-alias-state-warn-primary)'
  return 'text-(--dsw-alias-label-tertiary)'
}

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
  const [imagePreview, setImagePreview] = useState<{ title: string, url: string } | null>(null)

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
    <section className="flex flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-label={t('actionCenterReadyResults')}>
      <header className="flex flex-none flex-wrap items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-5 py-2">
        <div className="min-w-0">
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[13px] font-medium">{t('actionCenterReadyResults')}</h2>
            {results.length > 0 && <Tag tone="success">{results.length}</Tag>}
          </div>
          <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('actionCenterReadyResultsDesc')}</p>
        </div>
      </header>

      <div className="flex flex-col gap-3 p-5">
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
                      const isTask = item.deliveryMode === 'task'
                      const deliveryMeta = TICKET_DELIVERY_MODE_META[item.deliveryMode]
                      const hasMergeableRepos = !isTask && item.repositories.some(repo => repo.status !== 'merged' && repo.status !== 'closed')
                      const feedback = feedbackByTicket[item.ticketId]
                      const deliverables: ReadyResultDeliverables | null = item.deliverables
                      const previewRadar = selectPreviewRadarDimensions(deliverables?.changeOverview?.dimensions ?? [])
                      const changedModuleCount = deliverables?.changeOverview?.modules.length ?? 0
                      const previewThumbnails = (deliverables?.thumbnails ?? [])
                        .map(thumb => ({ title: thumb.title, url: safePreviewUrl(thumb.url) }))
                        .filter((thumb): thumb is { title: string, url: string } => Boolean(thumb.url))
                        .slice(0, 3)
                      const previewMetrics = (deliverables?.metrics ?? [])
                        .filter(metric => metric.label.trim() && metric.value.trim())
                        .slice(0, 3)
                      const title = item.title.trim()
                      const fallbackSummary = item.resultSummary?.trim() ?? ''
                      const headline = deliverables?.headline.trim() ?? ''
                      const summary = headline && headline !== title
                        ? headline
                        : fallbackSummary && fallbackSummary !== title
                          ? fallbackSummary
                          : null
                      const hasDuplicateProjectTag = item.repositories.some(repo =>
                        repo.repositoryName.trim().toLocaleLowerCase() === item.projectName.trim().toLocaleLowerCase(),
                      )

                      return (
                        <li key={item.ticketId} className="flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs text-(--dsw-alias-label-tertiary)">{item.ticketId}</span>
                                {!hasDuplicateProjectTag && <Tag tone="outline">{item.projectName}</Tag>}
                                <Tag tone={deliveryMeta.tone}>{t(deliveryMeta.label)}</Tag>
                                {item.repositories.map((repo) => {
                                  const statusMeta = REPO_STATUS_META[repo.status]
                                  const isNoChanges = repo.status === 'closed' && repo.mergeMethod === 'no_changes'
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
                                        {t(repo.mergeError ? 'ticketBoardMergeErrorBadge' : isNoChanges ? 'resultPageRepoNoChanges' : statusMeta.label)}
                                      </Tag>
                                    </span>
                                  )
                                })}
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
                                {t(isTask ? 'actionCenterViewResult' : 'actionCenterViewResultAndMerge')}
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

                          {deliverables
                            ? (
                                <div className="flex flex-col gap-2.5">
                                  {summary && (
                                    <p className="m-0 line-clamp-2 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                                      {summary}
                                    </p>
                                  )}

                                  {(previewRadar.length > 0 || changedModuleCount > 0) && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {previewRadar.map((dim, index) => {
                                        const meta = RADAR_PREVIEW_META[dim.status]
                                        return (
                                          <span key={`${index}:${dim.key}:${dim.label}`} title={dim.detail}>
                                            <Tag tone={meta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">
                                              {`${dim.label} · ${t(meta.label)}`}
                                            </Tag>
                                          </span>
                                        )
                                      })}
                                      {changedModuleCount > 0 && (
                                        <Tag tone="neutral" className="px-1.5! py-0! text-[10px]! leading-4!">
                                          {t('actionCenterChangedModulesCount', { count: changedModuleCount })}
                                        </Tag>
                                      )}
                                    </div>
                                  )}

                                  {previewMetrics.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {previewMetrics.map((metric, index) => (
                                        <span
                                          key={`${index}:${metric.label}`}
                                          className="inline-flex max-w-full min-w-0 items-center gap-1 overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2 py-0.5 text-xs"
                                        >
                                          <span className="min-w-0 truncate text-(--dsw-alias-label-secondary)" title={metric.label}>{`${metric.label}:`}</span>
                                          <span className="min-w-0 truncate font-semibold tabular-nums text-(--dsw-alias-label-primary)" title={metric.value}>{metric.value}</span>
                                          {metric.delta && (
                                            <span className={`shrink-0 tabular-nums ${metricDeltaClass(metric.tone)}`}>
                                              {`(${metric.delta})`}
                                            </span>
                                          )}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {previewThumbnails.length > 0 && (
                                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                                      {previewThumbnails.map((thumb, index) => (
                                        <button
                                          key={`${index}:${thumb.url}`}
                                          type="button"
                                          onClick={() => setImagePreview({ title: thumb.title, url: thumb.url })}
                                          className="group relative h-20 w-32 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-0 transition-colors hover:border-(--dsw-alias-state-business-primary)"
                                        >
                                          <img
                                            src={thumb.url}
                                            alt={thumb.title}
                                            loading="lazy"
                                            className="h-full w-full object-cover"
                                          />
                                          <span className="absolute inset-x-0 bottom-0 truncate border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)/90 px-1.5 py-0.5 text-left text-[10px] leading-4 text-(--dsw-alias-label-primary)">
                                            {thumb.title}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                </div>
                              )
                            : (
                                <p className="m-0 line-clamp-2 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">
                                  {summary || t('actionCenterNoSummary')}
                                </p>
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
      </div>
      <Modal
        open={Boolean(imagePreview)}
        onClose={() => setImagePreview(null)}
        title={imagePreview?.title ?? ''}
        closeLabel={t('resultPageCloseLightbox')}
        className="w-[min(92vw,1080px)]! max-w-5xl!"
        footer={imagePreview && (
          <div className="flex w-full justify-end">
            <Button type="button" size="sm" variant="outline" onClick={() => setImagePreview(null)}>
              {t('resultPageCloseLightbox')}
            </Button>
          </div>
        )}
      >
        {imagePreview && (
          <div className="flex items-center justify-center">
            <img
              src={imagePreview.url}
              alt={imagePreview.title}
              className="block max-h-[72vh] max-w-full rounded-xl object-contain"
            />
          </div>
        )}
      </Modal>
    </section>
  )
}
