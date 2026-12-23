import type { ReactNode } from 'react'
import type { ChatMessageFilterStatus } from '@/client/pages/chat/model'
import type { MessagingChannelId } from '@/types/chat'
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  getApiSupermeshChatRoom,
  getApiSupermeshChatRoomChannelIdChatId,
  postApiSupermeshChatRoomChannelIdChatIdObserve,
} from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { UsersRoundIcon } from '@/client/components/icons'
import { channelKindOf, channelMeta, CHANNELS } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useDebouncedValue } from '@/client/hooks/use-debounced-value'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { MessageStream } from '@/client/pages/chat/components/message-stream'
import { ObserverHistory } from '@/client/pages/chat/components/observer-history'
import { ObserverRules } from '@/client/pages/chat/components/observer-rules'
import { RoomHeader } from '@/client/pages/chat/components/room-header'
import { RoomList } from '@/client/pages/chat/components/room-list'
import { suppressionReasonLabel } from '@/client/pages/chat/model'

function RoomDetailPane({
  channelId,
  chatId,
  onBack,
}: {
  channelId: MessagingChannelId
  chatId: string
  onBack: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const isBotChannel = CHANNELS[channelKindOf(channelId)].category === 'bot'
  const subTab = useStore(state => isBotChannel ? 'messages' : state.chat.subTab)
  const { setChatSubTab, openThread } = useActions()

  const [msgQuery, setMsgQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<ChatMessageFilterStatus>('all')
  const [includeDismissed, setIncludeDismissed] = useState(true)
  const [observeFeedback, setObserveFeedback] = useState<string | null>(null)
  const [observeError, setObserveError] = useState<string | null>(null)

  const debouncedMsgQuery = useDebouncedValue(msgQuery.trim())
  const detailQueryParams = {
    ...(debouncedMsgQuery ? { query: debouncedMsgQuery } : {}),
    ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
    includeDismissed: includeDismissed ? 'true' : 'false',
  }

  const detail = useQuery({
    queryKey: keys.chatRoomDetail(channelId, chatId, detailQueryParams),
    queryFn: () => getApiSupermeshChatRoomChannelIdChatId(
      { channelId, chatId: encodeURIComponent(chatId) },
      detailQueryParams,
    ),
    refetchInterval: 5_000,
    staleTime: 0,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  })

  const observeMutation = useMutation({
    mutationFn: () => postApiSupermeshChatRoomChannelIdChatIdObserve({
      channelId,
      chatId: encodeURIComponent(chatId),
    }),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.chatRooms() }),
      client.invalidateQueries({ queryKey: keys.chatRoomDetail(channelId, chatId) }),
      client.invalidateQueries({ queryKey: keys.topic }),
      client.invalidateQueries({ queryKey: keys.trigger }),
    ]),
  })

  const handleObserveNow = (): void => {
    if (observeMutation.isPending)
      return
    setObserveFeedback(null)
    setObserveError(null)
    observeMutation.mutate(undefined, {
      onSuccess: (res) => {
        if (res.status === 'triggered')
          setObserveFeedback(t('chatObserveTriggered'))
        else if (res.status === 'ignored')
          setObserveFeedback(t('chatObserveIgnored', { reason: res.reason ?? '' }))
        else if (res.status === 'empty_buffer')
          setObserveFeedback(t('chatObserveEmptyBuffer'))
        else if (res.status === 'suppressed')
          setObserveFeedback(t('chatObserveSuppressed', { reason: suppressionReasonLabel(res.reason, t) || res.reason || '' }))
        else
          setObserveError(t('chatObserveFailed', { error: res.reason ?? '' }))
      },
      onError: (error: unknown) => {
        setObserveError(t('chatObserveFailed', { error: error instanceof Error ? error.message : '' }))
      },
    })
  }

  if (detail.error) {
    return (
      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5">
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('chatDetailLoadFailed', { error: detail.error.message })}
        </p>
      </div>
    )
  }

  if (detail.isLoading || !detail.data) {
    return (
      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5">
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {t('chatDetailLoading')}
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
      <RoomHeader
        detail={detail.data}
        subTab={subTab}
        observing={observeMutation.isPending}
        observeFeedback={observeFeedback}
        observeError={observeError}
        onSubTabChange={setChatSubTab}
        onObserveNow={handleObserveNow}
        onBack={onBack}
      />

      {subTab === 'messages' && (
        <MessageStream
          detail={detail.data}
          query={msgQuery}
          statusFilter={statusFilter}
          includeDismissed={includeDismissed}
          onQueryChange={setMsgQuery}
          onStatusFilterChange={setStatusFilter}
          onIncludeDismissedChange={setIncludeDismissed}
          onOpenThread={openThread}
        />
      )}

      {subTab === 'observer' && (
        <ObserverHistory
          detail={detail.data}
          onOpenThread={openThread}
        />
      )}

      {subTab === 'rules' && (
        <ObserverRules detail={detail.data} />
      )}
    </div>
  )
}

export function Chat(): ReactNode {
  const { t } = useTranslation()
  const chatState = useStore(state => state.chat)
  const { selectChatRoom, setChatFilters, go } = useActions()
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)

  const debouncedQuery = useDebouncedValue(chatState.query.trim())
  const listQueryParams = {
    ...(chatState.channelFilter !== 'all' ? { channel: chatState.channelFilter } : {}),
    scope: chatState.scopeFilter,
    ...(debouncedQuery ? { query: debouncedQuery } : {}),
  }

  const roomsQuery = useQuery({
    queryKey: keys.chatRooms(listQueryParams),
    queryFn: () => getApiSupermeshChatRoom(listQueryParams),
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
  })

  const channels = roomsQuery.data?.channels ?? []
  const rooms = roomsQuery.data?.rooms ?? []
  const activeRoom = (chatState.selected
    ? rooms.find(item => item.channelId === chatState.selected!.channelId && item.chatId === chatState.selected!.chatId)
    : undefined) ?? rooms[0] ?? null

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('tabChats')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-base leading-6 font-medium text-(--dsw-alias-label-primary)">{t('chatTitle')}</h2>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('chatDescription')}</p>
        </div>

        {channels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {channels.map((ch) => {
              const Icon = channelMeta(ch.channelId).icon
              const dotState = ch.connectionStatus === 'connected'
                ? 'done'
                : ch.connectionStatus === 'connecting'
                  ? 'ongoing'
                  : ch.connectionStatus === 'error'
                    ? 'error'
                    : 'idle'
              const budgetText = ch.budget.limit <= 0
                ? t('chatBudgetUnlimited', { used: ch.budget.used })
                : t('chatBudgetUsage', { used: ch.budget.used, limit: ch.budget.limit })
              return (
                <div
                  key={ch.channelId}
                  className="inline-flex items-center gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 text-xs"
                >
                  <Icon width={14} height={14} className="shrink-0" />
                  <span className="font-medium text-(--dsw-alias-label-primary)">{ch.name}</span>
                  <StateDot state={dotState} size={dotState === 'ongoing' ? 10 : 6} />
                  {CHANNELS[channelKindOf(ch.channelId)].category !== 'bot' && (
                    <span className="text-[11px] text-(--dsw-alias-label-secondary) tabular-nums">
                      {`${t('chatBudgetLabel')} ${budgetText}`}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </header>

      <div className="grid min-w-0 items-start gap-4 @min-[820px]:grid-cols-[300px_minmax(0,1fr)]">
        <div className={mobileDetailOpen && activeRoom ? 'hidden @min-[820px]:block' : 'block'}>
          <RoomList
            rooms={rooms}
            selected={activeRoom ? { channelId: activeRoom.channelId, chatId: activeRoom.chatId } : null}
            channelFilter={chatState.channelFilter}
            scopeFilter={chatState.scopeFilter}
            query={chatState.query}
            loading={roomsQuery.isLoading}
            error={roomsQuery.error ? roomsQuery.error.message : null}
            onChannelFilterChange={channelFilter => setChatFilters({ channelFilter })}
            onScopeFilterChange={scopeFilter => setChatFilters({ scopeFilter })}
            onQueryChange={query => setChatFilters({ query })}
            onSelect={(room) => {
              selectChatRoom({ channelId: room.channelId, chatId: room.chatId })
              setMobileDetailOpen(true)
            }}
            onOpenChannels={() => go('channel')}
          />
        </div>

        <div className={mobileDetailOpen || !activeRoom ? 'block' : 'hidden @min-[820px]:block'}>
          {activeRoom
            ? (
                <RoomDetailPane
                  key={`${activeRoom.channelId}:${activeRoom.chatId}`}
                  channelId={activeRoom.channelId}
                  chatId={activeRoom.chatId}
                  onBack={() => setMobileDetailOpen(false)}
                />
              )
            : (
                <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) py-12">
                  <Empty
                    className="!min-h-0 !gap-2.5"
                    title={t('chatSelectRoomEmpty')}
                    description={t('chatSelectRoomDescription')}
                    icon={<UsersRoundIcon width={24} height={24} />}
                  />
                </div>
              )}
        </div>
      </div>
    </section>
  )
}
