import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshChatMemberResponse } from '@/client/apis/index.type'
import type { ChatUserBinding } from '@/types/chat'
import { IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconPlusOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { middleEllipsis, sanitizeChatTitle } from '@/utils/display'

const MAX_USER_ITEMS = 200

export type ChatMemberOption = GetApiSupermeshChatMemberResponse['members'][number]

export function isValidChatUserId(value: string): boolean {
  return value.length > 0 && value.length <= 256 && !/[\s,]/.test(value)
}

export function formatShortMemberId(value: string): string {
  return middleEllipsis(value, { maxLength: 18, head: 8, tail: 6 })
}

export function ChatUserList({
  id,
  value,
  disabled,
  describedBy,
  members = [],
  bindings = [],
  placeholder,
  pickMode = 'access',
  administratorMode,
  excludedMemberIds,
  onSelectMember,
  onChange,
}: {
  id: string
  value: string[]
  disabled: boolean
  describedBy: string
  members?: readonly ChatMemberOption[]
  bindings?: readonly ChatUserBinding[]
  placeholder?: string
  pickMode?: 'access' | 'member_id'
  administratorMode?: 'picker' | 'remove'
  excludedMemberIds?: ReadonlySet<string>
  onSelectMember?: (member: ChatMemberOption, next: string[]) => void
  onChange: (next: string[]) => void
}): ReactNode {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const items = value.map(entry => entry.trim()).filter(Boolean)
  const selectedKeys = new Set(items.map(entry => entry.toLowerCase()))

  // keep:effect Focus the inline user ID editor when the user opens the add input.
  useEffect(() => {
    if (adding)
      inputRef.current?.focus()
  }, [adding])

  const memberById = new Map<string, ChatMemberOption>()
  for (const member of members)
    memberById.set(member.senderId.toLowerCase(), member)

  const bindingByAccount = new Map<string, ChatUserBinding>()
  const accountByUserId = new Map<string, string>()
  for (const binding of bindings) {
    const account = binding.account.trim()
    if (!account)
      continue
    bindingByAccount.set(account.toLowerCase(), binding)
    for (const userId of binding.userIds) {
      const key = userId.trim().toLowerCase()
      if (key && !accountByUserId.has(key))
        accountByUserId.set(key, account)
    }
  }

  const commit = (raw: string, keepOpen = false): boolean => {
    const tokens = raw.split(/[,\s]+/).map(token => token.trim()).filter(Boolean)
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
      if (!isValidChatUserId(token) || next.length >= MAX_USER_ITEMS) {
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
    setDraft(invalidTokens.join(' '))
    setDraftError(invalidTokens.length > 0)
    if (invalidTokens.length === 0 && !keepOpen)
      setAdding(false)
    return invalidTokens.length === 0
  }

  const remove = (target: string): void => {
    onChange(items.filter(item => item !== target))
  }

  const pickerEntries: MenuEntry[] = []
  const pickerActionById = new Map<string, () => void>()

  if (pickMode === 'access') {
    for (const binding of bindings) {
      const account = binding.account.trim()
      if (!account || selectedKeys.has(account.toLowerCase()))
        continue
      const entryId = `account:${account}`
      pickerEntries.push({
        id: entryId,
        label: (
          <span className="flex max-w-72 flex-col gap-0.5 py-0.5">
            <span className="flex items-center gap-1.5 text-xs leading-4 font-medium text-(--dsw-alias-label-primary)">
              <span className="truncate">{account}</span>
              <span className="shrink-0 rounded bg-(--dsw-alias-card-fill) px-1.5 py-0.5 text-[10px] font-normal text-(--dsw-alias-label-secondary)">
                {t('channelChatMemberBoundTag', { count: binding.userIds.length })}
              </span>
            </span>
          </span>
        ),
      })
      pickerActionById.set(entryId, () => {
        if (items.length < MAX_USER_ITEMS && !selectedKeys.has(account.toLowerCase()))
          onChange([...items, account])
      })
    }
  }

  for (const member of members) {
    const memberKey = member.senderId.toLowerCase()
    const boundAccount = accountByUserId.get(memberKey) ?? member.boundAccount
    if (pickMode === 'member_id') {
      if (selectedKeys.has(memberKey) || excludedMemberIds?.has(memberKey))
        continue
    }
    else {
      if (selectedKeys.has(memberKey))
        continue
      if (boundAccount && selectedKeys.has(boundAccount.toLowerCase()))
        continue
    }
    const targetValue = pickMode === 'access' && boundAccount ? boundAccount : member.senderId
    const scopeLabel = member.scope === 'direct'
      ? t('channelChatMemberDirect')
      : (member.chatTitle ? sanitizeChatTitle(member.chatTitle, formatShortMemberId(member.chatId)) : formatShortMemberId(member.chatId))
    const hasNickname = Boolean(member.senderName && member.senderName !== member.senderId)
    const entryId = `member:${member.senderId}`
    pickerEntries.push({
      id: entryId,
      label: (
        <span className="flex max-w-80 flex-col gap-0.5 py-0.5">
          <span className="flex items-center gap-1.5 text-xs leading-4 font-medium text-(--dsw-alias-label-primary)">
            <span className="truncate">{hasNickname ? member.senderName : formatShortMemberId(member.senderId)}</span>
            {boundAccount && (
              <span className="shrink-0 rounded bg-(--dsw-alias-card-fill) px-1.5 py-0.5 text-[10px] font-normal text-(--dsw-alias-label-secondary)">
                {t('channelChatMemberBoundTo', { account: boundAccount })}
              </span>
            )}
            {member.lastDroppedReason === 'user_not_allowed' && (
              <span className="shrink-0 rounded bg-(--dsw-alias-card-fill) px-1.5 py-0.5 text-[10px] font-normal text-(--dsw-alias-state-error-primary)">
                {t('channelChatMemberDropped')}
              </span>
            )}
          </span>
          <span title={member.senderId} className="truncate font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
            {`${formatShortMemberId(member.senderId)} · ${scopeLabel}`}
          </span>
        </span>
      ),
    })
    pickerActionById.set(entryId, () => {
      if (items.length >= MAX_USER_ITEMS)
        return
      if (!selectedKeys.has(targetValue.toLowerCase())) {
        const next = [...items, targetValue]
        if (onSelectMember)
          onSelectMember(member, next)
        else
          onChange(next)
      }
    })
  }

  if (pickerEntries.length === 0) {
    pickerEntries.push({
      id: 'empty',
      disabled: true,
      label: (
        <span className="block max-w-72 py-0.5 text-xs leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">
          {t('channelChatMemberPickerEmpty')}
        </span>
      ),
    })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5" aria-describedby={describedBy}>
        {items.map((userId) => {
          const key = userId.toLowerCase()
          const matchedMember = memberById.get(key)
          const matchedBinding = pickMode === 'access' ? bindingByAccount.get(key) : undefined
          const hasNickname = Boolean(matchedMember && matchedMember.senderName && matchedMember.senderName !== matchedMember.senderId)
          return (
            <span
              key={userId}
              title={matchedMember ? `${matchedMember.senderName} (${userId})` : userId}
              className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) pr-1.5 pl-2.5 text-xs leading-4 text-(--dsw-alias-label-primary)"
            >
              {matchedBinding
                ? (
                    <>
                      <span className="truncate font-medium">{userId}</span>
                      <span className="shrink-0 text-[11px] text-(--dsw-alias-label-tertiary)">
                        {t('channelChatMemberBoundTag', { count: matchedBinding.userIds.length })}
                      </span>
                    </>
                  )
                : hasNickname
                  ? (
                      <span className="inline-flex min-w-0 items-baseline gap-1.5">
                        <span className="truncate font-medium">{matchedMember!.senderName}</span>
                        <span className="shrink-0 text-xs leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                          {formatShortMemberId(userId)}
                        </span>
                      </span>
                    )
                  : (
                      <span title={userId} className="whitespace-nowrap font-mono">{formatShortMemberId(userId)}</span>
                    )}
              <button
                type="button"
                disabled={disabled}
                aria-label={t('settingAdministratorsRemove', { name: userId })}
                onClick={() => remove(userId)}
                className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-(--dsw-alias-label-tertiary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default"
              >
                <IconCloseOutlineRegular size={11} />
              </button>
            </span>
          )
        })}
        {!administratorMode && (adding
          ? (
              <input
                ref={inputRef}
                id={id}
                type="text"
                value={draft}
                disabled={disabled}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={draftError}
                aria-describedby={describedBy}
                placeholder={placeholder ?? t('channelChatUserPlaceholder')}
                onChange={(event) => {
                  const nextValue = event.target.value
                  if (/[,\s]$/.test(nextValue)) {
                    commit(nextValue, true)
                    return
                  }
                  setDraft(nextValue)
                  setDraftError(false)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ',') {
                    event.preventDefault()
                    commit(draft, false)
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
                disabled={disabled || items.length >= MAX_USER_ITEMS}
                onClick={() => setAdding(true)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-(--dsw-alias-border-l2) bg-transparent px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50"
              >
                <IconPlusOutlineRegular size={12} />
                <span>{t('settingAdministratorsAdd')}</span>
              </button>
            ))}
        {administratorMode !== 'remove' && (
          <Menu
            open={pickerOpen}
            onClose={() => setPickerOpen(false)}
            items={pickerEntries}
            onSelect={(selectedId) => {
              setPickerOpen(false)
              pickerActionById.get(selectedId)?.()
            }}
            align="start"
            side="bottom"
            portal
            anchor={(
              <button
                type="button"
                disabled={disabled || items.length >= (administratorMode ? 100 : MAX_USER_ITEMS)}
                aria-haspopup="menu"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen(open => !open)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) px-2.5 py-0 font-[inherit] text-xs leading-4 whitespace-nowrap text-(--dsw-alias-label-secondary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50"
              >
                <span>{t('channelChatPickMember')}</span>
                <IconChevronDownOutlineRegular size={13} className={`flex-none transition-transform duration-120 ${pickerOpen ? 'rotate-180' : ''}`} />
              </button>
            )}
          />
        )}
      </div>
      {draftError && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('channelChatUserInvalid')}</p>}
    </div>
  )
}
