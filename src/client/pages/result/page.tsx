import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { MergeMethod, RepoConflictState } from '@/client/pages/result/components/repo-delivery-card'
import { Button, Modal, SegmentedControl, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useMemo, useState } from 'react'
import {
  getApiSupermeshTicketIdResult,
  patchApiSupermeshTicketId,
  postApiSupermeshTicketIdAccept,
  postApiSupermeshTicketIdExport,
  postApiSupermeshTicketIdMerge,
  postApiSupermeshTicketIdReject,
} from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { ArrowLeftIcon, SupermeshIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { DeliverableShowcase } from '@/client/pages/result/components/deliverable-showcase'
import { RepoDeliveryCard } from '@/client/pages/result/components/repo-delivery-card'
import { TimelineSummary } from '@/client/pages/result/components/timeline-summary'
import { TICKET_DELIVERY_MODE_META, TICKET_STATUS_META } from '@/client/pages/ticket/model'

export function ResultPage(): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const client = useQueryClient()
  const controlId = useId()
  const { go, openTicket } = useActions()
  const { ticketId, returnTo } = useStore(state => state.navigation)

  const resultQuery = useQuery({
    queryKey: keys.ticketResult(ticketId ?? ''),
    queryFn: () => getApiSupermeshTicketIdResult({ id: encodeURIComponent(ticketId ?? '') }),
    enabled: Boolean(ticketId),
    staleTime: 0,
    refetchOnMount: 'always',
  })

  const [bulkMethod, setBulkMethod] = useState<'squash' | 'merge'>('squash')
  const [conflictsByRepo, setConflictsByRepo] = useState<Record<string, RepoConflictState>>({})
  const [banner, setBanner] = useState<{ tone: 'success' | 'error', text: string } | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectFeedback, setRejectFeedback] = useState('')
  const [dismissModalOpen, setDismissModalOpen] = useState(false)
  const [mergingRepoId, setMergingRepoId] = useState<string | null>(null)
  const [resolvingRepoId, setResolvingRepoId] = useState<string | null>(null)

  const invalidateAll = (): void => {
    void client.invalidateQueries({ queryKey: keys.pending })
    void client.invalidateQueries({ queryKey: keys.ticket })
    void client.invalidateQueries({ queryKey: keys.ticketCount })
    if (ticketId) {
      void client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
    }
  }

  const mergeMutation = useMutation({
    mutationFn: (input: { repositoryId?: string, method?: MergeMethod }) =>
      postApiSupermeshTicketIdMerge({ id: encodeURIComponent(ticketId ?? '') }, input),
    onSettled: invalidateAll,
  })

  const rejectMutation = useMutation({
    mutationFn: (input: { feedback: string, repositoryIds?: string[], resolveConflict?: boolean }) =>
      postApiSupermeshTicketIdReject({ id: encodeURIComponent(ticketId ?? '') }, input),
    onSettled: invalidateAll,
  })

  const acceptMutation = useMutation({
    mutationFn: () => postApiSupermeshTicketIdAccept({ id: encodeURIComponent(ticketId ?? '') }),
    onSettled: invalidateAll,
  })

  const dismissMutation = useMutation({
    mutationFn: () => patchApiSupermeshTicketId({ id: encodeURIComponent(ticketId ?? '') }, { status: 'cancelled', reason: 'cancelled_by_user' }),
    onSettled: invalidateAll,
  })

  const exportMutation = useMutation({
    mutationFn: () => postApiSupermeshTicketIdExport({ id: encodeURIComponent(ticketId ?? '') }),
    onSettled: invalidateAll,
  })

  const common = ctx.locale.bind('common')
  const copyLabel = common('copy')
  const copiedLabel = common('copied')
  const footnotes = common('markdown.footnotes')
  const markdownLabels = useMemo<MarkdownLabels>(() => ({
    code: { copyLabel, copiedLabel },
    footnotes,
  }), [copyLabel, copiedLabel, footnotes])

  const data = resultQuery.data?.ticketId === ticketId ? resultQuery.data : null
  const isTask = data?.deliveryMode === 'task'
  const ticketClosed = Boolean(data && (data.status === 'done' || data.status === 'cancelled'))
  const canContinueTask = Boolean(data && isTask && data.status === 'done')
  const canReject = Boolean(data && (!ticketClosed || canContinueTask))
  const unmergedRepos = isTask
    ? []
    : (data?.repositories ?? []).filter(repo => repo.status !== 'merged' && repo.status !== 'closed')
  const hasLocalMergeableRepo = unmergedRepos.some(repo => repo.availableMergeMethods.includes('merge') || repo.availableMergeMethods.includes('squash'))
  const inputImages = (data?.media ?? []).filter(item => item.role === 'input' && item.kind === 'image' && item.url.startsWith('/api/supermesh/'))
  const anyBusy = mergeMutation.isPending || rejectMutation.isPending || acceptMutation.isPending || dismissMutation.isPending

  const applyMergeOutcome = (outcome: Awaited<ReturnType<typeof postApiSupermeshTicketIdMerge>>): void => {
    const nextConflicts: Record<string, RepoConflictState> = {}
    for (const item of outcome.results) {
      if (!item.ok) {
        nextConflicts[item.repositoryId] = {
          conflict: item.conflict,
          conflictFiles: item.conflictFiles,
          error: item.error,
        }
      }
    }
    setConflictsByRepo(current => ({ ...current, ...nextConflicts }))
    if (outcome.ok) {
      setBanner({ tone: 'success', text: t('resultPageMergedSuccess') })
    }
    else {
      const hasConflict = outcome.results.some(item => item.conflict)
      const firstError = outcome.results.find(item => !item.ok)?.error
      setBanner({
        tone: 'error',
        text: hasConflict ? t('actionCenterMergeConflictNotice') : (firstError ?? t('commonError')),
      })
    }
  }

  const handleMergeAll = async (): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    setMergingRepoId('__all__')
    try {
      const outcome = await mergeMutation.mutateAsync(hasLocalMergeableRepo ? { method: bulkMethod } : {})
      applyMergeOutcome(outcome)
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
    finally {
      setMergingRepoId(null)
    }
  }

  const handleMergeSingle = async (repositoryId: string, method: MergeMethod): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    setMergingRepoId(repositoryId)
    setConflictsByRepo((current) => {
      const next = { ...current }
      delete next[repositoryId]
      return next
    })
    try {
      const outcome = await mergeMutation.mutateAsync({ repositoryId, method })
      applyMergeOutcome(outcome)
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
    finally {
      setMergingRepoId(null)
    }
  }

  const handleResolveConflict = async (repositoryId: string, conflictFiles: string[], errorText: string | null): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    setResolvingRepoId(repositoryId)
    const feedbackLines = [
      'Please resolve the merge conflict against the target branch and push/update the branch so it merges cleanly.',
      conflictFiles.length > 0 ? `Conflicting files: ${conflictFiles.join(', ')}` : null,
      errorText ? `Error details: ${errorText}` : null,
    ].filter(Boolean)
    try {
      await rejectMutation.mutateAsync({
        resolveConflict: true,
        repositoryIds: [repositoryId],
        feedback: feedbackLines.join('\n'),
      })
      setConflictsByRepo((current) => {
        const next = { ...current }
        delete next[repositoryId]
        return next
      })
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
    finally {
      setResolvingRepoId(null)
    }
  }

  const handleRejectSubmit = async (): Promise<void> => {
    const trimmed = rejectFeedback.trim()
    if (!ticketId || !trimmed)
      return
    setBanner(null)
    try {
      await rejectMutation.mutateAsync({ feedback: trimmed })
      setRejectFeedback('')
      setRejectOpen(false)
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
  }

  const handleAccept = async (): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    try {
      await acceptMutation.mutateAsync()
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
  }

  const handleDismiss = async (): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    try {
      await dismissMutation.mutateAsync()
      setDismissModalOpen(false)
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
  }

  const handleExport = async (): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    try {
      await exportMutation.mutateAsync()
      setBanner({ tone: 'success', text: t('resultPageExportSuccess') })
    }
    catch (reason) {
      setBanner({ tone: 'error', text: reason instanceof Error ? reason.message : t('commonError') })
    }
  }

  const summaryMarkdown = data?.resultSummary?.trim() || data?.latestWorkerReport?.trim() || ''

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('resultPageTitle')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go(returnTo)}>
          {t('resultPageBack')}
        </Button>
        {ticketId && (
          <Button variant="outline" size="sm" onClick={() => openTicket(ticketId)}>
            {t('resultPageOpenDetail')}
          </Button>
        )}
      </div>

      {resultQuery.isLoading && <p role="status" className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>}
      {resultQuery.error && (
        <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
          {resultQuery.error instanceof Error ? resultQuery.error.message : t('resultPageLoadFailed')}
        </p>
      )}
      {!data && !resultQuery.isLoading && !resultQuery.error && (
        <Empty title={t('ticketNotFound')} description={t('ticketNotFoundDescription')} icon={<SupermeshIcon width={28} height={28} />} />
      )}

      {data && (
        <>
          <header className="flex flex-col gap-4 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-(--dsw-alias-label-tertiary)">{data.ticketId}</span>
                  <Tag tone="outline">{data.projectName}</Tag>
                  <Tag tone={TICKET_STATUS_META[data.status].tone}>{t(TICKET_STATUS_META[data.status].label)}</Tag>
                  <Tag tone={TICKET_DELIVERY_MODE_META[data.deliveryMode].tone}>{t(TICKET_DELIVERY_MODE_META[data.deliveryMode].label)}</Tag>
                </div>
                <h2 className="m-0 text-lg leading-7 font-semibold text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                  {data.title}
                </h2>
              </div>

              {(!ticketClosed || canContinueTask) && (
                <div className="flex flex-wrap items-center gap-2">
                  {!ticketClosed && !isTask && unmergedRepos.length > 0 && (
                    <>
                      {hasLocalMergeableRepo && (
                        <SegmentedControl
                          id={`${controlId}-bulk-method`}
                          label={t('resultPageMergeAll')}
                          value={bulkMethod}
                          onChange={value => setBulkMethod(value as 'squash' | 'merge')}
                          options={[
                            { value: 'squash', label: t('resultPageMergeMethodSquash') },
                            { value: 'merge', label: t('resultPageMergeMethodMerge') },
                          ]}
                        />
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={anyBusy}
                        onClick={() => void handleMergeAll()}
                      >
                        {t(mergingRepoId === '__all__' ? 'resultPageMerging' : 'resultPageMergeAll')}
                      </Button>
                    </>
                  )}
                  {!ticketClosed && (
                    <Button
                      type="button"
                      size="sm"
                      variant={unmergedRepos.length === 0 ? 'primary' : 'outline'}
                      disabled={anyBusy}
                      onClick={() => void handleAccept()}
                    >
                      {t(acceptMutation.isPending ? 'resultPageAccepting' : 'resultPageAcceptComplete')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={anyBusy}
                    onClick={() => setRejectOpen(open => !open)}
                  >
                    {t(isTask ? 'resultPageContinueWorkButton' : 'resultPageRejectButton')}
                  </Button>
                  {!ticketClosed && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={anyBusy}
                      className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
                      onClick={() => setDismissModalOpen(true)}
                    >
                      {t('resultPageDismissButton')}
                    </Button>
                  )}
                </div>
              )}
            </div>

            {data.status === 'done' && (
              <p role="status" className="m-0 rounded-xl border border-(--dsw-alias-state-success-primary)/40 bg-(--dsw-alias-state-success-primary)/8 px-3.5 py-2 text-xs text-(--dsw-alias-state-success-primary)">
                {t(isTask ? 'resultPageTaskDoneBanner' : 'resultPageTicketDoneBanner')}
              </p>
            )}
            {data.status === 'cancelled' && (
              <p role="status" className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/50 px-3.5 py-2 text-xs text-(--dsw-alias-label-secondary)">
                {t('resultPageTicketCancelledBanner')}
              </p>
            )}

            {banner && (
              <p
                role={banner.tone === 'error' ? 'alert' : 'status'}
                className={`m-0 rounded-xl border px-3.5 py-2 text-xs ${
                  banner.tone === 'error'
                    ? 'border-(--dsw-alias-state-error-primary)/40 bg-(--dsw-alias-state-error-primary)/5 text-(--dsw-alias-state-error-primary)'
                    : 'border-(--dsw-alias-state-success-primary)/40 bg-(--dsw-alias-state-success-primary)/8 text-(--dsw-alias-state-success-primary)'
                }`}
              >
                {banner.text}
              </p>
            )}

            {rejectOpen && canReject && (
              <form
                className="flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/50 p-3.5"
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleRejectSubmit()
                }}
              >
                <label className="text-xs font-medium text-(--dsw-alias-label-primary)">{t(isTask ? 'resultPageContinueWorkTitle' : 'resultPageRejectTitle')}</label>
                <textarea
                  rows={3}
                  required
                  value={rejectFeedback}
                  disabled={rejectMutation.isPending}
                  placeholder={t(isTask ? 'resultPageContinueWorkPlaceholder' : 'resultPageRejectPlaceholder')}
                  onChange={event => setRejectFeedback(event.currentTarget.value)}
                  className="w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
                />
                <div className="flex items-center justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" disabled={rejectMutation.isPending} onClick={() => setRejectOpen(false)}>
                    {t('commonCancel')}
                  </Button>
                  <Button type="submit" size="sm" variant="primary" disabled={rejectMutation.isPending || !rejectFeedback.trim()}>
                    {t(rejectMutation.isPending ? 'resultPageRejecting' : isTask ? 'resultPageContinueWorkButton' : 'resultPageRejectSubmit')}
                  </Button>
                </div>
              </form>
            )}
          </header>

          {inputImages.length > 0 && (
            <section className="flex flex-col gap-2.5 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4" aria-label={t('resultPageInputMediaTitle')}>
              <div className="flex items-center gap-2">
                <h3 className="m-0 text-xs font-semibold text-(--dsw-alias-label-secondary)">
                  {t('resultPageInputMediaTitle')}
                </h3>
                <Tag tone="quiet" className="px-1.5! py-0! text-[10px]! leading-4!">
                  {inputImages.length}
                </Tag>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {inputImages.map(media => (
                  <a
                    key={media.id}
                    href={media.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex w-40 flex-col overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 no-underline transition-colors hover:border-(--dsw-alias-state-business-primary)"
                  >
                    <img
                      src={media.url}
                      alt={media.caption || media.name}
                      loading="lazy"
                      className="h-24 w-full object-cover"
                    />
                    <span className="truncate border-t border-(--dsw-alias-border-l3) px-2 py-1 text-[11px] text-(--dsw-alias-label-secondary)">
                      {media.caption || media.name}
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}

          <DeliverableShowcase
            deliverables={data.deliverables}
            summaryMarkdown={summaryMarkdown}
            markdownLabels={markdownLabels}
            exporting={exportMutation.isPending}
            onExport={() => void handleExport()}
          />

          {data.repositories.length === 0
            ? (
                <section className="rounded-xl border border-dashed border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-4 py-3 text-xs text-(--dsw-alias-label-secondary)">
                  <span className="font-medium text-(--dsw-alias-label-primary)">{t('resultPageNoReposTitle')}</span>
                  <span className="mx-1.5 text-(--dsw-alias-label-tertiary)">·</span>
                  <span>{t('resultPageNoReposDesc')}</span>
                </section>
              )
            : (
                <section className="flex flex-col gap-2" aria-label={t('resultPageReposTitle')}>
                  <div className="flex items-center gap-2 px-0.5">
                    <h3 className="m-0 text-xs font-semibold text-(--dsw-alias-label-secondary)">
                      {t('resultPageReposTitle')}
                    </h3>
                    <Tag tone="quiet" className="px-1.5! py-0! text-[10px]! leading-4!">
                      {data.repositories.length}
                    </Tag>
                  </div>
                  <div className="flex flex-col gap-2">
                    {data.repositories.map(repo => (
                      <RepoDeliveryCard
                        key={repo.repositoryId}
                        repo={repo}
                        isTask={isTask}
                        ticketClosed={ticketClosed}
                        merging={mergeMutation.isPending && (mergingRepoId === repo.repositoryId || mergingRepoId === '__all__')}
                        resolving={rejectMutation.isPending && resolvingRepoId === repo.repositoryId}
                        conflictState={conflictsByRepo[repo.repositoryId]}
                        onMerge={(repositoryId, method) => void handleMergeSingle(repositoryId, method)}
                        onResolveConflict={(repositoryId, files, err) => void handleResolveConflict(repositoryId, files, err)}
                      />
                    ))}
                  </div>
                </section>
              )}

          <TimelineSummary timeline={data.timeline} />
        </>
      )}

      <Modal
        open={dismissModalOpen}
        onClose={() => setDismissModalOpen(false)}
        title={t('ticketCancelTitle')}
        closeLabel={t('ticketCancelDismiss')}
        description={t('ticketCancelDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={dismissMutation.isPending} onClick={() => setDismissModalOpen(false)}>
              {t('ticketCancelDismiss')}
            </Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={dismissMutation.isPending}
              onClick={() => void handleDismiss()}
            >
              {t(dismissMutation.isPending ? 'ticketCancelling' : 'ticketCancelConfirm')}
            </Button>
          </>
        )}
      />
    </section>
  )
}
