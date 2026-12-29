import type { GitRateLimitStatus, GitTokenKind } from '@/types/git'
import { clampInterval, POLL_INTERVAL_MAX } from '@/channel/_shared/poll'

export interface ParsedRateLimit {
  limit: number | null
  remaining: number | null
  resetEpochSeconds: number | null
  retryAfterSeconds: number | null
}

export function detectGitHubTokenKind(token: string | null | undefined): GitTokenKind {
  const value = token?.trim() ?? ''
  if (!value)
    return 'unknown'
  if (value.startsWith('github_pat_'))
    return 'fine_grained_pat'
  if (value.startsWith('ghp_'))
    return 'classic_pat'
  if (/^gh[ousr]_/.test(value))
    return 'oauth'
  return 'unknown'
}

export function missingGithubScopes(rawScopes: string | null | undefined, tokenKind: GitTokenKind = 'unknown'): string[] {
  if (tokenKind === 'fine_grained_pat')
    return []
  if (!rawScopes?.trim())
    return []
  const scopes = new Set(rawScopes.split(',').map(item => item.trim().toLowerCase()).filter(Boolean))
  if (scopes.size === 0)
    return []
  const missing: string[] = []
  if (!scopes.has('repo') && !scopes.has('public_repo'))
    missing.push('repo')
  if (!scopes.has('workflow'))
    missing.push('workflow')
  return missing
}

export type HeaderLike = { get: (name: string) => string | null } | Record<string, string | undefined>

function readHeader(headers: HeaderLike, name: string): string | null {
  if (typeof (headers as { get?: unknown }).get === 'function')
    return (headers as { get: (key: string) => string | null }).get(name)
  const record = headers as Record<string, string | undefined>
  const key = Object.keys(record).find(item => item.toLowerCase() === name.toLowerCase())
  return key ? (record[key] ?? null) : null
}

function parseInteger(value: string | null): number | null {
  if (!value)
    return null
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed))
    return null
  const num = Number(trimmed)
  return Number.isSafeInteger(num) ? num : null
}

export function parseGitHubRateLimitHeaders(
  headers: HeaderLike,
  nowMs = Date.now(),
): ParsedRateLimit {
  const limit = parseInteger(readHeader(headers, 'x-ratelimit-limit'))
  const remaining = parseInteger(readHeader(headers, 'x-ratelimit-remaining'))
  const resetEpochSeconds = parseInteger(readHeader(headers, 'x-ratelimit-reset'))
  const retryRaw = readHeader(headers, 'retry-after')
  let retryAfterSeconds = parseInteger(retryRaw)
  if (retryAfterSeconds === null && retryRaw) {
    const parsedDate = Date.parse(retryRaw)
    if (Number.isFinite(parsedDate))
      retryAfterSeconds = Math.max(1, Math.ceil((parsedDate - nowMs) / 1000))
  }
  return { limit, remaining, resetEpochSeconds, retryAfterSeconds }
}

export function computeRateLimitBackoffSeconds(
  status: number,
  parsed: ParsedRateLimit,
  bodyText = '',
  nowMs = Date.now(),
): { rateLimited: boolean, retryAfterSeconds?: number } {
  const primaryExhausted = parsed.remaining === 0
  const secondaryText = /rate limit|abuse detection|secondary rate/i.test(bodyText)
  const isRateLimited = status === 429 || (status === 403 && (primaryExhausted || parsed.retryAfterSeconds !== null || secondaryText))
  if (!isRateLimited)
    return { rateLimited: false }
  if (parsed.retryAfterSeconds !== null && parsed.retryAfterSeconds > 0)
    return { rateLimited: true, retryAfterSeconds: Math.min(POLL_INTERVAL_MAX, parsed.retryAfterSeconds) }
  if (parsed.resetEpochSeconds !== null) {
    const delta = Math.ceil(parsed.resetEpochSeconds - nowMs / 1000) + 2
    if (delta > 0)
      return { rateLimited: true, retryAfterSeconds: Math.min(POLL_INTERVAL_MAX, delta) }
  }
  return { rateLimited: true, retryAfterSeconds: 60 }
}

export function computeAdaptivePollIntervalSeconds(
  baseSeconds: number,
  rateLimit: Pick<GitRateLimitStatus, 'limit' | 'remaining' | 'resetAt' | 'backoffUntil'> | null,
  nowMs = Date.now(),
): { effectiveIntervalSeconds: number, throttled: boolean } {
  const base = clampInterval(baseSeconds)
  if (!rateLimit)
    return { effectiveIntervalSeconds: base, throttled: false }

  let effective = base
  let throttled = false

  if (rateLimit.limit && rateLimit.limit > 0 && rateLimit.remaining !== null) {
    const ratio = rateLimit.remaining / rateLimit.limit
    if (ratio < 0.1) {
      effective = Math.min(POLL_INTERVAL_MAX, base * 4)
      throttled = true
    }
    else if (ratio < 0.2) {
      effective = Math.min(POLL_INTERVAL_MAX, base * 2)
      throttled = true
    }
  }

  if (rateLimit.backoffUntil) {
    const untilMs = Date.parse(rateLimit.backoffUntil)
    if (Number.isFinite(untilMs) && untilMs > nowMs) {
      const waitSeconds = Math.ceil((untilMs - nowMs) / 1000)
      effective = Math.min(POLL_INTERVAL_MAX, Math.max(effective, waitSeconds))
      throttled = true
    }
  }

  return { effectiveIntervalSeconds: effective, throttled }
}

export function computeTieredPullCooldownMs(input: {
  hasLiveRunningTicket: boolean
  ciActive: boolean
  hasReadyTicket: boolean
  recentlyUpdated: boolean
}): number {
  if (input.recentlyUpdated || input.hasLiveRunningTicket || input.ciActive)
    return 0
  if (input.hasReadyTicket)
    return 5 * 60_000
  return 10 * 60_000
}
