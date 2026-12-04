import { useActions } from '@/client/hooks/use-store'
import { parse } from '@/client/router/parse'

export function useNavigate(): (to: string | number, options?: { replace?: boolean }) => void {
  const { navigate, back } = useActions()
  return (to, options) => {
    if (typeof to === 'number') {
      if (to < 0)
        back()
      return
    }
    const location = parse(to)
    navigate(location.pathname, location.search, options?.replace ?? false)
  }
}
