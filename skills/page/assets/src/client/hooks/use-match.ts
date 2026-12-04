import type { RouteMatch } from '@/client/router/match'
import { useLocation } from '@/client/hooks/use-location'
import { matchPath } from '@/client/router/match'

export function useMatch(pattern: string): RouteMatch | null {
  const { pathname } = useLocation()
  const params = matchPath(pattern, pathname)
  return params ? { pathname, params } : null
}
