import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { ChatRoomItem } from '@/client/pages/chat/model'
import type { MessagingChannelId } from '@/types/chat'
import { Button, Input, SegmentedTabs, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { Empty } from '@/client/components/empty'
import { UsersRoundIcon } from '@/client/components/icons'
import { channelKindOf, channelMeta, CHANNELS } from '@/client/config/channels'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatChatRoomPreview, formatChatRoomTitle, formatShortTime, phaseMeta } from '@/client/pages/chat/model'
import { middleEllipsis } from '@/utils/display'

export function RoomList({
  rooms,
  selected,
  channelFilter,
  scopeFilter,
  query,
  loading,
  error,
  onChannelFilterChange,
  onScopeFilterChange,
  onQueryChange,
  onSelect,
  onOpenChannels,
}: {
  rooms: readonly ChatRoomItem[]
  selected: { channelId: MessagingChannelId, chatId: string } | null
  channelFilter: 'all' | MessagingChannelId
  scopeFilter: 'group' | 'all'
  query: string
  loading: boolean
  error: string | null
  onChannelFilterChange: (next: 'all' | MessagingChannelId) => void
  onScopeFilterChange: (next: 'group' | 'all') => void
  onQueryChange: (next: string) => void
  onSelect: (room: ChatRoomItem) => void
  onOpenChannels: () => void
}): ReactNode {
  const { t } = useTranslation()
  const baseId = useId().replaceAll(':', '')

  const channelTabs: [SegmentedTab<'all' | MessagingChannelId>, ...SegmentedTab<'all' | MessagingChannelId>[]] = [
    { value: 'all', label: t('chatFilterAllChannels'), id: `${baseId}-ch-all`, panelId: `${baseId}-list` },
    { value: 'feishu', label: t('triggerFeishu'), id: `${baseId}-ch-feishu`, panelId: `${baseId}-list` },
    { value: 'qq', label: t('triggerQq'), id: `${baseId}-ch-qq`, panelId: `${baseId}-list` },
    { value: 'ds-bot', label: t('triggerDsBot'), id: `${baseId}-ch-ds-bot`, panelId: `${baseId}-list` },
  ]

  const scopeTabs: [SegmentedTab<'group' | 'all'>, SegmentedTab<'group' | 'all'>] = [
    { value: 'group', label: t('chatScopeGroupOnly'), id: `${baseId}-sc-group`, panelId: `${baseId}-list` },
    { value: 'all', label: t('chatScopeAll'), id: `${baseId}-sc-all`, panelId: `${baseId}-list` },
  ]

  return (
    <aside className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
      <div className="flex flex-col gap-2.5 border-b border-(--dsw-alias-border-l3) p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 overflow-x-auto">
          <SegmentedTabs
            size="sm"
            items={channelTabs}
            value={channelFilter}
            onChange={onChannelFilterChange}
            label={t('chatFilterAllChannels')}
            className="w-fit"
          />
          <SegmentedTabs
            size="sm"
            items={scopeTabs}
            value={scopeFilter}
            onChange={onScopeFilterChange}
            label={t('chatScopeGroupOnly')}
            className="w-fit"
          />
        </div>
        <Input
          type="search"
          value={query}
          placeholder={t('chatSearchRoomsPlaceholder')}
          aria-label={t('chatSearchRoomsPlaceholder')}
          className="!text-xs"
          onChange={event => onQueryChange(event.target.value)}
        />
        <div className="flex items-center justify-between text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
          <span className="tabular-nums">{t('chatRoomCount', { count: rooms.length })}</span>
        </div>
      </div>

      <div id={`${baseId}-list`} className="flex min-h-0 flex-1 flex-col overflow-y-auto @min-[820px]:max-h-[680px]">
        {error
          ? (
              <p role="alert" className="m-0 px-3.5 py-5 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                {t('chatRoomsLoadFailed', { error })}
              </p>
            )
          : loading
            ? (
                <p role="status" className="m-0 px-3.5 py-5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                  {t('chatRoomsLoading')}
                </p>
              )
            : rooms.length === 0
              ? (
                  <Empty
                    className="!min-h-0 !gap-3 !px-4 !py-8"
                    title={t('chatRoomsEmpty')}
                    description={t('chatRoomsEmptyDescription')}
                    icon={<UsersRoundIcon width={22} height={22} />}
                  >
                    <Button size="sm" variant="outline" onClick={onOpenChannels}>{t('chatOpenChannels')}</Button>
                  </Empty>
                )
              : (
                  <ul className="m-0 flex list-none flex-col p-0" role="listbox" aria-label={t('chatTitle')}>
                    {rooms.map((room) => {
                      const active = selected?.channelId === room.channelId && selected?.chatId === room.chatId
                      const Icon = channelMeta(room.channelId).icon
                      const roomTitle = formatChatRoomTitle(room, t)
                      const preview = formatChatRoomPreview(room)
                      const phase = phaseMeta(room.live.phase, room.live.bufferedCount, t)
                      return (
                        <li key={`${room.channelId}:${room.chatId}`} className="border-b border-(--dsw-alias-border-l3) last:border-b-0">
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => onSelect(room)}
                            className={`flex w-full cursor-pointer flex-col gap-1.5 border-0 border-l-2 px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) focus-visible:ring-inset ${
                              active
                                ? 'border-l-(--dsw-alias-state-business-primary) bg-(--dsw-alias-interactive-bg-hover)'
                                : 'border-l-transparent bg-transparent hover:bg-(--dsw-alias-interactive-bg-hover)'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex min-w-0 items-center gap-1.5">
                                <Icon width={14} height={14} className="shrink-0" />
                                <span
                                  title={roomTitle.title && roomTitle.title !== room.chatId ? `${roomTitle.title} (${room.chatId})` : (roomTitle.title ?? room.chatId)}
                                  className="truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)"
                                >
                                  {roomTitle.text}
                                </span>
                              </span>
                              <span className="shrink-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                                {formatShortTime(room.lastMessageAt)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {room.scope === 'direct' || CHANNELS[channelKindOf(room.channelId)].category === 'bot'
                                ? <Tag tone="quiet">{t(room.scope === 'direct' ? 'chatRoomScopeDirect' : 'chatRoomScopeGroup')}</Tag>
                                : (
                                    <Tag tone={phase.tone}>
                                      <span className="inline-flex items-center gap-1">
                                        <StateDot state={phase.dot} size={phase.dot === 'ongoing' ? 10 : 6} />
                                        <span className="tabular-nums">{phase.label}</span>
                                      </span>
                                    </Tag>
                                  )}
                              {!room.listened && <Tag tone="quiet">{t('chatRoomUnlistened')}</Tag>}
                              <span className="ml-auto text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                                {t('chatStatMessagesCount', { count: room.archivedCount })}
                              </span>
                            </div>

                            {preview
                              ? (
                                  <p title={preview} className="m-0 truncate text-xs leading-4 text-(--dsw-alias-label-secondary)">
                                    {preview}
                                  </p>
                                )
                              : (
                                  <p title={room.chatId} className="m-0 truncate font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
                                    {middleEllipsis(room.chatId, { head: 8, tail: 7 })}
                                  </p>
                                )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
      </div>
    </aside>
  )
}
