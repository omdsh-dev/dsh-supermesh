import type { ReactNode } from 'react'
import { IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'

export function InlineChoiceMenu<V extends string>({ label, placeholder, value, options, disabled, onChange }: {
  label: string
  placeholder?: string
  value: V
  options: readonly { id: V, label: string, disabled?: boolean }[]
  disabled: boolean
  onChange: (next: V) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const currentLabel = options.find(option => option.id === value)?.label ?? placeholder ?? options[0]?.label ?? ''
  return (
    <Menu
      open={open && !disabled}
      onClose={() => setOpen(false)}
      items={options}
      selectedId={value}
      onSelect={(id) => {
        setOpen(false)
        const option = options.find(item => item.id === id)
        if (!disabled && option && !option.disabled)
          onChange(option.id)
      }}
      className="w-full min-w-0"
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
          aria-expanded={open && !disabled}
          aria-label={`${label}: ${currentLabel}`}
          onClick={() => setOpen(prev => !prev)}
          className="inline-flex h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
        >
          <span className="min-w-0 truncate" title={currentLabel}>{currentLabel}</span>
          <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
    />
  )
}
