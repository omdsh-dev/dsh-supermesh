import type { GitRateLimitStatus } from '@/types/git'
import type { HeaderLike } from '@/utils/github-rate-limit'
import { computeAdaptivePollIntervalSeconds, parseGitHubRateLimitHeaders } from '@/utils/github-rate-limit'
import { defineService } from '@/utils/service'

export type GitHubRateLimitBucket = 'monitor' | 'bot' | (string & {})

interface RateLimitState {
  limit: number | null
  remaining: number | null
  resetAt: string | null
  backoffUntilMs: number
  updatedAt: string | null
}

function emptyState(): RateLimitState {
  return {
    limit: null,
    remaining: null,
    resetAt: null,
    backoffUntilMs: 0,
    updatedAt: null,
  }
}

const buckets = new Map<string, RateLimitState>()

function bucketOf(bucket: GitHubRateLimitBucket): RateLimitState {
  let state = buckets.get(bucket)
  if (!state) {
    state = emptyState()
    buckets.set(bucket, state)
  }
  return state
}

export const githubRateLimit = defineService({
  observe(headers: HeaderLike, bucket: GitHubRateLimitBucket = 'monitor', nowMs = Date.now()): void {
    const parsed = parseGitHubRateLimitHeaders(headers, nowMs)
    if (parsed.limit === null && parsed.remaining === null && parsed.resetEpochSeconds === null)
      return
    const current = bucketOf(bucket)
    const next: RateLimitState = {
      ...current,
      limit: parsed.limit ?? current.limit,
      remaining: parsed.remaining ?? current.remaining,
      resetAt: parsed.resetEpochSeconds !== null ? new Date(parsed.resetEpochSeconds * 1000).toISOString() : current.resetAt,
      updatedAt: new Date(nowMs).toISOString(),
    }
    if (parsed.remaining !== null && parsed.remaining > 0 && next.backoffUntilMs <= nowMs)
      next.backoffUntilMs = 0
    buckets.set(bucket, next)
  },
  recordBackoff(retryAfterSeconds: number, bucket: GitHubRateLimitBucket = 'monitor', nowMs = Date.now()): void {
    const seconds = Math.max(1, Math.trunc(retryAfterSeconds))
    const untilMs = nowMs + seconds * 1000
    const current = bucketOf(bucket)
    if (untilMs > current.backoffUntilMs)
      current.backoffUntilMs = untilMs
    current.updatedAt = new Date(nowMs).toISOString()
  },
  backoffRemainingMs(bucket: GitHubRateLimitBucket = 'monitor', nowMs = Date.now()): number {
    return Math.max(0, bucketOf(bucket).backoffUntilMs - nowMs)
  },
  status(baseIntervalSeconds: number, bucket: GitHubRateLimitBucket = 'monitor', nowMs = Date.now()): GitRateLimitStatus {
    const current = bucketOf(bucket)
    const backoffUntil = current.backoffUntilMs > nowMs ? new Date(current.backoffUntilMs).toISOString() : null
    const snapshot = {
      limit: current.limit,
      remaining: current.remaining,
      resetAt: current.resetAt,
      backoffUntil,
    }
    const { effectiveIntervalSeconds, throttled } = computeAdaptivePollIntervalSeconds(baseIntervalSeconds, snapshot, nowMs)
    return {
      ...snapshot,
      effectiveIntervalSeconds,
      baseIntervalSeconds,
      throttled,
      updatedAt: current.updatedAt,
    }
  },
  reset(bucket?: GitHubRateLimitBucket): void {
    if (bucket) {
      buckets.set(bucket, emptyState())
      return
    }
    buckets.clear()
  },
})
