import type { ChannelIdentity } from '@/channel/_shared/types'
import type { ChatRuntimeContext } from '@/channel/chat/state'
import type {
  ChatCredentials,
  ChatDriverStatus,
  ChatInboundMessage,
  ChatInboundOutcome,
  ChatInteractionAction,
  ChatInteractionResult,
} from '@/channel/chat/types'
import { ChannelError } from '@/channel/_shared/error'
import { now } from '@/channel/_shared/primitives'
import { FIFO_LIMIT, sameCredentials } from '@/channel/chat/state'

export interface ChatLifecycleCallbacks {
  onMessage: (message: ChatInboundMessage, signal?: AbortSignal) => Promise<ChatInboundOutcome>
  onInteraction: (action: ChatInteractionAction) => Promise<ChatInteractionResult>
  tickPassiveFlush: () => Promise<string[]>
}

export function createChatLifecycle(ctx: ChatRuntimeContext, callbacks: ChatLifecycleCallbacks) {
  let lifecycleLock: Promise<void> = Promise.resolve()
  let connectController: AbortController | null = null

  async function reactMessage(
    messageId: string,
    emojiType: string,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const trimmedId = messageId.trim()
    const trimmedEmoji = emojiType.trim()
    if (!trimmedId || !trimmedEmoji)
      return null
    const reactionFacet = ctx.driver.facets.reaction
    if (!reactionFacet)
      return null
    const handle = ctx.getActiveHandle()
    if (handle?.addReaction)
      return handle.addReaction(trimmedId, trimmedEmoji, signal)
    const credentials = await ctx.deps.loadCredentials()
    if (!credentials)
      return null
    return reactionFacet.add(trimmedId, trimmedEmoji, credentials, signal)
  }

  async function addTypingReaction(messageId: string): Promise<void> {
    if (!messageId || !ctx.driver.facets.reaction)
      return
    try {
      const reactionId = await reactMessage(messageId, 'Typing')
      if (!reactionId)
        return
      if (ctx.pendingTypingReactions.size >= FIFO_LIMIT) {
        const oldest = ctx.pendingTypingReactions.keys().next().value
        if (oldest !== undefined)
          ctx.pendingTypingReactions.delete(oldest)
      }
      ctx.pendingTypingReactions.set(messageId, reactionId)
    }
    catch {}
  }

  async function clearTypingReaction(messageId: string | undefined): Promise<void> {
    if (!messageId)
      return
    const reactionId = ctx.pendingTypingReactions.get(messageId)
    if (!reactionId)
      return
    ctx.pendingTypingReactions.delete(messageId)
    try {
      const handle = ctx.getActiveHandle()
      if (handle?.removeReaction) {
        await handle.removeReaction(messageId, reactionId)
        return
      }
      const remove = ctx.driver.facets.reaction?.remove
      if (!remove)
        return
      const credentials = await ctx.deps.loadCredentials()
      if (!credentials)
        return
      await remove(messageId, reactionId, credentials)
    }
    catch {}
  }

  async function stopInternal(): Promise<void> {
    for (const timer of ctx.keywordCoalesceTimers.values())
      clearTimeout(timer)
    ctx.keywordCoalesceTimers.clear()
    for (const batch of ctx.inboundDebounceGroups.values()) {
      clearTimeout(batch.timer)
      batch.resolve({ action: 'ignored', reason: 'channel_stopped' })
    }
    ctx.inboundDebounceGroups.clear()
    ctx.pendingTypingReactions.clear()

    const controller = connectController
    connectController = null
    controller?.abort(new Error('chat_channel_stopped'))

    const handle = ctx.getActiveHandle()
    ctx.setActiveHandle(null)
    ctx.setActiveCredentials(null)
    if (handle)
      await handle.stop().catch(() => undefined)
    ctx.setStatusState({ status: 'disconnected' })
    ctx.deps.onStatusChange?.(ctx.getStatusState())
  }

  async function connectInternal(credentials: ChatCredentials, signal?: AbortSignal): Promise<void> {
    if (ctx.getActiveHandle() && sameCredentials(ctx.getActiveCredentials(), credentials) && ctx.getStatusState().status === 'connected')
      return

    await stopInternal()

    const controller = new AbortController()
    connectController = controller
    const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
    ctx.updateStatus({ status: 'connecting', lastError: null })

    try {
      const handle = await ctx.driver.connect(
        credentials,
        {
          onMessage: message => callbacks.onMessage(message, controller.signal),
          onInteraction: action => callbacks.onInteraction(action),
          onStatusChange: (driverStatus) => {
            ctx.updateStatus(driverStatus)
          },
        },
        combinedSignal,
      )
      if (controller.signal.aborted) {
        await handle.stop().catch(() => undefined)
        return
      }
      ctx.setActiveHandle(handle)
      ctx.setActiveCredentials(credentials)
      const currentFromHandle = handle.status?.()
      ctx.updateStatus({
        status: currentFromHandle?.status ?? 'connected',
        ...(currentFromHandle?.botId ? { botId: currentFromHandle.botId } : {}),
        ...(currentFromHandle?.botName ? { botName: currentFromHandle.botName } : {}),
        ...(currentFromHandle?.botAvatar !== undefined ? { botAvatar: currentFromHandle.botAvatar } : {}),
        lastConnectedAt: currentFromHandle?.lastConnectedAt ?? now(),
        lastError: null,
      })
    }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      ctx.updateStatus({ status: 'error', lastError: message })
      throw error
    }
  }

  function runLifecycle(action: () => Promise<void>): Promise<void> {
    const next = lifecycleLock.then(action)
    lifecycleLock = next.then(() => undefined, () => undefined)
    return next
  }

  return {
    reactMessage,
    addTypingReaction,
    clearTypingReaction,

    connectionStatus(): ChatDriverStatus {
      const handle = ctx.getActiveHandle()
      if (handle?.status)
        return { ...ctx.getStatusState(), ...handle.status() }
      return { ...ctx.getStatusState() }
    },

    async start(signal?: AbortSignal): Promise<void> {
      return runLifecycle(async () => {
        if (!(await ctx.isEnabled()))
          return
        const credentials = await ctx.deps.loadCredentials()
        if (!credentials)
          return
        await connectInternal(credentials, signal)
      })
    },

    async stop(): Promise<void> {
      return runLifecycle(() => stopInternal())
    },

    async reconcile(signal?: AbortSignal): Promise<void> {
      await runLifecycle(async () => {
        const enabled = await ctx.isEnabled()
        const credentials = enabled ? await ctx.deps.loadCredentials() : null
        if (!enabled || !credentials) {
          if (ctx.getActiveHandle() || ctx.getStatusState().status !== 'disconnected')
            await stopInternal()
          return
        }
        const status = ctx.getStatusState().status
        if (!ctx.getActiveHandle() || !sameCredentials(ctx.getActiveCredentials(), credentials) || status === 'disconnected' || status === 'error')
          await connectInternal(credentials, signal)
      })
      if (await ctx.isEnabled())
        await callbacks.tickPassiveFlush()
    },

    async probe(_projectId?: string, signal?: AbortSignal): Promise<ChannelIdentity> {
      if (!(await ctx.isEnabled()))
        throw new ChannelError('channel_disabled')
      const credentials = await ctx.deps.loadCredentials()
      if (!credentials)
        throw new ChannelError('not_logged_in')
      const profile = await ctx.driver.probe(credentials, signal)
      return {
        providerId: profile.botId,
        login: profile.botName,
        repositoryId: ctx.driver.id,
        defaultBranch: null,
      }
    },
  }
}
