import type { MessageResponse, ReplyTarget } from '@tencent-connect/qqbot-nodejs'
import type { DeliverableVideoFailure } from '@/channel/chat/deliverable-media'
import type {
  ChatAttachment,
  ChatBotProfile,
  ChatCredentials,
  ChatDriver,
  ChatDriverHandle,
  ChatDriverHooks,
  ChatDriverStatus,
  ChatInboundMessage,
  ChatOutboundRequest,
  ChatOutboundResult,
} from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'
import process from 'node:process'
import {
  ApiError,
  contentSanitizer,
  errorHandler,
  MemoryRefIndexStore,
  messageFilter,
  MsgType,
  QQBot,
  quoteRef,
} from '@tencent-connect/qqbot-nodejs'
import { ChannelError, sanitizePlatformText } from '@/channel/_shared/error'
import {
  collectDeliverableImageFiles,
  collectDeliverableVideoFiles,
  formatDeliverableVideoFallbackText,
  readDeliverableAsset,
  statDeliverableAsset,
} from '@/channel/chat/deliverable-media'
import { DSH_ARTIFACTS_HOME } from '@/config/paths'
import { renderCompositeSummaryImage } from '@/service/deliverable-render'
import { resolveQqGroupNameCached } from './groups'
import {
  buildQqApprovalKeyboard,
  buildQqRepoAddKeyboard,
  buildQqResultKeyboard,
  formatQqApprovalFallbackText,
  formatQqApprovalMarkdown,
  formatQqRepoAddFallbackText,
  formatQqRepoAddMarkdown,
  formatQqResultFallbackText,
  formatQqResultMarkdown,
  formatQqVisualFallbackText,
  formatQqVisualMarkdown,
  parseQqInteractionAction,
} from './keyboard'
import { normalizeQqMessage, normalizeQqOutboundResult, sanitizeQqPlainText } from './normalize'
import { startQqQrBind } from './qr-bind'
import { MsgIdCache, ReplyLimiter, resolveReplyTarget } from './reply-budget'

const OWN_MESSAGE_ID_LIMIT = 256
const TOKEN_TIMEOUT_MS = 10_000
const CONNECT_READY_TIMEOUT_MS = 30_000
const DEFAULT_TOKEN_BASE_URL = 'https://bots.qq.com'
const QQ_ADMIN_ID_RE = /^[0-9a-f]{32}$/i
const QQ_VIDEO_MAX_BYTES = 100 * 1024 * 1024

const QQ_GONE_CODES = new Set([304003, 304004, 40034101, 40034102])

const msgIdCache = new MsgIdCache()
const replyLimiter = new ReplyLimiter()
const ownMessageIds = new Set<string>()
const refStore = new MemoryRefIndexStore(500)
const markdownRejectedApps = new Set<string>()

function addOwnMessageId(id: string | undefined): void {
  const trimmed = id?.trim()
  if (!trimmed || ownMessageIds.has(trimmed))
    return
  ownMessageIds.add(trimmed)
  while (ownMessageIds.size > OWN_MESSAGE_ID_LIMIT) {
    const oldest = ownMessageIds.keys().next().value
    if (oldest === undefined)
      break
    ownMessageIds.delete(oldest)
  }
}

interface ActiveBotRuntime {
  appId: string
  appSecret: string
  domain: string
  bot: QQBot
}

let activeRuntime: ActiveBotRuntime | null = null
const restBotsByKey = new Map<string, QQBot>()

function resolveBaseUrls(credentials: ChatCredentials): { baseUrl?: string, tokenBaseUrl: string } {
  const customDomain = credentials.domain?.trim().replace(/\/+$/, '')
  const envBaseUrl = process.env.QQBOT_BASE_URL?.trim().replace(/\/+$/, '')
  const envTokenBaseUrl = process.env.QQBOT_TOKEN_BASE_URL?.trim().replace(/\/+$/, '')
  const baseUrl = customDomain || envBaseUrl || undefined
  const tokenBaseUrl = envTokenBaseUrl || DEFAULT_TOKEN_BASE_URL
  return {
    ...(baseUrl ? { baseUrl } : {}),
    tokenBaseUrl,
  }
}

function createBotInstance(credentials: ChatCredentials): QQBot {
  const appId = credentials.appId.trim()
  const appSecret = credentials.appSecret.trim()
  const { baseUrl, tokenBaseUrl } = resolveBaseUrls(credentials)
  return new QQBot({
    appId,
    appSecret,
    transport: 'websocket',
    tokenPrefetch: 'sync',
    markdownSupport: false,
    ...(baseUrl ? { baseUrl } : {}),
    tokenBaseUrl,
  })
}

function getBotForSend(credentials: ChatCredentials): QQBot {
  const appId = credentials.appId.trim()
  const appSecret = credentials.appSecret.trim()
  const domain = credentials.domain?.trim() ?? ''
  if (
    activeRuntime
    && activeRuntime.appId === appId
    && activeRuntime.appSecret === appSecret
    && activeRuntime.domain === domain
  ) {
    return activeRuntime.bot
  }
  const key = `${domain}\0${appId}\0${appSecret}`
  let cached = restBotsByKey.get(key)
  if (!cached) {
    if (restBotsByKey.size >= 16) {
      const oldest = restBotsByKey.keys().next().value
      if (oldest !== undefined)
        restBotsByKey.delete(oldest)
    }
    cached = createBotInstance(credentials)
    restBotsByKey.set(key, cached)
  }
  return cached
}

export function isQqGoneError(error: unknown): boolean {
  // 投递层会把 ApiError 包装成 ChannelError 保留平台明细，判断 gone 要看原始错误。
  const target = error instanceof ChannelError && error.cause !== undefined ? error.cause : error
  if (target instanceof ApiError) {
    if (target.httpStatus === 404)
      return true
    if (target.bizCode !== undefined && QQ_GONE_CODES.has(target.bizCode))
      return true
  }
  const message = target instanceof Error ? target.message.toLowerCase() : String(target).toLowerCase()
  return message.includes('robot not in group')
    || message.includes('not in group')
    || message.includes('机器人不在群')
    || message.includes('群不存在')
}

function shouldFallbackApprovalToText(error: unknown): boolean {
  if (isQqGoneError(error))
    return false
  if (error instanceof ApiError) {
    if (error.httpStatus === 0 || error.httpStatus === 401 || error.httpStatus === 429 || error.httpStatus >= 502)
      return false
    return true
  }
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  return message.includes('markdown')
    || message.includes('keyboard')
    || message.includes('template')
    || message.includes('permission')
    || message.includes('msg_type')
}

function recordOutboundMessage(res: MessageResponse, appId: string, content: string): ChatOutboundResult {
  const result = normalizeQqOutboundResult(res)
  const timestamp = typeof res.timestamp === 'number'
    ? new Date(res.timestamp * 1000).toISOString()
    : (typeof res.timestamp === 'string' && res.timestamp ? res.timestamp : new Date().toISOString())

  for (const id of [result.remoteId, ...result.remoteIdAliases ?? []]) {
    if (!id)
      continue
    addOwnMessageId(id)
    refStore.set(id, {
      messageId: result.remoteId,
      senderId: appId,
      senderName: 'QQ Bot',
      content: content.slice(0, 200),
      timestamp,
      isBot: true,
    })
  }
  return result
}

function toSdkReplyTarget(resolved: ReturnType<typeof resolveReplyTarget>): {
  target: ReplyTarget
  extra?: Record<string, unknown>
} {
  if (resolved.mode === 'passive') {
    return {
      target: {
        scope: resolved.scope,
        targetId: resolved.targetId,
        ...(resolved.msgId ? { msgId: resolved.msgId } : {}),
        ...(resolved.eventId ? { eventId: resolved.eventId } : {}),
      },
      extra: { msg_seq: resolved.msgSeq },
    }
  }
  return {
    target: {
      scope: resolved.scope,
      targetId: resolved.targetId,
    },
  }
}

async function sendWithBotInner(
  bot: QQBot,
  appId: string,
  request: ChatOutboundRequest,
  signal?: AbortSignal,
): Promise<ChatOutboundResult> {
  signal?.throwIfAborted()
  const qqScope = request.scope === 'direct' ? 'c2c' : 'group'
  const resolved = resolveReplyTarget({
    scope: qqScope,
    targetId: request.chatId,
    explicitMsgId: request.replyToMessageId,
    cache: msgIdCache,
    limiter: replyLimiter,
  })
  const { target, extra } = toSdkReplyTarget(resolved)

  async function sendMarkdownWithFallback(
    markdownContent: string,
    keyboard: ReturnType<typeof buildQqApprovalKeyboard>,
    fallbackText: string,
  ): Promise<ChatOutboundResult> {
    if (markdownRejectedApps.has(appId)) {
      const plainResponse = await bot.send({
        target,
        msgType: MsgType.TEXT,
        content: sanitizeQqPlainText(fallbackText),
        ...(extra ? { extra } : {}),
      })
      return {
        ...recordOutboundMessage(plainResponse, appId, fallbackText),
        usedFallback: true,
      }
    }
    try {
      const response = await bot.send({
        target,
        msgType: MsgType.MARKDOWN,
        markdown: { content: markdownContent },
        ...(keyboard.content.rows.length > 0 ? { keyboard } : {}),
        ...(extra ? { extra } : {}),
      })
      return recordOutboundMessage(response, appId, markdownContent)
    }
    catch (error) {
      signal?.throwIfAborted()
      if (!shouldFallbackApprovalToText(error))
        throw error
      markdownRejectedApps.add(appId)

      const retryResolved = resolveReplyTarget({
        scope: qqScope,
        targetId: request.chatId,
        explicitMsgId: resolved.mode === 'passive' && resolved.kind === 'msg' ? resolved.id : request.replyToMessageId,
        cache: msgIdCache,
        limiter: replyLimiter,
      })
      const retry = toSdkReplyTarget(retryResolved)
      const fallbackResponse = await bot.send({
        target: retry.target,
        msgType: MsgType.TEXT,
        content: sanitizeQqPlainText(fallbackText),
        ...(retry.extra ? { extra: retry.extra } : {}),
      })
      return {
        ...recordOutboundMessage(fallbackResponse, appId, fallbackText),
        usedFallback: true,
      }
    }
  }

  async function sendQuotaSafeImage(options: {
    ticketId: string
    title: string
    projectName?: string
    deliveryMode?: 'code' | 'task'
    badgeText?: string
    headline: string
    highlights?: readonly string[]
    pkg?: DeliveryPackage | null
    inputImages?: readonly { path: string, name?: string, caption?: string | null }[]
    outputImages?: readonly { path: string, name?: string, caption?: string | null }[]
  }): Promise<string[]> {
    if (signal?.aborted)
      return []
    const inputList = (options.inputImages ?? []).filter(item => Boolean(item.path))
    const outputList = (options.outputImages ?? []).filter(item => Boolean(item.path))
    const pkgVisualFiles = options.pkg ? collectDeliverableImageFiles(options.pkg, 4, { includeExportedImage: false }) : []
    const exportedFile = options.pkg?.exportedImage?.fileName

    const totalRealImages = inputList.length + Math.max(outputList.length, pkgVisualFiles.length)
    if (totalRealImages === 0 && !exportedFile)
      return []

    const imgResolved = resolveReplyTarget({
      scope: qqScope,
      targetId: request.chatId,
      explicitMsgId: request.replyToMessageId,
      cache: msgIdCache,
      limiter: replyLimiter,
    })
    if (imgResolved.mode !== 'passive') {
      console.warn(`[qq] passive reply budget exhausted for ${request.chatId}, skipped image delivery`)
      return []
    }

    const sendBytes = async (bytes: Uint8Array | Buffer, label: string, recordPath?: string): Promise<string[]> => {
      try {
        const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
        const sentImg = await bot.sendImage(toSdkReplyTarget(imgResolved).target, { buffer })
        if (sentImg.message)
          recordOutboundMessage(sentImg.message, appId, label)
        return recordPath ? [recordPath] : []
      }
      catch (err) {
        console.warn(`[qq] sendImage failed (${label}):`, err instanceof Error ? err.message : String(err))
        return []
      }
    }

    // 仅 1 张真实图时直接发原图（仅占 1 次被动额度）；多张图（含发起图+交付图）合成为 1 张高清汇总图避免撞 4 次上限。
    if (totalRealImages === 1) {
      if (outputList.length === 1) {
        const bytes = await readFile(outputList[0]!.path).catch(() => null)
        if (bytes?.byteLength)
          return sendBytes(bytes, outputList[0]!.name || 'output.png', outputList[0]!.path)
      }
      else if (pkgVisualFiles.length === 1 && options.pkg) {
        const asset = await readDeliverableAsset(options.pkg.ticketId, pkgVisualFiles[0]!)
        if (asset?.bytes.byteLength)
          return sendBytes(asset.bytes, asset.fileName)
      }
      else if (inputList.length === 1) {
        const bytes = await readFile(inputList[0]!.path).catch(() => null)
        if (bytes?.byteLength)
          return sendBytes(bytes, inputList[0]!.name || 'input.png', inputList[0]!.path)
      }
    }

    if (totalRealImages >= 2) {
      const compositeDir = join(DSH_ARTIFACTS_HOME, '_composite')
      await mkdir(compositeDir, { recursive: true }).catch(() => undefined)
      const compositePath = join(compositeDir, `qq-${randomUUID().slice(0, 12)}.png`)
      try {
        const rendered = await renderCompositeSummaryImage({
          ticketId: options.ticketId,
          title: options.title,
          projectName: options.projectName,
          deliveryMode: options.deliveryMode,
          badgeText: options.badgeText,
          headline: options.headline,
          highlights: options.highlights,
          inputImages: inputList.map(item => ({ path: item.path, label: item.caption || item.name })),
          outputImages: outputList.map(item => ({ path: item.path, label: item.caption || item.name })),
        }, compositePath)
        if (rendered) {
          const bytes = await readFile(compositePath).catch(() => null)
          if (bytes?.byteLength)
            return await sendBytes(bytes, 'composite-summary.png')
        }
      }
      finally {
        await rm(compositePath, { force: true }).catch(() => undefined)
      }
    }

    // 兜底：优先发主交付图，其次 summary-card.png，再次首张发起图
    if (outputList[0]) {
      const bytes = await readFile(outputList[0].path).catch(() => null)
      if (bytes?.byteLength)
        return sendBytes(bytes, outputList[0].name || 'output.png', outputList[0].path)
    }
    if (pkgVisualFiles[0] && options.pkg) {
      const asset = await readDeliverableAsset(options.pkg.ticketId, pkgVisualFiles[0])
      if (asset?.bytes.byteLength)
        return sendBytes(asset.bytes, asset.fileName)
    }
    if (exportedFile && options.pkg) {
      const asset = await readDeliverableAsset(options.pkg.ticketId, exportedFile)
      if (asset?.bytes.byteLength)
        return sendBytes(asset.bytes, asset.fileName)
    }
    if (inputList[0]) {
      const bytes = await readFile(inputList[0].path).catch(() => null)
      if (bytes?.byteLength)
        return sendBytes(bytes, inputList[0].name || 'input.png', inputList[0].path)
    }
    return []
  }

  async function sendDeliverableVideos(pkg: DeliveryPackage, resultUrl?: string | null): Promise<void> {
    if (signal?.aborted)
      return
    const videos = collectDeliverableVideoFiles(pkg)
    if (videos.length === 0)
      return

    const failures: DeliverableVideoFailure[] = []
    for (const video of videos) {
      if (signal?.aborted)
        return
      const fileStat = await statDeliverableAsset(pkg.ticketId, video.fileName)
      if (!fileStat)
        continue
      if (fileStat.size > QQ_VIDEO_MAX_BYTES) {
        const sizeMb = (fileStat.size / (1024 * 1024)).toFixed(1)
        failures.push({
          title: video.title,
          fileName: video.fileName,
          reason: `${sizeMb} MB，超过 100 MB 上限`,
        })
        continue
      }

      const videoResolved = resolveReplyTarget({
        scope: qqScope,
        targetId: request.chatId,
        explicitMsgId: request.replyToMessageId,
        cache: msgIdCache,
        limiter: replyLimiter,
      })
      const videoTarget = toSdkReplyTarget(videoResolved).target
      const ext = extname(video.fileName).toLowerCase()
      try {
        const sentMedia = ext === '.mp4'
          ? await bot.sendVideo(videoTarget, { localPath: fileStat.fullPath })
          : await bot.sendFile(videoTarget, { localPath: fileStat.fullPath }, { fileName: video.fileName })
        if (sentMedia.message)
          recordOutboundMessage(sentMedia.message, appId, video.title || video.fileName)
      }
      catch (err) {
        if (
          ext === '.mp4'
          && err instanceof ApiError
          && err.httpStatus >= 400
          && err.httpStatus < 500
          && err.httpStatus !== 401
          && err.httpStatus !== 429
          && !isQqGoneError(err)
        ) {
          try {
            const fallbackMedia = await bot.sendFile(videoTarget, { localPath: fileStat.fullPath }, { fileName: video.fileName })
            if (fallbackMedia.message)
              recordOutboundMessage(fallbackMedia.message, appId, video.title || video.fileName)
            continue
          }
          catch (fileErr) {
            console.warn(`[qq] sendFile video fallback failed (${video.fileName}):`, fileErr instanceof Error ? fileErr.message : String(fileErr))
          }
        }
        else {
          console.warn(`[qq] deliverable video send failed (${video.fileName}):`, err instanceof Error ? err.message : String(err))
        }
        failures.push({ title: video.title, fileName: video.fileName })
      }
    }

    if (failures.length > 0 && !signal?.aborted) {
      const fallbackResolved = resolveReplyTarget({
        scope: qqScope,
        targetId: request.chatId,
        explicitMsgId: request.replyToMessageId,
        cache: msgIdCache,
        limiter: replyLimiter,
      })
      const fallbackTarget = toSdkReplyTarget(fallbackResolved)
      const fallbackText = sanitizeQqPlainText(formatDeliverableVideoFallbackText(failures, resultUrl))
      try {
        const sentNotice = await bot.send({
          target: fallbackTarget.target,
          msgType: MsgType.TEXT,
          content: fallbackText,
          ...(fallbackTarget.extra ? { extra: fallbackTarget.extra } : {}),
        })
        recordOutboundMessage(sentNotice, appId, fallbackText)
      }
      catch (err) {
        console.warn('[qq] deliverable video fallback notice failed:', err instanceof Error ? err.message : String(err))
      }
    }
  }

  if (request.kind === 'result' && request.resultCard) {
    const primary = await sendMarkdownWithFallback(
      formatQqResultMarkdown(request.resultCard),
      buildQqResultKeyboard(request.resultCard),
      formatQqResultFallbackText(request.resultCard),
    )
    const sentImagePaths = await sendQuotaSafeImage({
      ticketId: request.resultCard.ticketId,
      title: request.resultCard.title,
      projectName: request.resultCard.projectName,
      deliveryMode: request.resultCard.deliveryMode,
      headline: request.resultCard.deliverables?.headline || request.resultCard.summary || request.resultCard.title,
      highlights: request.resultCard.deliverables?.highlights,
      pkg: request.resultCard.deliverables,
      inputImages: request.resultCard.inputImages,
      outputImages: request.resultCard.outputImages,
    })
    if (request.resultCard.deliverables)
      await sendDeliverableVideos(request.resultCard.deliverables, request.resultCard.resultUrl)
    return sentImagePaths.length > 0 ? { ...primary, sentImagePaths } : primary
  }

  if (request.kind === 'repo_add' && request.repoAction) {
    return sendMarkdownWithFallback(
      formatQqRepoAddMarkdown(request.repoAction),
      buildQqRepoAddKeyboard(request.repoAction),
      formatQqRepoAddFallbackText(request.repoAction),
    )
  }

  if (request.kind === 'approval' && request.approval) {
    const primary = await sendMarkdownWithFallback(
      formatQqApprovalMarkdown(request.approval, request.rawMessage || request.text, request.visualPackage),
      buildQqApprovalKeyboard(request.approval),
      formatQqApprovalFallbackText(request.approval, request.rawMessage || request.text, request.visualPackage),
    )
    const sentImagePaths = await sendQuotaSafeImage({
      ticketId: request.approval.askId,
      title: request.approval.title || '建单确认',
      badgeText: '建单确认',
      headline: request.approval.summary || request.rawMessage || request.text,
      highlights: request.visualPackage?.highlights,
      pkg: request.visualPackage,
      inputImages: request.inputImages,
    })
    return sentImagePaths.length > 0 ? { ...primary, sentImagePaths } : primary
  }

  if (request.visualPackage || request.inputImages?.length) {
    const primary = request.visualPackage
      ? await sendMarkdownWithFallback(
          formatQqVisualMarkdown(request.text, request.visualPackage),
          { content: { rows: [] } },
          formatQqVisualFallbackText(request.text, request.visualPackage),
        )
      : (() => {
          const content = sanitizeQqPlainText(request.text)
          return bot.send({
            target,
            msgType: MsgType.TEXT,
            content,
            ...(extra ? { extra } : {}),
          }).then(response => recordOutboundMessage(response, appId, content))
        })()
    const resolvedPrimary = await primary
    const sentImagePaths = await sendQuotaSafeImage({
      ticketId: request.inboxId,
      title: request.visualPackage?.headline || '附图通知',
      badgeText: '附图详情',
      headline: request.visualPackage?.headline || request.text,
      highlights: request.visualPackage?.highlights,
      pkg: request.visualPackage,
      inputImages: request.inputImages,
    })
    return sentImagePaths.length > 0 ? { ...resolvedPrimary, sentImagePaths } : resolvedPrimary
  }

  const content = sanitizeQqPlainText(request.text)
  const response = await bot.send({
    target,
    msgType: MsgType.TEXT,
    content,
    ...(extra ? { extra } : {}),
  })
  return recordOutboundMessage(response, appId, content)
}

/** 平台拒绝要保留原码和原话：分类只决定重试策略，具体原因留给收件箱和概览页。 */
function qqSendFailure(error: ApiError): ChannelError {
  const status = error.httpStatus
  const code = status === 401
    ? 'not_logged_in'
    : status === 429
      ? 'rate_limited'
      : status === 403
        ? 'forbidden'
        : status === 404
          ? 'not_found'
          : typeof status === 'number' && status >= 400 && status < 500
            ? 'remote_rejected'
            : 'transport_unknown'
  const bizCode = error.bizCode !== undefined && error.bizCode !== null ? String(error.bizCode) : undefined
  const platformCode = bizCode ?? (typeof status === 'number' && status > 0 ? `http_${status}` : undefined)
  const text = error.message ? sanitizePlatformText(error.message) : undefined
  return new ChannelError(code, undefined, undefined, undefined, {
    ...(platformCode ? { code: platformCode } : {}),
    ...(text ? { text } : {}),
  }, error)
}

async function sendWithBot(bot: QQBot, appId: string, request: ChatOutboundRequest, signal?: AbortSignal): Promise<ChatOutboundResult> {
  try {
    return await sendWithBotInner(bot, appId, request, signal)
  }
  catch (error) {
    if (error instanceof ApiError)
      throw qqSendFailure(error)
    throw error
  }
}

function readReadyBotName(data: unknown): string | undefined {
  if (!data || typeof data !== 'object')
    return undefined
  const user = (data as Record<string, unknown>).user
  if (!user || typeof user !== 'object')
    return undefined
  const username = (user as Record<string, unknown>).username
  return typeof username === 'string' && username.trim() ? username.trim() : undefined
}

export const qqDriver: ChatDriver = {
  id: 'qq',
  name: 'QQ',
  category: 'chat',
  credentialKeys: {
    appId: 'SUPERMESH_QQ_APP_ID',
    appSecret: 'SUPERMESH_QQ_APP_SECRET',
  },
  facets: {
    auth: {
      modes: ['qr', 'credentials'],
      customHost: true,
      startQr(callbacks, options) {
        return startQqQrBind(
          {
            onQr: callbacks.onQr,
            onSuccess: creds => callbacks.onSuccess(creds),
            onExpired: () => callbacks.onFailure(new Error('qr_expired')),
            onFailure: callbacks.onFailure,
          },
          options?.signal,
        )
      },
      isValidAdminId: id => QQ_ADMIN_ID_RE.test(id),
    },
    group: {
      supported: true,
      passiveSupported: true,
    },
    threading: {
      perMessageRoot: false,
      parseRef(refId: string) {
        if (refId.startsWith('c2c:'))
          return { scope: 'direct', chatId: refId.slice(4) }
        if (refId.startsWith('dm:'))
          return { scope: 'direct', chatId: refId.slice(3) }
        if (refId.startsWith('group:'))
          return { scope: 'group', chatId: refId.slice(6) }
        return { scope: 'group', chatId: refId }
      },
      formatDirectRef: chatId => `c2c:${chatId}`,
      formatGroupRef: chatId => `group:${chatId}`,
      resolveThreadRef(message: ChatInboundMessage) {
        const refId = message.scope === 'direct'
          ? `c2c:${message.senderId}`
          : `group:${message.chatId}`
        return {
          refId,
          ...(message.chatTitle ? { title: message.chatTitle } : {}),
          ...(message.url ? { url: message.url } : {}),
        }
      },
    },
    quote: {
      replyHint: {
        direct: '请点击「回复」引用这条消息',
        group: '请点击「回复」引用这条消息',
      },
      replyBudgetHint: 'QQ 官方单条消息 5 分钟内最多回复 4 条，请发纯文本短句，避免刷屏与 Markdown',
    },
    mention: {
      supportsOutboundMention: false,
    },
    interactive: {
      kind: 'inline_keyboard',
      updatable: false,
    },
    media: {
      async download(attachment: ChatAttachment, _credentials: ChatCredentials, signal?: AbortSignal): Promise<Uint8Array> {
        const url = attachment.url?.trim()
        if (!url)
          throw new Error('qq_attachment_url_missing')
        const response = await fetch(url, { signal })
        if (!response.ok)
          throw new Error(`qq_attachment_download_failed: HTTP ${response.status}`)
        return new Uint8Array(await response.arrayBuffer())
      },
    },
    directory: {
      async fetchGroupInfo(chatId: string, credentials: ChatCredentials) {
        const trimmed = chatId.trim()
        if (!trimmed)
          return null
        const bot = getBotForSend(credentials)
        const name = await resolveQqGroupNameCached(bot, credentials, trimmed)
        return name ? { chatId: trimmed, name } : null
      },
    },
    proactive: {
      supported: false,
      note: 'QQ 官方单条消息 5 分钟内最多被动回复 4 条，主动发送受官方频率与额度限制。',
    },
  },

  async probe(credentials: ChatCredentials, signal?: AbortSignal): Promise<ChatBotProfile> {
    const appId = credentials.appId?.trim()
    const appSecret = credentials.appSecret?.trim()
    if (!appId || !appSecret)
      throw new Error('QQ Bot AppID and AppSecret are required')

    const { tokenBaseUrl } = resolveBaseUrls(credentials)
    const timeoutSignal = AbortSignal.timeout(TOKEN_TIMEOUT_MS)
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

    const response = await fetch(`${tokenBaseUrl}/app/getAppAccessToken`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appId,
        clientSecret: appSecret,
      }),
      signal: combinedSignal,
    })

    const rawText = await response.text()
    if (!response.ok)
      throw new Error(`QQ Bot token request failed (HTTP ${response.status})${rawText ? `: ${rawText.slice(0, 200)}` : ''}`)

    let parsed: { access_token?: string, code?: number, message?: string }
    try {
      parsed = JSON.parse(rawText) as { access_token?: string, code?: number, message?: string }
    }
    catch {
      throw new Error('QQ Bot token endpoint returned invalid JSON')
    }

    if (!parsed.access_token)
      throw new Error(`Invalid QQ Bot credentials${parsed.message ? `: ${parsed.message}` : ''}`)

    return {
      botId: appId,
      botName: 'QQ Bot',
    }
  },

  async connect(credentials: ChatCredentials, hooks: ChatDriverHooks, signal?: AbortSignal): Promise<ChatDriverHandle> {
    signal?.throwIfAborted()
    const appId = credentials.appId.trim()
    const appSecret = credentials.appSecret.trim()
    if (!appId || !appSecret)
      throw new Error('QQ Bot AppID and AppSecret are required')

    const bot = createBotInstance(credentials)
    const lifecycleController = new AbortController()
    let stopped = false

    let statusState: ChatDriverStatus = {
      status: 'connecting',
      botId: appId,
      botName: 'QQ Bot',
      lastError: null,
    }

    const emitStatus = (patch: Partial<ChatDriverStatus>): void => {
      statusState = { ...statusState, ...patch }
      hooks.onStatusChange({ ...statusState })
    }

    // Swallow errorHandler auto-reply text so internal plugin errors never leak into ambient QQ group chats.
    bot.use(errorHandler({ format: () => '' }))
    bot.use(messageFilter({ skipSelfEcho: true }))
    bot.use(contentSanitizer({ parseFaceTags: true }))
    bot.use(quoteRef({ store: refStore, maxSize: 500, preferMsgElements: true }))

    bot.on('message', async (mCtx) => {
      const msgId = mCtx.replyTarget.msgId ?? mCtx.message.messageId
      if (msgId && mCtx.replyTarget.targetId)
        msgIdCache.recordMessage(mCtx.replyTarget.scope, mCtx.replyTarget.targetId, msgId)

      const normalized = normalizeQqMessage(mCtx, {
        ownMessageIds,
        refStore,
        botAppId: appId,
      })
      if (!normalized)
        return
      if (normalized.scope === 'group' && !normalized.chatTitle) {
        const resolvedName = await resolveQqGroupNameCached(bot, credentials, normalized.chatId).catch(() => undefined)
        if (resolvedName)
          normalized.chatTitle = resolvedName
      }
      await hooks.onMessage(normalized)
    })

    bot.on('interaction', async (iCtx, event) => {
      const qqScope = event.scene === 'group' || Boolean(event.group_openid) ? 'group' : 'c2c'
      const targetId = qqScope === 'group' ? (event.group_openid ?? event.user_openid) : event.user_openid
      const passiveEventId = iCtx.eventId || `INTERACTION_CREATE:${event.id}`
      if (targetId && passiveEventId)
        msgIdCache.recordEvent(qqScope, targetId, passiveEventId)

      const action = parseQqInteractionAction(event)
      if (!action) {
        await bot.acknowledgeInteraction(event.id, 3).catch(() => undefined)
        return
      }

      try {
        const result = await hooks.onInteraction(action)
        await bot.acknowledgeInteraction(event.id, result.ok ? 0 : 3).catch(() => undefined)
      }
      catch {
        await bot.acknowledgeInteraction(event.id, 3).catch(() => undefined)
      }
    })

    let resolveReady: (() => void) | null = null
    let rejectReady: ((err: Error) => void) | null = null
    const readyPromise = new Promise<void>((resolve, reject) => {
      resolveReady = resolve
      rejectReady = reject
    })

    bot.on('ready', (data) => {
      if (stopped)
        return
      const readyName = readReadyBotName(data)
      emitStatus({
        status: 'connected',
        botId: appId,
        botName: readyName ?? statusState.botName ?? 'QQ Bot',
        lastConnectedAt: new Date().toISOString(),
        lastError: null,
      })
      resolveReady?.()
      resolveReady = null
      rejectReady = null
    })

    bot.on('resumed', () => {
      if (stopped)
        return
      emitStatus({
        status: 'connected',
        lastConnectedAt: new Date().toISOString(),
        lastError: null,
      })
      resolveReady?.()
      resolveReady = null
      rejectReady = null
    })

    bot.on('disconnected', (event) => {
      if (stopped)
        return
      const detail = event.reason || `Gateway closed (${event.code})`
      emitStatus({
        status: event.willReconnect ? 'connecting' : 'error',
        lastError: detail,
      })
    })

    bot.on('error', (err) => {
      if (stopped)
        return
      statusState = { ...statusState, lastError: err.message }
      if (statusState.status !== 'connected')
        hooks.onStatusChange({ ...statusState })
    })

    const onExternalAbort = (): void => {
      lifecycleController.abort(signal?.reason)
      rejectReady?.(signal?.reason instanceof Error ? signal.reason : new Error('QQ Bot connection aborted'))
      resolveReady = null
      rejectReady = null
    }
    signal?.addEventListener('abort', onExternalAbort, { once: true })

    const runPromise = bot.start(lifecycleController.signal)
    runPromise.catch((error: unknown) => {
      if (stopped)
        return
      const err = error instanceof Error ? error : new Error(String(error))
      if (rejectReady) {
        rejectReady(err)
        resolveReady = null
        rejectReady = null
        return
      }
      emitStatus({
        status: 'error',
        lastError: err.message,
      })
    })

    const stopBot = async (): Promise<void> => {
      if (stopped)
        return
      stopped = true
      signal?.removeEventListener('abort', onExternalAbort)
      if (activeRuntime?.bot === bot)
        activeRuntime = null
      lifecycleController.abort()
      bot.stop()
      await runPromise.catch(() => undefined)
      emitStatus({ status: 'disconnected' })
    }

    let readyTimer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        readyPromise,
        new Promise<never>((_, reject) => {
          readyTimer = setTimeout(() => {
            reject(new Error(statusState.lastError || 'QQ Bot WebSocket gateway connection timed out'))
          }, CONNECT_READY_TIMEOUT_MS)
        }),
      ])
    }
    catch (error) {
      await stopBot()
      throw error
    }
    finally {
      if (readyTimer !== undefined)
        clearTimeout(readyTimer)
    }

    activeRuntime = {
      appId,
      appSecret,
      domain: credentials.domain?.trim() ?? '',
      bot,
    }

    return {
      stop: stopBot,
      status: () => ({ ...statusState }),
      send: (request, sendSignal) => sendWithBot(bot, appId, request, sendSignal),
    }
  },

  async send(request: ChatOutboundRequest, credentials: ChatCredentials, signal?: AbortSignal): Promise<ChatOutboundResult> {
    const appId = credentials.appId.trim()
    const bot = getBotForSend(credentials)
    return sendWithBot(bot, appId, request, signal)
  },

  isGoneError: isQqGoneError,
}
