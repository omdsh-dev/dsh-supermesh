import type { ReactNode } from 'react'
import type { ChatRoomDetailData } from '@/client/pages/chat/model'
import { Button, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { ActivityIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  formatShortTime,
  phaseMeta,
  runOutcomeMeta,
  suppressionReasonLabel,
  triggerReasonLabel,
} from '@/client/pages/chat/model'
import { sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export function ObserverHistory({
  detail,
  onOpenThread,
}: {
  detail: ChatRoomDetailData
  onOpenThread: (threadId: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const { room, channel, runs } = detail
  const phase = phaseMeta(room.live.phase, room.live.bufferedCount, t)
  const budgetText = channel.budget.limit <= 0
    ? t('chatBudgetUnlimited', { used: channel.budget.used })
    : t('chatBudgetUsage', { used: channel.budget.used, limit: channel.budget.limit })

  return (
    <div className="flex min-w-0 flex-col">
      <div className="grid grid-cols-2 border-b border-(--dsw-alias-border-l3) @min-[640px]:grid-cols-4">
        <div className="flex flex-col gap-1 border-r border-b border-(--dsw-alias-border-l3) px-4 py-3 @min-[640px]:border-b-0">
          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('chatStatPhase')}</span>
          <span className="inline-flex items-center gap-1.5 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
            <StateDot state={phase.dot} size={phase.dot === 'ongoing' ? 10 : 7} />
            <span className="tabular-nums">{phase.label}</span>
          </span>
        </div>
        <div className="flex flex-col gap-1 border-b border-(--dsw-alias-border-l3) px-4 py-3 @min-[640px]:border-r @min-[640px]:border-b-0">
          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('chatStatBuffered')}</span>
          <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) tabular-nums">
            {t('chatStatMessagesCount', { count: room.live.bufferedCount })}
          </span>
        </div>
        <div className="flex flex-col gap-1 border-r border-(--dsw-alias-border-l3) px-4 py-3">
          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('chatStatBudget')}</span>
          <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) tabular-nums">
            {budgetText}
          </span>
        </div>
        <div className="flex flex-col gap-1 px-4 py-3">
          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('chatStatCooldown')}</span>
          <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) tabular-nums">
            {room.live.cooldownUntil
              ? t('chatStatCooldownUntil', { time: formatShortTime(room.live.cooldownUntil) })
              : t('chatStatNoCooldown')}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-(--dsw-alias-border-l3) px-4 py-2.5 text-xs text-(--dsw-alias-label-secondary)">
        <span className="font-medium text-(--dsw-alias-label-primary)">{t('chatRunsTitle')}</span>
        <span className="text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums">
          {t('chatRunsSummary', { count: runs.length })}
        </span>
      </div>

      <div className="flex flex-col overflow-y-auto @min-[820px]:max-h-[500px]">
        {runs.length === 0
          ? (
              <Empty
                className="!min-h-0 !gap-2.5 !py-10"
                title={t('chatRunsEmpty')}
                description={t('chatRunsEmptyDescription')}
                icon={<ActivityIcon width={22} height={22} />}
              />
            )
          : (
              <ul className="m-0 flex list-none flex-col p-0">
                {runs.map((run) => {
                  const outcome = runOutcomeMeta(run.outcome)
                  const suppressionText = suppressionReasonLabel(run.suppressionReason, t)
                  return (
                    <li key={run.id} className="flex flex-col gap-2 border-b border-(--dsw-alias-border-l3) px-4 py-3.5 last:border-b-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Tag tone={outcome.tone}>{t(outcome.label)}</Tag>
                          {run.urgency && (
                            <Tag tone={run.urgency === 'urgent' ? 'danger' : 'quiet'}>
                              {t(run.urgency === 'urgent' ? 'chatRunUrgencyUrgent' : 'chatRunUrgencyNormal')}
                            </Tag>
                          )}
                          <Tag tone="outline">{triggerReasonLabel(run.triggerReason, t)}</Tag>
                          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                            {t('chatRunMessagesCount', { count: run.messageCount })}
                          </span>
                          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                            {`${run.durationMs} ms`}
                          </span>
                          {run.model && (
                            <span className="font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
                              {run.model}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {run.threadId && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="!h-6 !px-2 !text-[11px]"
                              onClick={() => onOpenThread(run.threadId!)}
                            >
                              {t('chatOpenTriggerThread')}
                            </Button>
                          )}
                          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                            {formatShortTime(run.startedAt)}
                          </span>
                        </div>
                      </div>

                      {run.title && (
                        <p className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                          {sanitizeChatTitle(run.title)}
                        </p>
                      )}

                      {run.summary && (
                        <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                          {sanitizeChatText(run.summary)}
                        </p>
                      )}

                      {run.keyQuotes && run.keyQuotes.length > 0 && (
                        <div className="flex flex-col gap-1 border-l-2 border-(--dsw-alias-border-l2) pl-2.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                          {run.keyQuotes.map(quote => (
                            <span key={quote}>{`「${sanitizeChatText(quote)}」`}</span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
                        {suppressionText && <span>{suppressionText}</span>}
                        {run.reason && <span>{run.reason}</span>}
                        {run.error && (
                          <span className="text-(--dsw-alias-state-error-primary)">{run.error}</span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
      </div>
    </div>
  )
}
