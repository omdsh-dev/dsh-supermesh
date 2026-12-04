import type { ReactNode } from 'react'

export interface RouteMatch {
  pathname: string
  params: Record<string, string>
}

export interface RouteProps {
  path: string
  element: ReactNode
}

function segments(value: string): string[] {
  return value.split('/').filter(Boolean)
}

export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const patternParts = segments(pattern)
  const pathParts = segments(pathname)
  if (patternParts.length !== pathParts.length)
    return null
  const params: Record<string, string> = {}
  for (const [index, part] of patternParts.entries()) {
    const value = decodeURIComponent(pathParts[index] ?? '')
    if (part.startsWith(':')) {
      params[part.slice(1)] = value
      continue
    }
    if (part !== value)
      return null
  }
  return params
}
