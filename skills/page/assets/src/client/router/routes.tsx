import type { ReactNode } from 'react'
import type { RouteProps } from '@/client/router/match'
import { Children, isValidElement } from 'react'
import { useLocation } from '@/client/hooks/use-location'
import { ParamsContext } from '@/client/router/context'
import { matchPath } from '@/client/router/match'

export function Routes({ children }: { children: ReactNode }): ReactNode {
  const { pathname } = useLocation()
  for (const child of Children.toArray(children)) {
    if (!isValidElement<RouteProps>(child))
      continue
    const params = matchPath(child.props.path, pathname)
    if (params)
      return <ParamsContext.Provider value={params}>{child.props.element}</ParamsContext.Provider>
  }
  return null
}
