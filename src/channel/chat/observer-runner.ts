import type { PassiveGroupBufferState } from '@/channel/chat/buffer'
import type { ResolvedChatGroupPolicy } from '@/channel/chat/config'
import type {
  ChatRuntimeContext,
  ChatTriggerMeta,
  SingleFlightStepResult,
  StoredObserverSpeakState,
} from '@/channel/chat/state'
import type {
  ChatChannelObserverRuntimeState,
  ChatManualObserverResult,
  ChatObserverDecision,
  ChatObserverEvaluatingState,
} from '@/channel/chat/types'
import type { ChatObserverRunRecord, ChatObserverTriggerReason } from '@/types/chat'
import { randomUUID } from 'node:crypto'
import { now } from '@/channel/_shared/primitives'
import { recordThread } from '@/channel/_shared/thread'
import { listPendingApprovals } from '@/channel/chat/approval'
import {
  advanceObserverWatermark,
  readObserverWatermark,
  recordChatArchiveBatch,
  recordDismissedChitchat,
  recordObserverRun,
} from '@/channel/chat/archive'
import {
  clearPassiveBuffer,
  evaluateBufferReadiness,
  extractChatIdFromBufferKey,
  formatPassiveBatchText,
  listBufferedChats,
  readPassiveBuffer,
  removeSnapshotMessages,
  writePassiveBuffer,
} from '@/channel/chat/buffer'
import { isGroupListened, isWithinQuietHours, resolveGroupPolicy } from '@/channel/chat/config'
import { formatObserverProposalCard } from '@/channel/chat/observer'
import {
  BUDGET_SKIP_RUN_DEDUP_MS,
  chatTriggerId,
  defaultTitle,
  dispatchTriggerToInbox,
  formatGroupRef,
  MAX_CHAINED_OBSERVER_STEPS,
  normalizeIsoTimestamp,
  OBSERVER_LAST_ERROR_PREFIX,
  OBSERVER_LAST_SKIP_PREFIX,
  OBSERVER_LAST_SPEAK_PREFIX,
  resolveEffectiveProjectId,
} from '@/channel/chat/state'
import { db } from '@/database'
import { courier } from '@/service/courier'
import { sanitizeChatTitle } from '@/utils/display'

export function createChatObserverRunner(ctx: ChatRuntimeContext) {
  const passiveSupported = !ctx.privateOnly && ctx.driver.facets.group?.passiveSupported !== false

  async function readObserverLastSpeak(chatId: string): Promise<StoredObserverSpeakState | undefined> {
    const row = await db.sourceState.find(ctx.driver.id, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`)
    if (!row)
      return undefined
    try {
      const parsed: unknown = JSON.parse(row.value)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        return undefined
      const obj = parsed as Record<string, unknown>
      if (typeof obj.atMs !== 'number' || typeof obj.triggerId !== 'string')
        return undefined
      return {
        atMs: obj.atMs,
        at: typeof obj.at === 'string' ? obj.at : new Date(obj.atMs).toISOString(),
        triggerId: obj.triggerId,
        urgency: obj.urgency === 'urgent' ? 'urgent' : 'normal',
      }
    }
    catch {
      return undefined
    }
  }

  async function writeObserverLastSpeak(chatId: string, state: StoredObserverSpeakState): Promise<void> {
    await db.sourceState.set(ctx.driver.id, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`, JSON.stringify(state), now())
  }

  async function recordObserverSkip(chatId: string, reason: string, extra?: Record<string, unknown>): Promise<void> {
    await db.sourceState.set(
      ctx.driver.id,
      `${OBSERVER_LAST_SKIP_PREFIX}${chatId}`,
      JSON.stringify({ reason, at: now(), ...extra }),
      now(),
    )
  }

  function trimBufferAfterWatermark(
    state: PassiveGroupBufferState,
    watermark: Awaited<ReturnType<typeof readObserverWatermark>>,
  ): PassiveGroupBufferState {
    if (!watermark)
      return state
    const wmIndex = state.messages.findIndex(item => item.messageId === watermark.lastMessageId)
    if (wmIndex >= 0) {
      const consumed = new Set(state.messages.slice(0, wmIndex + 1).map(item => item.messageId))
      return removeSnapshotMessages(state, consumed)
    }
    const tailIds = new Set(watermark.tail.map(item => item.messageId))
    const staleIds = state.messages
      .filter(item => tailIds.has(item.messageId) || normalizeIsoTimestamp(item.createdAt) < watermark.lastAt)
      .map(item => item.messageId)
    if (staleIds.length === 0)
      return state
    return removeSnapshotMessages(state, staleIds)
  }

  async function emitPassiveTrigger(
    state: PassiveGroupBufferState,
    policy: ResolvedChatGroupPolicy,
    decision?: ChatObserverDecision,
  ): Promise<{ triggerId: string, threadId: string } | null> {
    if (state.messages.length === 0)
      return null

    const lastMsg = state.messages.at(-1)!
    const anchorRootId = state.anchorRootId ?? state.topicKey
    const refId = formatGroupRef(ctx.driver, state.chatId, anchorRootId)
    const canonicalThreadId = `${ctx.driver.id}:${refId}`
    const existingThread = await db.thread.findByRef(ctx.driver.id, refId)
    const createdAt = normalizeIsoTimestamp(lastMsg.createdAt)
    const cleanStateTitle = state.chatTitle ? sanitizeChatTitle(state.chatTitle) : ''
    const cleanExistingTitle = existingThread?.title ? sanitizeChatTitle(existingThread.title) : ''
    const title = cleanStateTitle || cleanExistingTitle || defaultTitle(ctx.driver.name, 'group', state.chatId, decision?.title ?? lastMsg.text)
    const url = `thread/${canonicalThreadId}`
    const projectId = await resolveEffectiveProjectId(existingThread?.projectId, policy.defaultProjectId)
    const mainAgentId = existingThread?.mainAgentId ?? await ctx.resolveMainAgentId()
    const thread = await recordThread({
      channel: ctx.driver.id,
      refId,
      kind: 'chat',
      title,
      url,
      createdAt: existingThread?.createdAt ?? normalizeIsoTimestamp(state.messages[0]!.createdAt),
      updatedAt: createdAt,
      projectId,
      mainAgentId,
    })

    const triggerId = chatTriggerId(thread.id, 'batch', lastMsg.messageId)
    const bodyText = decision
      ? formatObserverProposalCard(state, decision)
      : formatPassiveBatchText(state)

    await db.trigger.ingest({
      id: triggerId,
      channelId: ctx.driver.id,
      threadId: thread.id,
      kind: existingThread ? 'comment' : 'open',
      actorName: lastMsg.senderName || lastMsg.senderId,
      human: 1,
      mentioned: 0,
      text: bodyText,
      url: thread.url ?? url,
      at: createdAt,
      ref: 'passive_batch',
    })

    const meta: ChatTriggerMeta = {
      messageId: lastMsg.messageId,
      ...(anchorRootId ? { rootId: anchorRootId } : {}),
      ...(state.platformThreadId ? { platformThreadId: state.platformThreadId } : {}),
      chatId: state.chatId,
      scope: 'group',
      ...(state.topicKey ? { chatMode: 'topic' } : {}),
      senderId: lastMsg.senderId,
      batchMessageIds: state.messages.map(item => item.messageId),
      batchMessages: state.messages,
      ...(decision ? { observerDecision: decision } : {}),
    }
    await courier.record(ctx.driver.id, 'trigger_meta', triggerId, meta)
    await dispatchTriggerToInbox(ctx, thread, triggerId, bodyText, createdAt, false, true, state.chatId)

    return { triggerId, threadId: thread.id }
  }

  async function flushRawBufferState(
    state: PassiveGroupBufferState,
    policy: ResolvedChatGroupPolicy,
    consumedIds: ReadonlySet<string>,
  ): Promise<{ triggerId: string, threadId: string } | null> {
    if (state.messages.length === 0)
      return null
    await recordChatArchiveBatch(
      ctx.driver.id,
      state.chatId,
      state.messages.map(item => ({
        messageId: item.messageId,
        senderId: item.senderId,
        senderName: item.senderName,
        text: item.text,
        createdAt: item.createdAt,
        ...(item.rootId ? { rootId: item.rootId } : {}),
        ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {}),
        ...(item.imagePaths?.length ? { imagePaths: item.imagePaths } : {}),
        ...(item.attachments?.length ? { attachments: item.attachments } : {}),
      })),
    )
    const bufferKey = state.bufferKey ?? state.chatId
    const latest = await readPassiveBuffer(ctx.driver.id, bufferKey)
    if (latest) {
      const remaining = removeSnapshotMessages(latest, consumedIds)
      if (remaining.messages.length === 0)
        await clearPassiveBuffer(ctx.driver.id, bufferKey)
      else
        await writePassiveBuffer(ctx.driver.id, bufferKey, remaining)
    }
    await advanceObserverWatermark(ctx.driver.id, bufferKey, state.messages)
    return emitPassiveTrigger(state, policy)
  }

  function runSingleFlightObserver(
    bufferKey: string,
    initialNowMs: number,
    signal?: AbortSignal,
    options?: { manual?: boolean },
  ): Promise<SingleFlightStepResult> {
    const existing = ctx.inFlightObserver.get(bufferKey)
    if (existing)
      return existing

    const chatId = extractChatIdFromBufferKey(bufferKey)
    const manual = Boolean(options?.manual)
    const maxSteps = manual ? 1 : MAX_CHAINED_OBSERVER_STEPS

    const task = (async (): Promise<SingleFlightStepResult> => {
      const triggered: { triggerId: string, threadId: string }[] = []
      let lastSuppressionReason: string | undefined
      let lastRun: ChatObserverRunRecord | undefined

      for (let step = 0; step < maxSteps; step++) {
        if (signal?.aborted)
          break

        const prepared = await ctx.serializeChatFlush(bufferKey, async () => {
          const config = await ctx.deps.loadConfig()
          if (!manual && !isGroupListened(config, chatId))
            return null
          const policy = resolveGroupPolicy(config, chatId)
          if (!ctx.deps.evaluateObserver)
            return null
          if (!manual && (!policy.passiveGroupEnabled || !policy.observer.enabled))
            return null

          const rawBuffer = await readPassiveBuffer(ctx.driver.id, bufferKey)
          if (!rawBuffer || rawBuffer.messages.length === 0)
            return null

          const watermark = await readObserverWatermark(ctx.driver.id, bufferKey)
          const filteredBuffer = trimBufferAfterWatermark(rawBuffer, watermark)
          if (filteredBuffer.messages.length !== rawBuffer.messages.length) {
            if (filteredBuffer.messages.length === 0) {
              await clearPassiveBuffer(ctx.driver.id, bufferKey)
              return null
            }
            await writePassiveBuffer(ctx.driver.id, bufferKey, filteredBuffer)
          }

          const effectiveNowMs = Math.max(initialNowMs, filteredBuffer.lastAtMs)
          let triggerReason: ChatObserverTriggerReason = 'manual'
          if (!manual) {
            const readiness = evaluateBufferReadiness(filteredBuffer, policy, effectiveNowMs)
            if (!readiness.ready)
              return null
            triggerReason = (['keyword', 'count', 'interval', 'force_count', 'force_wait'].includes(readiness.reason)
              ? readiness.reason
              : 'count') as ChatObserverTriggerReason
            if (triggerReason !== 'keyword' && isWithinQuietHours(policy.quietHours, new Date(effectiveNowMs)))
              return null
          }

          await ctx.budgetTracker.hydrate(effectiveNowMs)
          if (!ctx.budgetTracker.available(policy.observer.hourlyBudget, effectiveNowMs)) {
            await recordObserverSkip(chatId, 'hourly_budget_exceeded', {
              hourlyBudget: policy.observer.hourlyBudget,
              bufferedCount: filteredBuffer.messages.length,
            })
            const lastLogged = ctx.lastBudgetRunLogMs.get(chatId) ?? 0
            const firstMsg = filteredBuffer.messages[0]
            const lastMsg = filteredBuffer.messages.at(-1)
            const skipAt = new Date(effectiveNowMs).toISOString()
            let budgetRun: ChatObserverRunRecord | undefined
            if (manual || effectiveNowMs - lastLogged >= BUDGET_SKIP_RUN_DEDUP_MS) {
              ctx.lastBudgetRunLogMs.set(chatId, effectiveNowMs)
              budgetRun = {
                id: randomUUID(),
                channelId: ctx.driver.id,
                chatId,
                ...(filteredBuffer.chatTitle ? { chatTitle: filteredBuffer.chatTitle } : {}),
                startedAt: skipAt,
                finishedAt: skipAt,
                durationMs: 0,
                triggerReason,
                messageCount: filteredBuffer.messages.length,
                ...(firstMsg ? { fromMessageId: firstMsg.messageId, fromAt: normalizeIsoTimestamp(firstMsg.createdAt) } : {}),
                ...(lastMsg ? { toMessageId: lastMsg.messageId, toAt: normalizeIsoTimestamp(lastMsg.createdAt) } : {}),
                outcome: 'suppressed',
                suppressionReason: 'hourly_budget_exceeded',
                reason: `已达跨群每小时旁听预算上限（${policy.observer.hourlyBudget} 次/小时）`,
              }
              await recordObserverRun(ctx.driver.id, chatId, budgetRun)
            }
            return { budgetExceeded: true as const, budgetRun }
          }

          ctx.budgetTracker.spend(effectiveNowMs)
          const snapshot: PassiveGroupBufferState = {
            ...filteredBuffer,
            messages: [...filteredBuffer.messages],
          }
          await recordChatArchiveBatch(
            ctx.driver.id,
            chatId,
            snapshot.messages.map(item => ({
              messageId: item.messageId,
              senderId: item.senderId,
              senderName: item.senderName,
              scope: 'group',
              text: item.text,
              createdAt: item.createdAt,
              ...(item.rootId ? { rootId: item.rootId } : {}),
              ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {}),
              ...(item.imagePaths?.length ? { imagePaths: item.imagePaths } : {}),
              ...(item.attachments?.length ? { attachments: item.attachments } : {}),
            })),
          )
          return {
            budgetExceeded: false as const,
            snapshot,
            policy,
            watermark,
            effectiveNowMs,
            triggerReason,
            epochAtStart: ctx.directTriggerEpoch.get(bufferKey) ?? 0,
          }
        })

        if (!prepared)
          break
        if (prepared.budgetExceeded) {
          lastSuppressionReason = 'hourly_budget_exceeded'
          if (prepared.budgetRun)
            lastRun = prepared.budgetRun
          break
        }

        const { snapshot, policy, watermark, effectiveNowMs, triggerReason, epochAtStart } = prepared
        const consumedIds = new Set(snapshot.messages.map(item => item.messageId))
        const firstMsg = snapshot.messages[0]
        const lastMsg = snapshot.messages.at(-1)
        const startedWallMs = Date.now()
        const startedAt = new Date(startedWallMs).toISOString()

        ctx.inFlightObserverMeta.set(bufferKey, {
          startedAt,
          messageCount: snapshot.messages.length,
          triggerReason,
        })

        let decision: ChatObserverDecision
        try {
          decision = await ctx.deps.evaluateObserver!(
            {
              channelId: ctx.driver.id,
              chatId,
              ...(snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {}),
              criteria: policy.observer.criteria,
              ...(snapshot.matchedKeywords?.length ? { matchedKeywords: snapshot.matchedKeywords } : {}),
              ...(watermark?.tail?.length ? { tailContext: watermark.tail.slice(-2) } : {}),
              messages: snapshot.messages,
              ...(policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}),
            },
            signal,
          )
        }
        catch (error) {
          ctx.inFlightObserverMeta.delete(bufferKey)
          const finishedWallMs = Date.now()
          const errorMessage = error instanceof Error ? error.message : String(error)
          await db.sourceState.set(
            ctx.driver.id,
            `${OBSERVER_LAST_ERROR_PREFIX}${chatId}`,
            JSON.stringify({ error: errorMessage, at: now() }),
            now(),
          )
          const errorRun: ChatObserverRunRecord = {
            id: randomUUID(),
            channelId: ctx.driver.id,
            chatId,
            ...(snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {}),
            startedAt,
            finishedAt: new Date(finishedWallMs).toISOString(),
            durationMs: Math.max(0, finishedWallMs - startedWallMs),
            triggerReason,
            messageCount: snapshot.messages.length,
            ...(firstMsg ? { fromMessageId: firstMsg.messageId, fromAt: normalizeIsoTimestamp(firstMsg.createdAt) } : {}),
            ...(lastMsg ? { toMessageId: lastMsg.messageId, toAt: normalizeIsoTimestamp(lastMsg.createdAt) } : {}),
            outcome: 'error',
            reason: errorMessage,
            error: errorMessage,
          }
          await recordObserverRun(ctx.driver.id, chatId, errorRun)
          lastRun = errorRun
          lastSuppressionReason = 'observer_error'
          break
        }
        finally {
          ctx.inFlightObserverMeta.delete(bufferKey)
        }

        const finishedWallMs = Date.now()
        const finishedAt = new Date(finishedWallMs).toISOString()
        const durationMs = Math.max(0, finishedWallMs - startedWallMs)
        const baseRun = {
          id: randomUUID(),
          channelId: ctx.driver.id,
          chatId,
          ...(snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {}),
          startedAt,
          finishedAt,
          durationMs,
          triggerReason,
          messageCount: snapshot.messages.length,
          ...(firstMsg ? { fromMessageId: firstMsg.messageId, fromAt: normalizeIsoTimestamp(firstMsg.createdAt) } : {}),
          ...(lastMsg ? { toMessageId: lastMsg.messageId, toAt: normalizeIsoTimestamp(lastMsg.createdAt) } : {}),
          ...(decision.model ? { model: decision.model } : {}),
          verdict: decision.verdict,
          ...(decision.urgency ? { urgency: decision.urgency } : {}),
          ...(decision.title ? { title: decision.title } : {}),
          ...(decision.summary ? { summary: decision.summary } : {}),
          ...(decision.keyQuotes?.length ? { keyQuotes: decision.keyQuotes } : {}),
          reason: decision.reason,
        }

        const settled = await ctx.serializeChatFlush(bufferKey, async () => {
          const latestBuffer = await readPassiveBuffer(ctx.driver.id, bufferKey)
          let remainingReady = false
          if (latestBuffer) {
            const remaining = removeSnapshotMessages(latestBuffer, consumedIds)
            if (remaining.messages.length === 0) {
              await clearPassiveBuffer(ctx.driver.id, bufferKey)
            }
            else {
              await writePassiveBuffer(ctx.driver.id, bufferKey, remaining)
              const nextNowMs = Math.max(effectiveNowMs, remaining.lastAtMs)
              remainingReady = evaluateBufferReadiness(remaining, policy, nextNowMs).ready
            }
          }

          await advanceObserverWatermark(ctx.driver.id, bufferKey, snapshot.messages)

          if ((ctx.directTriggerEpoch.get(bufferKey) ?? 0) !== epochAtStart) {
            await recordObserverSkip(chatId, 'superseded_by_direct_mention')
            const run: ChatObserverRunRecord = {
              ...baseRun,
              outcome: 'suppressed',
              suppressionReason: 'superseded_by_direct_mention',
            }
            await recordObserverRun(ctx.driver.id, chatId, run)
            return { outcome: null, reason: 'superseded_by_direct_mention', run, remainingReady }
          }

          if (decision.verdict === 'ignore') {
            await recordDismissedChitchat(ctx.driver.id, chatId, snapshot.messages, decision.reason || 'chitchat_ignored')
            const run: ChatObserverRunRecord = {
              ...baseRun,
              outcome: 'ignore',
            }
            await recordObserverRun(ctx.driver.id, chatId, run)
            return { outcome: null, reason: 'observer_ignored', run, remainingReady }
          }

          const isUrgent = decision.urgency === 'urgent'
          const keywordBypass = triggerReason === 'keyword' && policy.observer.keywordBypassCooldown !== false
          const lastSpeak = await readObserverLastSpeak(chatId)
          if (
            !manual
            && !isUrgent
            && !keywordBypass
            && policy.observer.cooldownSeconds > 0
            && lastSpeak
            && effectiveNowMs - lastSpeak.atMs < policy.observer.cooldownSeconds * 1000
          ) {
            await recordObserverSkip(chatId, 'speak_cooldown', {
              lastTriggerId: lastSpeak.triggerId,
              title: decision.title,
            })
            const run: ChatObserverRunRecord = {
              ...baseRun,
              outcome: 'suppressed',
              suppressionReason: 'speak_cooldown',
            }
            await recordObserverRun(ctx.driver.id, chatId, run)
            return { outcome: null, reason: 'speak_cooldown', run, remainingReady }
          }

          const pendingApprovals = await listPendingApprovals(ctx.driver.id)
          const sameChatPending = pendingApprovals.filter(item => item.chatId === chatId)
          if (sameChatPending.length > 0) {
            const duplicateUrgent = isUrgent
              && Boolean(decision.title?.trim())
              && sameChatPending.some(item => item.title?.trim() === decision.title?.trim())
            if (!isUrgent || duplicateUrgent) {
              const reason = duplicateUrgent ? 'duplicate_pending_approval' : 'pending_approval_exists'
              await recordObserverSkip(chatId, reason, {
                askId: sameChatPending[0]!.askId,
                title: decision.title,
              })
              const run: ChatObserverRunRecord = {
                ...baseRun,
                outcome: 'suppressed',
                suppressionReason: reason,
              }
              await recordObserverRun(ctx.driver.id, chatId, run)
              return { outcome: null, reason, run, remainingReady }
            }
          }

          const freshConfig = await ctx.deps.loadConfig()
          const freshPolicy = resolveGroupPolicy(freshConfig, chatId)
          const outcome = await emitPassiveTrigger(snapshot, freshPolicy, decision)
          if (outcome) {
            await writeObserverLastSpeak(chatId, {
              atMs: effectiveNowMs,
              at: new Date(effectiveNowMs).toISOString(),
              triggerId: outcome.triggerId,
              urgency: isUrgent ? 'urgent' : 'normal',
            })
          }
          const run: ChatObserverRunRecord = {
            ...baseRun,
            outcome: 'notify',
            ...(outcome ? { triggerId: outcome.triggerId, threadId: outcome.threadId } : {}),
          }
          await recordObserverRun(ctx.driver.id, chatId, run)
          return { outcome, reason: undefined, run, remainingReady }
        })

        if (settled.outcome)
          triggered.push(settled.outcome)
        if (settled.reason)
          lastSuppressionReason = settled.reason
        lastRun = settled.run
        if (!settled.remainingReady)
          break
      }

      return { triggered, lastSuppressionReason, ...(lastRun ? { lastRun } : {}) }
    })().finally(() => {
      ctx.inFlightObserverMeta.delete(bufferKey)
      if (ctx.inFlightObserver.get(bufferKey) === task)
        ctx.inFlightObserver.delete(bufferKey)
    })

    ctx.inFlightObserver.set(bufferKey, task)
    return task
  }

  function scheduleKeywordFlush(bufferKey: string, delayMs: number): void {
    ctx.clearKeywordTimer(bufferKey)
    const timer = setTimeout(() => {
      ctx.keywordCoalesceTimers.delete(bufferKey)
      if (!ctx.inFlightObserver.has(bufferKey))
        void runSingleFlightObserver(bufferKey, Date.now()).catch(() => undefined)
    }, Math.max(0, delayMs))
    timer.unref?.()
    ctx.keywordCoalesceTimers.set(bufferKey, timer)
  }

  async function tickPassiveFlush(nowMs = Date.now()): Promise<string[]> {
    if (!passiveSupported)
      return []
    if (!(await ctx.isEnabled()))
      return []
    const config = await ctx.deps.loadConfig()
    const buffered = await listBufferedChats(ctx.driver.id)
    const triggered: string[] = []

    for (const state of buffered) {
      if (!isGroupListened(config, state.chatId))
        continue
      const policy = resolveGroupPolicy(config, state.chatId)
      if (!policy.passiveGroupEnabled)
        continue
      if (!evaluateBufferReadiness(state, policy, nowMs).ready)
        continue

      const bufferKey = state.bufferKey ?? state.chatId
      const useObserver = policy.observer.enabled && Boolean(ctx.deps.evaluateObserver)
      if (useObserver) {
        if (ctx.inFlightObserver.has(bufferKey))
          continue
        const result = await runSingleFlightObserver(bufferKey, nowMs)
        for (const item of result.triggered)
          triggered.push(item.triggerId)
        continue
      }

      const outcome = await ctx.serializeChatFlush(bufferKey, async () => {
        const freshState = await readPassiveBuffer(ctx.driver.id, bufferKey)
        if (!freshState || !evaluateBufferReadiness(freshState, policy, nowMs).ready)
          return null
        const snapshot: PassiveGroupBufferState = { ...freshState, messages: [...freshState.messages] }
        const consumedIds = new Set(snapshot.messages.map(item => item.messageId))
        return flushRawBufferState(snapshot, policy, consumedIds)
      })
      if (outcome)
        triggered.push(outcome.triggerId)
    }
    return triggered
  }

  async function getObserverRuntimeState(nowMs = Date.now()): Promise<ChatChannelObserverRuntimeState> {
    const config = await ctx.deps.loadConfig()
    await ctx.budgetTracker.hydrate(nowMs)
    const evaluating: Record<string, ChatObserverEvaluatingState> = {}
    for (const [id, meta] of ctx.inFlightObserverMeta)
      evaluating[id] = { ...meta }
    return {
      budget: ctx.budgetTracker.snapshot(config.observer.hourlyBudget, nowMs),
      evaluating,
    }
  }

  async function triggerManualObserver(chatId: string, signal?: AbortSignal): Promise<ChatManualObserverResult> {
    const trimmed = chatId.trim()
    if (!trimmed)
      throw new TypeError('invalid_chat_id')
    if (!ctx.deps.evaluateObserver)
      return { status: 'error', reason: 'observer_unavailable' }
    let targetKey = trimmed
    let currentBuffer = await readPassiveBuffer(ctx.driver.id, trimmed)
    if (!currentBuffer || currentBuffer.messages.length === 0) {
      const topicBuffers = (await listBufferedChats(ctx.driver.id))
        .filter(buf => buf.chatId === trimmed && buf.messages.length > 0)
        .sort((a, b) => b.lastAtMs - a.lastAtMs)
      if (topicBuffers.length > 0) {
        currentBuffer = topicBuffers[0]
        targetKey = currentBuffer!.bufferKey ?? trimmed
      }
    }
    if (!currentBuffer || currentBuffer.messages.length === 0)
      return { status: 'empty_buffer', reason: 'no_buffered_messages' }
    const result = await runSingleFlightObserver(targetKey, Date.now(), signal, { manual: true })
    const latestTrigger = result.triggered.at(-1)
    if (latestTrigger) {
      return {
        status: 'triggered',
        triggerId: latestTrigger.triggerId,
        threadId: latestTrigger.threadId,
        ...(result.lastRun ? { run: result.lastRun } : {}),
      }
    }
    if (result.lastSuppressionReason === 'observer_error') {
      return {
        status: 'error',
        reason: result.lastRun?.error ?? 'observer_error',
        ...(result.lastRun ? { run: result.lastRun } : {}),
      }
    }
    if (result.lastSuppressionReason === 'observer_ignored') {
      return {
        status: 'ignored',
        reason: result.lastRun?.reason ?? 'observer_ignored',
        ...(result.lastRun ? { run: result.lastRun } : {}),
      }
    }
    return {
      status: 'suppressed',
      reason: result.lastSuppressionReason ?? 'suppressed',
      ...(result.lastRun ? { run: result.lastRun } : {}),
    }
  }

  return {
    scheduleKeywordFlush,
    runSingleFlightObserver,
    flushRawBufferState,
    tickPassiveFlush,
    getObserverRuntimeState,
    triggerManualObserver,
  }
}
