import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { useNavigate } from '@/client/hooks/use-navigate'

export function Link({ to, children, onClick, ...rest }: { to: string, children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>): ReactNode {
  const navigate = useNavigate()
  return (
    <a
      href={to}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
          return
        event.preventDefault()
        navigate(to)
      }}
      {...rest}
    >
      {children}
    </a>
  )
}
