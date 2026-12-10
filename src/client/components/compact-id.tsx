import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { middleEllipsis } from '@/utils/display'

export function CompactId({
  value,
  label,
  head,
  tail,
  maxLength,
  copyable = false,
  mono = true,
  className = '',
}: {
  value: string
  label?: string
  head?: number
  tail?: number
  maxLength?: number
  copyable?: boolean
  mono?: boolean
  className?: string
}): ReactNode {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // keep:effect Clear copy feedback timer on unmount.
  useEffect(() => {
    return () => {
      if (timerRef.current)
        clearTimeout(timerRef.current)
    }
  }, [])

  const display = label ?? middleEllipsis(
    value,
    head !== undefined && tail !== undefined
      ? { head, tail, ...(maxLength !== undefined ? { maxLength } : {}) }
      : (maxLength ?? 20),
  )

  const handleCopy = (): void => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true)
      if (timerRef.current)
        clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, 1500)
    }).catch(() => undefined)
  }

  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap ${className}`.trim()}>
      <code title={value} className={`${mono ? 'font-mono' : 'font-sans'} whitespace-nowrap`}>
        {display}
      </code>
      {copyable && (
        <button
          type="button"
          title={copied ? t('copiedIdentifier') : value}
          aria-label={t(copied ? 'copiedIdentifier' : 'copyIdentifier')}
          onClick={handleCopy}
          className="cursor-pointer rounded border border-(--dsw-alias-border-l3) bg-transparent px-1.5 py-0.5 font-sans text-[10px] leading-3 text-(--dsw-alias-label-tertiary) transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)"
        >
          {t(copied ? 'copiedIdentifier' : 'copyIdentifier')}
        </button>
      )}
    </span>
  )
}
