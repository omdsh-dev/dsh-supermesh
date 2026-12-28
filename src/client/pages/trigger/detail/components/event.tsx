import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { EventRecord } from '@/client/pages/trigger/model'
import { Button, IconChevronDownOutlineRegular, MarkdownText, Modal, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { postApiSupermeshTriggerReevaluate } from '@/client/apis'
import { formatActionError } from '@/client/components/action-error'
import { CompactId } from '@/client/components/compact-id'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatTriggerEventRef, formatTriggerThreadLabel, KINDS, OUTCOMES, sourceHref, STAGES, STATUSES, THREAD_KINDS } from '@/client/pages/trigger/model'
import { formatActorDisplay, formatDeliveryError, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export function Event({ event, focused = false }: { event: EventRecord, focused?: boolean }): ReactNode {
  const ctx = useDshContext()
  const { t } = useTranslation()
  const { openThread, openTicket } = useActions()
  const [expanded, setExpanded] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [receipt, setReceipt] = useState<string | null>(null)
  const client = useQueryClient()
  const reevaluate = useMutation({
    mutationFn: () => postApiSupermeshTriggerReevaluate({ triggerId: event.id }),
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.topicDetail(event.thread.id) }),
        client.invalidateQueries({ queryKey: keys.topic }),
        client.invalidateQueries({ queryKey: keys.trigger }),
        client.invalidateQueries({ queryKey: keys.ticket }),
      ])
    },
  })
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
  const targets = { reception: 'graphReception', orchestrator: 'graphOrchestrator', manager: 'triggerManagerAgent', worker: 'triggerWorkerAgent', user: 'triggerUser' } as const
  const dispositions = event.dispositions ?? []
  const admission = dispositions.filter(item => item.stage === 'admission').at(-1)
  const evaluation = dispositions.filter(item => item.stage === 'evaluation').at(-1)
  const noDeliveryReason = admission && admission.outcome !== 'admitted'
    ? admission.reason
    : evaluation?.outcome === 'skipped' ? evaluation.reason : null
  const stageTone = (stage: string): 'neutral' | 'info' | 'warning' | 'success' => {
    if (stage === 'handback' || stage === 'reassess')
      return 'warning'
    if (stage === 'attach' || stage === 'ticket')
      return 'success'
    if (stage === 'evaluation' || stage === 'delivery')
      return 'info'
    return 'neutral'
  }
  const outcomeLabel = (stage: string, outcome: string): string | null => {
    if (stage === 'admission')
      return t(outcome === 'admitted' ? 'triggerOutcomePassed' : 'triggerOutcomeBlocked')
    const key = OUTCOMES[outcome]
    return key ? t(key) : null
  }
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
            {event.canReevaluate && (
              <Button
                size="sm"
                variant="outline"
                disabled={reevaluate.isPending}
                onClick={() => {
                  reevaluate.reset()
                  setReceipt(null)
                  setConfirming(true)
                }}
              >
                {t('triggerReevaluate')}
              </Button>
            )}
            {bodyText && (
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={expanded}
                aria-controls={bodyId}
                icon={<IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${expanded ? 'rotate-180' : ''}`} />}
                onClick={() => setExpanded(value => !value)}
              >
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
        {event.contexts?.length
          ? (
              <details className="group mt-3 min-w-0 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 px-3 py-2">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--dsw-alias-label-secondary) [&::-webkit-details-marker]:hidden">
                  <span className="font-medium">{t('triggerRelatedContexts', { count: event.contexts.length })}</span>
                  <span className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('contextOnlyHint')}</span>
                  <IconChevronDownOutlineRegular size={12} className="ml-auto shrink-0 text-(--dsw-alias-label-tertiary) transition-transform group-open:rotate-180" />
                </summary>
                <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                  {event.contexts.map((context) => {
                    const href = sourceHref(context.thread.channel, context.thread.url)
                    const label = formatTriggerThreadLabel(context.thread, context.thread.channel, t)
                    const title = sanitizeChatTitle(context.thread.title, label.text)
                    return (
                      <li key={context.thread.id} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5">
                        <Tag tone="outline">{t(THREAD_KINDS[context.thread.kind])}</Tag>
                        <button
                          type="button"
                          className="min-w-0 cursor-pointer border-0 bg-transparent p-0 text-left font-[inherit] text-(--dsw-alias-label-primary) underline-offset-4 outline-none [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary)"
                          title={context.thread.title || label.title}
                          onClick={() => openThread(context.thread.id)}
                        >
                          {title}
                        </button>
                        <span className="text-[11px] text-(--dsw-alias-label-tertiary)">{label.text}</span>
                        {href && (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="ml-auto whitespace-nowrap text-[11px] text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">
                            {t('contextOpenSource')}
                            {' '}
                            ↗
                          </a>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </details>
            )
          : null}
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
                      {delivery.ticketId && <button type="button" onClick={() => openTicket(delivery.ticketId!)} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">{delivery.ticketId}</button>}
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
          : <p className="mb-0 mt-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">{noDeliveryReason ?? t(event.skipped === 'ignored' ? 'triggerSkipIgnored' : event.skipped === 'not-mentioned' ? 'triggerSkipMention' : 'triggerNoDelivery')}</p>}
        {dispositions.length > 0 && (
          <div className="mt-3 border-t border-(--dsw-alias-border-l3) pt-3">
            <p className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('triggerDisposition')}</p>
            <ol className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
              {dispositions.map((item, index) => {
                const outcome = outcomeLabel(item.stage, item.outcome)
                return (
                  <li key={item.id ?? `${item.stage}-${item.at}-${index}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[11px] leading-4">
                    <Tag tone={stageTone(item.stage)}>{t(STAGES[item.stage] ?? 'triggerStageOther')}</Tag>
                    {outcome && <span className="font-medium text-(--dsw-alias-label-primary)">{outcome}</span>}
                    {item.ticketId && <button type="button" onClick={() => openTicket(item.ticketId!)} className="cursor-pointer border-0 bg-transparent p-0 text-[11px] text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">{item.ticketId}</button>}
                    <span className="min-w-0 flex-1 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">{item.reason}</span>
                    <time dateTime={item.at} title={item.at} className="text-(--dsw-alias-label-tertiary) tabular-nums">{item.at.slice(11, 16)}</time>
                  </li>
                )
              })}
            </ol>
          </div>
        )}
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
        {receipt && <p role="status" className="m-0 mt-3 text-xs leading-5 text-(--dsw-alias-state-success-primary)">{receipt}</p>}
      </article>
      <Modal
        open={confirming}
        onClose={() => !reevaluate.isPending && setConfirming(false)}
        title={t('triggerReevaluateTitle')}
        closeLabel={t('triggerReevaluateDismiss')}
        description={t('triggerReevaluateDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={reevaluate.isPending} onClick={() => setConfirming(false)}>{t('triggerReevaluateDismiss')}</Button>
            <Button
              variant="primary"
              disabled={reevaluate.isPending}
              onClick={() => reevaluate.mutate(undefined, {
                onSuccess: (result) => {
                  setConfirming(false)
                  setReceipt(result.already
                    ? t('triggerReevaluateAlready')
                    : result.queued
                      ? t('triggerReevaluateQueued')
                      : result.outcome === 'rejected'
                        ? t('triggerReevaluateRejected', { reason: result.reason ?? '' })
                        : t('triggerReevaluateSkipped', { reason: result.reason ?? '' }))
                },
              })}
            >
              {t(reevaluate.isPending ? 'triggerReevaluating' : 'triggerReevaluateConfirm')}
            </Button>
          </>
        )}
      >
        {reevaluate.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{formatActionError(reevaluate.error, t)}</p>}
      </Modal>
    </li>
  )
}
