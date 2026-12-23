import type { ReactNode } from 'react'
import type { PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshPending, postApiSupermeshAskIdAnswer } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { refreshAnswer } from '@/client/config/refresh'
import { useTranslation } from '@/client/hooks/use-translation'

export function AnswerBox({ threadId }: { threadId: string }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { data: pending } = useQuery({
    queryKey: keys.pending,
    queryFn: () => getApiSupermeshPending(),
    refetchInterval: 15_000,
  })
  const answer = useMutation({
    mutationFn: (input: { id: string, body: PostApiSupermeshAskidAnswerBody }) =>
      postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, input.body),
    onSettled: () => refreshAnswer(client),
  })
  const [failure, setFailure] = useState<string | null>(null)
  const ask = pending?.pendingAsks.find(message => message.kind === 'ask' && message.threadId === threadId)
  if (!ask)
    return null

  const submitBody = (body: PostApiSupermeshAskidAnswerBody): void => {
    setFailure(null)
    void answer.mutateAsync({ id: ask.id, body }).then((result) => {
      if (!result || result.id !== ask.id || (!result.answeredBy && !result.answeredAt))
        throw new Error(t('askSubmitFailed'))
    }).catch((error: unknown) => {
      setFailure(error instanceof Error ? error.message : t('askSubmitFailed'))
    })
  }

  return (
    <section className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-medium">{t('askAnswerTopicTitle')}</h3>
        {ask.approval && <Tag tone="warning">{t('askApprovalBadge')}</Tag>}
      </div>

      {ask.approval && (ask.approval.title || ask.approval.summary) && (
        <div className="mt-2.5 flex flex-col gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2">
          {ask.approval.title && <p className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{ask.approval.title}</p>}
          {ask.approval.summary && <p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{ask.approval.summary}</p>}
        </div>
      )}

      <p className="m-0 mt-2 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{ask.message}</p>

      {ask.approval && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={answer.isPending}
            onClick={() => submitBody({ decision: 'approve', answer: '允许建单' })}
          >
            {t('askApproveButton')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={answer.isPending}
            onClick={() => submitBody({ decision: 'reject', answer: '忽略' })}
          >
            {t('askRejectButton')}
          </Button>
        </div>
      )}

      <form
        className="mt-3 flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          submitBody({ answer: String(new FormData(form).get('answer') ?? '') })
        }}
      >
        <Input name="answer" required aria-label={t('askInputLabel')} disabled={answer.isPending} />
        <Button type="submit" size="sm" variant={ask.approval ? 'outline' : 'primary'} disabled={answer.isPending}>{t('askSubmit')}</Button>
      </form>
      {failure && <p role="alert" className="m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
    </section>
  )
}
