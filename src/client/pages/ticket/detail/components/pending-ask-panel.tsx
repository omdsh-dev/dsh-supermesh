import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshAskIdAnswer } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'

type InboxMessage = GetApiSupermeshTicketidResponse['inbox'][number]

export function PendingAskPanel({
  ticketId,
  asks,
}: {
  ticketId: string
  asks: readonly InboxMessage[]
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [failures, setFailures] = useState<Record<string, string>>({})

  const answerMutation = useMutation({
    mutationFn: (input: { id: string, body: PostApiSupermeshAskidAnswerBody }) =>
      postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, input.body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
      void client.invalidateQueries({ queryKey: keys.pending })
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.ticket })
    },
  })

  if (asks.length === 0)
    return null

  const submit = async (id: string, body: PostApiSupermeshAskidAnswerBody): Promise<boolean> => {
    setBusyId(id)
    setFailures((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
    try {
      const result = await answerMutation.mutateAsync({ id, body })
      if (!result || result.id !== id || (!result.answeredBy && !result.answeredAt))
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
      setBusyId(current => current === id ? null : current)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-(--dsw-alias-state-warn-primary)/60 bg-(--dsw-alias-state-warn-primary)/5 p-4" aria-label={t('ticketDetailPendingAskTitle')}>
      <div className="flex items-center gap-2">
        <h3 className="m-0 text-sm font-semibold text-(--dsw-alias-state-warn-primary)">{t('ticketDetailPendingAskTitle')}</h3>
        <Tag tone="warning">{asks.length}</Tag>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {asks.map((ask) => {
          const isRepoAdd = ask.actionKind === 'repo_add'
          const busy = answerMutation.isPending && busyId === ask.id
          const failure = failures[ask.id]

          return (
            <li key={ask.id} className="flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {isRepoAdd && <Tag tone="info">{t('repoAddBadge')}</Tag>}
                  {ask.title && <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{ask.title}</span>}
                </div>
                <time dateTime={ask.createdAt} className="text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">
                  {new Date(ask.createdAt).toLocaleString()}
                </time>
              </div>
              <p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                {ask.message}
              </p>

              {isRepoAdd
                ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => void submit(ask.id, { decision: 'approve', answer: '批准' })}>
                        {t('repoAddApproveButton')}
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void submit(ask.id, { decision: 'reject', answer: '拒绝' })}>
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
                        if (!text)
                          return
                        void submit(ask.id, { answer: text }).then((ok) => {
                          if (ok)
                            form.reset()
                        })
                      }}
                    >
                      <Input name="answer" required aria-label={t('askInputLabel')} placeholder={t('askInputLabel')} disabled={busy} className="min-w-48 flex-1 !text-xs" />
                      <Button type="submit" size="sm" variant="primary" disabled={busy}>{t('askSubmit')}</Button>
                    </form>
                  )}

              {failure && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
