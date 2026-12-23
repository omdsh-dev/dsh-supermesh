import type { TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshPendingResponse } from '@/client/apis/index.type'
import type { ChangeRadarDimension, ChangeRadarStatus, DeliveryChangeOverview } from '@/service/deliverable.types'
import { Button, Modal, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { postApiSupermeshTicketIdAccept, postApiSupermeshTicketIdMerge } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { GitBranchIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { COMPACT_CHIP, PrStatus } from '@/client/pages/ticket/detail/components/pr-status'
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

const PREVIEW_TAG = 'h-5! max-w-full rounded-md! px-1.5! py-0! text-[11px]! leading-4! font-medium!'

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
  const [gallery, setGallery] = useState<{ images: { title: string, url: string }[], index: number } | null>(null)
  const imagePreview = gallery?.images[gallery.index]
  const swipeStart = useRef<{ x: number, y: number } | null>(null)
  function stepImage(delta: number): void {
    setGallery(current => current && { ...current, index: Math.max(0, Math.min(current.images.length - 1, current.index + delta)) })
  }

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
                      const projectLabel = [item.projectName?.trim(), deliveryMeta && t(deliveryMeta.label)].filter(Boolean).join(' / ')
                      const hasMergeableRepos = !isTask && item.repositories.some(repo => repo.status !== 'merged' && repo.status !== 'closed')
                      const feedback = feedbackByTicket[item.ticketId]
                      const deliverables: ReadyResultDeliverables | null = item.deliverables
                      const previewRadar = selectPreviewRadarDimensions(deliverables?.changeOverview?.dimensions ?? [])
                      const changedModuleCount = deliverables?.changeOverview?.modules.length ?? 0
                      const previewThumbnails = (deliverables?.thumbnails ?? [])
                        .map(thumb => ({ title: thumb.title, url: safePreviewUrl(thumb.url) }))
                        .filter((thumb): thumb is { title: string, url: string } => Boolean(thumb.url))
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

                      return (
                        <li key={item.ticketId} className="@container flex min-w-0 flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-4">
                          <div className="flex min-w-0 flex-col gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)">
                              <span className="font-mono">{item.ticketId}</span>
                              {projectLabel && <span className="min-w-0 truncate" title={projectLabel}>{projectLabel}</span>}
                            </div>
                            <h3 className="m-0 text-[14px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                              <button type="button" title={t('actionCenterOpenTicket')} onClick={() => openTicket(item.ticketId)} className="max-w-full cursor-pointer border-0 bg-transparent p-0 text-left font-[inherit] text-inherit [overflow-wrap:anywhere] hover:underline">{item.title}</button>
                            </h3>
                            {summary && <p className="m-0 line-clamp-2 whitespace-pre-wrap text-[13px] leading-5 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">{summary}</p>}
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5 empty:hidden">
                              {item.repositories.map(repo => repo.prUrl && /^https?:\/\//i.test(repo.prUrl) && URL.canParse(repo.prUrl)
                                ? <PrStatus key={repo.repositoryId} prSummary={repo} compact />
                                : (
                                    <span key={repo.repositoryId} className={COMPACT_CHIP} title={repo.branch || repo.repositoryName}>
                                      <GitBranchIcon width={12} height={12} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
                                      <span className="truncate">{repo.repositoryName}</span>
                                    </span>
                                  ))}
                              {item.hasMergeError && <Tag tone="danger" className={PREVIEW_TAG}>{t('ticketBoardMergeErrorBadge')}</Tag>}
                            </div>
                          </div>
                          {deliverables && (
                            <div className="flex min-w-0 flex-col gap-2.5">
                              {(previewRadar.length > 0 || changedModuleCount > 0) && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {previewRadar.map((dim, index) => {
                                    const meta = RADAR_PREVIEW_META[dim.status]
                                    return (
                                      <span key={`${index}:${dim.key}:${dim.label}`} title={dim.detail} className="flex min-w-0 max-w-full">
                                        <Tag tone={meta.tone} className={PREVIEW_TAG}>
                                          {`${dim.label} · ${t(meta.label)}`}
                                        </Tag>
                                      </span>
                                    )
                                  })}
                                  {changedModuleCount > 0 && (
                                    <Tag tone="neutral" className={PREVIEW_TAG}>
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
                                      className={COMPACT_CHIP}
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
                                <div className="flex min-w-0 snap-x snap-proximity items-center gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
                                  {previewThumbnails.map((thumb, index) => (
                                    <button
                                      key={`${index}:${thumb.url}`}
                                      type="button"
                                      onClick={() => setGallery({ images: previewThumbnails, index })}
                                      className="group relative aspect-[8/5] w-44 max-w-full shrink-0 snap-start cursor-pointer overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-0 transition-colors hover:border-(--dsw-alias-state-business-primary)"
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
                          )}

                          {feedback && (
                            <div role="alert" className="rounded-lg border border-(--dsw-alias-state-error-primary)/40 bg-(--dsw-alias-state-error-primary)/5 px-3 py-2 text-xs text-(--dsw-alias-state-error-primary) [overflow-wrap:anywhere]">{feedback.text}</div>
                          )}
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {hasMergeableRepos
                              ? (
                                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleQuickMerge(item.ticketId)}>
                                    {t(busy ? 'actionCenterQuickMerging' : 'actionCenterQuickMerge')}
                                  </Button>
                                )
                              : (
                                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleQuickAccept(item.ticketId)}>
                                    {t(busy ? 'actionCenterQuickAccepting' : 'actionCenterQuickAccept')}
                                  </Button>
                                )}
                            <Button type="button" size="sm" variant="primary" onClick={() => openResult(item.ticketId)}>
                              {t('actionCenterViewResult')}
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
      </div>
      <Modal
        open={Boolean(imagePreview)}
        onClose={() => setGallery(null)}
        title={imagePreview?.title ?? ''}
        closeLabel={t('resultPageCloseLightbox')}
        className="w-[min(92vw,1080px)]! max-w-5xl!"
        footer={gallery && (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {gallery.images.length > 1 && (
              <div className="mr-auto flex items-center gap-2">
                <Button type="button" size="sm" variant="ghost" disabled={gallery.index === 0} onClick={() => stepImage(-1)}>{t('previewPreviousImage')}</Button>
                <span aria-live="polite" className="text-xs tabular-nums text-(--dsw-alias-label-secondary)">{`${gallery.index + 1} / ${gallery.images.length}`}</span>
                <Button type="button" size="sm" variant="ghost" disabled={gallery.index === gallery.images.length - 1} onClick={() => stepImage(1)}>{t('previewNextImage')}</Button>
              </div>
            )}
            <Button type="button" size="sm" variant="outline" onClick={() => setGallery(null)}>
              {t('resultPageCloseLightbox')}
            </Button>
          </div>
        )}
      >
        {imagePreview && (
          <div
            className="flex touch-pan-y touch-pinch-zoom items-center justify-center"
            onTouchStart={(event) => {
              const touch = event.touches[0]
              swipeStart.current = touch && event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
            }}
            onTouchCancel={() => { swipeStart.current = null }}
            onTouchEnd={(event) => {
              const start = swipeStart.current
              swipeStart.current = null
              const touch = event.changedTouches[0]
              if (!start || !touch || event.touches.length)
                return
              const dx = touch.clientX - start.x
              if (Math.abs(dx) > Math.max(40, Math.abs(touch.clientY - start.y)))
                stepImage(dx < 0 ? 1 : -1)
            }}
          >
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
