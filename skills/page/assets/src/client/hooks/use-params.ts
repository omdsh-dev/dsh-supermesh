import { useContext } from 'react'
import { ParamsContext } from '@/client/router/context'

export function useParams(): Record<string, string> {
  return useContext(ParamsContext)
}
