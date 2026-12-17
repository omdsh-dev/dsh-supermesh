import type { ReactNode } from 'react'
import type { DshSupermeshKey } from '@/client/locale'
import { IconCloseOutlineRegular, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

const USERNAME_PATTERN = /^[a-z0-9][\w.-]{0,254}$/i
const CHANNEL_IDENTITY_PATTERN = /^[^\s,]{1,256}$/

export function isValidAdministrator(name: string): boolean {
  return USERNAME_PATTERN.test(name)
}

export function isValidChannelAdministrator(name: string): boolean {
  const trimmed = name.trim()
  return trimmed.length > 0 && CHANNEL_IDENTITY_PATTERN.test(trimmed)
}

export function AdministratorsInput({
  id,
  value,
  disabled,
  invalid,
  describedBy,
  onChange,
  opaque = false,
  placeholderKey = 'settingAdministratorsPlaceholder',
  invalidKey = 'settingAdministratorsInvalid',
}: {
  id: string
  value: string[]
  disabled: boolean
  invalid: boolean
  describedBy: string
  onChange: (next: string[]) => void
  opaque?: boolean
  placeholderKey?: DshSupermeshKey
  invalidKey?: DshSupermeshKey
}): ReactNode {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const items = value.map(name => name.trim()).filter(Boolean)

  // keep:effect Focus the inline tag editor when the user clicks the add tag.
  useEffect(() => {
    if (adding)
      inputRef.current?.focus()
  }, [adding])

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
    const seen = new Set(items.map(name => name.toLowerCase()))
    const bad: string[] = []
    const validate = opaque ? isValidChannelAdministrator : isValidAdministrator
    for (const token of tokens) {
      if (!validate(token) || next.length >= 100) {
        bad.push(token)
        continue
      }
      if (!seen.has(token.toLowerCase())) {
        seen.add(token.toLowerCase())
        next.push(token)
      }
    }
    if (next.length !== items.length)
      onChange(next)
    setDraft(bad.join(' '))
    setDraftError(bad.length > 0)
    if (bad.length === 0 && !keepOpen)
      setAdding(false)
    return bad.length === 0
  }

  const remove = (target: string): void => {
    onChange(items.filter(item => item !== target))
  }

  const hasError = invalid || draftError

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5" aria-describedby={describedBy}>
        {items.map(name => (
          <span
            key={name}
            className="inline-flex h-7 max-w-full items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) pr-1.5 pl-2.5 font-mono text-xs text-(--dsw-alias-label-primary)"
          >
            <span className="truncate">{name}</span>
            <button
              type="button"
              disabled={disabled}
              aria-label={t('settingAdministratorsRemove', { name })}
              onClick={() => remove(name)}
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
                spellCheck={false}
                aria-invalid={hasError}
                aria-describedby={describedBy}
                placeholder={t(placeholderKey)}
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
                className={`h-7 w-44 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none placeholder:text-(--dsw-alias-label-tertiary) ${hasError ? 'border-(--dsw-alias-state-error-primary)' : 'border-(--dsw-alias-state-business-primary)'}`}
              />
            )
          : (
              <button
                id={id}
                type="button"
                disabled={disabled || items.length >= 100}
                onClick={() => setAdding(true)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-(--dsw-alias-border-l2) bg-transparent px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50"
              >
                <IconPlusOutlineRegular size={12} />
                <span>{t('settingAdministratorsAdd')}</span>
              </button>
            )}
      </div>
      {hasError && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t(invalidKey)}</p>}
    </div>
  )
}
