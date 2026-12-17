import type {
  ChatAttachment,
  ChatCredentials,
  ChatDriver,
  ChatDriverHandle,
  ChatDriverHooks,
  ChatDriverStatus,
  ChatHistoryItem,
  ChatHistoryQuery,
  ChatInboundMessage,
  ChatInteractionAction,
  ChatInteractionResult,
  ChatOutboundRequest,
  ChatOutboundResult,
} from '@/channel/chat/types'
import type { FeishuCardCallbackResponse } from '@/channel/feishu/card'
import type { ChatApprovalSummary, ChatCapability } from '@/types/chat'
import { ChannelError } from '@/channel/_shared/error'
import {
  downloadFeishuAttachment,
  FeishuApiError,
  fetchBotInfo,
  fetchFeishuMessage,
  fetchFeishuMessageItems,
  fetchFeishuMessages,
  formatFeishuTextOrPost,
  isFeishuGoneError,
  replyFeishuMessage,
  resolveFeishuBaseUrl,
  sendFeishuMessage,
} from '@/channel/feishu/api'
import {
  buildFeishuApprovalCard,
  buildFeishuApprovalDecisionCard,
  parseFeishuCardAction,
} from '@/channel/feishu/card'
import {
  normalizeFeishuHistoryItem,
  normalizeFeishuMessage,
  resolveFeishuThreadRefId,
} from '@/channel/feishu/normalize'

const OWN_MESSAGE_FIFO_LIMIT = 256
const WS_HANDSHAKE_TIMEOUT_MS = 15_000
const WS_PING_TIMEOUT_SEC = 90
const FEISHU_FORMAT_ERROR_CODE = 230001
const FEISHU_APP_ID_RE = /^cli_[0-9a-f]{16}$/i

const FEISHU_CAPABILITIES: readonly ChatCapability[] = [
  'text',
  'mention',
  'quote',
  'thread',
  'history',
  'interactive_card',
  'image_attachment',
  'file_attachment',
]

const ownMessageIds = new Set<string>()

export function rememberFeishuOwnMessage(messageId: string): void {
  const trimmed = messageId.trim()
  if (!trimmed)
    return
  if (ownMessageIds.has(trimmed)) {
    ownMessageIds.delete(trimmed)
    ownMessageIds.add(trimmed)
    return
  }
  while (ownMessageIds.size >= OWN_MESSAGE_FIFO_LIMIT) {
    const oldest = ownMessageIds.values().next().value
    if (oldest === undefined)
      break
    ownMessageIds.delete(oldest)
  }
  ownMessageIds.add(trimmed)
}

export function getFeishuOwnMessageIds(): ReadonlySet<string> {
  return ownMessageIds
}

export function buildFeishuCardCallbackResponse(
  action: ChatInteractionAction,
  result: ChatInteractionResult,
): FeishuCardCallbackResponse {
  const actor = result.summary?.decidedBy || action.senderName || action.senderId

  if (result.status === 'approved') {
    const summary: ChatApprovalSummary = result.summary ?? {
      askId: action.askId,
      channelId: 'feishu',
      threadId: action.threadId ?? '',
      triggerId: action.triggerId ?? '',
      question: '',
      status: 'approved',
      decidedBy: actor,
      decidedOrigin: 'channel',
      createdAt: new Date().toISOString(),
    }
    const statusText = actor ? `已允许建单 · 操作人：${actor}` : '已允许建单'
    return {
      toast: { type: 'success', content: '已允许建单' },
      card: { type: 'raw', data: buildFeishuApprovalDecisionCard(summary, statusText) },
    }
  }

  if (result.status === 'rejected') {
    const summary: ChatApprovalSummary = result.summary ?? {
      askId: action.askId,
      channelId: 'feishu',
      threadId: action.threadId ?? '',
      triggerId: action.triggerId ?? '',
      question: '',
      status: 'rejected',
      decidedBy: actor,
      decidedOrigin: 'channel',
      createdAt: new Date().toISOString(),
    }
    const statusText = actor ? `已忽略建单请求 · 操作人：${actor}` : '已忽略建单请求'
    return {
      toast: { type: 'info', content: '已忽略该建单请求' },
      card: { type: 'raw', data: buildFeishuApprovalDecisionCard(summary, statusText) },
    }
  }

  if (result.status === 'already_decided') {
    const statusText = result.summary?.status === 'approved'
      ? '该建单请求已允许'
      : (result.summary?.status === 'rejected' ? '该建单请求已忽略' : '该建单请求已处理')
    return {
      toast: { type: 'info', content: statusText },
      ...(result.summary
        ? { card: { type: 'raw', data: buildFeishuApprovalDecisionCard(result.summary, statusText) } }
        : {}),
    }
  }

  if (result.status === 'denied') {
    return {
      toast: { type: 'error', content: '当前账号无权执行该操作' },
    }
  }

  return {
    toast: { type: 'warning', content: '未找到对应的待确认请求或已失效' },
  }
}

async function sendOutboundRequest(
  request: ChatOutboundRequest,
  credentials: ChatCredentials,
  signal?: AbortSignal,
): Promise<ChatOutboundResult> {
  const replyTargetId = request.replyToMessageId ?? (request.scope === 'group' ? request.rootId : undefined)
  const replyInThread = request.scope === 'group'

  let msgType: 'text' | 'post' | 'interactive'
  let content: unknown
  if (request.kind === 'approval' && request.approval) {
    msgType = 'interactive'
    content = buildFeishuApprovalCard(request.approval, request.rawMessage || request.approval.question)
  }
  else {
    const formatted = formatFeishuTextOrPost(request.text)
    msgType = formatted.msgType
    content = formatted.content
  }

  const dispatchOnce = async (
    targetMsgType: 'text' | 'post' | 'interactive',
    targetContent: unknown,
    inboxKey: string,
  ) => {
    if (replyTargetId) {
      return replyFeishuMessage(
        credentials,
        {
          messageId: replyTargetId,
          msgType: targetMsgType,
          content: targetContent,
          replyInThread,
          inboxId: inboxKey,
        },
        signal,
      )
    }
    return sendFeishuMessage(
      credentials,
      {
        chatId: request.chatId,
        msgType: targetMsgType,
        content: targetContent,
        inboxId: inboxKey,
      },
      signal,
    )
  }

  try {
    const sent = await dispatchOnce(msgType, content, request.inboxId)
    rememberFeishuOwnMessage(sent.messageId)
    return { remoteId: sent.messageId }
  }
  catch (error) {
    if (
      msgType !== 'text'
      && error instanceof FeishuApiError
      && error.feishuCode === FEISHU_FORMAT_ERROR_CODE
    ) {
      const fallback = await dispatchOnce('text', { text: request.text }, `${request.inboxId}:txt`)
      rememberFeishuOwnMessage(fallback.messageId)
      return {
        remoteId: fallback.messageId,
        usedFallback: true,
      }
    }
    throw error
  }
}

function sortHistoryChronologically(items: ChatHistoryItem[]): ChatHistoryItem[] {
  return [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.messageId.localeCompare(b.messageId))
}

async function fetchFeishuHistory(
  query: ChatHistoryQuery,
  credentials: ChatCredentials,
  signal?: AbortSignal,
): Promise<ChatHistoryItem[]> {
  if (query.mode === 'message' || query.mode === 'parent' || query.mode === 'root') {
    const targetId = query.mode === 'parent'
      ? (query.parentId ?? query.messageId)
      : (query.mode === 'root' ? (query.rootId ?? query.messageId) : query.messageId)
    if (!targetId)
      return []

    const rawItems = await fetchFeishuMessageItems(credentials, targetId, signal)
    if (rawItems.length === 0)
      return []
    const main = rawItems.find(item => item.message_id === targetId) ?? rawItems[0]!
    const normalized = normalizeFeishuHistoryItem(main, rawItems.length > 1 ? rawItems : undefined)
    return normalized ? [normalized] : []
  }

  if (query.mode === 'thread') {
    const limit = Math.max(1, Math.min(query.limit ?? 50, 50))
    let omtThreadId = query.rootId?.startsWith('omt_') ? query.rootId : undefined
    const anchorMessageId = query.messageId ?? (query.rootId && !query.rootId.startsWith('omt_') ? query.rootId : undefined)

    if (!omtThreadId && anchorMessageId) {
      const anchor = await fetchFeishuMessage(credentials, anchorMessageId, signal)
      if (anchor?.thread_id)
        omtThreadId = anchor.thread_id
    }

    if (omtThreadId) {
      const items = await fetchFeishuMessages(
        credentials,
        omtThreadId,
        { containerType: 'thread', limit, sortType: 'ByCreateTimeAsc' },
        signal,
      )
      const mapped = items
        .map(item => normalizeFeishuHistoryItem(item))
        .filter((item): item is ChatHistoryItem => item !== null)
      return sortHistoryChronologically(mapped)
    }

    const chatItems = await fetchFeishuMessages(
      credentials,
      query.chatId,
      { containerType: 'chat', limit, sortType: 'ByCreateTimeDesc' },
      signal,
    )
    const chronological = [...chatItems]
      .reverse()
      .map(item => normalizeFeishuHistoryItem(item))
      .filter((item): item is ChatHistoryItem => item !== null)

    if (query.scope === 'group' && query.rootId) {
      const matching = chronological.filter(
        item => item.messageId === query.rootId || item.rootId === query.rootId || item.parentId === query.rootId,
      )
      if (matching.length > 0)
        return sortHistoryChronologically(matching)
    }

    return sortHistoryChronologically(chronological)
  }

  const halfWindow = Math.max(1, Math.min(25, Math.ceil((query.limit ?? 11) / 2)))
  const anchor = query.messageId ? await fetchFeishuMessage(credentials, query.messageId, signal) : null
  const anchorTimeNum = anchor?.create_time ? Number(anchor.create_time) : Number.NaN

  if (Number.isFinite(anchorTimeNum) && anchorTimeNum > 0) {
    const anchorSeconds = anchorTimeNum < 10_000_000_000 ? anchorTimeNum : anchorTimeNum / 1000
    const [earlier, later] = await Promise.all([
      fetchFeishuMessages(
        credentials,
        query.chatId,
        {
          containerType: 'chat',
          endTime: String(Math.ceil(anchorSeconds)),
          sortType: 'ByCreateTimeDesc',
          limit: halfWindow + 1,
        },
        signal,
      ),
      fetchFeishuMessages(
        credentials,
        query.chatId,
        {
          containerType: 'chat',
          startTime: String(Math.floor(anchorSeconds)),
          sortType: 'ByCreateTimeAsc',
          limit: halfWindow + 1,
        },
        signal,
      ),
    ])

    const seen = new Set<string>()
    const combined: ChatHistoryItem[] = []
    for (const raw of [...earlier.reverse(), ...later]) {
      if (!raw.message_id || seen.has(raw.message_id))
        continue
      seen.add(raw.message_id)
      const item = normalizeFeishuHistoryItem(raw)
      if (item)
        combined.push(item)
    }
    return sortHistoryChronologically(combined)
  }

  const recent = await fetchFeishuMessages(
    credentials,
    query.chatId,
    { containerType: 'chat', limit: Math.max(1, Math.min(query.limit ?? 20, 50)), sortType: 'ByCreateTimeDesc' },
    signal,
  )
  const mapped = [...recent]
    .reverse()
    .map(item => normalizeFeishuHistoryItem(item))
    .filter((item): item is ChatHistoryItem => item !== null)
  return sortHistoryChronologically(mapped)
}

export const feishuDriver: ChatDriver = {
  id: 'feishu',
  name: '飞书',
  capabilities: FEISHU_CAPABILITIES,

  async probe(credentials: ChatCredentials, signal?: AbortSignal) {
    return fetchBotInfo(credentials, signal)
  },

  async connect(
    credentials: ChatCredentials,
    hooks: ChatDriverHooks,
    signal?: AbortSignal,
  ): Promise<ChatDriverHandle> {
    signal?.throwIfAborted()
    const appId = credentials.appId.trim()
    const appSecret = credentials.appSecret.trim()
    if (!appId || !appSecret)
      throw new ChannelError('not_logged_in')
    if (!FEISHU_APP_ID_RE.test(appId)) {
      throw new FeishuApiError(
        'ws',
        10003,
        400,
        'invalid Feishu App ID format (expected cli_ followed by 16 hex characters)',
        'not_logged_in',
      )
    }

    const botProfile = await fetchBotInfo(credentials, signal)
    signal?.throwIfAborted()

    let stopped = false
    let currentStatus: ChatDriverStatus = {
      status: 'connecting',
      botId: botProfile.botId,
      botName: botProfile.botName,
      botAvatar: botProfile.botAvatar ?? null,
      lastError: null,
    }
    hooks.onStatusChange({ ...currentStatus })

    const lark = await import('@larksuiteoapi/node-sdk')
    signal?.throwIfAborted()

    const dispatcher = new lark.EventDispatcher({
      loggerLevel: lark.LoggerLevel.warn,
    })

    dispatcher.register({
      'im.message.receive_v1': async (data: unknown) => {
        if (stopped)
          return
        const normalized = normalizeFeishuMessage(data, {
          botOpenId: botProfile.botId,
          botAppId: appId,
          ownMessageIds,
        })
        if (!normalized)
          return
        if (normalized.isSelf && normalized.messageId) {
          rememberFeishuOwnMessage(normalized.messageId)
          return
        }
        await hooks.onMessage(normalized)
      },
      'card.action.trigger': async (data: unknown) => {
        if (stopped)
          return undefined
        const action = parseFeishuCardAction(data)
        if (!action)
          return undefined
        const outcome = await hooks.onInteraction(action)
        return buildFeishuCardCallbackResponse(action, outcome)
      },
    })

    const domain = resolveFeishuBaseUrl(credentials.domain)
    let wsClient: InstanceType<typeof lark.WSClient> | null = null

    await new Promise<void>((resolve, reject) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined

      const cleanupHandshake = () => {
        if (timer !== undefined) {
          clearTimeout(timer)
          timer = undefined
        }
        signal?.removeEventListener('abort', onAbort)
      }

      const failHandshake = (err: Error) => {
        if (settled)
          return
        settled = true
        cleanupHandshake()
        stopped = true
        wsClient?.close({ force: true })
        wsClient = null
        currentStatus = {
          ...currentStatus,
          status: 'error',
          lastError: err.message,
        }
        hooks.onStatusChange({ ...currentStatus })
        reject(err)
      }

      function onAbort() {
        const reason = signal?.reason instanceof Error
          ? signal.reason
          : new DOMException('The operation was aborted.', 'AbortError')
        failHandshake(reason)
      }

      signal?.addEventListener('abort', onAbort, { once: true })
      timer = setTimeout(() => {
        failHandshake(new Error(`Feishu WebSocket handshake timed out after ${WS_HANDSHAKE_TIMEOUT_MS}ms`))
      }, WS_HANDSHAKE_TIMEOUT_MS)

      const client = new lark.WSClient({
        appId,
        appSecret,
        domain,
        loggerLevel: lark.LoggerLevel.warn,
        autoReconnect: true,
        handshakeTimeoutMs: WS_HANDSHAKE_TIMEOUT_MS,
        wsConfig: { pingTimeout: WS_PING_TIMEOUT_SEC },
        onReady: () => {
          if (stopped)
            return
          currentStatus = {
            ...currentStatus,
            status: 'connected',
            lastConnectedAt: new Date().toISOString(),
            lastError: null,
          }
          hooks.onStatusChange({ ...currentStatus })
          if (!settled) {
            settled = true
            cleanupHandshake()
            resolve()
          }
        },
        onReconnecting: () => {
          if (stopped)
            return
          currentStatus = {
            ...currentStatus,
            status: 'connecting',
          }
          hooks.onStatusChange({ ...currentStatus })
        },
        onReconnected: () => {
          if (stopped)
            return
          currentStatus = {
            ...currentStatus,
            status: 'connected',
            lastConnectedAt: new Date().toISOString(),
            lastError: null,
          }
          hooks.onStatusChange({ ...currentStatus })
        },
        onError: (err: Error) => {
          if (stopped)
            return
          if (!settled) {
            failHandshake(err)
            return
          }
          currentStatus = {
            ...currentStatus,
            status: 'error',
            lastError: err.message,
          }
          hooks.onStatusChange({ ...currentStatus })
        },
      })

      wsClient = client
      void client.start({ eventDispatcher: dispatcher }).then(() => {
        if (!stopped && !settled && client.getConnectionStatus().state === 'connected') {
          currentStatus = {
            ...currentStatus,
            status: 'connected',
            lastConnectedAt: new Date().toISOString(),
            lastError: null,
          }
          hooks.onStatusChange({ ...currentStatus })
          settled = true
          cleanupHandshake()
          resolve()
        }
      }).catch((err: unknown) => {
        failHandshake(err instanceof Error ? err : new Error(String(err)))
      })
    })

    return {
      status(): ChatDriverStatus {
        return { ...currentStatus }
      },
      async send(request: ChatOutboundRequest, sendSignal?: AbortSignal): Promise<ChatOutboundResult> {
        return sendOutboundRequest(request, credentials, sendSignal)
      },
      async stop(): Promise<void> {
        if (stopped)
          return
        stopped = true
        const current = wsClient
        wsClient = null
        current?.close({ force: true })
        currentStatus = {
          ...currentStatus,
          status: 'disconnected',
        }
        hooks.onStatusChange({ ...currentStatus })
      },
    }
  },

  async send(
    request: ChatOutboundRequest,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ): Promise<ChatOutboundResult> {
    return sendOutboundRequest(request, credentials, signal)
  },

  async downloadAttachment(
    attachment: ChatAttachment,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ): Promise<Uint8Array> {
    const fileKey = attachment.fileKey?.trim() ?? ''
    const messageId = attachment.messageId?.trim() ?? ''
    if (!fileKey || !messageId) {
      throw new FeishuApiError(
        'im/v1/messages/resources',
        0,
        400,
        'missing messageId or fileKey for Feishu attachment',
        'remote_rejected',
      )
    }
    return downloadFeishuAttachment(credentials, messageId, fileKey, signal, attachment.kind === 'image' ? 'image' : 'file')
  },

  async fetchHistory(
    query: ChatHistoryQuery,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ): Promise<ChatHistoryItem[]> {
    return fetchFeishuHistory(query, credentials, signal)
  },

  isGoneError: isFeishuGoneError,

  resolveThreadRef(message: ChatInboundMessage) {
    const refId = message.refId || resolveFeishuThreadRefId(message.scope, message.chatId, message.rootId, message.messageId)
    return {
      refId,
      ...(message.chatTitle ? { title: message.chatTitle } : {}),
      ...(message.url ? { url: message.url } : {}),
    }
  },
}
