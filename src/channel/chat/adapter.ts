import type { ChatRuntimeContext, PendingInboundDebounce, SingleFlightStepResult } from '@/channel/chat/state'
import type {
  ChatChannelDeps,
  ChatChannelInstance,
  ChatCredentials,
  ChatDriver,
  ChatDriverHandle,
  ChatDriverStatus,
  ChatInboundMessage,
  ChatInteractionAction,
  ChatObserverEvaluatingState,
} from '@/channel/chat/types'
import { isPrivateOnly } from '@/channel/chat/capabilities'
import { createChatHistory } from '@/channel/chat/history'
import { createChatInbound } from '@/channel/chat/inbound'
import { createChatLifecycle } from '@/channel/chat/lifecycle'
import { HourlyBudgetTracker } from '@/channel/chat/observer'
import { createChatObserverRunner } from '@/channel/chat/observer-runner'
import { createChatOutbound } from '@/channel/chat/outbound'
import {
  BoundedFifoSet,
  FIFO_LIMIT,
  OWN_MESSAGES_STATE_KEY,
  PARTICIPATED_THREADS_STATE_KEY,
  SEEN_INBOUND_STATE_KEY,
  serializeByKey,
} from '@/channel/chat/state'
import { db } from '@/database'
import { inbox } from '@/service/inbox'

export function createChatChannel(driver: ChatDriver, deps: ChatChannelDeps): ChatChannelInstance {
  let activeHandle: ChatDriverHandle | null = null
  let activeCredentials: ChatCredentials | null = null
  let statusState: ChatDriverStatus = { status: 'disconnected' }

  const chatFlushLocks = new Map<string, Promise<unknown>>()
  const keywordCoalesceTimers = new Map<string, ReturnType<typeof setTimeout>>()

  async function wakeMailboxes(): Promise<void> {
    if (deps.wakeInbox) {
      await deps.wakeInbox()
      return
    }
    await inbox.deliver().catch(() => undefined)
  }

  const ctx: ChatRuntimeContext = {
    driver,
    deps,
    targetRole: deps.targetRole ?? 'orchestrator',
    privateOnly: isPrivateOnly(driver),
    ownMessageIds: new BoundedFifoSet(driver.id, OWN_MESSAGES_STATE_KEY, FIFO_LIMIT),
    seenInboundIds: new BoundedFifoSet(driver.id, SEEN_INBOUND_STATE_KEY, FIFO_LIMIT),
    participatedThreadIds: new BoundedFifoSet(driver.id, PARTICIPATED_THREADS_STATE_KEY, FIFO_LIMIT),
    budgetTracker: new HourlyBudgetTracker({ channelId: driver.id, stateKey: 'observer_budget' }),
    chatFlushLocks,
    inFlightObserver: new Map<string, Promise<SingleFlightStepResult>>(),
    inFlightObserverMeta: new Map<string, ChatObserverEvaluatingState>(),
    lastBudgetRunLogMs: new Map<string, number>(),
    directTriggerEpoch: new Map<string, number>(),
    publishLocks: new Map<string, Promise<void>>(),
    lastRejectionReplyMs: new Map<string, number>(),
    keywordCoalesceTimers,
    inboundDebounceGroups: new Map<string, PendingInboundDebounce>(),
    pendingTypingReactions: new Map<string, string>(),
    getActiveHandle: () => activeHandle,
    setActiveHandle: (handle) => {
      activeHandle = handle
    },
    getActiveCredentials: () => activeCredentials,
    setActiveCredentials: (creds) => {
      activeCredentials = creds
    },
    getStatusState: () => statusState,
    setStatusState: (next) => {
      statusState = next
    },
    updateStatus(patch: ChatDriverStatus): void {
      statusState = { ...statusState, ...patch }
      deps.onStatusChange?.(statusState)
    },
    async isEnabled(): Promise<boolean> {
      if (deps.isEnabled)
        return deps.isEnabled()
      return Boolean((await db.channel.findById(driver.id))?.enabled)
    },
    async resolveMainAgentId(): Promise<string | null> {
      if (deps.resolveMainAgentId)
        return deps.resolveMainAgentId()
      if (deps.mainAgentId !== undefined)
        return deps.mainAgentId
      const row = await db.channel.findById(driver.id)
      return row?.mainAgentId ?? null
    },
    wakeMailboxes,
    async wakeAnswerMailboxes(): Promise<void> {
      await inbox.deliverAnswers().catch(() => undefined)
      await wakeMailboxes()
    },
    serializeChatFlush: <T>(chatId: string, fn: () => Promise<T>): Promise<T> => serializeByKey(chatFlushLocks, chatId, fn),
    clearKeywordTimer(chatId: string): void {
      const existing = keywordCoalesceTimers.get(chatId)
      if (existing !== undefined) {
        clearTimeout(existing)
        keywordCoalesceTimers.delete(chatId)
      }
    },
  }

  const history = createChatHistory(ctx)
  const observerRunner = createChatObserverRunner(ctx)

  let inboundRef: ReturnType<typeof createChatInbound> | null = null
  const lifecycle = createChatLifecycle(ctx, {
    onMessage: (message: ChatInboundMessage, signal?: AbortSignal) => inboundRef!.handleInbound(message, signal),
    onInteraction: (action: ChatInteractionAction) => inboundRef!.handleInteraction(action),
    tickPassiveFlush: () => observerRunner.tickPassiveFlush(),
  })

  const outbound = createChatOutbound(ctx, lifecycle.clearTypingReaction)
  inboundRef = createChatInbound(ctx, {
    addTypingReaction: lifecycle.addTypingReaction,
    sendSystemReply: outbound.sendSystemReply,
    sendRejectionReply: outbound.sendRejectionReply,
    updateCardMessage: outbound.updateCardMessage,
    observerRunner,
  })

  return {
    id: driver.id,
    category: 'chat',
    driver,
    connectionStatus: lifecycle.connectionStatus,
    start: lifecycle.start,
    stop: lifecycle.stop,
    reconcile: lifecycle.reconcile,
    probe: lifecycle.probe,
    reactMessage: lifecycle.reactMessage,
    tickPassiveFlush: observerRunner.tickPassiveFlush,
    getObserverRuntimeState: observerRunner.getObserverRuntimeState,
    triggerManualObserver: observerRunner.triggerManualObserver,
    handleInbound: inboundRef.handleInbound,
    handleInteraction: inboundRef.handleInteraction,
    updateMessage: outbound.updateMessage,
    updateResultCard: outbound.updateResultCard,
    async rememberParticipatedThread(ids: readonly (string | undefined)[]): Promise<void> {
      for (const id of ids) {
        const trimmed = id?.trim()
        if (trimmed)
          await ctx.participatedThreadIds.add(trimmed)
      }
    },
    syncApprovalDecision: outbound.syncApprovalDecision,
    publish: outbound.publish,
    flush: outbound.flush,
    normalize: history.normalize,
    readable: history.readable,
    readThread: history.readThread,
    readTrigger: history.readTrigger,
    read: history.read,
  }
}
