import { describe, expect, it } from 'vitest'
import { isTransientApiError } from '@/client/client'

describe('client transient API classification', () => {
  it('retries only route gaps and network failures, not ordinary client errors', () => {
    for (const message of ['HTTP 404: Not Found', 'HTTP 502: Bad Gateway', 'HTTP 503: Service Unavailable', 'HTTP 504: Gateway Timeout', 'Failed to fetch', 'fetch failed'])
      expect(isTransientApiError(new Error(message)), message).toBe(true)
    for (const message of ['HTTP 400: invalid_config', 'HTTP 401: owner_required', 'HTTP 409: session_binding_conflict', 'HTTP 500: internal'])
      expect(isTransientApiError(new Error(message)), message).toBe(false)
    expect(isTransientApiError('HTTP 404')).toBe(false)
    expect(isTransientApiError(null)).toBe(false)
  })
})
