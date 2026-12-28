import type { ReactNode } from 'react'
import { Button, Modal, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshTopicDetail, postApiSupermeshThreadUnsubscribe } from '@/client/apis'
import { formatActionError } from '@/client/components/action-error'
import { CompactId } from '@/client/components/compact-id'
import { Empty } from '@/client/components/empty'
import { ArrowLeftIcon } from '@/client/components/icons'
import { CHANNELS, isChannelKind } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { AnswerBox } from '@/client/pages/trigger/detail/components/answer-box'
import { Event } from '@/client/pages/trigger/detail/components/event'
import { formatTriggerThreadLabel, sourceHref, THREAD_KINDS, TRIAGE } from '@/client/pages/trigger/model'
import { sanitizeChatTitle } from '@/utils/display'

export function TriggerDetail(): ReactNode {
  const { t } = useTranslation()
  const { go, openTicket } = useActions()
  const client = useQueryClient()
  const id = useStore(state => state.trigger.selectedId)
  const focusTriggerId = useStore(state => state.trigger.focusTriggerId)
  const [confirmingUnsubscribe, setConfirmingUnsubscribe] = useState(false)
  const [unsubscribeReceipt, setUnsubscribeReceipt] = useState<string | null>(null)
  const detail = useQuery({
    queryKey: keys.topicDetail(id ?? ''),
    queryFn: () => getApiSupermeshTopicDetail({ id: id! }),
    enabled: Boolean(id),
    refetchInterval: 30_000,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })
  const events = detail.data ?? []
  const threadId = events[0]?.thread.id
  const unsubscribe = useMutation({
    mutationFn: () => {
      if (!threadId)
        throw new Error('thread_not_found')
      return postApiSupermeshThreadUnsubscribe({ threadId })
    },
    onSuccess: (result) => {
      setConfirmingUnsubscribe(false)
      setUnsubscribeReceipt(result.removed > 0 ? t('triggerUnsubscribeSuccess', { count: result.removed }) : t('triggerUnsubscribeAlready'))
    },
    onSettled: async () => {
      const keysToRefresh = [keys.topic, keys.thread, keys.trigger, keys.ticket, keys.pending, keys.status]
      await Promise.all([...(threadId ? [client.invalidateQueries({ queryKey: keys.topicDetail(threadId) })] : []), ...keysToRefresh.map(queryKey => client.invalidateQueries({ queryKey }))])
    },
  })
  const back = <Button size="sm" variant="ghost" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go('trigger')}>{t('triggerBack')}</Button>
  if (detail.error) {
    return (
      <section className="flex flex-col gap-5 pb-10">
        <div>{back}</div>
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{detail.error.message || '话题详情加载失败，请重试。'}</p>
      </section>
    )
  }
  if (detail.isLoading) {
    return (
      <section className="flex flex-col gap-5 pb-10">
        <div>{back}</div>
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">正在载入话题详情…</p>
      </section>
    )
  }
  if (!events.length) {
    return (
      <section className="flex flex-col gap-5 pb-10">
        <div>{back}</div>
        <Empty compact className="rounded-xl border border-(--dsw-alias-border-l3) p-5 [&>p]:text-sm [&>p]:text-(--dsw-alias-label-primary)" title={t('triggerTopicNotFound')} />
      </section>
    )
  }
  const latest = events[0]!
  const href = sourceHref(latest.channel, latest.thread.url)
  const channel = isChannelKind(latest.channel) ? t(CHANNELS[latest.channel].label) : latest.channel
  const threadLabel = formatTriggerThreadLabel(latest.thread, latest.channel, t)
  const threadTitle = sanitizeChatTitle(latest.thread.title, threadLabel.text)
  const tickets = [...new Set(events.flatMap(event => [...event.tickets]))]
  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('triggerTopicDetail')}>
      <div>{back}</div>
      <header>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)">
          <span>{channel}</span>
          {href
            ? (
                <a href={href} target="_blank" rel="noopener noreferrer" title={t('triggerSampleLink')} className="whitespace-nowrap text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">
                  {threadLabel.text}
                  {' '}
                  ↗
                </a>
              )
            : <span title={threadLabel.title} className="whitespace-nowrap">{threadLabel.text}</span>}
          <Tag tone="neutral">{t(THREAD_KINDS[latest.thread.kind])}</Tag>
          <Tag tone="outline">{t(TRIAGE[latest.thread.triage])}</Tag>
        </div>
        <h2 className="m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]">{threadTitle}</h2>
      </header>
      <div className="grid min-w-0 gap-5 @min-[780px]:grid-cols-[minmax(0,1fr)_250px]">
        <div className="min-w-0">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-medium">{t('triggerTimeline')}</h3>
            <span className="text-xs text-(--dsw-alias-label-tertiary)">
              {t('triggerEventCount', { count: events.length })}
              {' '}
              ·
              {' '}
              {t('triggerNewestFirst')}
            </span>
          </div>
          <ol className="m-0 list-none p-0 pl-1.5">{events.map(event => <Event key={event.id} event={event} focused={event.id === focusTriggerId} />)}</ol>
        </div>
        <aside className="flex min-w-0 flex-col gap-4 self-start @min-[780px]:sticky @min-[780px]:top-4">
          <section className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
            <h3 className="m-0 text-sm font-medium">{t('triggerThread')}</h3>
            <dl className="m-0 mt-3 flex flex-col gap-3 text-xs">
              <div>
                <dt className="text-(--dsw-alias-label-tertiary)">{t('ticketProject')}</dt>
                <dd className="m-0 mt-1 break-all leading-5">{latest.thread.project ?? t('triggerNoProject')}</dd>
              </div>
              <div>
                <dt className="text-(--dsw-alias-label-tertiary)">{t('triggerThreadSource')}</dt>
                <dd className="m-0 mt-1 text-xs leading-5">
                  {href
                    ? (
                        <a href={href} target="_blank" rel="noopener noreferrer" title={latest.thread.id} className="inline-block max-w-full truncate whitespace-nowrap text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">
                          {threadLabel.text}
                        </a>
                      )
                    : <CompactId value={latest.thread.id} label={threadLabel.text} mono={false} copyable />}
                </dd>
              </div>
            </dl>
          </section>
          <section className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
            <h3 className="m-0 text-sm font-medium">{t('triggerLinkedTasks')}</h3>
            <div className="mt-3 flex flex-wrap gap-2">{tickets.length ? tickets.map(ticket => <Button key={ticket} size="sm" variant="outline" onClick={() => openTicket(ticket)}>{ticket}</Button>) : <Empty compact className="[&>p]:text-xs [&>p]:text-(--dsw-alias-label-tertiary)" title={t('triggerNoTask')} />}</div>
          </section>
          <section className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
            <h3 className="m-0 text-sm font-medium">{t('triggerSubscriptions')}</h3>
            <p className="m-0 mt-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {tickets.length ? t('triggerUnsubscribeHint') : t('triggerSubscriptionsEmpty')}
            </p>
            {tickets.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                disabled={unsubscribe.isPending}
                onClick={() => {
                  unsubscribe.reset()
                  setUnsubscribeReceipt(null)
                  setConfirmingUnsubscribe(true)
                }}
              >
                {t('triggerUnsubscribeAll')}
              </Button>
            )}
            {unsubscribeReceipt && <p role="status" className="m-0 mt-2 text-xs leading-5 text-(--dsw-alias-state-success-primary)">{unsubscribeReceipt}</p>}
          </section>
          <AnswerBox threadId={latest.thread.id} />
          <p className="m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)">{t('triggerExternalText')}</p>
          {href && <p className="m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)">{t('triggerSampleLink')}</p>}
        </aside>
      </div>
      <Modal
        open={confirmingUnsubscribe}
        onClose={() => !unsubscribe.isPending && setConfirmingUnsubscribe(false)}
        title={t('triggerUnsubscribeTitle')}
        closeLabel={t('unsubscribeDismiss')}
        description={t('triggerUnsubscribeDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={unsubscribe.isPending} onClick={() => setConfirmingUnsubscribe(false)}>{t('unsubscribeDismiss')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={unsubscribe.isPending}
              onClick={() => unsubscribe.mutate()}
            >
              {t(unsubscribe.isPending ? 'unsubscribing' : 'unsubscribeConfirm')}
            </Button>
          </>
        )}
      >
        {unsubscribe.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{formatActionError(unsubscribe.error, t)}</p>}
      </Modal>
    </section>
  )
}
