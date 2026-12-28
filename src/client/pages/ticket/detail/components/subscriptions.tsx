import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { Button, Modal, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshTicketIdUnsubscribe } from '@/client/apis'
import { formatActionError } from '@/client/components/action-error'
import { Empty } from '@/client/components/empty'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { sourceHref, THREAD_KINDS } from '@/client/pages/trigger/model'
import { isOpaqueIdentifier, sanitizeChatTitle } from '@/utils/display'

type Detail = GetApiSupermeshTicketidResponse

interface SubscriptionItem {
  threadId: string
  relation: 'source' | 'followed' | 'context'
  title: string
  channelId: string
  kind: Detail['topics'][number]['kind']
  url: string | null
}

const RELATION_KEYS = {
  source: 'mailboxFollowupRelationSource',
  followed: 'mailboxFollowupRelationFollowed',
  context: 'mailboxFollowupRelationContext',
} as const

export function Subscriptions({ ticketId, detail }: { ticketId: string, detail: Pick<Detail, 'subscriptions' | 'topics' | 'contexts'> }): ReactNode {
  const { t } = useTranslation()
  const { openThread } = useActions()
  const client = useQueryClient()
  const [target, setTarget] = useState<SubscriptionItem | null>(null)
  const [receipt, setReceipt] = useState<string | null>(null)
  const items: SubscriptionItem[] = [
    ...detail.subscriptions.flatMap((link) => {
      const topic = detail.topics.find(item => item.id === link.threadId)
      return topic ? [{ threadId: link.threadId, relation: link.relation, title: topic.title, channelId: topic.channelId, kind: topic.kind, url: topic.url }] : []
    }),
    ...detail.contexts.map(context => ({
      threadId: context.threadId,
      relation: 'context' as const,
      title: context.thread.title,
      channelId: context.thread.channelId,
      kind: context.thread.kind,
      url: context.thread.url,
    })),
  ]
  const unsubscribe = useMutation({
    mutationFn: (item: SubscriptionItem) => postApiSupermeshTicketIdUnsubscribe({ id: encodeURIComponent(ticketId) }, { threadId: item.threadId }),
    onSuccess: (result) => {
      setTarget(null)
      setReceipt(result.removed ? t('ticketUnsubscribeSuccess') : t('ticketUnsubscribeAlready'))
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) }),
        client.invalidateQueries({ queryKey: keys.ticket }),
        client.invalidateQueries({ queryKey: keys.topic }),
        client.invalidateQueries({ queryKey: keys.thread }),
        client.invalidateQueries({ queryKey: keys.trigger }),
      ])
    },
  })
  const openConfirm = (item: SubscriptionItem): void => {
    unsubscribe.reset()
    setReceipt(null)
    setTarget(item)
  }
  return (
    <Section title={t('ticketSubscriptions')} meta={items.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-secondary)">{items.length}</span>}>
      {!items.length && <Empty inline title={t('ticketSubscriptionsEmpty')} />}
      {items.length > 0 && (
        <ul className="m-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
          {items.map((item) => {
            const kind = t(THREAD_KINDS[item.kind])
            const href = sourceHref(item.channelId, item.url ?? undefined)
            const title = item.title.trim()
            const readable = title && !isOpaqueIdentifier(title) ? title : kind
            return (
              <li key={`${item.relation}:${item.threadId}`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-2.5 text-[13px] leading-5 first:pt-0 last:pb-0">
                <Tag tone={item.relation === 'context' ? 'outline' : item.relation === 'source' ? 'info' : 'neutral'}>{t(RELATION_KEYS[item.relation])}</Tag>
                <button type="button" className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left font-medium text-inherit underline-offset-4 [overflow-wrap:anywhere] hover:underline" onClick={() => openThread(item.threadId)}>
                  {readable}
                </button>
                {href && <a href={href} target="_blank" rel="noopener noreferrer" className="text-xs text-(--dsw-alias-label-secondary) underline-offset-4 hover:underline">{t('triggerOpenEvent')}</a>}
                <Button size="sm" variant="ghost" disabled={unsubscribe.isPending} onClick={() => openConfirm(item)}>
                  {t('unsubscribe')}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      {receipt && <p role="status" className="m-0 mt-2 text-xs leading-5 text-(--dsw-alias-state-success-primary)">{receipt}</p>}
      <Modal
        open={target !== null}
        onClose={() => !unsubscribe.isPending && setTarget(null)}
        title={t('ticketUnsubscribeTitle')}
        closeLabel={t('unsubscribeDismiss')}
        description={target?.relation === 'source' ? t('ticketUnsubscribeSourceDescription') : t('ticketUnsubscribeDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={unsubscribe.isPending} onClick={() => setTarget(null)}>{t('unsubscribeDismiss')}</Button>
            <Button
              variant="primary"
              className="border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)"
              disabled={unsubscribe.isPending || !target}
              onClick={() => target && unsubscribe.mutate(target)}
            >
              {t(unsubscribe.isPending ? 'unsubscribing' : 'unsubscribeConfirm')}
            </Button>
          </>
        )}
      >
        {target && (
          <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            {sanitizeChatTitle(target.title, t(THREAD_KINDS[target.kind]))}
          </p>
        )}
        {unsubscribe.error && <p role="alert" className="m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)">{formatActionError(unsubscribe.error, t)}</p>}
      </Modal>
    </Section>
  )
}
