import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { EventRecord } from '@/client/pages/trigger/model'
import { Button, MarkdownText, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CompactId } from '@/client/components/compact-id'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatTriggerEventRef, KINDS, sourceHref, STATUSES } from '@/client/pages/trigger/model'
import { formatActorDisplay, formatDeliveryError, sanitizeChatText } from '@/utils/display'

export function Event({ event, focused = false }: { event: EventRecord, focused?: boolean }): ReactNode {
  const ctx = useDshContext()
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const bodyId = useId()
  const ref = useRef<HTMLLIElement>(null)
  // keep:effect 概览点进来的失败投递要在列表里滚到可见位置。
  useEffect(() => {
    if (focused)
      ref.current?.scrollIntoView({ block: 'center' })
  }, [focused])
  const common = ctx.locale.bind('common')
  const copyLabel = common('copy')
  const copiedLabel = common('copied')
  const footnotes = common('markdown.footnotes')
  const labels = useMemo<MarkdownLabels>(() => ({
    code: { copyLabel, copiedLabel },
    footnotes,
  }), [copyLabel, copiedLabel, footnotes])
  const href = sourceHref(event.channel, event.url)
  const actorLabel = formatActorDisplay(event.actor)
  const bodyText = event.text ? sanitizeChatText(event.text) : ''
  const refDisplay = event.ref ? formatTriggerEventRef(event.ref, t) : null
  const targets = { orchestrator: 'graphOrchestrator', manager: 'triggerManagerAgent', supervisor: 'graphSupervisor', worker: 'triggerWorkerAgent', user: 'triggerUser' } as const
  return (
    <li ref={ref} className="relative min-w-0 border-l border-(--dsw-alias-border-l3) pb-6 pl-5 last:pb-0">
      <article className="min-w-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4">
        <header className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="relative flex flex-wrap items-center gap-2">
            <span className="absolute top-1/2 -left-[11px] size-1.5 -translate-y-1/2 rounded-full bg-(--dsw-alias-state-business-primary)" aria-hidden="true" />
            <span title={event.actor || undefined} className="whitespace-nowrap font-medium">{actorLabel}</span>
            <Tag tone="neutral">{t(KINDS[event.kind])}</Tag>
            {event.mentioned && <Tag tone="info">{t('triggerMentioned')}</Tag>}
            {!event.human && <span className="text-(--dsw-alias-label-tertiary)">{t('triggerAutomated')}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {bodyText && (
              <Button size="sm" variant="ghost" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(value => !value)}>
                {t(expanded ? 'triggerCollapseBody' : 'triggerExpandBody')}
              </Button>
            )}
            {href && (
              <a href={href} target="_blank" rel="noopener noreferrer" title={t('triggerSampleLink')} className="text-[11px] text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">
                {t(event.kind === 'comment' ? 'triggerOpenComment' : 'triggerOpenEvent')}
                {' '}
                ↗
              </a>
            )}
            <time dateTime={event.at} title={event.at} className="text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums">
              {event.at.slice(0, 10)}
              {' '}
              ·
              {' '}
              {event.at.slice(11, 16)}
            </time>
          </div>
        </header>
        {bodyText && (
          <div id={bodyId} hidden={!expanded} className="my-3 min-w-0 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
            {expanded && <MarkdownText text={bodyText} labels={labels} />}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-(--dsw-alias-border-l3) pt-3 text-xs text-(--dsw-alias-label-secondary)">
          <span>{t('triggerDelivery')}</span>
        </div>
        {event.deliveries.length
          ? (
              <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                {event.deliveries.map((delivery, index) => (
                  <li key={`${delivery.target}-${delivery.project ?? index}`} className="text-xs leading-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{t(targets[delivery.target])}</span>
                      {delivery.project && <span className="break-all text-(--dsw-alias-label-tertiary)">{delivery.project}</span>}
                      <Tag tone={STATUSES[delivery.status].tone}>{t(STATUSES[delivery.status].label)}</Tag>
                    </div>
                    {delivery.status === 'pending' && <span className="block text-[11px] text-(--dsw-alias-label-secondary)">{t(delivery.read ? 'triggerReadPending' : 'triggerQueued')}</span>}
                    {delivery.error && (
                      <p className="m-0 mt-1 text-[11px] text-(--dsw-alias-state-error-primary)">
                        {formatDeliveryError(delivery.error) ?? t('overviewDeliveryFailed')}
                        {' '}
                        ·
                        {' '}
                        {t('triggerAttempts', { count: delivery.attempts })}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )
          : <p className="mb-0 mt-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(event.skipped === 'ignored' ? 'triggerSkipIgnored' : event.skipped === 'not-mentioned' ? 'triggerSkipMention' : 'triggerNoDelivery')}</p>}
        {refDisplay && event.ref && (
          <p className="mb-0 mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-(--dsw-alias-label-secondary)">
            <span>{`${t('triggerRef')}:`}</span>
            <CompactId
              value={event.ref}
              label={refDisplay.text}
              mono={event.ref !== 'passive_batch'}
              copyable={refDisplay.isEllipsized}
            />
          </p>
        )}
      </article>
    </li>
  )
}
