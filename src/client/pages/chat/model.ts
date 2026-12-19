import type { GetApiSupermeshChatRoomchannelIdchatIdResponse, GetApiSupermeshChatRoomResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey, T } from '@/client/locale'
import { channelMeta } from '@/client/config/channels'
import { formatActorDisplay, isOpaqueIdentifier, middleEllipsis, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

export type ChatRoomItem = GetApiSupermeshChatRoomResponse['rooms'][number]
export type ChatChannelItem = GetApiSupermeshChatRoomResponse['channels'][number]
export type ChatRoomDetailData = GetApiSupermeshChatRoomchannelIdchatIdResponse
export type ChatRoomMessage = ChatRoomDetailData['messages'][number]
export type ChatObserverRun = ChatRoomDetailData['runs'][number]
export type ChatCriteriaChange = ChatRoomDetailData['rules']['changes'][number]
export type ChatLivePhase = ChatRoomItem['live']['phase']
export type ChatMessageFilterStatus = 'all' | ChatRoomMessage['status']

export function formatShortTime(iso: string | undefined | null): string {
  if (!iso)
    return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return iso
  const now = new Date()
  const sameDay = date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate()
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : date.toLocaleString([], { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function phaseMeta(phase: ChatLivePhase, bufferedCount: number, t: T): {
  dot: 'done' | 'ongoing' | 'error' | 'idle'
  tone: 'info' | 'warning' | 'success' | 'quiet'
  label: string
} {
  switch (phase) {
    case 'evaluating':
      return { dot: 'ongoing', tone: 'info', label: t('chatPhaseEvaluating') }
    case 'buffered':
      return { dot: 'ongoing', tone: 'warning', label: t('chatPhaseBuffered', { count: bufferedCount }) }
    case 'cooldown':
      return { dot: 'done', tone: 'quiet', label: t('chatPhaseCooldown') }
    case 'idle':
      return { dot: 'done', tone: 'success', label: t('chatPhaseIdle') }
    case 'disabled':
    default:
      return { dot: 'idle', tone: 'quiet', label: t('chatPhaseDisabled') }
  }
}

export function messageStatusMeta(status: ChatRoomMessage['status']): {
  tone: 'info' | 'warning' | 'success' | 'quiet' | 'neutral'
  label: DshSupermeshKey
} {
  switch (status) {
    case 'buffered':
      return { tone: 'warning', label: 'chatStatusBuffered' }
    case 'notified':
      return { tone: 'success', label: 'chatStatusNotified' }
    case 'dismissed':
      return { tone: 'quiet', label: 'chatStatusDismissed' }
    case 'direct':
      return { tone: 'info', label: 'chatStatusDirect' }
    case 'followed':
      return { tone: 'neutral', label: 'chatStatusFollowed' }
    case 'bot':
      return { tone: 'neutral', label: 'chatStatusBot' }
    case 'archived':
    default:
      return { tone: 'quiet', label: 'chatStatusArchived' }
  }
}

export function runOutcomeMeta(outcome: ChatObserverRun['outcome']): {
  tone: 'success' | 'quiet' | 'warning' | 'danger'
  label: DshSupermeshKey
} {
  switch (outcome) {
    case 'notify':
      return { tone: 'success', label: 'chatRunOutcomeNotify' }
    case 'suppressed':
      return { tone: 'warning', label: 'chatRunOutcomeSuppressed' }
    case 'error':
      return { tone: 'danger', label: 'chatRunOutcomeError' }
    case 'ignore':
    default:
      return { tone: 'quiet', label: 'chatRunOutcomeIgnore' }
  }
}

export function triggerReasonLabel(reason: ChatObserverRun['triggerReason'], t: T): string {
  switch (reason) {
    case 'count':
      return t('chatRunTriggerCount')
    case 'interval':
      return t('chatRunTriggerInterval')
    case 'force_count':
      return t('chatRunTriggerForceCount')
    case 'force_wait':
      return t('chatRunTriggerForceWait')
    case 'keyword':
      return t('chatRunTriggerKeyword')
    case 'manual':
      return t('chatRunTriggerManual')
    default:
      return reason
  }
}

export function suppressionReasonLabel(reason: string | undefined, t: T): string {
  if (!reason)
    return ''
  switch (reason) {
    case 'speak_cooldown':
      return t('chatRunSuppressionCooldown')
    case 'pending_approval_exists':
      return t('chatRunSuppressionPending')
    case 'duplicate_pending_approval':
      return t('chatRunSuppressionDuplicate')
    case 'hourly_budget_exceeded':
      return t('chatRunSuppressionBudget')
    case 'superseded_by_direct_mention':
      return t('chatRunSuppressionSuperseded')
    default:
      return reason
  }
}

export function formatChatRoomTitle(
  room: Pick<ChatRoomItem, 'title' | 'chatId' | 'channelId' | 'scope'>,
  t: T,
): { text: string, title?: string } {
  const cleaned = sanitizeChatTitle(room.title)
  if (cleaned && cleaned !== room.chatId && !isOpaqueIdentifier(cleaned))
    return { text: cleaned, title: cleaned }
  const channelLabel = t(channelMeta(room.channelId).label)
  const scopeLabel = room.scope === 'direct' ? t('chatRoomScopeDirect') : t('chatRoomScopeGroup')
  return {
    text: `${channelLabel} ${scopeLabel} · ${middleEllipsis(room.chatId, { head: 8, tail: 7 })}`,
    title: room.chatId,
  }
}

export function formatChatMessageSender(
  msg: Pick<ChatRoomMessage, 'senderName' | 'senderId'>,
): { text: string, title?: string } {
  const name = msg.senderName?.trim() ?? ''
  const id = msg.senderId?.trim() ?? ''
  if (name && name !== id && !isOpaqueIdentifier(name))
    return { text: name, ...(id ? { title: id } : {}) }
  const raw = name || id
  if (!raw)
    return { text: '' }
  const text = isOpaqueIdentifier(raw) || raw.length > 20
    ? middleEllipsis(raw, { head: 8, tail: 6 })
    : raw
  return { text, title: raw }
}

export function formatChatRoomPreview(
  room: Pick<ChatRoomItem, 'lastMessagePreview' | 'lastSenderName'>,
): string {
  const body = sanitizeChatText(room.lastMessagePreview ?? '').replace(/\s+/g, ' ').trim()
  if (!body)
    return ''
  const sender = formatActorDisplay(room.lastSenderName)
  return sender ? `${sender}: ${body}` : body
}
