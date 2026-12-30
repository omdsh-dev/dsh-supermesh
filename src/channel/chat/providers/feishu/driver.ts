import type { FeishuApiMessage, FeishuSendResponse } from '@/channel/chat/providers/feishu/api'
import type { FeishuCardCallbackResponse } from '@/channel/chat/providers/feishu/card'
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
import type { ChatApprovalSummary } from '@/types/chat'
import { ChannelError } from '@/channel/_shared/error'
import {
  addFeishuReaction,
  deleteFeishuReaction,
  downloadFeishuAttachment,
  FeishuApiError,
  fetchBotInfo,
  fetchFeishuMessage,
  fetchFeishuMessageItems,
  fetchFeishuMessages,
  formatFeishuTextOrPost,
  isFeishuGoneError,
  replyFeishuMessageSafe,
  resolveFeishuBaseUrl,
  sendFeishuMessage,
  updateFeishuMessage,
} from '@/channel/chat/providers/feishu/api'
import {
  buildFeishuApprovalCard,
  buildFeishuApprovalDecisionCard,
  buildFeishuAskAnsweredCard,
  buildFeishuAskCard,
  buildFeishuAskClosedCard,
  buildFeishuRepoAddCard,
  buildFeishuRepoAddDecisionCard,
  buildFeishuResultCard,
  buildFeishuRichReplyCard,
  parseFeishuCardAction,
  shouldUseFeishuRichCard,
} from '@/channel/chat/providers/feishu/card'
import {
  deliverFeishuVideoArtifacts,
  getFeishuAskImages,
  prepareFeishuDeliverableMedia,
  prepareFeishuInputImages,
  prepareFeishuVisualMedia,
  rememberFeishuAskImages,
} from '@/channel/chat/providers/feishu/deliverables'
import { getFeishuNameCache, listFeishuChatsCached, rememberFeishuChatMode, resolveFeishuChatInfo, resolveFeishuMemberNameCached } from '@/channel/chat/providers/feishu/names'
import {
  normalizeFeishuHistoryItem,
  normalizeFeishuMessage,
  resolveFeishuThreadRefId,
} from '@/channel/chat/providers/feishu/normalize'

const OWN_MESSAGE_FIFO_LIMIT = 256
const WS_HANDSHAKE_TIMEOUT_MS = 15_000
const WS_PING_TIMEOUT_SEC = 90
const FEISHU_FORMAT_ERROR_CODE = 230001
const FEISHU_CARD_RETRY_CODES = new Set([200621, 200810, 230001, 230099])
const FEISHU_APP_ID_RE = /^cli_[0-9a-f]{16}$/i
const FEISHU_ADMIN_ID_RE = /^o[un]_[\w-]+$/i

const MERGE_FORWARD_MAX_ITEMS = 30
const MERGE_FORWARD_MAX_CHARS = 4000

export function expandFeishuMergeForward(
  parentMessageId: string,
  items: readonly FeishuApiMessage[],
  resolveName?: (userId: string) => string | undefined,
): string {
  const parent = items.find(item => item.message_id === parentMessageId) ?? items[0]
  if (!parent)
    return '[合并转发]'
  const children = items
    .filter(item => item.message_id !== parentMessageId && !item.deleted)
    .slice(0, MERGE_FORWARD_MAX_ITEMS)
  if (children.length === 0)
    return '[合并转发]'
  const lines: string[] = []
  let totalChars = 0
  for (const child of children) {
    const normalized = normalizeFeishuHistoryItem(child)
    if (!normalized?.text)
      continue
    const displayName = resolveName?.(normalized.senderId) || normalized.senderName || normalized.senderId
    const line = `${displayName}: ${normalized.text}`
    if (totalChars + line.length > MERGE_FORWARD_MAX_CHARS) {
      lines.push('…（合并转发内容过长已截断）')
      break
    }
    lines.push(line)
    totalChars += line.length + 1
  }
  return lines.length > 0 ? `[合并转发]\n${lines.join('\n')}` : '[合并转发]'
}

const ownMessageIds = new Set<string>()

function rememberInSet(target: Set<string>, messageId: string): void {
  const trimmed = messageId.trim()
  if (!trimmed)
    return
  if (target.has(trimmed)) {
    target.delete(trimmed)
    target.add(trimmed)
    return
  }
  while (target.size >= OWN_MESSAGE_FIFO_LIMIT) {
    const oldest = target.values().next().value
    if (oldest === undefined)
      break
    target.delete(oldest)
  }
  target.add(trimmed)
}

export function rememberFeishuOwnMessage(messageId: string): void {
  rememberInSet(ownMessageIds, messageId)
}

export function getFeishuOwnMessageIds(): ReadonlySet<string> {
  return ownMessageIds
}

export function buildFeishuCardCallbackResponse(
  action: ChatInteractionAction,
  result: ChatInteractionResult,
): FeishuCardCallbackResponse {
  const actor = result.summary?.decidedBy || action.senderName || action.senderId

  if (action.decision === 'result_merge' || action.decision === 'result_dismiss' || action.decision === 'result_reject') {
    if (result.status === 'denied')
      return { toast: { type: 'error', content: '当前账号无权执行该操作' } }
    if (result.status === 'not_found')
      return { toast: { type: 'warning', content: '未找到对应工单或已失效' } }
    if (action.decision === 'result_reject') {
      if (result.status === 'failed' && result.reason === 'reject_feedback_required')
        return { toast: { type: 'warning', content: '请先填写打回修改原因' } }
      if (result.status === 'rejected') {
        const reasonPreview = (result.answerText || action.answerText || '').trim().slice(0, 60)
        const note = actor
          ? `已打回修改${reasonPreview ? `（${reasonPreview}）` : ''} · 操作人：${actor}`
          : `已打回修改${reasonPreview ? `（${reasonPreview}）` : ''}`
        return {
          toast: { type: 'success', content: '已打回 Worker 继续修改' },
          ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard, { note }) } } : {}),
        }
      }
      if (result.status === 'already_decided') {
        return {
          toast: { type: 'info', content: '该工单结果已处理' },
          ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard) } } : {}),
        }
      }
      return {
        toast: { type: 'error', content: result.reason ? `打回失败：${result.reason}` : '打回修改失败' },
        ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard, { note: result.reason }) } } : {}),
      }
    }
    if (result.status === 'merged') {
      const methodLabel = action.mergeMethod === 'pr'
        ? 'PR 已合入'
        : action.mergeMethod === 'squash'
          ? 'Squash 合入完成'
          : action.mergeMethod === 'merge'
            ? 'Merge 合入完成'
            : '已合入完成'
      const note = actor ? `${methodLabel} · 操作人：${actor}` : methodLabel
      return {
        toast: { type: 'success', content: methodLabel },
        ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard, { note }) } } : {}),
      }
    }
    if (result.status === 'conflict') {
      const files = result.conflictFiles?.length ? `（${result.conflictFiles.slice(0, 3).join(', ')}）` : ''
      const note = `合入遇冲突${files}，请前往 Web 结果页解冲突或交回 Worker 处理`
      return {
        toast: { type: 'warning', content: '合入遇冲突，请前往 Web 结果页处理' },
        ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard, { note }) } } : {}),
      }
    }
    if (result.status === 'dismissed') {
      const note = actor ? `已放弃工单 · 操作人：${actor}` : '已放弃工单'
      return {
        toast: { type: 'info', content: '已放弃该工单' },
        ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard, { note }) } } : {}),
      }
    }
    if (result.status === 'already_decided') {
      return {
        toast: { type: 'info', content: '该工单结果已处理' },
        ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard) } } : {}),
      }
    }
    return {
      toast: { type: 'error', content: result.reason ? `操作失败：${result.reason}` : '结果操作失败' },
      ...(result.resultCard ? { card: { type: 'raw', data: buildFeishuResultCard(result.resultCard, { note: result.reason }) } } : {}),
    }
  }

  if (action.decision === 'repo_add_approve' || action.decision === 'repo_add_reject') {
    if (result.status === 'denied')
      return { toast: { type: 'error', content: '仅管理员可执行仓库变更确认' } }
    if (result.status === 'not_found')
      return { toast: { type: 'warning', content: '未找到对应的仓库确认单或已失效' } }
    if (result.status === 'already_decided')
      return { toast: { type: 'info', content: '该仓库确认单已处理' } }
    if (result.status === 'approved') {
      const repoLabel = result.repoAction?.repositoryName || result.repoPayload?.name || result.repoPayload?.directory || ''
      const note = actor ? `已批准并完成仓库落地${repoLabel ? `（${repoLabel}）` : ''} · 操作人：${actor}` : '已批准并完成仓库落地'
      return {
        toast: { type: 'success', content: '已批准并完成仓库落地' },
        ...(result.repoPayload ? { card: { type: 'raw', data: buildFeishuRepoAddDecisionCard(result.repoPayload, 'approved', note) } } : {}),
      }
    }
    if (result.status === 'rejected') {
      const note = actor ? `已拒绝仓库变更 · 操作人：${actor}` : '已拒绝仓库变更'
      return {
        toast: { type: 'info', content: '已拒绝仓库变更' },
        ...(result.repoPayload ? { card: { type: 'raw', data: buildFeishuRepoAddDecisionCard(result.repoPayload, 'rejected', note) } } : {}),
      }
    }
    const errText = result.repoAction?.error || result.reason || '执行失败'
    return {
      toast: { type: 'error', content: `仓库落地失败：${errText}` },
      ...(result.repoPayload ? { card: { type: 'raw', data: buildFeishuRepoAddDecisionCard(result.repoPayload, 'failed', `执行失败：${errText}`) } } : {}),
    }
  }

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
      card: { type: 'raw', data: buildFeishuApprovalDecisionCard(summary, statusText, getFeishuAskImages(action.askId)) },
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
      card: { type: 'raw', data: buildFeishuApprovalDecisionCard(summary, statusText, getFeishuAskImages(action.askId)) },
    }
  }

  if (action.decision === 'ask_dismiss') {
    if (result.status === 'denied')
      return { toast: { type: 'error', content: '当前账号无权执行该操作' } }
    if (result.status === 'not_found')
      return { toast: { type: 'warning', content: '未找到对应的提问或已失效' } }
    if (result.status === 'already_decided')
      return { toast: { type: 'info', content: '该问题已处理' } }
    const note = actor ? `已关闭 / 已忽略 · 操作人：${actor}` : '已关闭 / 已忽略'
    return {
      toast: { type: 'info', content: '已关闭该提问' },
      card: {
        type: 'raw',
        data: buildFeishuAskClosedCard({
          question: result.question || '',
          status: 'dismissed',
          note,
          preservedImages: getFeishuAskImages(action.askId),
        }),
      },
    }
  }

  if (result.status === 'answered') {
    const selected = result.answerText || action.answerText || '已确认'
    return {
      toast: { type: 'success', content: '已记录你的选择' },
      card: { type: 'raw', data: buildFeishuAskAnsweredCard(result.question || '', selected, actor, getFeishuAskImages(action.askId)) },
    }
  }

  if (result.status === 'already_decided') {
    if (action.decision === 'answer') {
      return {
        toast: { type: 'info', content: '该问题已作答' },
      }
    }
    const statusText = result.summary?.status === 'approved'
      ? '该建单请求已允许'
      : (result.summary?.status === 'rejected' ? '该建单请求已忽略' : '该建单请求已处理')
    return {
      toast: { type: 'info', content: statusText },
      ...(result.summary
        ? { card: { type: 'raw', data: buildFeishuApprovalDecisionCard(result.summary, statusText, getFeishuAskImages(action.askId)) } }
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

function isFeishuCardRejectionError(error: unknown): error is FeishuApiError {
  if (!(error instanceof FeishuApiError))
    return false
  if (isFeishuGoneError(error))
    return false
  return error.code === 'remote_rejected' || FEISHU_CARD_RETRY_CODES.has(error.feishuCode)
}

function stripFormsFromFeishuCard(card: unknown): { stripped: unknown, removed: boolean } {
  if (!card || typeof card !== 'object' || Array.isArray(card))
    return { stripped: card, removed: false }
  const rec = card as Record<string, unknown>
  let removed = false
  const stripArray = (items: unknown[]): unknown[] => {
    const next: unknown[] = []
    for (const item of items) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const el = item as Record<string, unknown>
        if (el.tag === 'form') {
          removed = true
          continue
        }
        if (Array.isArray(el.elements)) {
          next.push({ ...el, elements: stripArray(el.elements) })
          continue
        }
      }
      next.push(item)
    }
    return next
  }
  if (rec.body && typeof rec.body === 'object' && !Array.isArray(rec.body)) {
    const body = rec.body as Record<string, unknown>
    if (Array.isArray(body.elements)) {
      const elements = stripArray(body.elements)
      return { stripped: { ...rec, body: { ...body, elements } }, removed }
    }
  }
  if (Array.isArray(rec.elements)) {
    const elements = stripArray(rec.elements)
    return { stripped: { ...rec, elements }, removed }
  }
  return { stripped: card, removed: false }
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
  let preparedResultCard = request.resultCard
  const fallbackImageKeys: string[] = []
  const sentImagePaths: string[] = []
  const collectImageEntries = (keys: Record<string, string>, labelPrefix?: string) => {
    const entries: Array<{ imageKey: string, caption?: string }> = []
    for (const [key, imageKey] of Object.entries(keys)) {
      if (!fallbackImageKeys.includes(imageKey))
        fallbackImageKeys.push(imageKey)
      entries.push({ imageKey, caption: labelPrefix ? `${labelPrefix} · ${key.split(/[/\\]/).pop() ?? ''}` : undefined })
    }
    return entries
  }
  if (request.kind === 'result' && request.resultCard) {
    preparedResultCard = await prepareFeishuDeliverableMedia(credentials, request.resultCard, signal)
    if (preparedResultCard.feishuImageKeys)
      collectImageEntries(preparedResultCard.feishuImageKeys)
    if (preparedResultCard.feishuInputImageKeys) {
      collectImageEntries(preparedResultCard.feishuInputImageKeys)
      for (const path of Object.keys(preparedResultCard.feishuInputImageKeys))
        sentImagePaths.push(path)
    }
    msgType = 'interactive'
    content = buildFeishuResultCard(preparedResultCard)
  }
  else if (request.kind === 'repo_add' && request.repoAction) {
    msgType = 'interactive'
    content = buildFeishuRepoAddCard(request.repoAction)
  }
  else if (request.kind === 'approval' && request.approval) {
    msgType = 'interactive'
    const [visualImageKeys, inputImageKeys] = await Promise.all([
      request.visualPackage
        ? prepareFeishuVisualMedia(credentials, request.visualPackage, signal, request.feishuImageKeys)
        : Promise.resolve({} as Record<string, string>),
      request.inputImages?.length
        ? prepareFeishuInputImages(credentials, request.inputImages, signal, request.feishuInputImageKeys)
        : Promise.resolve({} as Record<string, string>),
    ])
    const preserved = [
      ...collectImageEntries(visualImageKeys),
      ...collectImageEntries(inputImageKeys, '发起附图'),
    ]
    if (preserved.length > 0)
      rememberFeishuAskImages(request.approval.askId, preserved)
    for (const path of Object.keys(inputImageKeys))
      sentImagePaths.push(path)
    if (request.visualPackage || Object.keys(inputImageKeys).length > 0) {
      content = buildFeishuApprovalCard(
        request.approval,
        request.rawMessage || request.approval.question,
        {
          visualPackage: request.visualPackage,
          feishuImageKeys: visualImageKeys,
          inputImages: request.inputImages,
          feishuInputImageKeys: inputImageKeys,
        },
      )
    }
    else {
      content = buildFeishuApprovalCard(request.approval, request.rawMessage || request.approval.question)
    }
  }
  else if (request.kind === 'ask') {
    msgType = 'interactive'
    const [visualImageKeys, inputImageKeys] = await Promise.all([
      request.visualPackage
        ? prepareFeishuVisualMedia(credentials, request.visualPackage, signal, request.feishuImageKeys)
        : Promise.resolve({} as Record<string, string>),
      request.inputImages?.length
        ? prepareFeishuInputImages(credentials, request.inputImages, signal, request.feishuInputImageKeys)
        : Promise.resolve({} as Record<string, string>),
    ])
    const preserved = [
      ...collectImageEntries(visualImageKeys),
      ...collectImageEntries(inputImageKeys, '关联发起图片'),
    ]
    if (preserved.length > 0)
      rememberFeishuAskImages(request.inboxId, preserved)
    for (const path of Object.keys(inputImageKeys))
      sentImagePaths.push(path)
    if (request.visualPackage || Object.keys(inputImageKeys).length > 0) {
      content = buildFeishuAskCard(
        request.inboxId,
        request.rawMessage || request.text,
        undefined,
        {
          visualPackage: request.visualPackage,
          feishuImageKeys: visualImageKeys,
          inputImages: request.inputImages,
          feishuInputImageKeys: inputImageKeys,
        },
      )
    }
    else {
      content = buildFeishuAskCard(request.inboxId, request.rawMessage || request.text)
    }
  }
  else if (request.visualPackage) {
    const visualImageKeys = await prepareFeishuVisualMedia(
      credentials,
      request.visualPackage,
      signal,
      request.feishuImageKeys,
    )
    collectImageEntries(visualImageKeys)
    msgType = 'interactive'
    content = buildFeishuRichReplyCard(request.text, {
      mentionUserIds: request.mentionUserIds,
      visualPackage: request.visualPackage,
      feishuImageKeys: visualImageKeys,
    })
  }
  else if (
    request.cardMode === 'card'
    || (request.cardMode !== 'text' && shouldUseFeishuRichCard(request.text))
  ) {
    msgType = 'interactive'
    content = buildFeishuRichReplyCard(request.text, { mentionUserIds: request.mentionUserIds })
  }
  else {
    const formatted = formatFeishuTextOrPost(request.text, request.mentionUserIds)
    msgType = formatted.msgType
    content = formatted.content
  }

  const dispatchOnce = async (
    targetMsgType: 'text' | 'post' | 'interactive' | 'image' | 'file' | 'media',
    targetContent: unknown,
    inboxKey: string,
  ) => {
    if (replyTargetId) {
      return replyFeishuMessageSafe(
        credentials,
        {
          messageId: replyTargetId,
          msgType: targetMsgType,
          content: targetContent,
          replyInThread,
          inboxId: inboxKey,
          ...(request.rootId ? { fallbackRootId: request.rootId } : {}),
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

  const sendFallbackImages = async (): Promise<void> => {
    for (const [index, imageKey] of fallbackImageKeys.slice(0, 6).entries()) {
      if (signal?.aborted)
        break
      try {
        const sentImg = await dispatchOnce('image', { image_key: imageKey }, `${request.inboxId}:img:${index}`)
        rememberFeishuOwnMessage(sentImg.messageId)
      }
      catch (imgError) {
        console.warn(`[feishu] fallback image send failed (${request.inboxId}#${index}):`, imgError instanceof Error ? imgError.message : String(imgError))
      }
    }
  }

  let sent: FeishuSendResponse
  let usedFallback = false
  const cardOnlyKind = request.kind === 'ask' || request.kind === 'approval' || request.kind === 'repo_add'
  try {
    sent = await dispatchOnce(msgType, content, request.inboxId)
    rememberFeishuOwnMessage(sent.messageId)
  }
  catch (error) {
    if (msgType === 'interactive' && isFeishuCardRejectionError(error)) {
      console.warn(
        `[feishu] interactive card rejected (code=${error.feishuCode}, kind=${request.kind}, inbox=${request.inboxId}): ${error.message}`,
      )
      const { stripped, removed } = stripFormsFromFeishuCard(content)
      let retried: FeishuSendResponse | null = null
      if (removed) {
        try {
          retried = await dispatchOnce('interactive', stripped, `${request.inboxId}:noform`)
          rememberFeishuOwnMessage(retried.messageId)
        }
        catch (retryError) {
          if (retryError instanceof FeishuApiError) {
            console.warn(
              `[feishu] stripped interactive card rejected (code=${retryError.feishuCode}, inbox=${request.inboxId}): ${retryError.message}`,
            )
          }
        }
      }
      if (retried) {
        sent = retried
      }
      else if (cardOnlyKind) {
        throw error
      }
      else {
        sent = await dispatchOnce('text', { text: request.text }, `${request.inboxId}:txt`)
        rememberFeishuOwnMessage(sent.messageId)
        await sendFallbackImages()
        usedFallback = true
      }
    }
    else if (
      msgType !== 'text'
      && error instanceof FeishuApiError
      && error.feishuCode === FEISHU_FORMAT_ERROR_CODE
    ) {
      if (cardOnlyKind)
        throw error
      sent = await dispatchOnce('text', { text: request.text }, `${request.inboxId}:txt`)
      rememberFeishuOwnMessage(sent.messageId)
      await sendFallbackImages()
      usedFallback = true
    }
    else {
      throw error
    }
  }

  if (request.kind === 'result' && request.resultCard?.deliverables) {
    await deliverFeishuVideoArtifacts({
      credentials,
      pkg: request.resultCard.deliverables,
      resultUrl: request.resultCard.resultUrl,
      inboxId: request.inboxId,
      sendMedia: (fileKey, inboxKey) => dispatchOnce('media', { file_key: fileKey }, inboxKey),
      sendFile: (fileKey, inboxKey) => dispatchOnce('file', { file_key: fileKey }, inboxKey),
      sendText: (text, inboxKey) => dispatchOnce('text', { text }, inboxKey),
      onSent: messageId => rememberFeishuOwnMessage(messageId),
      signal,
    })
  }

  return {
    remoteId: sent.messageId,
    ...(sent.threadId ? { platformThreadId: sent.threadId } : {}),
    ...(sent.rootId ? { rootId: sent.rootId } : {}),
    ...(sentImagePaths.length > 0 ? { sentImagePaths } : {}),
    ...(usedFallback ? { usedFallback: true } : {}),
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
    let omtThreadId = query.platformThreadId?.startsWith('omt_')
      ? query.platformThreadId
      : (query.rootId?.startsWith('omt_') ? query.rootId : undefined)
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
  const aroundThreadId = query.platformThreadId?.startsWith('omt_')
    ? query.platformThreadId
    : (anchor?.thread_id?.startsWith('omt_') ? anchor.thread_id : undefined)
  if (aroundThreadId) {
    const threadItems = await fetchFeishuMessages(
      credentials,
      aroundThreadId,
      { containerType: 'thread', limit: Math.max(1, Math.min(query.limit ?? 30, 50)), sortType: 'ByCreateTimeAsc' },
      signal,
    )
    const mappedThread = threadItems
      .map(item => normalizeFeishuHistoryItem(item))
      .filter((item): item is ChatHistoryItem => item !== null)
    if (mappedThread.length > 0)
      return sortHistoryChronologically(mappedThread)
  }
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
  category: 'chat',
  credentialKeys: {
    appId: 'SUPERMESH_FEISHU_APP_ID',
    appSecret: 'SUPERMESH_FEISHU_APP_SECRET',
  },
  facets: {
    auth: {
      modes: ['credentials'],
      customHost: true,
      isValidAdminId: id => FEISHU_ADMIN_ID_RE.test(id),
    },
    group: {
      supported: true,
      passiveSupported: true,
    },
    threading: {
      perMessageRoot: true,
      engagedThreadAutoTrigger: true,
      parseRef(refId: string) {
        if (refId.startsWith('dm:'))
          return { scope: 'direct', chatId: refId.slice(3) }
        const sep = refId.indexOf(':')
        if (sep >= 0) {
          const rootId = refId.slice(sep + 1)
          return { scope: 'group', chatId: refId.slice(0, sep), ...(rootId ? { rootId } : {}) }
        }
        return { scope: 'group', chatId: refId }
      },
      formatDirectRef: chatId => `dm:${chatId}`,
      formatGroupRef: (chatId, rootId) => rootId ? `${chatId}:${rootId}` : chatId,
      resolveThreadRef(message: ChatInboundMessage) {
        const refId = message.refId || resolveFeishuThreadRefId(message.scope, message.chatId, message.rootId, message.messageId)
        return {
          refId,
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          ...(message.url ? { url: message.url } : {}),
        }
      },
    },
    quote: {},
    mention: {
      supportsOutboundMention: true,
    },
    history: {
      fetch: fetchFeishuHistory,
    },
    interactive: {
      kind: 'card',
      updatable: true,
      async updateMessage(
        messageId: string,
        card: unknown,
        credentials: ChatCredentials,
        signal?: AbortSignal,
      ): Promise<void> {
        await updateFeishuMessage(credentials, messageId, card, signal)
      },
      buildApprovalDecisionCard(summary: ChatApprovalSummary, statusText: string): unknown {
        return buildFeishuApprovalDecisionCard(summary, statusText, getFeishuAskImages(summary.askId))
      },
      prepareResultCard(data, credentials, signal) {
        return prepareFeishuDeliverableMedia(credentials, data, signal)
      },
      buildResultCard(data, options): unknown {
        return buildFeishuResultCard(data, options)
      },
      buildRepoAddDecisionCard(payload, status, note): unknown {
        return buildFeishuRepoAddDecisionCard(payload, status, note)
      },
      buildAskClosedCard(input): unknown {
        return buildFeishuAskClosedCard(input)
      },
    },
    reaction: {
      async add(
        messageId: string,
        emojiType: string,
        credentials: ChatCredentials,
        signal?: AbortSignal,
      ): Promise<string | null> {
        try {
          return await addFeishuReaction(credentials, messageId, emojiType, signal)
        }
        catch (error) {
          if (error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403))
            return null
          throw error
        }
      },
      async remove(
        messageId: string,
        reactionId: string,
        credentials: ChatCredentials,
        signal?: AbortSignal,
      ): Promise<void> {
        try {
          await deleteFeishuReaction(credentials, messageId, reactionId, signal)
        }
        catch (error) {
          if (error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403))
            return
          throw error
        }
      },
    },
    media: {
      async download(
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
        const resourceType = attachment.kind === 'image' ? 'image' : 'file'
        return downloadFeishuAttachment(credentials, messageId, fileKey, signal, resourceType)
      },
    },
    directory: {
      async fetchGroupInfo(
        chatId: string,
        credentials: ChatCredentials,
        signal?: AbortSignal,
      ) {
        const info = await resolveFeishuChatInfo(credentials, chatId, signal)
        return info?.name ? info : null
      },
      async listGroups(
        credentials: ChatCredentials,
        signal?: AbortSignal,
      ) {
        return listFeishuChatsCached(credentials, signal)
      },
      async fetchUserName(
        userId: string,
        credentials: ChatCredentials,
        options?: { chatId?: string },
        signal?: AbortSignal,
      ) {
        const resolved = await resolveFeishuMemberNameCached(credentials, userId, options?.chatId ?? '', signal)
        return resolved ?? null
      },
    },
    streaming: {
      supported: true,
    },
    proactive: {
      supported: true,
    },
  },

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
    const localOwnMessageIds = new Set<string>()
    const nameCache = getFeishuNameCache(credentials)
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
          ownMessageIds: localOwnMessageIds,
        })
        if (!normalized)
          return
        if (normalized.isSelf && normalized.messageId) {
          rememberInSet(localOwnMessageIds, normalized.messageId)
          rememberFeishuOwnMessage(normalized.messageId)
          return
        }
        if (normalized.senderName === normalized.senderId && normalized.senderId.startsWith('ou_')) {
          const resolvedName = await nameCache
            .resolveMemberName(credentials, normalized.chatId, normalized.senderId, signal)
            .catch(() => undefined)
          if (resolvedName)
            normalized.senderName = resolvedName
        }
        else if (normalized.senderName && normalized.senderId.startsWith('ou_')) {
          nameCache.set(normalized.senderId, normalized.senderName)
        }
        if (normalized.scope === 'group') {
          if (normalized.chatMode)
            rememberFeishuChatMode(credentials, normalized.chatId, normalized.chatMode)
          if (!normalized.chatTitle || !normalized.chatMode) {
            const resolvedChat = await resolveFeishuChatInfo(credentials, normalized.chatId, signal).catch(() => undefined)
            if (resolvedChat?.name && !normalized.chatTitle)
              normalized.chatTitle = resolvedChat.name
            if (resolvedChat?.chatMode && !normalized.chatMode)
              normalized.chatMode = resolvedChat.chatMode
          }
        }
        if (normalized.text === '[合并转发]' && normalized.messageId) {
          const items = await fetchFeishuMessageItems(credentials, normalized.messageId, signal).catch(() => [])
          if (items.length > 1)
            normalized.text = expandFeishuMergeForward(normalized.messageId, items, id => nameCache.get(id))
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
        if (outcome.resultCard?.deliverables) {
          outcome.resultCard = await prepareFeishuDeliverableMedia(credentials, outcome.resultCard).catch(() => outcome.resultCard!)
        }
        const response = buildFeishuCardCallbackResponse(action, outcome)
        if (
          action.messageId
          && response.card?.data
          && (
            action.decision === 'result_merge'
            || action.decision === 'result_dismiss'
            || action.decision === 'result_reject'
            || action.decision === 'repo_add_approve'
            || action.decision === 'repo_add_reject'
            || action.decision === 'ask_dismiss'
            || action.decision === 'answer'
          )
        ) {
          void updateFeishuMessage(credentials, action.messageId, response.card.data).catch(() => undefined)
        }
        return response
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
        const result = await sendOutboundRequest(request, credentials, sendSignal)
        if (result.remoteId)
          rememberInSet(localOwnMessageIds, result.remoteId)
        return result
      },
      async addReaction(messageId: string, emojiType: string, reactSignal?: AbortSignal): Promise<string | null> {
        try {
          return await addFeishuReaction(credentials, messageId, emojiType, reactSignal)
        }
        catch (error) {
          if (error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403))
            return null
          throw error
        }
      },
      async removeReaction(messageId: string, reactionId: string, reactSignal?: AbortSignal): Promise<void> {
        try {
          await deleteFeishuReaction(credentials, messageId, reactionId, reactSignal)
        }
        catch (error) {
          if (error instanceof FeishuApiError && (error.code === 'forbidden' || error.httpStatus === 403))
            return
          throw error
        }
      },
      async updateMessage(messageId: string, card: unknown, updateSignal?: AbortSignal): Promise<void> {
        await updateFeishuMessage(credentials, messageId, card, updateSignal)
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

  isGoneError: isFeishuGoneError,
}
