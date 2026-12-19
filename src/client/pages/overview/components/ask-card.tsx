import type { ReactNode } from 'react'
import type { PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshPending, postApiSupermeshAskIdAnswer } from '@/client/apis'
import { channelMeta } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

export function AskCard(): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { openThread } = useActions()
  const { data: pending, error: pendingError } = useQuery({
    queryKey: keys.pending,
    queryFn: () => getApiSupermeshPending(),
    refetchInterval: 15_000,
  })
  const answer = useMutation({
    mutationFn: (input: { id: string, body: PostApiSupermeshAskidAnswerBody }) =>
      postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, input.body),
    onSettled: () => client.invalidateQueries({ queryKey: keys.pending }),
  })
  const [failure, setFailure] = useState<string | null>(null)
  const asks = pending?.filter(message => message.kind === 'ask') ?? []

  const submitBody = (id: string, body: PostApiSupermeshAskidAnswerBody): void => {
    setFailure(null)
    void answer.mutateAsync({ id, body }).then((result) => {
      if (!result || result.id !== id || (!result.answeredBy && !result.answeredAt))
        throw new Error(t('askSubmitFailed'))
    }).catch((error: unknown) => {
      setFailure(error instanceof Error ? error.message : t('askSubmitFailed'))
    })
  }

  if (!asks.length && !failure && !pendingError)
    return null

  return (
    <details className="flex flex-col rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5" aria-label={t('askPendingTitle')}>
      <summary className="cursor-pointer text-sm font-medium">{t('askPendingTitle')}</summary>
      {asks.map((message) => {
        const approval = message.approval
        const ChannelIcon = approval && channelMeta(approval.channelId).icon
        const channelLabel = approval && t(channelMeta(approval.channelId).label)

        return (
          <div key={message.id} className="mt-3 flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3">
            {approval && (
              <div className="flex flex-col gap-1.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {ChannelIcon && channelLabel && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-(--dsw-alias-label-primary)">
                      <ChannelIcon width={14} height={14} />
                      <span>{channelLabel}</span>
                    </span>
                  )}
                  <Tag tone="warning">{t('askApprovalBadge')}</Tag>
                </div>
                {approval.title && (
                  <p className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{approval.title}</p>
                )}
                {approval.summary && (
                  <p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{approval.summary}</p>
                )}
              </div>
            )}

            <p className="m-0 whitespace-pre-wrap text-[13px] leading-5 text-(--dsw-alias-label-primary)">{message.message}</p>

            {approval && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={answer.isPending}
                  onClick={() => submitBody(message.id, { decision: 'approve', answer: '允许建单' })}
                >
                  {t('askApproveButton')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={answer.isPending}
                  onClick={() => submitBody(message.id, { decision: 'reject', answer: '忽略' })}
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

            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                const form = event.currentTarget
                submitBody(message.id, { answer: String(new FormData(form).get('answer') ?? '') })
              }}
            >
              <Input name="answer" required aria-label={t('askInputLabel')} disabled={answer.isPending} className="min-w-44 flex-1" />
              <Button type="submit" size="sm" variant={approval ? 'outline' : 'primary'} disabled={answer.isPending}>{t('askSubmit')}</Button>
              {!approval && message.threadId && (
                <Button type="button" size="sm" variant="outline" onClick={() => openThread(message.threadId!)}>
                  {t('askOpenTopic')}
                </Button>
              )}
            </form>
          </div>
        )
      })}
      {pendingError && <p role="alert" className="m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)">{pendingError instanceof Error ? pendingError.message : t('askLoadFailed')}</p>}
      {failure && <p role="alert" className="m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
    </details>
  )
}
