import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { GetApiSupermeshSessionidMailboxResponse } from '@/client/apis/index.type'
import { useAsyncState } from '@reause/core'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { getApiSupermeshSessionIdMailbox, getApiSupermeshSessionRole } from '@/client/apis'
import { FollowupStateBadge, FollowupSummary } from '@/client/components/followup'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatTriggerThreadLabel, sourceHref, THREAD_KINDS } from '@/client/pages/trigger/model'
import { formatDeliveryError, isDeliveryFailed, isDeliveryRetrying, sanitizeChatTitle } from '@/utils/display'
import { createRefreshScheduler } from './refresh-scheduler'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap { supermeshMailbox: unknown }
}

/** 事件只是「可能变了」的信号：合并成一次请求，避免流式输出时把 mailbox 打成刷屏。 */
const REFRESH_DELAY_MS = 250

function retryTime(value: string | null): string {
  if (!value)
    return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function Panel({ sessionId }: Pick<PropsRuntime<'conversation.input.dock'>, 'sessionId'>) {
  const ctx = useDshContext()
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState(true)
  const listId = useId()
  const roles = useQuery({ queryKey: keys.sessionRole, queryFn: () => getApiSupermeshSessionRole() })
  // 只有插件自己管理的会话才有邮箱；其它会话连请求都不该发。
  const managed = roles.data?.sessions.some(session => session.sessionId === sessionId) === true
  const { state: mailbox, execute, error } = useAsyncState<GetApiSupermeshSessionidMailboxResponse['mailbox'], [AbortSignal]>(async (signal) => {
    try {
      const { mailbox: result } = await getApiSupermeshSessionIdMailbox({ id: sessionId }, { signal })
      return !signal.aborted && result?.sessionId === sessionId && Array.isArray(result.messages) ? result : null
    }
    catch (error) {
      if (signal.aborted)
        return null
      throw error
    }
  }, null, { immediate: false, resetOnExecute: false })

  // keep:effect Own the existing Session event subscription and cancel mailbox requests on disposal.
  useEffect(() => {
    if (!managed)
      return
    const reference = ctx.sessions.retain(sessionId, { source: 'supermeshMailbox' })
    const events = reference.binding.eventSource
    const controller = new AbortController()
    const scheduler = createRefreshScheduler(() => execute(0, controller.signal), REFRESH_DELAY_MS)
    const unsubscribe = events.subscribe(() => {
      const { change } = events.getSnapshot()
      if (change.kind === 'settle-assistant' || change.entries.some(entry => entry.type === 'event'))
        scheduler.schedule()
    })
    scheduler.refresh()
    return () => {
      unsubscribe()
      scheduler.dispose()
      controller.abort()
      reference.release()
    }
  }, [ctx.sessions, sessionId, execute, managed])

  if (error || mailbox?.sessionId !== sessionId || mailbox.pendingCount === 0 || mailbox.messages.length === 0)
    return null

  return (
    <section className="box-border flex-none overflow-hidden mx-auto w-[calc(100%_-_var(--dsh-composer-side-clearance)_-_var(--dsh-composer-side-clearance)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset))] max-w-[calc(var(--dsh-composer-card-max-width)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset))] border-0 rounded-(--dsw-radius-lg) bg-(--dsw-specific-menu) [backdrop-filter:var(--dsw-menu-backdrop-filter)] shadow-(--dsw-elevation-panel) [--dsw-elevation-stroke-color:var(--dsw-alias-border-l1)] [--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2)] [--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)]" aria-label={t('mailboxTitle')}>
      <div className="flex flex-col gap-2 px-3 py-1.5">
        <button type="button" className="flex items-center gap-2.5 w-full p-0 border-0 bg-transparent text-left cursor-pointer" aria-expanded={!collapsed} aria-controls={listId} onClick={() => setCollapsed(value => !value)}>
          <span className="grid shrink-0 place-items-center text-(--dsw-alias-label-tertiary)" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 6 9 7 9-7" />
            </svg>
          </span>
          <span className="shrink-0 text-[13px] leading-6 font-medium text-(--dsw-alias-label-primary)">{t('mailboxTitle')}</span>
          <span className="flex-[1_1_auto] min-w-0 overflow-hidden text-[13px] leading-5 font-normal text-(--dsw-alias-label-tertiary) truncate">{t('mailboxPending', { count: mailbox.pendingCount })}</span>
          <span className="grid shrink-0 place-items-center text-(--dsw-alias-label-tertiary)" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d={collapsed ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} /></svg>
          </span>
        </button>
        {!collapsed && (
          <ul id={listId} className="flex flex-col gap-2 m-0 p-0 list-none max-h-45 overflow-y-auto">
            {mailbox.messages.map((message) => {
              const failed = isDeliveryFailed(message)
              const retrying = isDeliveryRetrying(message)
              const state = failed ? (retrying ? 'retrying' : 'failed') : message.deliveryState === 'sending' ? 'sending' : message.readAt ? 'read' : 'pending'
              const label = t(state === 'retrying' ? 'mailboxDeliveryRetrying' : state === 'failed' ? 'mailboxDeliveryFailed' : state === 'sending' ? 'mailboxDeliverySending' : state === 'read' ? 'mailboxReadPending' : 'mailboxPendingStatus')
              const tone = state === 'failed'
                ? 'text-(--dsw-alias-state-error-primary)'
                : state === 'retrying' || state === 'read'
                  ? 'text-(--dsw-alias-state-warn-primary)'
                  : 'text-(--dsw-alias-state-business-primary)'
              const showDeliveryState = !message.followup || state === 'failed' || state === 'retrying' || state === 'sending'
              return (
                <li key={message.id} className="flex flex-col gap-0.5 min-w-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary)">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="grid shrink-0 place-items-center size-4" {...showDeliveryState ? { 'role': 'img', 'aria-label': label } : { 'aria-hidden': true }}><span aria-hidden="true" className={`relative inline-block flex-none size-2.5 ${tone} after:content-[''] after:absolute after:inset-[20%] after:rounded-full after:[corner-shape:round] after:bg-current`} /></span>
                    <span className="min-w-0 flex-1 overflow-hidden truncate" title={message.message}>{message.title ?? message.message}</span>
                    {message.followup && <FollowupStateBadge followup={message.followup} />}
                    {showDeliveryState && <span className={`shrink-0 text-[11px] leading-4 ${tone}`}>{label}</span>}
                  </div>
                  {failed && (
                    <div className="flex flex-col gap-0.5 pl-6 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
                      <span className="break-all text-(--dsw-alias-state-error-primary)">{formatDeliveryError(message.deliveryError) ?? t('overviewDeliveryFailed')}</span>
                      <span>
                        {t('mailboxDeliveryAttempts', { count: message.deliveryAttempts })}
                        {' · '}
                        {retrying ? t('mailboxDeliveryRetryNext', { time: retryTime(message.nextRetryAt) }) : t('mailboxDeliveryAttention')}
                      </span>
                    </div>
                  )}
                  {message.followup && <div className="pl-6"><FollowupSummary followup={message.followup} /></div>}
                  {message.contexts?.length
                    ? (
                        <details className="group ml-6 min-w-0 text-xs">
                          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11px] text-(--dsw-alias-label-tertiary) [&::-webkit-details-marker]:hidden">
                            <span>{t('mailboxContexts', { count: message.contexts.length })}</span>
                          </summary>
                          <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                            {message.contexts.map((context) => {
                              const label = formatTriggerThreadLabel({ id: context.thread.id, kind: context.thread.kind, ref: context.thread.refId, url: context.thread.url ?? undefined }, context.thread.channelId, t)
                              const href = sourceHref(context.thread.channelId, context.thread.url ?? undefined)
                              const title = sanitizeChatTitle(context.thread.title, label.text)
                              return (
                                <li key={context.thread.id} className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-5">
                                  <span className="shrink-0 text-(--dsw-alias-label-tertiary)">{t(THREAD_KINDS[context.thread.kind])}</span>
                                  <span className="min-w-0 truncate" title={context.thread.title || label.title}>{title}</span>
                                  {href && <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0 text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline">↗</a>}
                                </li>
                              )
                            })}
                          </ul>
                        </details>
                      )
                    : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
