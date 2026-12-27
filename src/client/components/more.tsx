import type { ReactNode } from 'react'
import { IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

export function More({ children, height = 120 }: { children: ReactNode, height?: number }): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const body = useRef<HTMLDivElement>(null)
  const [long, setLong] = useState(false)
  const [expanded, setExpanded] = useState(false)
  // keep:effect 按渲染后的实际高度裁剪，跟随容器宽度、图片和表格重排。
  useEffect(() => {
    const element = body.current
    if (!element)
      return
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setLong(entry.contentRect.height > height)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [height])

  const clipped = long && !expanded
  const fade = Math.min(80, height * 2 / 3)
  return (
    <div className="group/more relative min-w-0">
      <div
        id={id}
        className={clipped ? 'cursor-pointer overflow-clip' : 'overflow-clip'}
        style={clipped ? { maxHeight: height, maskImage: `linear-gradient(to bottom, black ${height - fade}px, transparent ${height - 24}px)` } : undefined}
        onClick={clipped
          ? (event) => {
              if (event.defaultPrevented || !window.getSelection()?.isCollapsed)
                return
              if (event.target instanceof Element && event.target.closest('a, button, input, select, textarea, summary, [role="button"], [role="link"], [contenteditable]'))
                return
              setExpanded(true)
            }
          : undefined}
      >
        <div
          ref={body}
          className="flow-root"
          onFocus={(event) => {
            if (clipped && event.target.getBoundingClientRect().bottom > event.currentTarget.getBoundingClientRect().top + height - fade)
              setExpanded(true)
          }}
        >
          {children}
        </div>
      </div>
      {long && (
        <div className={clipped ? 'pointer-events-none absolute inset-x-0 bottom-1 flex justify-center' : 'mt-2 flex justify-center'}>
          <button type="button" aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className={`pointer-events-auto cursor-pointer border-0 bg-transparent px-2 py-1 text-[13px] leading-5 text-(--dsw-alias-state-business-primary) underline underline-offset-4 focus-visible:underline ${clipped ? 'group-hover/more:underline' : 'hover:underline'}`}>
            <span className="inline-flex items-center gap-1">
              {t(expanded ? 'commonCollapse' : 'ticketExpandMessage')}
              <IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${expanded ? 'rotate-180' : ''}`} />
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
