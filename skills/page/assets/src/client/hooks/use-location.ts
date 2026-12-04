import type { Location } from '@/client/router/parse'
import { useStore } from '@/client/hooks/use-store'

export function useLocation(): Location {
  return useStore(state => state.router)
}
