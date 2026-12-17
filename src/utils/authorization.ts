import type { AuthorizationRecheckResult, AuthorizationScope } from '@/types/authorization'

export interface AuthorizationRecordLike {
  id: string
  createdAt: string
  recheckResult: string | null
  recheckReason: string | null
}

export interface AuthorizationSummary<T extends AuthorizationRecordLike> {
  current: T | null
  latestRecheck: T | null
  state: 'pending' | 'allowed' | 'denied'
  reason: string | null
  history: T[]
}

export function summarizeAuthorization<T extends AuthorizationRecordLike>(rows: readonly T[]): AuthorizationSummary<T> {
  const history = [...rows].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
  const current = [...history].reverse().find(row => row.recheckResult === null) ?? null
  const latestRecheck = !current
    ? null
    : [...history].reverse().find(row => row.recheckResult !== null && row.createdAt >= current.createdAt) ?? null
  if (!current || !latestRecheck)
    return { current, latestRecheck: null, state: 'pending', reason: null, history }
  const result = latestRecheck.recheckResult as AuthorizationRecheckResult
  return {
    current,
    latestRecheck,
    state: result === 'allowed' ? 'allowed' : 'denied',
    reason: result === 'allowed' ? null : latestRecheck.recheckReason,
    history,
  }
}

export function parseAuthorizationScope(value: string): AuthorizationScope | null {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null
    const src = parsed as Record<string, unknown>
    if (typeof src.projectId !== 'string' || !Array.isArray(src.threadIds) || !src.threadIds.every(id => typeof id === 'string'))
      return null
    return {
      projectId: src.projectId,
      threadIds: src.threadIds as string[],
      ...(src.chatScope === 'group' || src.chatScope === 'direct' ? { chatScope: src.chatScope } : {}),
      ...(typeof src.chatId === 'string' && src.chatId ? { chatId: src.chatId } : {}),
    }
  }
  catch {
    return null
  }
}
