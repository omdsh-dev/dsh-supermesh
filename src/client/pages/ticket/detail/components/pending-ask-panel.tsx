import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, MarkdownText, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { postApiSupermeshAskIdAnswer } from '@/client/apis'
import { refreshAnswer } from '@/client/config/refresh'
import { useTranslation } from '@/client/hooks/use-translation'

type InboxMessage = GetApiSupermeshTicketidResponse['inbox'][number]

export function PendingAskPanel({
  asks,
  labels,
}: {
  asks: readonly InboxMessage[]
  labels: MarkdownLabels
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const answerMutation = useMutation({
    mutationFn: async ({ id, body }: { id: string, body: PostApiSupermeshAskidAnswerBody }) => {
      const result = await postApiSupermeshAskIdAnswer({ id: encodeURIComponent(id) }, body)
      if (!result || result.id !== id || (!result.answeredBy && !result.answeredAt))
        throw new Error(t('askSubmitFailed'))
      if (result.repoAction && !result.repoAction.ok)
        throw new Error(t('repoAddFailed', { error: result.repoAction.error ?? t('commonError') }))
    },
    onSettled: () => refreshAnswer(client),
  })
  const error = answerMutation.error && (
    <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{answerMutation.error.message || t('askSubmitFailed')}</p>
  )
  if (asks.length === 0)
    return error

  return (
    <section className="flex flex-col gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4" aria-label={t('ticketDetailPendingAskTitle')}>
      <div className="flex items-center gap-2">
        <h3 className="m-0 text-sm font-semibold">{t('ticketDetailPendingAskTitle')}</h3>
        {asks.length > 1 && <Tag tone="quiet">{asks.length}</Tag>}
      </div>
      {!asks.some(ask => ask.id === answerMutation.variables?.id) && error}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {asks.map((ask) => {
          const isRepoAdd = ask.actionKind === 'repo_add'
          const selected = answerMutation.variables?.id === ask.id

          return (
            <li key={ask.id} className="flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3 first:border-0 first:pt-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 flex-[1_1_16rem] text-[13px] leading-5 [overflow-wrap:anywhere]">
                  {isRepoAdd && <Tag tone="info">{t('repoAddBadge')}</Tag>}
                  {ask.title && <span className="block font-medium">{ask.title}</span>}
                  <MarkdownText text={ask.message} labels={labels} />
                </div>
                <time dateTime={ask.createdAt} className="text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">
                  {new Date(ask.createdAt).toLocaleString()}
                </time>
              </div>

              {isRepoAdd
                ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="primary" disabled={answerMutation.isPending} onClick={() => answerMutation.mutate({ id: ask.id, body: { decision: 'approve', answer: '批准' } })}>
                        {t('repoAddApproveButton')}
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={answerMutation.isPending} onClick={() => answerMutation.mutate({ id: ask.id, body: { decision: 'reject', answer: '拒绝' } })}>
                        {t('repoAddRejectButton')}
                      </Button>
                    </div>
                  )
                : (
                    <form
                      className="flex flex-wrap items-center gap-2"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const form = event.currentTarget
                        const text = String(new FormData(form).get('answer') ?? '').trim()
                        if (!text || answerMutation.isPending)
                          return
                        answerMutation.mutate({ id: ask.id, body: { answer: text } }, { onSuccess: () => form.reset() })
                      }}
                    >
                      <Input name="answer" required aria-label={t('askInputLabel')} placeholder={t('askInputLabel')} disabled={selected && answerMutation.isPending} className="min-w-48 flex-1 !text-xs" />
                      <Button type="submit" size="sm" variant="primary" disabled={answerMutation.isPending}>{t('askSubmit')}</Button>
                    </form>
                  )}

              {selected && error}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
