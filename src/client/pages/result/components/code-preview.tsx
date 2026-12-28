import type {} from '@deepseek-ai/dsh-client-ui-code-viewer/client'
import type { ReactNode } from 'react'
import { useCallback, useContext, useState } from 'react'
import { PluginContext } from '@/client/config/context'

export interface CodePreviewProps {
  code: string
  path?: string
  wrap?: boolean
  className?: string
  fallbackClassName?: string
}

export function CodePreview({
  code,
  path,
  wrap = true,
  className,
  fallbackClassName,
}: CodePreviewProps): ReactNode {
  const { renderFactorySlot } = useContext(PluginContext)
  const currentKey = `${path ?? ''}\0${code}`
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const failed = failedKey === currentKey
  const handleLoadFailure = useCallback(() => {
    setFailedKey(currentKey)
  }, [currentKey])

  const fallback = (
    <pre className={fallbackClassName ?? 'm-0 max-h-96 overflow-auto p-3.5 font-mono text-xs leading-5 text-(--dsw-alias-label-primary)'}>
      <code>{code}</code>
    </pre>
  )

  if (failed || !renderFactorySlot)
    return fallback

  return (
    <div className={className ?? 'flex max-h-96 min-h-0 flex-col overflow-hidden'}>
      {renderFactorySlot('code.viewer', { code, path, wrap, onLoadFailure: handleLoadFailure }, { fallback })}
    </div>
  )
}
