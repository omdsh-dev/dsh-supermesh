import type { ChatScope } from '@/types/chat'

export type QqReplyScope = ChatScope | 'c2c'
export type NormalizedQqScope = 'c2c' | 'group'
export type ReplyIdKind = 'msg' | 'event'

export const TTL_GROUP_MS = 5 * 60_000
export const TTL_C2C_MS = 30 * 60_000
export const DEFAULT_REPLY_LIMIT = 4
export const DEFAULT_REPLY_TTL_MS = 3_600_000
export const MAX_CACHED_IDS_PER_TARGET = 10

export interface CachedReplyEntry {
  id: string
  kind: ReplyIdKind
  at: number
}

export interface MsgIdCacheOptions {
  maxPerTarget?: number
  maxTargets?: number
  groupTtlMs?: number
  c2cTtlMs?: number
}

export function normalizeQqScope(scope: QqReplyScope): NormalizedQqScope {
  return scope === 'group' ? 'group' : 'c2c'
}

export class MsgIdCache {
  private readonly maxPerTarget: number
  private readonly maxTargets: number
  private readonly groupTtlMs: number
  private readonly c2cTtlMs: number
  private readonly entries = new Map<string, CachedReplyEntry[]>()

  constructor(options?: MsgIdCacheOptions) {
    this.maxPerTarget = options?.maxPerTarget ?? MAX_CACHED_IDS_PER_TARGET
    this.maxTargets = options?.maxTargets ?? 200
    this.groupTtlMs = options?.groupTtlMs ?? TTL_GROUP_MS
    this.c2cTtlMs = options?.c2cTtlMs ?? TTL_C2C_MS
  }

  private key(scope: QqReplyScope, targetId: string): string {
    return `${normalizeQqScope(scope)}:${targetId}`
  }

  private ttlFor(scope: QqReplyScope): number {
    return normalizeQqScope(scope) === 'group' ? this.groupTtlMs : this.c2cTtlMs
  }

  record(scope: QqReplyScope, targetId: string, id: string, kind: ReplyIdKind = 'msg', nowMs = Date.now()): void {
    const trimmedTarget = targetId.trim()
    const trimmedId = id.trim()
    if (!trimmedTarget || !trimmedId)
      return

    const mapKey = this.key(scope, trimmedTarget)
    const existing = this.entries.get(mapKey)
    if (existing) {
      this.entries.delete(mapKey)
      const deduped = existing.filter(item => item.id !== trimmedId)
      deduped.push({ id: trimmedId, kind, at: nowMs })
      while (deduped.length > this.maxPerTarget)
        deduped.shift()
      this.entries.set(mapKey, deduped)
      return
    }

    this.entries.set(mapKey, [{ id: trimmedId, kind, at: nowMs }])
    while (this.entries.size > this.maxTargets) {
      const oldestKey = this.entries.keys().next().value
      if (oldestKey === undefined)
        break
      this.entries.delete(oldestKey)
    }
  }

  recordMessage(scope: QqReplyScope, targetId: string, msgId: string, nowMs = Date.now()): void {
    this.record(scope, targetId, msgId, 'msg', nowMs)
  }

  recordEvent(scope: QqReplyScope, targetId: string, eventId: string, nowMs = Date.now()): void {
    this.record(scope, targetId, eventId, 'event', nowMs)
  }

  list(scope: QqReplyScope, targetId: string, nowMs = Date.now()): CachedReplyEntry[] {
    const trimmedTarget = targetId.trim()
    if (!trimmedTarget)
      return []
    const bucket = this.entries.get(this.key(scope, trimmedTarget))
    if (!bucket || bucket.length === 0)
      return []
    const ttl = this.ttlFor(scope)
    const valid: CachedReplyEntry[] = []
    for (let i = bucket.length - 1; i >= 0; i -= 1) {
      const item = bucket[i]!
      if (nowMs - item.at < ttl)
        valid.push(item)
    }
    return valid
  }

  hasValid(scope: QqReplyScope, targetId: string, id: string, nowMs = Date.now()): boolean {
    if (!id)
      return false
    return this.list(scope, targetId, nowMs).some(item => item.id === id)
  }

  clear(): void {
    this.entries.clear()
  }
}

export interface ReplyLimiterOptions {
  limit?: number
  ttlMs?: number
  maxTracked?: number
}

export interface ReplyLimitCheck {
  allowed: boolean
  remaining: number
  nextSeq: number
  fallbackReason?: 'expired' | 'limit_exceeded'
}

export interface ReplyLimitConsume extends ReplyLimitCheck {
  msgSeq: number
}

interface TrackedReplyState {
  count: number
  seq: number
  firstSeenAt: number
}

export class ReplyLimiter {
  private readonly limit: number
  private readonly ttlMs: number
  private readonly maxTracked: number
  private readonly states = new Map<string, TrackedReplyState>()

  constructor(options?: ReplyLimiterOptions) {
    this.limit = options?.limit ?? DEFAULT_REPLY_LIMIT
    this.ttlMs = options?.ttlMs ?? DEFAULT_REPLY_TTL_MS
    this.maxTracked = options?.maxTracked ?? 10_000
  }

  check(id: string, nowMs = Date.now()): ReplyLimitCheck {
    if (!id)
      return { allowed: false, remaining: 0, nextSeq: 1, fallbackReason: 'limit_exceeded' }
    const tracked = this.states.get(id)
    if (!tracked)
      return { allowed: true, remaining: this.limit, nextSeq: 1 }

    if (nowMs - tracked.firstSeenAt >= this.ttlMs) {
      this.states.delete(id)
      return { allowed: false, remaining: 0, nextSeq: tracked.seq + 1, fallbackReason: 'expired' }
    }

    const remaining = Math.max(0, this.limit - tracked.count)
    if (remaining <= 0)
      return { allowed: false, remaining: 0, nextSeq: tracked.seq + 1, fallbackReason: 'limit_exceeded' }

    return { allowed: true, remaining, nextSeq: tracked.seq + 1 }
  }

  record(id: string, nowMs = Date.now()): number {
    const existing = this.states.get(id)
    if (existing) {
      existing.count += 1
      existing.seq += 1
      return existing.seq
    }

    while (this.states.size >= this.maxTracked) {
      const oldestKey = this.states.keys().next().value
      if (oldestKey === undefined)
        break
      this.states.delete(oldestKey)
    }
    this.states.set(id, { count: 1, seq: 1, firstSeenAt: nowMs })
    return 1
  }

  consume(id: string, nowMs = Date.now()): ReplyLimitConsume {
    const status = this.check(id, nowMs)
    if (!status.allowed)
      return { ...status, msgSeq: status.nextSeq }
    const msgSeq = this.record(id, nowMs)
    return {
      allowed: true,
      remaining: Math.max(0, status.remaining - 1),
      nextSeq: msgSeq + 1,
      msgSeq,
    }
  }

  clear(): void {
    this.states.clear()
  }
}

export interface ResolveReplyTargetInput {
  scope: QqReplyScope
  targetId: string
  explicitMsgId?: string
  cache: MsgIdCache
  limiter: ReplyLimiter
  allowEvent?: boolean
  nowMs?: number
}

export type ResolvedReplyTarget
  = | {
    mode: 'passive'
    scope: NormalizedQqScope
    targetId: string
    kind: ReplyIdKind
    id: string
    msgId?: string
    eventId?: string
    msgSeq: number
  }
  | {
    mode: 'proactive'
    scope: NormalizedQqScope
    targetId: string
  }

export function resolveReplyTarget(input: ResolveReplyTargetInput): ResolvedReplyTarget {
  const nowMs = input.nowMs ?? Date.now()
  const scope = normalizeQqScope(input.scope)
  const targetId = input.targetId.trim()
  const allowEvent = input.allowEvent !== false
  const cached = input.cache.list(scope, targetId, nowMs)

  const candidates: CachedReplyEntry[] = []
  const explicitId = input.explicitMsgId?.trim()
  if (explicitId) {
    const explicitHit = cached.find(item => item.id === explicitId)
    if (explicitHit)
      candidates.push(explicitHit)
  }

  for (const item of cached) {
    if (explicitId && item.id === explicitId)
      continue
    candidates.push(item)
  }

  for (const candidate of candidates) {
    if (candidate.kind === 'event' && !allowEvent)
      continue
    const consumed = input.limiter.consume(candidate.id, nowMs)
    if (!consumed.allowed)
      continue
    return {
      mode: 'passive',
      scope,
      targetId,
      kind: candidate.kind,
      id: candidate.id,
      ...(candidate.kind === 'msg' ? { msgId: candidate.id } : { eventId: candidate.id }),
      msgSeq: consumed.msgSeq,
    }
  }

  return {
    mode: 'proactive',
    scope,
    targetId,
  }
}
