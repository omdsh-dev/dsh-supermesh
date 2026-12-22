import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { defineService } from '@/utils/service'

export type AskWaitOutcome
  = | { status: 'answered', askId: string, answer: string }
    | { status: 'dismissed', askId: string, reason: string }
    | { status: 'interrupted', askId: string, reason: 'new_incoming_message' | 'aborted' | 'closed', detail?: string }

interface ActiveAskWaiter {
  askId: string
  sessionId: string
  scopeKey: string
  resolve: (outcome: AskWaitOutcome) => void
  settled: boolean
}

const waitersByAskId = new Map<string, Set<ActiveAskWaiter>>()
const waitersByScope = new Map<string, Set<ActiveAskWaiter>>()
const waitersBySession = new Map<string, Set<ActiveAskWaiter>>()
const resolvedInProcess = new Set<string>()

function addToIndex<K>(map: Map<K, Set<ActiveAskWaiter>>, key: K, waiter: ActiveAskWaiter): void {
  let set = map.get(key)
  if (!set) {
    set = new Set()
    map.set(key, set)
  }
  set.add(waiter)
}

function removeFromIndex<K>(map: Map<K, Set<ActiveAskWaiter>>, key: K, waiter: ActiveAskWaiter): void {
  const set = map.get(key)
  if (!set)
    return
  set.delete(waiter)
  if (set.size === 0)
    map.delete(key)
}

function unregister(waiter: ActiveAskWaiter): void {
  removeFromIndex(waitersByAskId, waiter.askId, waiter)
  removeFromIndex(waitersByScope, waiter.scopeKey, waiter)
  removeFromIndex(waitersBySession, waiter.sessionId, waiter)
}

function settle(waiter: ActiveAskWaiter, outcome: AskWaitOutcome): void {
  if (waiter.settled)
    return
  waiter.settled = true
  unregister(waiter)
  waiter.resolve(outcome)
}

export function askScopeKeyOf(input: {
  role: 'reception' | 'orchestrator' | 'manager' | 'worker'
  sessionId?: string
  mainAgentId?: string | null
  projectId?: string | null
  workerId?: string | null
}): string {
  if (input.role === 'worker')
    return `worker:${input.workerId ?? input.sessionId ?? ''}`
  if (input.role === 'manager')
    return `manager:${input.projectId ?? input.sessionId ?? ''}`
  if (input.role === 'reception')
    return `reception:${input.mainAgentId || 'default'}`
  return `orchestrator:${input.mainAgentId || 'default'}`
}

export const askWait = defineService({
  async wait(params: {
    askId: string
    sessionId: string
    scopeKey: string
    signal?: AbortSignal
    timeoutMs?: number
  }): Promise<AskWaitOutcome> {
    const existing = await db.inbox.findById(params.askId)
    if (!existing)
      return { status: 'interrupted', askId: params.askId, reason: 'closed', detail: 'ask_not_found' }
    if (existing.status === 'cancelled')
      return { status: 'dismissed', askId: params.askId, reason: existing.answer?.trim() || '提问已关闭/忽略' }
    if (existing.answer?.trim()) {
      resolvedInProcess.add(params.askId)
      return { status: 'answered', askId: params.askId, answer: existing.answer.trim() }
    }
    if (!isOpenAsk(existing))
      return { status: 'interrupted', askId: params.askId, reason: 'closed', detail: `status=${existing.status}` }
    if (params.signal?.aborted)
      return { status: 'interrupted', askId: params.askId, reason: 'aborted' }

    return new Promise<AskWaitOutcome>((resolve) => {
      const waiter: ActiveAskWaiter = {
        askId: params.askId,
        sessionId: params.sessionId,
        scopeKey: params.scopeKey,
        resolve,
        settled: false,
      }
      addToIndex(waitersByAskId, waiter.askId, waiter)
      addToIndex(waitersByScope, waiter.scopeKey, waiter)
      addToIndex(waitersBySession, waiter.sessionId, waiter)

      let timer: ReturnType<typeof setTimeout> | undefined
      let keepAlive: ReturnType<typeof setInterval> | undefined
      const clearTimers = () => {
        if (timer) {
          clearTimeout(timer)
          timer = undefined
        }
        if (keepAlive) {
          clearInterval(keepAlive)
          keepAlive = undefined
        }
      }
      const onAbort = () => {
        clearTimers()
        settle(waiter, { status: 'interrupted', askId: params.askId, reason: 'aborted' })
      }
      const cleanup = () => {
        clearTimers()
        params.signal?.removeEventListener('abort', onAbort)
      }
      const wrappedResolve = waiter.resolve
      waiter.resolve = (outcome) => {
        cleanup()
        wrappedResolve(outcome)
      }

      if (params.signal)
        params.signal.addEventListener('abort', onAbort, { once: true })

      if (params.timeoutMs && params.timeoutMs > 0) {
        timer = setTimeout(() => {
          settle(waiter, { status: 'interrupted', askId: params.askId, reason: 'aborted', detail: 'timeout' })
        }, params.timeoutMs)
      }
      else {
        keepAlive = setInterval(() => undefined, 60_000)
      }
    })
  },

  resolveAnswered(askId: string, answer: string): boolean {
    const set = waitersByAskId.get(askId)
    if (!set || set.size === 0)
      return false
    resolvedInProcess.add(askId)
    const list = [...set]
    for (const waiter of list)
      settle(waiter, { status: 'answered', askId, answer })
    return true
  },

  markResolvedInProcess(askId: string): void {
    resolvedInProcess.add(askId)
  },

  wasResolvedInProcess(askId: string): boolean {
    return resolvedInProcess.has(askId)
  },

  resolveDismissed(askId: string, reason = '提问已关闭/忽略'): boolean {
    const set = waitersByAskId.get(askId)
    if (!set || set.size === 0)
      return false
    const list = [...set]
    for (const waiter of list)
      settle(waiter, { status: 'dismissed', askId, reason })
    return true
  },

  interruptScope(scopeKey: string, detail?: string): number {
    const set = waitersByScope.get(scopeKey)
    if (!set || set.size === 0)
      return 0
    const list = [...set]
    for (const waiter of list)
      settle(waiter, { status: 'interrupted', askId: waiter.askId, reason: 'new_incoming_message', detail })
    return list.length
  },

  interruptSession(sessionId: string, detail?: string): number {
    const set = waitersBySession.get(sessionId)
    if (!set || set.size === 0)
      return 0
    const list = [...set]
    for (const waiter of list)
      settle(waiter, { status: 'interrupted', askId: waiter.askId, reason: 'new_incoming_message', detail })
    return list.length
  },

  isSessionWaiting(sessionId: string): boolean {
    const set = waitersBySession.get(sessionId)
    return Boolean(set && set.size > 0)
  },

  hasWaiterForAsk(askId: string): boolean {
    const set = waitersByAskId.get(askId)
    return Boolean(set && set.size > 0)
  },

  interruptAll(detail = 'shutdown'): void {
    const all = [...waitersByAskId.values()].flatMap(set => [...set])
    for (const waiter of all)
      settle(waiter, { status: 'interrupted', askId: waiter.askId, reason: 'aborted', detail })
  },
})
