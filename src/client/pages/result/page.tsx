import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { MergeMethod, RepoConflictState } from '@/client/pages/result/components/repo-delivery-card'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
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
import { TicketHeader } from '@/client/components/ticket-header'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { ArtifactList, DeliverableShowcase, ExportActions, getAttachments } from '@/client/pages/result/components/deliverable-showcase'
import { DeliveryOverview } from '@/client/pages/result/components/delivery-overview'
import { MergeMethodSelect } from '@/client/pages/result/components/merge-method-select'
import { isNoChangeRepo, RepoDeliveryCard } from '@/client/pages/result/components/repo-delivery-card'
import { RepositoryChecks } from '@/client/pages/result/components/repository-checks'
import { TimelinePanel } from '@/client/pages/ticket/detail/components/timeline-panel'

type ResultView = 'overview' | 'attachments' | 'process'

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

  const [active, setView] = useState<ResultView>('overview')
  const [bulkMethod, setBulkMethod] = useState<'squash' | 'merge'>('squash')
  const [conflictsByRepo, setConflictsByRepo] = useState<Record<string, RepoConflictState>>({})
  const [banner, setBanner] = useState<{ tone: 'success' | 'error', text: string } | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectFeedback, setRejectFeedback] = useState('')
  const [dismissModalOpen, setDismissModalOpen] = useState(false)
  const [mergingRepoId, setMergingRepoId] = useState<string | null>(null)
  const [resolvingRepoId, setResolvingRepoId] = useState<string | null>(null)

  const invalidateAll = () => {
    void client.invalidateQueries({ queryKey: keys.pending })
    void client.invalidateQueries({ queryKey: keys.ticket })
    void client.invalidateQueries({ queryKey: keys.ticketCount })
    if (ticketId) {
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
      return client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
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
    : (data?.repositories ?? []).filter(repo => repo.status !== 'merged' && repo.status !== 'closed' && !isNoChangeRepo(repo))
  const hasLocalMergeableRepo = unmergedRepos.some(repo => repo.availableMergeMethods.includes('merge') || repo.availableMergeMethods.includes('squash'))
  const anyBusy = mergeMutation.isPending || rejectMutation.isPending || acceptMutation.isPending || dismissMutation.isPending

  const { visuals, artifacts } = getAttachments(data ?? null)
  const hasIssue = unmergedRepos.some(repo => conflictsByRepo[repo.repositoryId] || repo.mergeError)
  const attachmentCount = visuals.length
  const views: { id: ResultView, label: string, count?: number }[] = [
    { id: 'overview', label: t('resultOverviewTab') },
    { id: 'attachments', label: t('resultAttachmentsTab'), count: attachmentCount || undefined },
    { id: 'process', label: t('resultProcessTab') },
  ]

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
        text: hasConflict ? t('resultPageConflictTitle') : (firstError ?? t('commonError')),
      })
    }
  }

  const handleMerge = async (repositoryId?: string, method?: MergeMethod): Promise<void> => {
    if (!ticketId)
      return
    setBanner(null)
    setMergingRepoId(repositoryId ?? '__all__')
    setConflictsByRepo((current) => {
      if (!repositoryId)
        return {}
      const next = { ...current }
      delete next[repositoryId]
      return next
    })
    try {
      const input = repositoryId ? { repositoryId, method } : hasLocalMergeableRepo ? { method: bulkMethod } : {}
      const outcome = await mergeMutation.mutateAsync(input)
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
      setBanner({ tone: 'success', text: t('resultPageFeedbackSent') })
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
      setBanner({ tone: 'success', text: t('resultPageFeedbackSent') })
      setConflictsByRepo({})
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

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('resultPageTitle')}>
      <div>
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go(returnTo)}>
          {t('resultPageBack')}
        </Button>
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
          <div className="flex min-w-0 flex-col gap-3">
            <TicketHeader
              ticketId={data.ticketId}
              ticket={data}
              pr={data.prUrl ? data : data.repositories.find(repo => repo.prUrl) ?? data}
              sessionId={data.latestWorkerId}
              actions={ticketClosed || rejectOpen
                ? []
                : [
                    ...(unmergedRepos.length > 0 && active !== 'overview' ? [{ id: 'review', label: t(hasIssue ? 'resultReviewConflict' : 'resultReviewRepos'), run: () => setView('overview') }] : []),
                    ...(unmergedRepos.length > 0 ? [{ id: 'accept', label: t(acceptMutation.isPending ? 'resultPageAccepting' : 'resultPageAcceptComplete'), disabled: anyBusy, run: handleAccept }] : []),
                    { id: 'cancel', label: t('resultPageDismissButton'), disabled: anyBusy, danger: true, run: () => setDismissModalOpen(true) },
                  ]}
            >
              {data.ciState && !data.repositories.some(repo => repo.ciState) && <RepositoryChecks checks={{ prUrl: null, prState: null, ciState: data.ciState }} />}
              <Button variant={ticketClosed && !canContinueTask ? 'primary' : 'outline'} size="sm" onClick={() => openTicket(data.ticketId)}>
                {t('resultPageOpenDetail')}
              </Button>
              {canReject && !rejectOpen && (
                <>
                  {!ticketClosed && unmergedRepos.length === 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={anyBusy}
                      onClick={() => void handleAccept()}
                    >
                      {t(acceptMutation.isPending ? 'resultPageAccepting' : 'resultPageAcceptComplete')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={canContinueTask ? 'primary' : 'outline'}
                    aria-expanded={rejectOpen}
                    disabled={anyBusy}
                    onClick={() => {
                      setBanner(null)
                      setRejectOpen(true)
                    }}
                  >
                    {t(isTask ? 'resultPageContinueWorkButton' : 'resultPageRejectButton')}
                  </Button>
                </>
              )}
            </TicketHeader>
            {canContinueTask && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('resultPageTaskDoneBanner')}</p>}
            {banner && (
              <p role={banner.tone === 'error' ? 'alert' : 'status'} className={`m-0 text-[13px] [overflow-wrap:anywhere] ${banner.tone === 'error' ? 'text-(--dsw-alias-state-error-primary)' : 'text-(--dsw-alias-label-primary)'}`}>
                {banner.text}
              </p>
            )}

            {rejectOpen && canReject && (
              <form
                className="flex min-w-0 flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4"
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleRejectSubmit()
                }}
              >
                <label htmlFor={`${controlId}-feedback`} className="text-sm font-medium text-(--dsw-alias-label-primary)">{t(isTask ? 'resultPageContinueWorkTitle' : 'resultPageRejectTitle')}</label>
                <textarea
                  id={`${controlId}-feedback`}
                  rows={4}
                  autoFocus
                  required
                  value={rejectFeedback}
                  disabled={anyBusy}
                  placeholder={t(isTask ? 'resultPageContinueWorkPlaceholder' : 'resultPageRejectPlaceholder')}
                  onChange={event => setRejectFeedback(event.currentTarget.value)}
                  className="box-border w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3 py-2 font-[inherit] text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
                />
                <div className="flex items-center justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" disabled={anyBusy} onClick={() => setRejectOpen(false)}>
                    {t('commonCollapse')}
                  </Button>
                  <Button type="submit" size="sm" variant="primary" disabled={anyBusy || !rejectFeedback.trim()}>
                    {t(rejectMutation.isPending ? 'resultPageRejecting' : isTask ? 'resultPageContinueSubmit' : 'resultPageRejectSubmit')}
                  </Button>
                </div>
              </form>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-(--dsw-alias-border-l3)">
            <div role="tablist" aria-label={t('resultPageTitle')} className="flex min-w-0 flex-wrap gap-x-5">
              {views.map((item, index) => (
                <button
                  key={item.id}
                  id={`${controlId}-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={item.id === active}
                  aria-controls={`${controlId}-panel`}
                  tabIndex={item.id === active ? 0 : -1}
                  onClick={() => setView(item.id)}
                  onKeyDown={(event) => {
                    const targets: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: views.length - 1 }
                    const next = targets[event.key]
                    if (next === undefined)
                      return
                    event.preventDefault()
                    const target = views[(next + views.length) % views.length]!
                    setView(target.id)
                    event.currentTarget.ownerDocument.getElementById(`${controlId}-${target.id}`)?.focus()
                  }}
                  className="flex cursor-pointer items-center gap-1.5 border-0 border-b-2 border-transparent bg-transparent px-0 py-2.5 text-[13px] text-(--dsw-alias-label-secondary) hover:text-(--dsw-alias-label-primary) aria-selected:border-(--dsw-alias-label-primary) aria-selected:font-semibold aria-selected:text-(--dsw-alias-label-primary)"
                >
                  {item.label}
                  {item.count && <span className="text-xs font-normal text-(--dsw-alias-label-secondary)">{item.count}</span>}
                  {item.id === 'overview' && active !== 'overview' && hasIssue && <span className="text-xs text-(--dsw-alias-state-error-primary)">{t('resultPageMergeErrorTitle')}</span>}
                </button>
              ))}
            </div>
            <ExportActions deliverables={data.deliverables} exporting={exportMutation.isPending} onExport={() => void handleExport()} />
          </div>
          <div role="tabpanel" id={`${controlId}-panel`} aria-labelledby={`${controlId}-${active}`} className="min-w-0">
            {active === 'overview' && (
              <DeliveryOverview data={data} labels={markdownLabels} reports={artifacts.length > 0 && <ArtifactList artifacts={artifacts} markdownLabels={markdownLabels} />}>
                {data.repositories.length > 0 && (
                  <section className="@container min-w-0 divide-y divide-(--dsw-alias-border-l3) rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-label={t('resultPageReposTitle')}>
                    {data.repositories.map(repo => (
                      <RepoDeliveryCard
                        key={repo.repositoryId}
                        repo={repo}
                        isTask={isTask}
                        ticketClosed={ticketClosed}
                        busy={anyBusy}
                        primary={!hasIssue && unmergedRepos.length === 1}
                        merging={mergeMutation.isPending && (mergingRepoId === repo.repositoryId || mergingRepoId === '__all__')}
                        resolving={rejectMutation.isPending && resolvingRepoId === repo.repositoryId}
                        conflictState={conflictsByRepo[repo.repositoryId]}
                        onMerge={(repositoryId, method) => void handleMerge(repositoryId, method)}
                        onResolveConflict={(repositoryId, files, err) => void handleResolveConflict(repositoryId, files, err)}
                      />
                    ))}
                    {!ticketClosed && unmergedRepos.length > 1 && (
                      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 px-4 py-3">
                        {hasLocalMergeableRepo && (
                          <MergeMethodSelect
                            scope={t('resultPageMergeAll')}
                            methods={['squash', 'merge']}
                            value={bulkMethod}
                            disabled={anyBusy}
                            onChange={setBulkMethod}
                          />
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant={hasIssue ? 'outline' : 'primary'}
                          disabled={anyBusy}
                          onClick={() => void handleMerge()}
                        >
                          {t(mergingRepoId === '__all__' ? 'resultPageMerging' : 'resultPageMergeAll')}
                        </Button>
                      </div>
                    )}
                  </section>
                )}
              </DeliveryOverview>
            )}
            {active === 'attachments' && (attachmentCount > 0
              ? <DeliverableShowcase visuals={visuals} />
              : <Empty inline title={t('resultAttachmentsEmpty')} />)}
            {active === 'process' && <TimelinePanel ticketId={data.ticketId} timeline={data.timeline} closed />}
          </div>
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
