import type { FeishuProgressCardData } from '@/channel/chat/providers/feishu/card'
import type { ChatTriggerMeta } from '@/channel/chat/state'
import type { ChatCredentials, ChatResultCardData } from '@/channel/chat/types'
import type { TimelineSnapshot } from '@/service/timeline.types'
import type { ChatChannelId } from '@/types/chat'
import { extractChatScopeAndId } from '@/channel/chat/config'
import {
  createFeishuCardEntity,
  replyFeishuMessage,
  sendFeishuMessage,
  updateFeishuCardEntity,
  updateFeishuMessage,
} from '@/channel/chat/providers/feishu/api'
import {
  buildFeishuProgressCard,
  buildFeishuResultCard,
} from '@/channel/chat/providers/feishu/card'
import {
  prepareFeishuDeliverableMedia,
} from '@/channel/chat/providers/feishu/deliverables'
import { rememberFeishuOwnMessage } from '@/channel/chat/providers/feishu/driver'
import { chatPlatformOf, isChatChannelId } from '@/channel/chat/registry'
import { resolveResultChatTarget } from '@/channel/chat/result-card'
import { serializeByKey } from '@/channel/chat/state'
import { db } from '@/database'
import { courier } from '@/service/courier'
import { result } from '@/service/result'
import { filterValidTimelineReports, timeline } from '@/service/timeline'

const PROGRESS_CARD_STATE_KIND = 'progress_card'
export const MIN_CONTENT_REFRESH_MS = 2_000
export const ELAPSED_HEARTBEAT_MS = 60_000

export interface FeishuProgressCardState {
  ticketId: string
  channelId: ChatChannelId
  mode: 'cardkit' | 'patch'
  messageId: string
  cardId?: string
  sequence: number
  startedAt: string
  streamOpenedAtMs: number
  lastDigest: string
  lastUpdatedAtMs: number
  streamingClosed: boolean
  finalized: boolean
}

const ticketLocks = new Map<string, Promise<unknown>>()
let syncingRunning = false

function isFeishuChannel(channelId: string): channelId is ChatChannelId {
  return isChatChannelId(channelId) && chatPlatformOf(channelId) === 'feishu'
}

async function loadState(channelId: ChatChannelId, ticketId: string): Promise<FeishuProgressCardState | null> {
  const stored = await courier.state<FeishuProgressCardState>(channelId, PROGRESS_CARD_STATE_KIND, ticketId)
  return stored && typeof stored.messageId === 'string' && stored.messageId.trim() ? stored : null
}

async function saveState(state: FeishuProgressCardState): Promise<void> {
  await courier.record(state.channelId, PROGRESS_CARD_STATE_KIND, state.ticketId, state)
}

async function loadCredentials(channelId: ChatChannelId): Promise<ChatCredentials | null> {
  const { chat } = await import('@/service/chat')
  return chat.loadCredentials(channelId)
}

export function progressDigestOf(data: FeishuProgressCardData): string {
  const tasksKey = (data.timeline?.tasks ?? [])
    .filter(task => task.status !== 'retired')
    .map(task => `${task.id}:${task.parent ?? ''}:${task.status}:${task.title}:${task.priority ?? ''}:${task.note}`)
    .join('|')
  const validReports = filterValidTimelineReports(data.timeline?.reports ?? [])
  const latestReport = validReports.at(-1)
  const reportsKey = latestReport
    ? `${validReports.length}:${latestReport.id}:${latestReport.summary.progress.join(',')}:${latestReport.summary.uncertainties.join(',')}:${latestReport.summary.userActions.join(',')}`
    : '0'
  const reposKey = data.repositories.map(repo => `${repo.name}:${repo.branch ?? ''}`).join(',')
  return [
    data.status,
    data.paused ? '1' : '0',
    data.title,
    data.description ?? '',
    reposKey,
    data.timeline ? `${data.timeline.progress[0]}/${data.timeline.progress[1]}` : 'none',
    tasksKey,
    reportsKey,
    data.note ?? '',
  ].join('::')
}

async function buildProgressCardData(
  ticketId: string,
  options?: { workerId?: string, statusOverride?: FeishuProgressCardData['status'], note?: string, startedAt?: string },
): Promise<{ data: FeishuProgressCardData, channelId: ChatChannelId } | null> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket || !isFeishuChannel(ticket.channelId))
    return null
  const [project, repos, workers] = await Promise.all([
    db.project.findById(ticket.projectId),
    db.ticketRepository.listWithRepositoryByTicket(ticket.id),
    db.worker.listByTicket(ticket.id),
  ])
  const latestWorker = options?.workerId
    ? workers.find(item => item.id === options.workerId) ?? workers.at(-1)
    : [...workers].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).at(-1)
  const snapshot: TimelineSnapshot | null = latestWorker
    ? await timeline.readForSession(latestWorker.id).catch(() => null)
    : null

  return {
    channelId: ticket.channelId,
    data: {
      ticketId: ticket.id,
      title: ticket.title,
      description: ticket.description,
      projectName: project?.name ?? ticket.projectId,
      status: options?.statusOverride ?? ticket.status,
      paused: Boolean(ticket.paused),
      startedAt: options?.startedAt ?? ticket.startedAt ?? latestWorker?.startedAt ?? ticket.createdAt,
      nowMs: Date.now(),
      detailUrl: result.buildTicketUrl(ticket.id),
      repositories: repos.map(repo => ({ name: repo.repositoryName, branch: repo.branch })),
      timeline: snapshot,
      ...(options?.note ? { note: options.note } : {}),
    },
  }
}

async function sendInitialProgressMessage(
  channelId: ChatChannelId,
  credentials: ChatCredentials,
  ticketId: string,
  data: FeishuProgressCardData,
): Promise<FeishuProgressCardState | null> {
  const target = await resolveResultChatTarget(ticketId, channelId)
  if (!target)
    return null
  const meta = target.trigger
    ? await courier.state<ChatTriggerMeta>(channelId, 'trigger_meta', target.trigger.id)
    : undefined
  const extracted = extractChatScopeAndId(channelId, target.thread.refId)
  const scope = meta?.scope ?? extracted.scope
  const chatId = meta?.chatId ?? extracted.chatId
  const replyToMessageId = meta?.messageId
    ?? (target.trigger?.ref && target.trigger.ref !== 'passive_batch' ? target.trigger.ref : undefined)
    ?? (scope === 'group' ? meta?.rootId : undefined)
  const replyInThread = scope === 'group'

  const sendCardContent = async (content: unknown, inboxKey: string) => {
    if (replyToMessageId) {
      return replyFeishuMessage(credentials, {
        messageId: replyToMessageId,
        msgType: 'interactive',
        content,
        replyInThread,
        inboxId: inboxKey,
      })
    }
    return sendFeishuMessage(credentials, {
      chatId,
      msgType: 'interactive',
      content,
      inboxId: inboxKey,
    })
  }

  let mode: 'cardkit' | 'patch' = 'cardkit'
  let cardId: string | undefined
  let sent: Awaited<ReturnType<typeof sendCardContent>>
  const nowMs = Date.now()
  const inboxKey = `progress:${ticketId}:${nowMs}`

  const card = buildFeishuProgressCard(data, { streaming: false })
  try {
    cardId = await createFeishuCardEntity(credentials, card)
    sent = await sendCardContent({ type: 'card', data: { card_id: cardId } }, inboxKey)
  }
  catch {
    mode = 'patch'
    cardId = undefined
    sent = await sendCardContent(card, `${inboxKey}:patch`)
  }

  rememberFeishuOwnMessage(sent.messageId)
  if (scope === 'group') {
    const { chat } = await import('@/service/chat')
    await chat.getChannel(channelId)?.rememberParticipatedThread?.([sent.threadId, sent.rootId, meta?.rootId])
  }

  const state: FeishuProgressCardState = {
    ticketId,
    channelId,
    mode,
    messageId: sent.messageId,
    ...(cardId ? { cardId } : {}),
    sequence: 1,
    startedAt: data.startedAt,
    streamOpenedAtMs: nowMs,
    lastDigest: progressDigestOf(data),
    lastUpdatedAtMs: nowMs,
    streamingClosed: true,
    finalized: false,
  }
  await saveState(state)
  return state
}

async function applyProgressUpdate(
  state: FeishuProgressCardState,
  credentials: ChatCredentials,
  data: FeishuProgressCardData,
): Promise<FeishuProgressCardState> {
  const nowMs = Date.now()
  const nextSeq = state.sequence + 1
  const fullCard = buildFeishuProgressCard(data, { streaming: false })

  if (state.mode === 'cardkit' && state.cardId) {
    try {
      await updateFeishuCardEntity(credentials, state.cardId, fullCard, nextSeq, { uuid: `prog-full-${state.ticketId}-${nextSeq}` })
      const updated: FeishuProgressCardState = {
        ...state,
        sequence: nextSeq,
        streamingClosed: true,
        lastDigest: progressDigestOf(data),
        lastUpdatedAtMs: nowMs,
      }
      await saveState(updated)
      return updated
    }
    catch {
      await updateFeishuMessage(credentials, state.messageId, fullCard)
      const updated: FeishuProgressCardState = {
        ...state,
        mode: 'patch',
        cardId: undefined,
        sequence: nextSeq,
        streamingClosed: true,
        lastDigest: progressDigestOf(data),
        lastUpdatedAtMs: nowMs,
      }
      await saveState(updated)
      return updated
    }
  }

  await updateFeishuMessage(credentials, state.messageId, fullCard)
  const updated: FeishuProgressCardState = {
    ...state,
    sequence: nextSeq,
    streamingClosed: true,
    lastDigest: progressDigestOf(data),
    lastUpdatedAtMs: nowMs,
  }
  await saveState(updated)
  return updated
}

export async function notifyFeishuTicketCreated(
  ticketId: string,
  options?: { fromApprovalMessageId?: string, credentials?: ChatCredentials },
): Promise<boolean> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const built = await buildProgressCardData(ticketId)
    if (!built)
      return false
    const credentials = options?.credentials ?? await loadCredentials(built.channelId)
    if (!credentials)
      return false
    const existing = await loadState(built.channelId, ticketId)
    if (existing && !existing.finalized) {
      await applyProgressUpdate(existing, credentials, built.data).catch(() => undefined)
      return true
    }

    const fromMessageId = options?.fromApprovalMessageId?.trim()
    if (fromMessageId) {
      const card = buildFeishuProgressCard(built.data, { streaming: false })
      try {
        await updateFeishuMessage(credentials, fromMessageId, card)
        rememberFeishuOwnMessage(fromMessageId)
        const nowMs = Date.now()
        const evolvedState: FeishuProgressCardState = {
          ticketId,
          channelId: built.channelId,
          mode: 'patch',
          messageId: fromMessageId,
          sequence: 1,
          startedAt: built.data.startedAt,
          streamOpenedAtMs: nowMs,
          lastDigest: progressDigestOf(built.data),
          lastUpdatedAtMs: nowMs,
          streamingClosed: true,
          finalized: false,
        }
        await saveState(evolvedState)
        return true
      }
      catch {}
    }

    const created = await sendInitialProgressMessage(built.channelId, credentials, ticketId, built.data)
    return Boolean(created)
  })
}

export async function startFeishuProgressCard(
  ticketId: string,
  workerId?: string,
  options?: { credentials?: ChatCredentials },
): Promise<boolean> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const built = await buildProgressCardData(ticketId, { workerId })
    if (!built)
      return false
    const credentials = options?.credentials ?? await loadCredentials(built.channelId)
    if (!credentials)
      return false
    const existing = await loadState(built.channelId, ticketId)
    if (existing && !existing.finalized) {
      await applyProgressUpdate(existing, credentials, { ...built.data, startedAt: existing.startedAt }).catch(() => undefined)
      return true
    }
    if (existing && existing.finalized) {
      await applyProgressUpdate(
        { ...existing, finalized: false, startedAt: built.data.startedAt },
        credentials,
        built.data,
      ).catch(() => undefined)
      return true
    }
    const created = await sendInitialProgressMessage(built.channelId, credentials, ticketId, built.data)
    return Boolean(created)
  })
}

export async function syncFeishuProgressCard(
  ticketId: string,
  workerId?: string,
  options?: { credentials?: ChatCredentials },
): Promise<boolean> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const built = await buildProgressCardData(ticketId, { workerId })
    if (!built)
      return false
    if (built.data.status !== 'running' && built.data.status !== 'queued')
      return false
    const credentials = options?.credentials ?? await loadCredentials(built.channelId)
    if (!credentials)
      return false
    const existing = await loadState(built.channelId, ticketId)
    if (!existing) {
      const created = await sendInitialProgressMessage(built.channelId, credentials, ticketId, built.data)
      return Boolean(created)
    }
    if (existing.finalized)
      return false
    const nowMs = Date.now()
    const digest = progressDigestOf(built.data)
    const elapsedSinceUpdate = nowMs - existing.lastUpdatedAtMs
    const digestChanged = digest !== existing.lastDigest
    if (!digestChanged && elapsedSinceUpdate < ELAPSED_HEARTBEAT_MS)
      return false
    if (digestChanged && elapsedSinceUpdate < MIN_CONTENT_REFRESH_MS)
      return false
    await applyProgressUpdate(existing, credentials, { ...built.data, startedAt: existing.startedAt })
    return true
  })
}

export async function syncRunningFeishuProgressCards(): Promise<void> {
  if (syncingRunning)
    return
  syncingRunning = true
  try {
    const runningWorkers = await db.worker.listRunning()
    const seen = new Set<string>()
    for (const workerRow of runningWorkers) {
      if (seen.has(workerRow.ticketId))
        continue
      seen.add(workerRow.ticketId)
      const ticket = await db.ticket.findById(workerRow.ticketId)
      if (!ticket || !isFeishuChannel(ticket.channelId) || ticket.status !== 'running')
        continue
      await syncFeishuProgressCard(ticket.id, workerRow.id).catch(() => undefined)
    }
  }
  finally {
    syncingRunning = false
  }
}

export async function evolveFeishuProgressCardToResult(
  ticketId: string,
  cardData: ChatResultCardData,
  options?: { note?: string, credentials?: ChatCredentials },
): Promise<{ evolved: boolean, messageId?: string }> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || !isFeishuChannel(ticket.channelId))
      return { evolved: false }
    const existing = await loadState(ticket.channelId, ticketId)
    if (!existing)
      return { evolved: false }
    const credentials = options?.credentials ?? await loadCredentials(ticket.channelId)
    if (!credentials)
      return { evolved: false }

    const enriched = await prepareFeishuDeliverableMedia(credentials, cardData)
    const resultCard = buildFeishuResultCard(enriched, options)
    const nextSeq = existing.sequence + 1
    const nowMs = Date.now()

    try {
      if (existing.mode === 'cardkit' && existing.cardId) {
        const closedCard = {
          ...resultCard,
          config: {
            ...resultCard.config,
            streaming_mode: false,
          },
        }
        await updateFeishuCardEntity(credentials, existing.cardId, closedCard, nextSeq, { uuid: `res-${ticketId}-${nextSeq}` })
      }
      else {
        await updateFeishuMessage(credentials, existing.messageId, resultCard)
      }
    }
    catch {
      try {
        await updateFeishuMessage(credentials, existing.messageId, resultCard)
      }
      catch {
        return { evolved: false }
      }
    }

    await saveState({
      ...existing,
      sequence: nextSeq,
      streamingClosed: true,
      finalized: true,
      lastUpdatedAtMs: nowMs,
    })

    return { evolved: true, messageId: existing.messageId }
  })
}

export async function refreshFeishuCardKitResult(
  ticketId: string,
  cardData: ChatResultCardData,
  options?: { note?: string, credentials?: ChatCredentials, messageId?: string },
): Promise<boolean> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || !isFeishuChannel(ticket.channelId))
      return false
    const existing = await loadState(ticket.channelId, ticketId)
    if (!existing || existing.mode !== 'cardkit' || !existing.cardId)
      return false
    if (options?.messageId && existing.messageId !== options.messageId)
      return false
    const credentials = options?.credentials ?? await loadCredentials(ticket.channelId)
    if (!credentials)
      return false
    const enriched = await prepareFeishuDeliverableMedia(credentials, cardData)
    const resultCard = buildFeishuResultCard(enriched, options)
    const closedCard = {
      ...resultCard,
      config: {
        ...resultCard.config,
        streaming_mode: false,
      },
    }
    const nextSeq = existing.sequence + 1
    await updateFeishuCardEntity(credentials, existing.cardId, closedCard, nextSeq, { uuid: `res-ref-${ticketId}-${nextSeq}` })
    await saveState({
      ...existing,
      sequence: nextSeq,
      streamingClosed: true,
      finalized: cardData.status !== 'running',
      lastUpdatedAtMs: Date.now(),
    })
    return true
  })
}

export async function reopenFeishuProgressCard(ticketId: string): Promise<boolean> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const built = await buildProgressCardData(ticketId)
    if (!built)
      return false
    const existing = await loadState(built.channelId, ticketId)
    if (!existing)
      return false
    const credentials = await loadCredentials(built.channelId)
    if (!credentials)
      return false
    await applyProgressUpdate(
      { ...existing, finalized: false },
      credentials,
      { ...built.data, startedAt: existing.startedAt },
    )
    return true
  })
}

export async function finalizeFeishuProgressCard(
  ticketId: string,
  status: 'ready' | 'cancelled' | 'failed',
  note?: string,
  options?: { credentials?: ChatCredentials },
): Promise<boolean> {
  return serializeByKey(ticketLocks, ticketId, async () => {
    const built = await buildProgressCardData(ticketId, { statusOverride: status, note })
    if (!built)
      return false
    const existing = await loadState(built.channelId, ticketId)
    if (!existing || existing.finalized)
      return false
    const credentials = options?.credentials ?? await loadCredentials(built.channelId)
    if (!credentials)
      return false
    const updated = await applyProgressUpdate(
      existing,
      credentials,
      { ...built.data, startedAt: existing.startedAt },
    )
    await saveState({ ...updated, finalized: true })
    return true
  })
}
