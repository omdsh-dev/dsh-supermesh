import type { LlmFailure } from '@deepseek-ai/dsh-llm'

export const MAX_TRANSIENT_RETRIES = 3
const RETRY_BASE_DELAY_MS = 1_000
const RETRY_MAX_DELAY_MS = 30_000
const TRANSIENT_CODES = new Set([
  'RATE_LIMIT',
  'SERVER',
  'STREAM_CLOSED',
  'TIMEOUT',
  'TRANSPORT',
])
const TERMINAL_CODES = new Set([
  'AUTH',
  'ACCOUNT_QUOTA',
  'CONTENT_REFUSED',
  'CONTEXT_WINDOW_EXCEEDED',
  'EMPTY_RESPONSE',
  'INVALID_CREDENTIAL',
  'INVALID_REQUEST',
  'INVALID_TOOL_ARGUMENTS',
  'MALFORMED_RESPONSE',
  'QUOTA',
])
const HTTP_TRANSIENT_CODE = /^HTTP_(?:408|429|5\d{2})$/
const NETWORK_FAILURE_MESSAGE = /\b(?:ECONNABORTED|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|ENOTFOUND|EPIPE|ETIMEDOUT|EAI_AGAIN|UND_ERR_[A-Z_]+)\b|socket hang up|fetch failed|connection (?:refused|reset|closed|timed out)/i

export type TransientFailure = Pick<LlmFailure, 'code' | 'status' | 'message' | 'providerRetryAfterMs' | 'requestId' | 'traceId'>

export function formatFailureDiagnostic(failure: TransientFailure): string {
  const parts = [failure.code]
  if (typeof failure.status === 'number')
    parts.push(`status=${failure.status}`)
  if (failure.requestId)
    parts.push(`requestId=${failure.requestId}`)
  if (failure.traceId)
    parts.push(`traceId=${failure.traceId}`)
  const detail = failure.message.trim()
  return detail ? `${parts.join(' ')}: ${detail}` : parts.join(' ')
}

export function isTransientFailure(failure: TransientFailure): boolean {
  if (TERMINAL_CODES.has(failure.code))
    return false
  if (typeof failure.status === 'number')
    return failure.status === 408 || failure.status === 429 || (failure.status >= 500 && failure.status <= 599)
  if (TRANSIENT_CODES.has(failure.code) || HTTP_TRANSIENT_CODE.test(failure.code))
    return true
  return (failure.code === 'UNKNOWN' || failure.code === 'PI_AI_ERROR') && NETWORK_FAILURE_MESSAGE.test(failure.message)
}

export function retryDelayMs(attempt: number, providerRetryAfterMs?: number): number {
  const local = RETRY_BASE_DELAY_MS * 2 ** Math.max(0, attempt - 1)
  const provider = providerRetryAfterMs !== undefined && Number.isFinite(providerRetryAfterMs) && providerRetryAfterMs > 0
    ? providerRetryAfterMs
    : 0
  return Math.min(RETRY_MAX_DELAY_MS, Math.max(local, provider))
}

export type RetryDecision = { kind: 'retry', attempt: number, retryAt: string } | { kind: 'fail' }

export function decideTransientRetry(input: { attempts: number, failure: TransientFailure, now: number }): RetryDecision {
  if (input.attempts >= MAX_TRANSIENT_RETRIES || !isTransientFailure(input.failure))
    return { kind: 'fail' }
  const attempt = Math.max(0, input.attempts) + 1
  const delay = retryDelayMs(attempt, input.failure.providerRetryAfterMs)
  return { kind: 'retry', attempt, retryAt: new Date(input.now + delay).toISOString() }
}
