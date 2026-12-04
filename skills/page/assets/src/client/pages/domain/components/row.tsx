import type { ReactNode } from 'react'
import { Link } from '@/client/router/link'

export function Row({ id, label }: { id: string, label: string }): ReactNode {
  return (
    <li>
      <Link to={`/domain/${encodeURIComponent(id)}`}>{label}</Link>
    </li>
  )
}
