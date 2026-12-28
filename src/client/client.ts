import { QueryClient } from '@tanstack/react-query'

export function isTransientApiError(error: unknown): boolean {
  if (!(error instanceof Error))
    return false
  return /^HTTP (?:404|502|503|504)\b/.test(error.message)
    || /^(?:Failed to fetch|NetworkError|Load failed|fetch failed)\b/i.test(error.message)
}

export const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (attempt, error) => attempt < 5 && isTransientApiError(error),
      retryDelay: attempt => Math.min(250 * 2 ** attempt, 2_000),
      refetchOnWindowFocus: false,
    },
  },
})

const recoveryTimers = new Map<string, ReturnType<typeof setTimeout>>()
let transientUntil = 0

function isUnauthorizedApiError(error: unknown): boolean {
  return error instanceof Error && /^HTTP 401\b/.test(error.message)
}

function isRecoverableDuringReload(error: unknown): boolean {
  if (isTransientApiError(error)) {
    transientUntil = Date.now() + 5_000
    return true
  }
  return Date.now() < transientUntil && isUnauthorizedApiError(error)
}

function clearRecovery(queryHash: string): void {
  const timer = recoveryTimers.get(queryHash)
  if (timer === undefined)
    return
  clearTimeout(timer)
  recoveryTimers.delete(queryHash)
}

client.getQueryCache().subscribe((event) => {
  if (event.type === 'removed') {
    clearRecovery(event.query.queryHash)
    return
  }
  if (event.type !== 'updated')
    return
  if (event.action.type === 'success') {
    clearRecovery(event.query.queryHash)
    return
  }
  if (event.action.type !== 'error' || !isRecoverableDuringReload(event.action.error))
    return
  if (recoveryTimers.has(event.query.queryHash))
    return
  recoveryTimers.set(event.query.queryHash, setTimeout(() => {
    recoveryTimers.delete(event.query.queryHash)
    if (event.query.state.error && isRecoverableDuringReload(event.query.state.error) && event.query.getObserversCount() > 0)
      void event.query.fetch().catch(() => undefined)
  }, 1_500))
})
