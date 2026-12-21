import type { ReactNode } from 'react'
import type { GetApiSupermeshPendingResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshAskIdAnswer } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { channelMeta } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

type PendingAskItem = GetApiSupermeshPendingResponse['pendingAsks'][number]

const REPO_SOURCE_KEYS = {
  local: 'repoAddSourceLocal',
  clone: 'repoAddSourceClone',
  init: 'repoAddSourceInit',
} as const

export function AskCard({
  asks,
  loading,
  error,
}: {
  asks: readonly PendingAskItem[]
  loading: boolean
  error: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { openThread, openTicket } = useActions()
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [failures, setFailures] = useState<Record<string, string>>({})

  const answer = useMutation({
    mutationFn: (input: { id: string, body: PostApiSupermeshAskidAnswerBody }) =>
      postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, input.body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.pending })
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.ticket })
      void client.invalidateQueries({ queryKey: keys.status })
      void client.invalidateQueries({ queryKey: keys.node })
    },
  })

  const submitBody = async (id: string, body: PostApiSupermeshAskidAnswerBody): Promise<boolean> => {
    setPendingId(id)
    setFailures((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
    try {
      const result = await answer.mutateAsync({ id, body })
      const settled = Boolean(result && (result.answeredBy || result.answeredAt || result.closedAt || result.status === 'cancelled' || result.status === 'done'))
      if (!result || result.id !== id || !settled)
        throw new Error(t('askSubmitFailed'))
      if (result.repoAction && !result.repoAction.ok)
        throw new Error(t('repoAddFailed', { error: result.repoAction.error ?? t('commonError') }))
      return true
    }
    catch (reason) {
      setFailures(current => ({
        ...current,
        [id]: reason instanceof Error ? reason.message : t('askSubmitFailed'),
      }))
      return false
    }
    finally {
      setPendingId(current => current === id ? null : current)
    }
  }

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-label={t('actionCenterPendingAsks')}>
      <header className="flex flex-none flex-wrap items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-5 py-2">
        <div className="min-w-0">
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[13px] font-medium">{t('actionCenterPendingAsks')}</h2>
            <Tag tone={asks.length > 0 ? 'warning' : 'quiet'}>{asks.length}</Tag>
          </div>
          <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('actionCenterPendingAsksDesc')}</p>
        </div>
      </header>

      <div className="flex flex-col gap-3 p-5">
        {error && (
          <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
            {error.message || t('askLoadFailed')}
          </p>
        )}

        {loading && !asks.length
          ? <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('commonLoading')}</p>
          : !asks.length
              ? (
                  <Empty
                    compact
                    className="!min-h-0 !gap-1 rounded-xl border border-dashed border-(--dsw-alias-border-l3) px-4 py-5"
                    title={t('actionCenterPendingAsksEmpty')}
                    description={t('actionCenterPendingAsksEmptyDesc')}
                  />
                )
              : (
                  <ul className="m-0 flex list-none flex-col gap-3 p-0">
                    {asks.map((message) => {
                      const approval = message.approval
                      const repoAction = message.repoAction
                      const isRepoAdd = message.actionKind === 'repo_add' || Boolean(repoAction)
                      const busy = answer.isPending && pendingId === message.id
                      const failure = failures[message.id]
                      const ChannelIcon = approval && channelMeta(approval.channelId).icon
                      const channelLabel = approval && t(channelMeta(approval.channelId).label)

                      return (
                        <li key={message.id} className="flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {isRepoAdd && <Tag tone="info">{t('repoAddBadge')}</Tag>}
                              {repoAction && <Tag tone="neutral">{t(REPO_SOURCE_KEYS[repoAction.sourceKind])}</Tag>}
                              {approval && <Tag tone="warning">{t('askApprovalBadge')}</Tag>}
                              {ChannelIcon && channelLabel && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-(--dsw-alias-label-primary)">
                                  <ChannelIcon width={14} height={14} />
                                  <span>{channelLabel}</span>
                                </span>
                              )}
                              {message.projectName && <Tag tone="outline">{message.projectName}</Tag>}
                              {message.ticketId && (
                                <button
                                  type="button"
                                  onClick={() => openTicket(message.ticketId!)}
                                  className="cursor-pointer border-0 bg-transparent p-0 text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline"
                                >
                                  {message.ticketTitle ? `${message.ticketId} · ${message.ticketTitle}` : message.ticketId}
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <time dateTime={message.createdAt} className="text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">
                                {new Date(message.createdAt).toLocaleString()}
                              </time>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                className="h-6! px-1.5! text-[11px]! text-(--dsw-alias-label-tertiary)! hover:text-(--dsw-alias-label-primary)!"
                                onClick={() => void submitBody(message.id, { decision: 'dismiss' })}
                              >
                                {t('askDismissButton')}
                              </Button>
                            </div>
                          </div>

                          {isRepoAdd && repoAction && (
                            <dl className="m-0 grid gap-x-4 gap-y-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3.5 py-2.5 text-xs @min-[540px]:grid-cols-2">
                              {(repoAction.projectName || repoAction.projectId || message.projectName) && (
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('repoAddProjectLabel')}</dt>
                                  <dd className="m-0 truncate font-medium text-(--dsw-alias-label-primary)">{repoAction.projectName ?? message.projectName ?? repoAction.projectId}</dd>
                                </div>
                              )}
                              {repoAction.name && (
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('repoAddNameLabel')}</dt>
                                  <dd className="m-0 truncate font-medium text-(--dsw-alias-label-primary)">{repoAction.name}</dd>
                                </div>
                              )}
                              {repoAction.directory && (
                                <div className="min-w-0 @min-[540px]:col-span-2">
                                  <dt className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('repoAddDirectoryLabel')}</dt>
                                  <dd className="m-0 break-all font-mono text-[11px] text-(--dsw-alias-label-primary)">{repoAction.directory}</dd>
                                </div>
                              )}
                              {repoAction.url && (
                                <div className="min-w-0 @min-[540px]:col-span-2">
                                  <dt className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('repoAddUrlLabel')}</dt>
                                  <dd className="m-0 break-all font-mono text-[11px] text-(--dsw-alias-label-primary)">{repoAction.url}</dd>
                                </div>
                              )}
                              {repoAction.defaultBranch && (
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('repoAddBranchLabel')}</dt>
                                  <dd className="m-0 font-mono text-[11px] text-(--dsw-alias-label-primary)">{repoAction.defaultBranch}</dd>
                                </div>
                              )}
                            </dl>
                          )}

                          {approval && (approval.title || approval.summary) && (
                            <div className="flex flex-col gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3.5 py-2.5">
                              {approval.title && (
                                <p className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{approval.title}</p>
                              )}
                              {approval.summary && (
                                <p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{approval.summary}</p>
                              )}
                            </div>
                          )}

                          <p className="m-0 whitespace-pre-wrap text-[13px] leading-5 text-(--dsw-alias-label-primary)">{message.message}</p>

                          {isRepoAdd && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={busy}
                                onClick={() => void submitBody(message.id, { decision: 'approve', answer: '批准' })}
                              >
                                {t('repoAddApproveButton')}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void submitBody(message.id, { decision: 'reject', answer: '拒绝' })}
                              >
                                {t('repoAddRejectButton')}
                              </Button>
                            </div>
                          )}

                          {!isRepoAdd && approval && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={busy}
                                onClick={() => void submitBody(message.id, { decision: 'approve', answer: '允许建单' })}
                              >
                                {t('askApproveButton')}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void submitBody(message.id, { decision: 'reject', answer: '忽略' })}
                              >
                                {t('askRejectButton')}
                              </Button>
                              {message.threadId && (
                                <Button type="button" size="sm" variant="ghost" onClick={() => openThread(message.threadId!)}>
                                  {t('askOpenTopic')}
                                </Button>
                              )}
                            </div>
                          )}

                          {!isRepoAdd && (
                            <form
                              className="flex flex-wrap items-center gap-2"
                              onSubmit={(event) => {
                                event.preventDefault()
                                const form = event.currentTarget
                                const text = String(new FormData(form).get('answer') ?? '').trim()
                                if (!text)
                                  return
                                void submitBody(message.id, { answer: text }).then((ok) => {
                                  if (ok)
                                    form.reset()
                                })
                              }}
                            >
                              <Input name="answer" required aria-label={t('askInputLabel')} placeholder={t('askInputLabel')} disabled={busy} className="min-w-44 flex-1 !text-xs" />
                              <Button type="submit" size="sm" variant={approval ? 'outline' : 'primary'} disabled={busy}>{t('askSubmit')}</Button>
                              {!approval && message.threadId && (
                                <Button type="button" size="sm" variant="outline" onClick={() => openThread(message.threadId!)}>
                                  {t('askOpenTopic')}
                                </Button>
                              )}
                            </form>
                          )}

                          {failure && (
                            <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
                              {failure}
                            </p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
      </div>
    </section>
  )
}
