import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type {
  ChatChannelId,
  ChatGroupListenMode,
  ChatGroupMemberPermission,
  ChatGroupOverride,
  ChatGroupScenarioPreset,
  ChatPersonaMode,
  PassiveTicketPolicy,
} from '@/types/chat'
import {
  Button,
  IconChevronDownOutlineRegular,
  IconCloseOutlineRegular,
  IconPlusOutlineRegular,
  Input,
  Menu,
  Modal,
  Switch,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useRef, useState } from 'react'
import { chatPlatformOf } from '@/channel/chat/registry'
import { Empty } from '@/client/components/empty'
import { useTranslation } from '@/client/hooks/use-translation'
import { middleEllipsis } from '@/utils/display'

export type TriStateChoice = 'inherit' | 'on' | 'off'
export type PolicyChoice = 'inherit' | PassiveTicketPolicy

export interface ChatProjectOption {
  id: string
  name: string
}

export interface ChatGroupDraft {
  key: string
  chatId: string
  name: string
  enabled: boolean
  scenarioPreset: ChatGroupScenarioPreset
  directEnabled: TriStateChoice
  memberPermission: ChatGroupMemberPermission
  passiveGroupEnabled: TriStateChoice
  passiveIntervalSeconds: string
  passiveMessageCount: string
  passiveTicketPolicy: PolicyChoice
  defaultProjectId: string
  chatPersonaMode: ChatPersonaMode
  chatPersona: string
  quietHoursEnabled: boolean
  quietHoursStart: string
  quietHoursEnd: string
  observerInstructions: string
  observerFocusTopics: string[]
  observerIgnoreTopics: string[]
  observerTriggerKeywords: string[]
}

export const MAX_CHAT_INTERVAL_SECONDS = 86_400
export const MAX_CHAT_MESSAGE_COUNT = 1_000
export const MAX_OBSERVER_QUIET_SECONDS = 3_600
export const MAX_OBSERVER_FORCE_MESSAGE_COUNT = 1_000
export const MAX_OBSERVER_FORCE_WAIT_SECONDS = 86_400
export const MAX_OBSERVER_COOLDOWN_SECONDS = 86_400
export const MAX_OBSERVER_HOURLY_BUDGET = 1_000
export const MAX_OBSERVER_INSTRUCTIONS_LENGTH = 2_000
export const MAX_CHAT_PERSONA_LENGTH = 2_000
export const MAX_OBSERVER_TOPICS = 50
export const MAX_OBSERVER_TOPIC_LENGTH = 100

export function isTopicListValid(items: readonly string[]): boolean {
  const normalized = items.map(item => item.trim()).filter(Boolean)
  return normalized.length <= MAX_OBSERVER_TOPICS
    && normalized.every(item => item.length > 0 && item.length <= MAX_OBSERVER_TOPIC_LENGTH)
}

let draftCounter = 0
function nextRowKey(): string {
  draftCounter += 1
  return `group-${draftCounter}`
}

export function toGroupDrafts(groups: readonly ChatGroupOverride[]): ChatGroupDraft[] {
  return groups.map((group, index) => ({
    key: `saved-${index}-${group.chatId}`,
    chatId: group.chatId,
    name: group.name ?? '',
    enabled: group.enabled !== false,
    scenarioPreset: group.scenarioPreset ?? (group.passiveGroupEnabled !== undefined || group.passiveIntervalSeconds !== undefined || group.passiveMessageCount !== undefined ? 'custom' : 'inherit'),
    directEnabled: group.directEnabled === undefined ? 'inherit' : group.directEnabled ? 'on' : 'off',
    memberPermission: group.memberPermission ?? (group.publicGroupChatEnabled === undefined ? 'inherit' : group.publicGroupChatEnabled ? 'propose' : 'disabled'),
    passiveGroupEnabled: group.passiveGroupEnabled === undefined ? 'inherit' : group.passiveGroupEnabled ? 'on' : 'off',
    passiveIntervalSeconds: group.passiveIntervalSeconds !== undefined ? String(group.passiveIntervalSeconds) : '',
    passiveMessageCount: group.passiveMessageCount !== undefined ? String(group.passiveMessageCount) : '',
    passiveTicketPolicy: group.passiveTicketPolicy ?? 'inherit',
    defaultProjectId: group.defaultProjectId ?? '',
    chatPersonaMode: group.chatPersonaMode ?? (group.chatPersona?.trim() ? 'override' : 'inherit'),
    chatPersona: group.chatPersona ?? '',
    quietHoursEnabled: Boolean(group.quietHours?.enabled),
    quietHoursStart: group.quietHours?.start ?? '22:00',
    quietHoursEnd: group.quietHours?.end ?? '09:00',
    observerInstructions: group.observerCriteria?.instructions ?? '',
    observerFocusTopics: [...(group.observerCriteria?.focusTopics ?? [])],
    observerIgnoreTopics: [...(group.observerCriteria?.ignoreTopics ?? [])],
    observerTriggerKeywords: [...(group.observerCriteria?.triggerKeywords ?? [])],
  }))
}

const HHMM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function isQuietHoursValid(enabled: boolean, start: string, end: string): boolean {
  if (!enabled)
    return true
  return HHMM_RE.test(start.trim()) && HHMM_RE.test(end.trim())
}

function isOptionalWholeNumberInRange(raw: string, max: number): boolean {
  const trimmed = raw.trim()
  if (!trimmed)
    return true
  if (!/^\d+$/.test(trimmed))
    return false
  const value = Number(trimmed)
  return Number.isInteger(value) && value >= 0 && value <= max
}

export function isGroupDraftValid(row: ChatGroupDraft): boolean {
  const chatId = row.chatId.trim()
  if (!chatId || /\s/.test(chatId) || chatId.length > 256)
    return false
  if (row.defaultProjectId.trim().length > 256)
    return false
  if (row.chatPersona.trim().length > MAX_CHAT_PERSONA_LENGTH)
    return false
  if (!isQuietHoursValid(row.quietHoursEnabled, row.quietHoursStart, row.quietHoursEnd))
    return false
  if (row.observerInstructions.trim().length > MAX_OBSERVER_INSTRUCTIONS_LENGTH)
    return false
  if (
    !isTopicListValid(row.observerFocusTopics)
    || !isTopicListValid(row.observerIgnoreTopics)
    || !isTopicListValid(row.observerTriggerKeywords)
  ) {
    return false
  }
  return isOptionalWholeNumberInRange(row.passiveIntervalSeconds, MAX_CHAT_INTERVAL_SECONDS)
    && isOptionalWholeNumberInRange(row.passiveMessageCount, MAX_CHAT_MESSAGE_COUNT)
}

export function areGroupDraftsValid(rows: readonly ChatGroupDraft[]): boolean {
  const seen = new Set<string>()
  for (const row of rows) {
    if (!isGroupDraftValid(row))
      return false
    const id = row.chatId.trim()
    if (seen.has(id))
      return false
    seen.add(id)
  }
  return true
}

export function fromGroupDrafts(rows: readonly ChatGroupDraft[]): ChatGroupOverride[] {
  return rows.map((row) => {
    const out: ChatGroupOverride = {
      chatId: row.chatId.trim(),
      enabled: row.enabled,
    }
    if (row.name.trim())
      out.name = row.name.trim()
    if (row.scenarioPreset !== 'inherit')
      out.scenarioPreset = row.scenarioPreset
    if (row.directEnabled !== 'inherit')
      out.directEnabled = row.directEnabled === 'on'
    if (row.memberPermission !== 'inherit') {
      out.memberPermission = row.memberPermission
      out.publicGroupChatEnabled = row.memberPermission !== 'disabled'
    }
    if (row.defaultProjectId.trim())
      out.defaultProjectId = row.defaultProjectId.trim()
    if (row.scenarioPreset === 'custom') {
      if (row.passiveGroupEnabled !== 'inherit')
        out.passiveGroupEnabled = row.passiveGroupEnabled === 'on'
      if (row.passiveIntervalSeconds.trim() !== '')
        out.passiveIntervalSeconds = Number(row.passiveIntervalSeconds.trim())
      if (row.passiveMessageCount.trim() !== '')
        out.passiveMessageCount = Number(row.passiveMessageCount.trim())
    }
    if (row.passiveTicketPolicy !== 'inherit')
      out.passiveTicketPolicy = row.passiveTicketPolicy
    if (row.chatPersonaMode !== 'inherit') {
      out.chatPersonaMode = row.chatPersonaMode
      if (row.chatPersona.trim())
        out.chatPersona = row.chatPersona.trim()
    }
    if (row.quietHoursEnabled && isQuietHoursValid(true, row.quietHoursStart, row.quietHoursEnd)) {
      out.quietHours = {
        enabled: true,
        start: row.quietHoursStart.trim(),
        end: row.quietHoursEnd.trim(),
      }
    }
    const instructions = row.observerInstructions.trim()
    const focusTopics = row.observerFocusTopics.map(item => item.trim()).filter(Boolean)
    const ignoreTopics = row.observerIgnoreTopics.map(item => item.trim()).filter(Boolean)
    const triggerKeywords = row.observerTriggerKeywords.map(item => item.trim()).filter(Boolean)
    if (instructions || focusTopics.length > 0 || ignoreTopics.length > 0 || triggerKeywords.length > 0) {
      out.observerCriteria = {
        ...(instructions ? { instructions } : {}),
        ...(focusTopics.length > 0 ? { focusTopics } : {}),
        ...(ignoreTopics.length > 0 ? { ignoreTopics } : {}),
        ...(triggerKeywords.length > 0 ? { triggerKeywords } : {}),
      }
    }
    return out
  })
}

export function ObserverTopicList({
  id,
  value,
  disabled,
  describedBy,
  onChange,
}: {
  id: string
  value: string[]
  disabled: boolean
  describedBy: string
  onChange: (next: string[]) => void
}): ReactNode {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const items = value.map(entry => entry.trim()).filter(Boolean)

  // keep:effect Focus the inline topic editor when the user opens the add input.
  useEffect(() => {
    if (adding)
      inputRef.current?.focus()
  }, [adding])

  const commit = (raw: string, keepOpen = false): boolean => {
    const tokens = raw.split(/[,，\r\n]+/).map(token => token.trim()).filter(Boolean)
    if (tokens.length === 0) {
      setDraft('')
      setDraftError(false)
      if (!keepOpen)
        setAdding(false)
      return true
    }
    const next = [...items]
    const seen = new Set(items.map(entry => entry.toLowerCase()))
    const invalidTokens: string[] = []
    for (const token of tokens) {
      if (token.length > MAX_OBSERVER_TOPIC_LENGTH || next.length >= MAX_OBSERVER_TOPICS) {
        invalidTokens.push(token)
        continue
      }
      const key = token.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        next.push(token)
      }
    }
    if (next.length !== items.length)
      onChange(next)
    setDraft(invalidTokens.join(', '))
    setDraftError(invalidTokens.length > 0)
    if (invalidTokens.length === 0 && !keepOpen)
      setAdding(false)
    return invalidTokens.length === 0
  }

  const remove = (target: string): void => {
    onChange(items.filter(item => item !== target))
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5" aria-describedby={describedBy}>
        {items.map(topic => (
          <span
            key={topic}
            className="inline-flex h-7 max-w-full items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) pr-1.5 pl-2.5 text-xs text-(--dsw-alias-label-primary)"
          >
            <span className="truncate">{topic}</span>
            <button
              type="button"
              disabled={disabled}
              aria-label={t('settingAdministratorsRemove', { name: topic })}
              onClick={() => remove(topic)}
              className="inline-flex size-4 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-(--dsw-alias-label-tertiary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default"
            >
              <IconCloseOutlineRegular size={11} />
            </button>
          </span>
        ))}
        {adding
          ? (
              <input
                ref={inputRef}
                id={id}
                type="text"
                value={draft}
                disabled={disabled}
                autoComplete="off"
                aria-invalid={draftError}
                aria-describedby={describedBy}
                placeholder={t('channelChatObserverTopicPlaceholder')}
                onChange={(event) => {
                  const nextValue = event.target.value
                  const isComposing = 'isComposing' in event.nativeEvent && Boolean(event.nativeEvent.isComposing)
                  if (!isComposing && /[,，]$/.test(nextValue)) {
                    commit(nextValue, true)
                    return
                  }
                  setDraft(nextValue)
                  setDraftError(false)
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing)
                    return
                  if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
                    event.preventDefault()
                    commit(draft, event.key !== 'Enter')
                  }
                  else if (event.key === 'Escape') {
                    event.preventDefault()
                    setDraft('')
                    setDraftError(false)
                    setAdding(false)
                  }
                }}
                onBlur={() => {
                  commit(draft, false)
                }}
                className={`h-7 w-48 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none placeholder:text-(--dsw-alias-label-tertiary) ${draftError ? 'border-(--dsw-alias-state-error-primary)' : 'border-(--dsw-alias-state-business-primary)'}`}
              />
            )
          : (
              <button
                id={id}
                type="button"
                disabled={disabled || items.length >= MAX_OBSERVER_TOPICS}
                onClick={() => setAdding(true)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-(--dsw-alias-border-l2) bg-transparent px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50"
              >
                <IconPlusOutlineRegular size={12} />
                <span>{t('channelChatObserverTopicAdd')}</span>
              </button>
            )}
      </div>
      {draftError && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('channelChatObserverTopicInvalid')}</p>}
    </div>
  )
}

export function InlineChoiceMenu<V extends string>({
  label,
  placeholder,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  placeholder?: string
  value: V
  options: readonly { id: V, label: string }[]
  disabled: boolean
  onChange: (next: V) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const items: MenuEntry[] = options.map(option => ({ id: option.id, label: option.label }))
  const currentLabel = options.find(option => option.id === value)?.label ?? placeholder ?? options[0]?.label ?? ''
  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      items={items}
      selectedId={value}
      onSelect={(next) => {
        setOpen(false)
        onChange(next as V)
      }}
      align="start"
      side="bottom"
      portal
      dense
      minWidthFromAnchor
      anchor={(
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${label}: ${currentLabel}`}
          onClick={() => setOpen(prev => !prev)}
          className="inline-flex h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
        >
          <span className="truncate">{currentLabel}</span>
          <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
    />
  )
}

export function ChatGroupOverrides({
  kind,
  rooms = [],
  listenMode,
  rows,
  projects = [],
  disabled,
  onChange,
}: {
  kind: ChatChannelId
  rooms?: readonly { chatId: string, name: string }[]
  listenMode: ChatGroupListenMode
  rows: ChatGroupDraft[]
  projects?: readonly ChatProjectOption[]
  disabled: boolean
  onChange: (next: ChatGroupDraft[]) => void
}): ReactNode {
  const { t } = useTranslation()
  const baseId = useId()
  const platform = chatPlatformOf(kind)
  const [activeCriteriaKey, setActiveCriteriaKey] = useState<string | null>(null)
  const [openAdvanced, setOpenAdvanced] = useState<Record<string, boolean>>({})
  const [knownPickerOpen, setKnownPickerOpen] = useState(false)

  const presetOptions: readonly { id: ChatGroupScenarioPreset, label: string }[] = [
    { id: 'inherit', label: t('channelChatGroupPresetInherit') },
    { id: 'quiet', label: t('channelPresetQuiet') },
    { id: 'smart', label: t('channelPresetSmart') },
    { id: 'active', label: t('channelPresetActive') },
    { id: 'custom', label: t('channelPresetCustom') },
  ]

  const personaModeOptions: readonly { id: ChatPersonaMode, label: string }[] = [
    { id: 'inherit', label: t('channelPersonaModeInherit') },
    { id: 'append', label: t('channelPersonaModeAppend') },
    { id: 'override', label: t('channelPersonaModeOverride') },
  ]

  const triOptions: readonly { id: TriStateChoice, label: string }[] = [
    { id: 'inherit', label: t('channelChatGroupInherit') },
    { id: 'on', label: t('channelChatGroupOverrideOn') },
    { id: 'off', label: t('channelChatGroupOverrideOff') },
  ]

  const policyOptions: readonly { id: PolicyChoice, label: string }[] = [
    { id: 'inherit', label: t('channelChatGroupInherit') },
    { id: 'require_approval', label: t('channelChatPolicyRequireApproval') },
    { id: 'auto_create', label: t('channelChatPolicyAutoCreate') },
  ]
  const memberPermissionOptions: readonly { id: ChatGroupMemberPermission, label: string }[] = [
    { id: 'inherit', label: t('channelChatGroupInherit') },
    { id: 'disabled', label: t('channelChatMemberPermissionDisabled') },
    { id: 'chat_only', label: t('channelChatMemberPermissionChatOnly') },
    { id: 'readonly', label: t('channelChatMemberPermissionReadonly') },
    { id: 'propose', label: t('channelChatMemberPermissionPropose') },
  ]

  const addRow = (initial?: { chatId?: string, name?: string }): void => {
    onChange([
      ...rows,
      {
        key: nextRowKey(),
        chatId: initial?.chatId ?? '',
        name: initial?.name ?? '',
        enabled: true,
        scenarioPreset: 'inherit',
        directEnabled: 'inherit',
        memberPermission: 'inherit',
        passiveGroupEnabled: 'inherit',
        passiveIntervalSeconds: '',
        passiveMessageCount: '',
        passiveTicketPolicy: 'inherit',
        defaultProjectId: '',
        chatPersonaMode: 'inherit',
        chatPersona: '',
        quietHoursEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '09:00',
        observerInstructions: '',
        observerFocusTopics: [],
        observerIgnoreTopics: [],
        observerTriggerKeywords: [],
      },
    ])
  }

  const updateRow = (key: string, patch: Partial<ChatGroupDraft>): void => {
    onChange(rows.map(row => row.key === key ? { ...row, ...patch } : row))
  }

  const updateRowCriteria = (
    key: string,
    patch: Partial<Pick<ChatGroupDraft, 'observerInstructions' | 'observerFocusTopics' | 'observerIgnoreTopics' | 'observerTriggerKeywords'>>,
  ): void => {
    updateRow(key, patch)
  }

  const removeRow = (key: string): void => {
    onChange(rows.filter(row => row.key !== key))
  }

  const idCounts = new Map<string, number>()
  for (const row of rows) {
    const trimmed = row.chatId.trim()
    if (trimmed)
      idCounts.set(trimmed, (idCounts.get(trimmed) ?? 0) + 1)
  }

  const availableKnownRooms = platform !== 'ds-bot'
    ? rooms.filter(room => room.chatId.trim() && !idCounts.has(room.chatId.trim()))
    : []
  const knownPickerItems: MenuEntry[] = availableKnownRooms.map(room => ({
    id: room.chatId,
    label: (
      <span className="flex max-w-72 flex-col gap-0.5 py-0.5">
        <span className="truncate text-xs leading-4 font-medium text-(--dsw-alias-label-primary)">{room.name}</span>
        <span className="truncate font-mono text-[11px] leading-3.5 text-(--dsw-alias-label-tertiary)">
          {middleEllipsis(room.chatId, { head: 8, tail: 6 })}
        </span>
      </span>
    ),
  }))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {knownPickerItems.length > 0 && (
          <Menu
            open={knownPickerOpen}
            onClose={() => setKnownPickerOpen(false)}
            items={knownPickerItems}
            onSelect={(chatId) => {
              setKnownPickerOpen(false)
              addRow({ chatId })
            }}
            align="end"
            side="bottom"
            portal
            dense
            anchor={(
              <Button
                size="sm"
                variant="outline"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={knownPickerOpen}
                onClick={() => setKnownPickerOpen(prev => !prev)}
              >
                <span className="inline-flex items-center gap-1">
                  <span>{t('channelChatGroupPickKnown')}</span>
                  <IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${knownPickerOpen ? 'rotate-180' : ''}`} />
                </span>
              </Button>
            )}
          />
        )}
        <Button size="sm" variant="outline" icon={<IconPlusOutlineRegular size={14} />} disabled={disabled} onClick={() => addRow()}>
          {t('channelChatGroupAdd')}
        </Button>
      </div>

      {rows.length === 0
        ? (
            <div className="flex flex-col gap-2">
              {listenMode === 'allowlist' && (
                <p role="status" className="m-0 rounded-xl border border-(--dsw-alias-state-error-primary) px-3.5 py-2.5 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                  {t('channelChatGroupsEmptyAllowlistWarning')}
                </p>
              )}
              <Empty compact title={t('channelChatGroupsEmpty')} className="rounded-xl border border-(--dsw-alias-border-l3) p-4 [&>p]:text-xs [&>p]:text-(--dsw-alias-label-tertiary)" />
            </div>
          )
        : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {rows.map((row, index) => {
                const trimmedId = row.chatId.trim()
                const roomName = rooms.find(room => room.chatId === trimmedId)?.name
                const roomOptions = rooms.filter(room => room.chatId === trimmedId || !idCounts.has(room.chatId))
                const idInvalid = !trimmedId || /\s/.test(trimmedId) || (idCounts.get(trimmedId) ?? 0) > 1
                const intervalInvalid = !isOptionalWholeNumberInRange(row.passiveIntervalSeconds, MAX_CHAT_INTERVAL_SECONDS)
                const countInvalid = !isOptionalWholeNumberInRange(row.passiveMessageCount, MAX_CHAT_MESSAGE_COUNT)
                const selectedProjectId = row.defaultProjectId.trim()
                const projectOptions: readonly { id: string, label: string }[] = [
                  { id: '', label: t('channelChatGroupProjectUnbound') },
                  ...projects.map(project => ({ id: project.id, label: project.name })),
                  ...(selectedProjectId && !projects.some(project => project.id === selectedProjectId)
                    ? [{ id: selectedProjectId, label: kind === 'ds-bot' ? t('channelDsBotMissingProject') : selectedProjectId }]
                    : []),
                ]
                const hasCustomObserver = Boolean(
                  row.observerInstructions.trim()
                  || row.observerFocusTopics.some(item => item.trim().length > 0)
                  || row.observerIgnoreTopics.some(item => item.trim().length > 0)
                  || row.observerTriggerKeywords.some(item => item.trim().length > 0),
                )
                const hasCustomAdvanced = Boolean(
                  row.quietHoursEnabled
                  || row.directEnabled !== 'inherit'
                  || row.memberPermission !== 'inherit'
                  || row.scenarioPreset === 'custom'
                  || row.passiveIntervalSeconds.trim() !== ''
                  || row.passiveMessageCount.trim() !== '',
                )
                const advancedOpen = openAdvanced[row.key] ?? false
                const rowPrefix = `${baseId}-${index}`
                return (
                  <li key={row.key} className="flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5">
                    <div className="flex flex-wrap items-end gap-3">
                      {kind === 'ds-bot'
                        ? (
                            <div className="flex min-w-44 flex-1 flex-col gap-1.5">
                              <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelDsBotRoom')}</span>
                              <InlineChoiceMenu
                                label={t('channelDsBotRoom')}
                                value={trimmedId}
                                placeholder={t(trimmedId ? 'channelDsBotMissingRoom' : !rooms.length ? 'channelDsBotNoRooms' : !roomOptions.length ? 'channelDsBotAllRooms' : 'channelDsBotSelectRoom')}
                                options={roomOptions.map(room => ({ id: room.chatId, label: room.name }))}
                                disabled={disabled || !roomOptions.length}
                                onChange={(chatId) => {
                                  const room = roomOptions.find(item => item.chatId === chatId)
                                  if (room)
                                    updateRow(row.key, { chatId, name: room.name })
                                }}
                              />
                            </div>
                          )
                        : (
                            <>
                              <div className="flex min-w-44 flex-1 flex-col gap-1.5">
                                <div className="flex items-center gap-1.5">
                                  <label htmlFor={`${rowPrefix}-chat-id`} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatGroupIdLabel')}</label>
                                  {roomName && roomName !== trimmedId && (
                                    <span title={roomName} className="max-w-40 truncate rounded bg-(--dsw-alias-bg-layer-1) px-1.5 py-0.5 text-[11px] leading-3.5 text-(--dsw-alias-label-secondary)">
                                      {roomName}
                                    </span>
                                  )}
                                </div>
                                <Input
                                  id={`${rowPrefix}-chat-id`}
                                  value={row.chatId}
                                  disabled={disabled}
                                  aria-invalid={idInvalid}
                                  placeholder={t(platform === 'feishu' ? 'channelChatGroupIdPlaceholderFeishu' : 'channelChatGroupIdPlaceholderQq')}
                                  autoComplete="off"
                                  spellCheck={false}
                                  className="font-mono !text-xs"
                                  onChange={event => updateRow(row.key, { chatId: event.target.value })}
                                />
                              </div>
                              <div className="flex min-w-36 flex-1 flex-col gap-1.5">
                                <label htmlFor={`${rowPrefix}-name`} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatGroupNameLabel')}</label>
                                <Input
                                  id={`${rowPrefix}-name`}
                                  value={row.name}
                                  disabled={disabled}
                                  placeholder={roomName && roomName !== trimmedId ? t('channelChatGroupNameResolvedPlaceholder', { name: roomName }) : t('channelChatGroupNamePlaceholder')}
                                  autoComplete="off"
                                  maxLength={120}
                                  className="!text-xs"
                                  onChange={event => updateRow(row.key, { name: event.target.value })}
                                />
                              </div>
                            </>
                          )}
                      <div className="flex h-8 items-center gap-2.5">
                        <span className="text-xs text-(--dsw-alias-label-secondary)">{t('channelChatGroupEnabled')}</span>
                        <Switch
                          checked={row.enabled}
                          disabled={disabled}
                          label={`${t('channelChatGroupEnabled')} ${(kind === 'ds-bot' ? roomName : trimmedId) || index + 1}`}
                          onChange={enabled => updateRow(row.key, { enabled })}
                        />
                        <Button size="sm" variant="ghost" className="text-(--dsw-alias-state-error-primary)!" disabled={disabled} onClick={() => removeRow(row.key)}>
                          {t('channelChatGroupRemove')}
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3 @min-[540px]:grid-cols-3">
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatGroupPresetLabel')}</span>
                        <InlineChoiceMenu
                          label={t('channelChatGroupPresetLabel')}
                          value={row.scenarioPreset}
                          options={presetOptions}
                          disabled={disabled}
                          onChange={(scenarioPreset) => {
                            if (scenarioPreset === 'custom')
                              setOpenAdvanced(prev => ({ ...prev, [row.key]: true }))
                            updateRow(row.key, { scenarioPreset })
                          }}
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatTicketPolicy')}</span>
                        <InlineChoiceMenu
                          label={t('channelChatTicketPolicy')}
                          value={row.passiveTicketPolicy}
                          options={policyOptions}
                          disabled={disabled}
                          onChange={passiveTicketPolicy => updateRow(row.key, { passiveTicketPolicy })}
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatGroupDefaultProject')}</span>
                        <InlineChoiceMenu
                          label={t('channelChatGroupDefaultProject')}
                          value={selectedProjectId}
                          options={projectOptions}
                          disabled={disabled}
                          onChange={defaultProjectId => updateRow(row.key, { defaultProjectId })}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor={`${rowPrefix}-persona`} className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                          {t('channelChatGroupPersona')}
                        </label>
                        <div className="w-36">
                          <InlineChoiceMenu
                            label={t('channelPersonaModeLabel')}
                            value={row.chatPersonaMode}
                            options={personaModeOptions}
                            disabled={disabled}
                            onChange={chatPersonaMode => updateRow(row.key, { chatPersonaMode })}
                          />
                        </div>
                      </div>
                      {row.chatPersonaMode === 'inherit'
                        ? (
                            <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('channelPersonaInheritHint')}</p>
                          )
                        : (
                            <Input
                              id={`${rowPrefix}-persona`}
                              value={row.chatPersona}
                              disabled={disabled}
                              maxLength={MAX_CHAT_PERSONA_LENGTH}
                              placeholder={t('channelChatGroupPersonaPlaceholder')}
                              className="!text-xs"
                              onChange={event => updateRow(row.key, { chatPersona: event.target.value })}
                            />
                          )}
                    </div>

                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-2">
                      <button
                        type="button"
                        aria-expanded={advancedOpen}
                        onClick={() => setOpenAdvanced(prev => ({ ...prev, [row.key]: !advancedOpen }))}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 py-1 text-left outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover)"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-(--dsw-alias-label-secondary)">
                          <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${advancedOpen ? '' : '-rotate-90'}`} />
                          <span className="truncate">{t('channelChatGroupAdvancedTitle')}</span>
                          {hasCustomAdvanced && <Tag tone="info">{t('channelChatGroupObserverCustomized')}</Tag>}
                        </span>
                      </button>
                      {advancedOpen && (
                        <div className="flex flex-col gap-3 px-1 pb-1">
                          <div className="grid gap-2.5 @min-[540px]:grid-cols-2 @min-[760px]:grid-cols-4">
                            <div className="flex flex-col gap-1">
                              <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatDirectEnabled')}</span>
                              <InlineChoiceMenu
                                label={t('channelChatDirectEnabled')}
                                value={row.directEnabled}
                                options={triOptions}
                                disabled={disabled}
                                onChange={directEnabled => updateRow(row.key, { directEnabled })}
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatGroupMemberPermission')}</span>
                              <InlineChoiceMenu
                                label={t('channelChatGroupMemberPermission')}
                                value={row.memberPermission}
                                options={memberPermissionOptions}
                                disabled={disabled}
                                onChange={memberPermission => updateRow(row.key, { memberPermission })}
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveEnabled')}</span>
                              <InlineChoiceMenu
                                label={t('channelChatPassiveEnabled')}
                                value={row.passiveGroupEnabled}
                                options={triOptions}
                                disabled={disabled}
                                onChange={passiveGroupEnabled => updateRow(row.key, { passiveGroupEnabled, scenarioPreset: 'custom' })}
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`${rowPrefix}-interval`} className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{`${t('channelChatPassiveInterval')} (${t('settingSecondsUnit')})`}</label>
                              <Input
                                id={`${rowPrefix}-interval`}
                                type="number"
                                min={0}
                                max={MAX_CHAT_INTERVAL_SECONDS}
                                step={1}
                                value={row.passiveIntervalSeconds}
                                disabled={disabled}
                                aria-invalid={intervalInvalid}
                                placeholder={t('channelChatGroupInherit')}
                                className="tabular-nums !text-xs"
                                onChange={event => updateRow(row.key, { passiveIntervalSeconds: event.target.value, scenarioPreset: 'custom' })}
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`${rowPrefix}-count`} className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{`${t('channelChatPassiveCount')} (${t('channelChatMessagesUnit')})`}</label>
                              <Input
                                id={`${rowPrefix}-count`}
                                type="number"
                                min={0}
                                max={MAX_CHAT_MESSAGE_COUNT}
                                step={1}
                                value={row.passiveMessageCount}
                                disabled={disabled}
                                aria-invalid={countInvalid}
                                placeholder={t('channelChatGroupInherit')}
                                className="tabular-nums !text-xs"
                                onChange={event => updateRow(row.key, { passiveMessageCount: event.target.value, scenarioPreset: 'custom' })}
                              />
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3 py-2">
                            <span className="text-[11px] font-medium text-(--dsw-alias-label-primary)">{t('channelChatQuietHours')}</span>
                            <Switch
                              checked={row.quietHoursEnabled}
                              disabled={disabled}
                              label={t('channelChatQuietHours')}
                              onChange={quietHoursEnabled => updateRow(row.key, { quietHoursEnabled })}
                            />
                            {row.quietHoursEnabled && (
                              <div className="flex items-center gap-1.5">
                                <Input
                                  value={row.quietHoursStart}
                                  disabled={disabled}
                                  placeholder="22:00"
                                  className="w-20 font-mono !text-xs"
                                  onChange={event => updateRow(row.key, { quietHoursStart: event.target.value })}
                                />
                                <span className="text-xs text-(--dsw-alias-label-tertiary)">–</span>
                                <Input
                                  value={row.quietHoursEnd}
                                  disabled={disabled}
                                  placeholder="09:00"
                                  className="w-20 font-mono !text-xs"
                                  onChange={event => updateRow(row.key, { quietHoursEnd: event.target.value })}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--dsw-alias-border-l3) pt-2.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatGroupObserverManage')}</span>
                        <Tag tone="info">{t('settingAgentMaintainedBadge')}</Tag>
                        {hasCustomObserver
                          ? (
                              <span className="text-[11px] text-(--dsw-alias-label-secondary)">
                                {t('channelChatGroupObserverSummary', {
                                  keywords: row.observerTriggerKeywords.length,
                                  focus: row.observerFocusTopics.length,
                                  ignore: row.observerIgnoreTopics.length,
                                })}
                              </span>
                            )
                          : (
                              <span className="text-[11px] text-(--dsw-alias-label-tertiary)">{t('channelChatGroupObserverInheritHint')}</span>
                            )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={disabled}
                        onClick={() => setActiveCriteriaKey(row.key)}
                      >
                        {t('channelObserverRulesManage')}
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

      {(() => {
        const activeRow = activeCriteriaKey ? rows.find(item => item.key === activeCriteriaKey) : undefined
        if (!activeRow)
          return null
        const activeInvalid = activeRow.observerInstructions.trim().length > MAX_OBSERVER_INSTRUCTIONS_LENGTH
        return (
          <Modal
            open
            onClose={() => setActiveCriteriaKey(null)}
            title={`${activeRow.name || activeRow.chatId || t('channelChatGroupNamePlaceholder')} · ${t('channelChatGroupObserverManage')}`}
            description={t('channelChatGroupObserverHelp')}
            closeLabel={t('modalDone')}
            footer={(
              <Button type="button" size="sm" variant="primary" onClick={() => setActiveCriteriaKey(null)}>
                {t('modalDone')}
              </Button>
            )}
          >
            <div className="flex max-h-[65vh] min-w-0 flex-col gap-3.5 overflow-y-auto pr-1">
              <div className="flex flex-col gap-1.5">
                <span id={`${baseId}-modal-kw-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                  {t('channelChatTriggerKeywords')}
                </span>
                <ObserverTopicList
                  id={`${baseId}-modal-trigger-keywords`}
                  value={activeRow.observerTriggerKeywords}
                  disabled={disabled}
                  describedBy={`${baseId}-modal-kw-label`}
                  onChange={observerTriggerKeywords => updateRowCriteria(activeRow.key, { observerTriggerKeywords })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span id={`${baseId}-modal-focus-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                    {t('channelChatObserverFocusTopics')}
                  </span>
                  <ObserverTopicList
                    id={`${baseId}-modal-focus-topics`}
                    value={activeRow.observerFocusTopics}
                    disabled={disabled}
                    describedBy={`${baseId}-modal-focus-label`}
                    onChange={observerFocusTopics => updateRowCriteria(activeRow.key, { observerFocusTopics })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span id={`${baseId}-modal-ignore-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                    {t('channelChatObserverIgnoreTopics')}
                  </span>
                  <ObserverTopicList
                    id={`${baseId}-modal-ignore-topics`}
                    value={activeRow.observerIgnoreTopics}
                    disabled={disabled}
                    describedBy={`${baseId}-modal-ignore-label`}
                    onChange={observerIgnoreTopics => updateRowCriteria(activeRow.key, { observerIgnoreTopics })}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-modal-instructions`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                  {t('channelChatObserverInstructions')}
                </label>
                <textarea
                  id={`${baseId}-modal-instructions`}
                  rows={3}
                  maxLength={MAX_OBSERVER_INSTRUCTIONS_LENGTH}
                  value={activeRow.observerInstructions}
                  disabled={disabled}
                  aria-invalid={activeInvalid}
                  placeholder={t('channelChatGroupObserverInstructionsPlaceholder')}
                  onChange={event => updateRowCriteria(activeRow.key, { observerInstructions: event.target.value })}
                  className="min-h-[64px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                />
              </div>
            </div>
          </Modal>
        )
      })()}
    </div>
  )
}
