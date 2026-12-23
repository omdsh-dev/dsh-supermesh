import type { ReactNode } from 'react'
import type { MergeMethod } from '@/client/pages/result/components/repo-delivery-card'
import { Button, IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

const METHOD_LABELS = {
  squash: 'resultPageMergeMethodSquash',
  merge: 'resultPageMergeMethodMerge',
  pr: 'resultPageMergeMethodPr',
} as const

export function MergeMethodSelect<T extends MergeMethod>({ scope, methods, value, disabled, onChange }: {
  scope: string
  methods: readonly T[]
  value: T
  disabled: boolean
  onChange: (method: T) => void
}): ReactNode {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const currentLabel = t(METHOD_LABELS[value])
  const locked = disabled || methods.length < 2
  return (
    <Menu
      open={open && !locked}
      items={methods.map(method => ({ id: method, label: t(METHOD_LABELS[method]) }))}
      selectedId={value}
      onClose={() => setOpen(false)}
      onSelect={(id) => {
        setOpen(false)
        const method = methods.find(item => item === id)
        if (method && !locked)
          onChange(method)
      }}
      portal
      minWidthFromAnchor
      dense
      anchor={(
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={locked}
          aria-label={`${scope} · ${t('resultPageMergeMethod')}: ${currentLabel}`}
          aria-haspopup="menu"
          aria-expanded={open && !locked}
          onClick={() => setOpen(current => !current)}
        >
          {currentLabel}
          <IconChevronDownOutlineRegular size={14} />
        </Button>
      )}
    />
  )
}
