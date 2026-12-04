import type { ReactNode } from 'react'
import { useParams } from '@/client/hooks/use-params'
import { Link } from '@/client/router/link'

export function <Domain>Detail(): ReactNode {
  const { id } = useParams()
  if (!id)
    return null
  return (
    <>
      <Link to="/domain">←</Link>
      {/* 路由壳：详情内容、数据请求与布局由用户实现，数据按 query skill 接入。 */}
    </>
  )
}
