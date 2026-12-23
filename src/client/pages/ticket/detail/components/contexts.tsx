import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { MarkdownText, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { sourceHref, THREAD_KINDS } from '@/client/pages/trigger/model'
import { isOpaqueIdentifier, parseThreadTarget, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export function Contexts({ contexts, labels }: { contexts: GetApiSupermeshTicketidResponse['contexts'], labels: MarkdownLabels }): ReactNode {
  const { t } = useTranslation()
  const { openThread } = useActions()
  return (
    <Section title={t('ticketContexts')} meta={contexts.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-secondary)">{contexts.length}</span>}>
      {contexts.length
        ? (
            <>
              <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('ticketContextsHint')}</p>
              <ul className="m-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
                {contexts.map(({ thread, triggers }) => {
                  const target = parseThreadTarget(thread)
                  const href = sourceHref(thread.channelId, thread.url ?? undefined)
                  const title = sanitizeChatTitle(thread.title)
                  const kind = t(THREAD_KINDS[thread.kind])
                  const fallback = target.type === 'forge' ? `${target.repo}${target.symbol}${target.number}` : kind
                  const display = title && !isOpaqueIdentifier(title) && title !== thread.refId ? title : fallback
                  return (
                    <li key={thread.id} className="min-w-0 py-3 text-[13px] leading-5 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                        {display !== kind && <span className="text-xs text-(--dsw-alias-label-secondary)">{kind}</span>}
                        <button type="button" className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left font-medium text-inherit underline-offset-4 [overflow-wrap:anywhere] hover:underline" onClick={() => openThread(thread.id)}>{display}</button>
                        {href && <a href={href} target="_blank" rel="noopener noreferrer" className="text-xs text-(--dsw-alias-label-secondary) underline-offset-4 hover:underline">{t('triggerOpenEvent')}</a>}
                      </div>
                      <div className="mt-1 text-xs text-(--dsw-alias-label-secondary)">
                        <span>{t('ticketContextMessages', { count: triggers.length })}</span>
                        {triggers.length
                          ? (
                              <ul className="m-0 mt-3 flex list-none flex-col gap-4 p-0">
                                {triggers.map(trigger => (
                                  <li key={trigger.id} className="min-w-0 border-l-2 border-(--dsw-alias-border-l3) pl-3">
                                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
                                      <span>{trigger.actorName && !isOpaqueIdentifier(trigger.actorName) ? trigger.actorName : t(trigger.human ? 'triggerUser' : 'triggerAutomated')}</span>
                                      <time dateTime={trigger.at} className="tabular-nums">{new Date(trigger.at).toLocaleString()}</time>
                                    </div>
                                    <div className="mt-1 min-w-0 overflow-x-auto text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere] [&_h1]:text-sm! [&_h2]:text-sm! [&_h3]:text-sm!">
                                      <MarkdownText text={sanitizeChatText(trigger.text)} labels={labels} />
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )
                          : <Empty inline title={t('contextNoMessages')} />}
                      </div>
                      {display !== title && title && (
                        <details className="mt-1 text-xs text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">
                          <summary className="w-fit cursor-pointer">{t('ticketTechnicalDetails')}</summary>
                          <code>{title}</code>
                        </details>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )
        : <Empty inline title={t('ticketContextsEmpty')} icon={<StateDot state="idle" size={7} />} />}
    </Section>
  )
}
