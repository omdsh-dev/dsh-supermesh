import type { ReactNode } from 'react'
import type { ChatMessageFilterStatus, ChatRoomDetailData } from '@/client/pages/chat/model'
import { Button, Input, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { ActivityIcon } from '@/client/components/icons'
import { channelKindOf, CHANNELS } from '@/client/config/channels'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatChatMessageSender, formatShortTime, messageStatusMeta } from '@/client/pages/chat/model'
import { sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

const STATUS_FILTERS: readonly { id: ChatMessageFilterStatus, label: 'chatStatusAll' | 'chatStatusBuffered' | 'chatStatusNotified' | 'chatStatusDismissed' | 'chatStatusDirect' | 'chatStatusFollowed' | 'chatStatusBot' }[] = [
  { id: 'all', label: 'chatStatusAll' },
  { id: 'buffered', label: 'chatStatusBuffered' },
  { id: 'notified', label: 'chatStatusNotified' },
  { id: 'dismissed', label: 'chatStatusDismissed' },
  { id: 'direct', label: 'chatStatusDirect' },
  { id: 'followed', label: 'chatStatusFollowed' },
  { id: 'bot', label: 'chatStatusBot' },
]

const DIRECT_FILTERS = STATUS_FILTERS.filter(item => item.id === 'all' || item.id === 'direct' || item.id === 'bot')

export function MessageStream({
  detail,
  query,
  statusFilter,
  includeDismissed,
  onQueryChange,
  onStatusFilterChange,
  onIncludeDismissedChange,
  onOpenThread,
}: {
  detail: ChatRoomDetailData
  query: string
  statusFilter: ChatMessageFilterStatus
  includeDismissed: boolean
  onQueryChange: (next: string) => void
  onStatusFilterChange: (next: ChatMessageFilterStatus) => void
  onIncludeDismissedChange: (next: boolean) => void
  onOpenThread: (threadId: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const filters = CHANNELS[channelKindOf(detail.room.channelId)].category === 'bot' ? DIRECT_FILTERS : STATUS_FILTERS

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-col gap-2.5 border-b border-(--dsw-alias-border-l3) px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-44 flex-1">
            <Input
              type="search"
              value={query}
              placeholder={t('chatSearchMessagesPlaceholder')}
              aria-label={t('chatSearchMessagesPlaceholder')}
              className="!text-xs"
              onChange={event => onQueryChange(event.target.value)}
            />
          </div>
          {detail.dismissedCount > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-(--dsw-alias-label-secondary)">
              <Switch
                checked={includeDismissed}
                label={t('chatShowDismissed', { count: detail.dismissedCount })}
                onChange={onIncludeDismissedChange}
              />
              <span className="tabular-nums">{t('chatShowDismissed', { count: detail.dismissedCount })}</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('chatSubTabMessages')}>
            {filters.map((item) => {
              const active = statusFilter === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onStatusFilterChange(item.id)}
                  className={`h-6 cursor-pointer rounded-md border px-2 text-[11px] leading-4 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) ${
                    active
                      ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-interactive-bg-hover) text-(--dsw-alias-label-primary)'
                      : 'border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover)'
                  }`}
                >
                  {t(item.label)}
                </button>
              )
            })}
          </div>
          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
            {t('chatMessagesSummary', { visible: detail.messages.length, total: detail.totalMessages })}
          </span>
        </div>
      </div>

      <div className="flex flex-col overflow-y-auto @min-[820px]:max-h-[560px]">
        {detail.messages.length === 0
          ? (
              <Empty
                className="!min-h-0 !gap-2.5 !py-10"
                title={t('chatMessagesEmpty')}
                description={t('chatMessagesEmptyDescription')}
                icon={<ActivityIcon width={22} height={22} />}
              />
            )
          : (
              <ul className="m-0 flex list-none flex-col p-0">
                {detail.messages.map((msg) => {
                  const meta = messageStatusMeta(msg.status)
                  const muted = msg.status === 'dismissed'
                  const sender = formatChatMessageSender(msg)
                  const bodyText = msg.text ? sanitizeChatText(msg.text) : ''
                  const runTitle = msg.runTitle ? sanitizeChatTitle(msg.runTitle) : ''
                  const imageUrls = (msg.imageUrls ?? []).filter(url => url.startsWith('/api/supermesh/'))
                  return (
                    <li
                      key={msg.messageId}
                      className={`flex flex-col gap-1.5 border-b border-(--dsw-alias-border-l3) px-4 py-3 last:border-b-0 ${
                        muted ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span title={sender.title} className="truncate whitespace-nowrap text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                            {sender.text}
                          </span>
                          <Tag tone={meta.tone}>{t(meta.label)}</Tag>
                          {msg.imagePaths && msg.imagePaths.length > 0 && (
                            <Tag tone="outline">{t('chatMessageImageCount', { count: msg.imagePaths.length })}</Tag>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {msg.threadId && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="!h-6 !px-2 !text-[11px]"
                              onClick={() => onOpenThread(msg.threadId!)}
                            >
                              {t('chatOpenTriggerThread')}
                            </Button>
                          )}
                          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                            {formatShortTime(msg.createdAt)}
                          </span>
                        </div>
                      </div>

                      {bodyText && (
                        <p className="m-0 text-[13px] leading-5 whitespace-pre-wrap break-words text-(--dsw-alias-label-primary)">
                          {bodyText}
                        </p>
                      )}

                      {imageUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {imageUrls.map((url, index) => (
                            <a
                              key={`${msg.messageId}:img:${index}`}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block h-20 w-28 overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 transition-colors hover:border-(--dsw-alias-state-business-primary)"
                            >
                              <img
                                src={url}
                                alt={t('chatMessageImageCount', { count: index + 1 })}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      )}

                      {runTitle && (
                        <p className="m-0 text-xs leading-4 text-(--dsw-alias-label-secondary)">
                          {t('chatMessageProposalTitle', { title: runTitle })}
                        </p>
                      )}

                      {msg.dismissedReason && msg.status === 'dismissed' && (
                        <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
                          {t('chatMessageDismissedReason', { reason: msg.dismissedReason })}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
      </div>
    </div>
  )
}
