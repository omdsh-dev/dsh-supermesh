import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { ChatRoomDetailData } from '@/client/pages/chat/model'
import type { ChatDetailSubTab } from '@/client/store'
import { Button, SegmentedTabs, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { CompactId } from '@/client/components/compact-id'
import { ArrowLeftIcon, FeishuIcon, QQIcon } from '@/client/components/icons'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatChatRoomTitle, formatShortTime, phaseMeta } from '@/client/pages/chat/model'

export function RoomHeader({
  detail,
  subTab,
  observing,
  observeFeedback,
  observeError,
  onSubTabChange,
  onObserveNow,
  onBack,
}: {
  detail: ChatRoomDetailData
  subTab: ChatDetailSubTab
  observing: boolean
  observeFeedback: string | null
  observeError: string | null
  onSubTabChange: (next: ChatDetailSubTab) => void
  onObserveNow: () => void
  onBack: () => void
}): ReactNode {
  const { t } = useTranslation()
  const baseId = useId().replaceAll(':', '')
  const { room, policy } = detail
  const Icon = room.channelId === 'feishu' ? FeishuIcon : QQIcon
  const roomTitle = formatChatRoomTitle(room, t)
  const phase = phaseMeta(room.live.phase, room.live.bufferedCount, t)
  const canObserve = room.scope === 'group' && room.live.bufferedCount > 0 && !observing && room.live.phase !== 'evaluating'

  const subTabs: [SegmentedTab<ChatDetailSubTab>, ...SegmentedTab<ChatDetailSubTab>[]] = [
    { value: 'messages', label: `${t('chatSubTabMessages')} (${detail.totalMessages})`, id: `${baseId}-messages`, panelId: `${baseId}-panel` },
    { value: 'observer', label: `${t('chatSubTabObserver')} (${detail.runs.length})`, id: `${baseId}-observer`, panelId: `${baseId}-panel` },
    { value: 'rules', label: t('chatSubTabRules'), id: `${baseId}-rules`, panelId: `${baseId}-panel` },
  ]

  return (
    <header className="flex flex-col gap-3 border-b border-(--dsw-alias-border-l3) px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover) @min-[820px]:hidden"
              aria-label={t('chatBackToList')}
            >
              <ArrowLeftIcon width={14} height={14} />
            </button>
            <Icon width={16} height={16} className="shrink-0" />
            <h3 title={roomTitle.title} className="m-0 min-w-0 truncate text-sm leading-5 font-semibold text-(--dsw-alias-label-primary)">
              {roomTitle.text}
            </h3>
            <Tag tone="quiet">{room.scope === 'direct' ? t('chatRoomScopeDirect') : t('chatRoomScopeGroup')}</Tag>
            {room.scope === 'group' && (
              <Tag tone={phase.tone}>
                <span className="inline-flex items-center gap-1">
                  <StateDot state={phase.dot} size={phase.dot === 'ongoing' ? 10 : 6} />
                  <span className="tabular-nums">{phase.label}</span>
                </span>
              </Tag>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
            <CompactId value={room.chatId} head={8} tail={7} copyable />
            {room.scope === 'group' && (
              <span className="tabular-nums">
                {t('chatRulesPolicyHint', {
                  count: policy.passiveMessageCount,
                  interval: policy.passiveIntervalSeconds,
                  quiet: policy.observer.quietSeconds,
                  forceCount: policy.observer.forceMessageCount,
                  forceWait: policy.observer.forceWaitSeconds,
                  cooldown: policy.observer.cooldownSeconds,
                })}
              </span>
            )}
            {room.live.nextEvaluateAt && (
              <span className="tabular-nums">
                {t('chatStatNextEvaluate', { time: formatShortTime(room.live.nextEvaluateAt) })}
              </span>
            )}
          </div>
        </div>

        {room.scope === 'group' && (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!canObserve}
              title={room.live.bufferedCount === 0 ? t('chatObserveEmptyBuffer') : undefined}
              onClick={onObserveNow}
            >
              {observing || room.live.phase === 'evaluating' ? t('chatObservingNow') : t('chatObserveNow')}
            </Button>
          </div>
        )}
      </div>

      {observeFeedback && (
        <p role="status" className="m-0 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-1.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {observeFeedback}
        </p>
      )}
      {observeError && (
        <p role="alert" className="m-0 rounded-lg border border-(--dsw-alias-state-error-primary) px-3 py-1.5 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {observeError}
        </p>
      )}

      <div className="w-full overflow-x-auto">
        <SegmentedTabs
          size="sm"
          items={subTabs}
          value={subTab}
          onChange={onSubTabChange}
          label={roomTitle.text}
          className="w-fit"
        />
      </div>
    </header>
  )
}
