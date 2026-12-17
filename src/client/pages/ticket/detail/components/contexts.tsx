import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { formatTriggerThreadLabel, sourceHref, THREAD_KINDS } from '@/client/pages/trigger/model'
import { sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export function Contexts({ contexts }: { contexts: GetApiSupermeshTicketidResponse['contexts'] }): ReactNode {
  const { t } = useTranslation()
  const { openThread } = useActions()
  return (
    <Section title={t('ticketContexts')} meta={contexts.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{contexts.length}</span>}>
      {contexts.length
        ? (
            <>
              <p className="m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)">{t('ticketContextsHint')}</p>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {contexts.map((context) => {
                  const thread = {
                    id: context.thread.id,
                    kind: context.thread.kind,
                    ref: context.thread.refId,
                    url: context.thread.url ?? undefined,
                  }
                  const label = formatTriggerThreadLabel(thread, context.thread.channelId, t)
                  const href = sourceHref(context.thread.channelId, context.thread.url ?? undefined)
                  const title = sanitizeChatTitle(context.thread.title, label.text)
                  const titleClass = 'min-w-0 flex-1 cursor-pointer rounded-md border-0 bg-transparent p-0 text-left font-[inherit] text-[13px] leading-5 text-(--dsw-alias-label-primary) no-underline underline-offset-4 outline-none [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)'
                  return (
                    <li key={context.threadId} className="min-w-0 rounded-lg border border-(--dsw-alias-border-l3) p-2.5 text-[13px] leading-5">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Tag tone="outline">{t(THREAD_KINDS[context.thread.kind])}</Tag>
                        {href
                          ? (
                              <a href={href} target="_blank" rel="noopener noreferrer" title={label.title} className={titleClass}>
                                {title}
                              </a>
                            )
                          : (
                              <button type="button" title={label.title} className={titleClass} onClick={() => openThread(context.thread.id)}>
                                {title}
                              </button>
                            )}
                        <Button size="sm" variant="outline" onClick={() => openThread(context.thread.id)}>{t('ticketOpenTopic')}</Button>
                      </div>
                      <details className="group mt-2 text-xs">
                        <summary className="flex cursor-pointer list-none items-center gap-2 text-(--dsw-alias-label-secondary) [&::-webkit-details-marker]:hidden">
                          <span>{t('ticketContextMessages', { count: context.triggers.length })}</span>
                          <IconChevronDownOutlineRegular size={12} className="shrink-0 text-(--dsw-alias-label-tertiary) transition-transform group-open:rotate-180" />
                        </summary>
                        {context.triggers.length
                          ? (
                              <ul className="m-0 mt-2 flex max-h-60 list-none flex-col gap-2 overflow-auto p-0">
                                {context.triggers.map(trigger => (
                                  <li key={trigger.id} className="min-w-0 border-l border-(--dsw-alias-border-l3) pl-2.5 text-[13px] leading-5">
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-(--dsw-alias-label-tertiary)">
                                      <span>{trigger.actorName || t('triggerAutomated')}</span>
                                      <time dateTime={trigger.at} className="tabular-nums">
                                        {trigger.at.slice(0, 10)}
                                        {' '}
                                        {trigger.at.slice(11, 16)}
                                      </time>
                                    </div>
                                    <p className="m-0 mt-0.5 whitespace-pre-wrap text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">{sanitizeChatText(trigger.text)}</p>
                                  </li>
                                ))}
                              </ul>
                            )
                          : <p className="m-0 mt-2 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('contextNoMessages')}</p>}
                      </details>
                    </li>
                  )
                })}
              </ul>
            </>
          )
        : <Empty inline title={t('ticketContextsEmpty')} />}
    </Section>
  )
}
