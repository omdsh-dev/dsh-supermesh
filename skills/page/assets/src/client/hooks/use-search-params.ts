import { useMemo } from 'react'
import { useLocation } from '@/client/hooks/use-location'
import { useNavigate } from '@/client/hooks/use-navigate'

export function useSearchParams(): readonly [URLSearchParams, (next: URLSearchParams | Record<string, string>) => void] {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const params = useMemo(() => new URLSearchParams(search), [search])
  const setParams = (next: URLSearchParams | Record<string, string>): void => {
    const value = next instanceof URLSearchParams ? next : new URLSearchParams(next)
    const query = value.toString()
    navigate(query ? `${pathname}?${query}` : pathname)
  }
  return [params, setParams] as const
}
