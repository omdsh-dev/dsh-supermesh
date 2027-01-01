import type { ReactNode } from 'react'
import type { GetApiSupermeshPendingResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { postApiSupermeshAskIdAnswer } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { channelMeta } from '@/client/config/channels'
import { refreshAnswer } from '@/client/config/refresh'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { QuestionCard } from '@/client/pages/overview/components/ask-question-card'
import { RepoCard } from '@/client/pages/overview/components/ask-repo-card'

type PendingAskItem = GetApiSupermeshPendingResponse['pendingAsks'][number]

function fmtDate(value: string): string {
  return new Date(value).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function AskCard({ asks, loading, error }: { asks: readonly PendingAskItem[], loading: boolean, error: Error | null }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { openThread, openTicket } = useActions()
  const answer = useMutation({
    mutationFn: async ({ id, body }: { id: string, body: PostApiSupermeshAskidAnswerBody }) => {
      const result = await postApiSupermeshAskIdAnswer({ id: encodeURIComponent(id) }, body)
      const settled = Boolean(result && (result.answeredBy || result.answeredAt || result.closedAt || result.status === 'cancelled' || result.status === 'done'))
      if (!result || result.id !== id || !settled)
        throw new Error(t('askSubmitFailed'))
      if (result.repoAction && !result.repoAction.ok)
        throw new Error(t('repoAddFailed', { error: result.repoAction.error ?? t('commonError') }))
    },
    onSettled: () => refreshAnswer(client),
  })
  const submitBody = (id: string, body: PostApiSupermeshAskidAnswerBody) => answer.mutate({ id, body })
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-label={t('actionCenterPendingAsks')}>
      <header className="flex flex-none flex-wrap items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-5 py-2">
        <div className="min-w-0">
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[13px] font-medium">{t('actionCenterPendingAsks')}</h2>
            {asks.length > 0 && <Tag tone="warning">{asks.length}</Tag>}
          </div>
          <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('actionCenterPendingAsksDesc')}</p>
        </div>
      </header>
      <div className="flex flex-col gap-3 p-4">
        {answer.error && !asks.some(item => item.id === answer.variables?.id) && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{answer.error.message}</p>}
        {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error.message || t('askLoadFailed')}</p>}
        {loading && !asks.length
          ? <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('commonLoading')}</p>
          : !asks.length
              ? <Empty compact className="!min-h-0 !gap-1 rounded-xl border border-dashed border-(--dsw-alias-border-l3) px-4 py-5" title={t('actionCenterPendingAsksEmpty')} description={t('actionCenterPendingAsksEmptyDesc')} />
              : (
                  <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                    {asks.map((message) => {
                      const busy = answer.isPending
                      const failure = answer.variables?.id === message.id && answer.error?.message ? answer.error.message : undefined
                      const onSubmit = (body: PostApiSupermeshAskidAnswerBody) => submitBody(message.id, body)
                      if (message.repoAction && message.actionKind === 'repo_add') {
                        return <RepoCard key={message.id} item={message} busy={busy} failure={failure} onSubmit={onSubmit} />
                      }
                      if (message.prompt) {
                        return <QuestionCard key={message.id} item={message} busy={busy} failure={failure} onSubmit={onSubmit} />
                      }
                      const approval = message.approval
                      const ChannelIcon = approval && channelMeta(approval.channelId).icon
                      const channelLabel = approval && t(channelMeta(approval.channelId).label)
                      return (
                        <li key={message.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3.5 py-2 [overflow-wrap:anywhere]">
                          <header className="flex min-w-0 items-start gap-2 text-xs text-(--dsw-alias-label-tertiary)">
                            {approval ? <Tag tone="warning">{t('askApprovalBadge')}</Tag> : <Tag tone="info">{t('askPendingTitle')}</Tag>}
                            {ChannelIcon && channelLabel && (
                              <span className="inline-flex items-center gap-1 font-medium text-(--dsw-alias-label-primary)">
                                <ChannelIcon width={14} height={14} />
                                <span>{channelLabel}</span>
                              </span>
                            )}
                            {message.projectName && <span className="min-w-0 truncate">{message.projectName}</span>}
                            {message.ticketId && (
                              <button type="button" onClick={() => openTicket(message.ticketId!)} className="shrink-0 cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] text-(--dsw-alias-label-tertiary) hover:underline">
                                工单
                                {message.ticketId}
                              </button>
                            )}
                            <div className="ml-auto flex shrink-0 items-center gap-1">
                              <span className="text-[11px] tabular-nums">{fmtDate(message.createdAt)}</span>
                              {(message.threadId || approval) && <Button type="button" size="sm" variant="ghost" disabled={busy} className="h-5! shrink-0 px-1 text-[11px]! text-(--dsw-alias-label-tertiary)!" onClick={() => submitBody(message.id, { decision: 'dismiss' })}>{t('askDismissCompact')}</Button>}
                            </div>
                          </header>
                          {(approval?.title || message.ticketTitle) && <h3 className="m-0 text-[14px] leading-5 font-medium">{approval?.title || message.ticketTitle}</h3>}
                          <p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{approval?.summary || message.message}</p>
                          <form
                            className="flex flex-wrap items-center gap-x-2 gap-y-1"
                            onSubmit={(event) => {
                              event.preventDefault()
                              const form = event.currentTarget
                              const text = String(new FormData(form).get('answer') ?? '').trim()
                              if (!text || busy)
                                return
                              answer.mutate({ id: message.id, body: { answer: text } }, { onSuccess: () => form.reset() })
                            }}
                          >
                            <Input name="answer" required aria-label={t('askInputLabel')} placeholder={t('askInputLabel')} disabled={busy} className="!h-7 min-w-16 flex-[1_1_5rem] !text-xs" />
                            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                              {message.threadId && <Button type="button" size="sm" variant="ghost" onClick={() => openThread(message.threadId!)}>{t('askOpenTopic')}</Button>}
                              <Button type="submit" size="sm" variant={approval ? 'outline' : 'primary'} disabled={busy}>{t('askSubmit')}</Button>
                              {approval && (
                                <>
                                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => submitBody(message.id, { decision: 'reject', answer: '忽略' })}>{t('askRejectButton')}</Button>
                                  <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => submitBody(message.id, { decision: 'approve', answer: '允许建单' })}>{t('askApproveButton')}</Button>
                                </>
                              )}
                            </div>
                          </form>
                          {failure && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
                        </li>
                      )
                    })}
                  </ul>
                )}
      </div>
    </section>
  )
}
