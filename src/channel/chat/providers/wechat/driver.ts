import type { Credentials, FetchFunction, SendContent, UploadOptions, UploadResult } from '@wechatbot/wechatbot'
import type { Buffer } from 'node:buffer'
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
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { ApiError, createLogger, MediaDownloader, MediaType, NoContextError, WeChatBot } from '@wechatbot/wechatbot'
import {
  collectDeliverableVideoFiles,
  collectNonCardDeliverableImageFiles,
  formatDeliverableVideoFallbackText,
  formatVisualPackageSummaryLines,
  readDeliverableAsset,
  statDeliverableAsset,
} from '@/channel/chat/deliverable-media'
import { CHAT_IMAGE_MAX_BYTES } from '@/channel/chat/media'
import { decodeWechatMediaKey, normalizeWechatMessage } from './normalize'
import { startWechatQrBind } from './qr-bind'
import { WechatStateStore } from './state'

const DEFAULT_ILINK_BASE_URL = 'https://ilinkai.weixin.qq.com'
const OWN_MESSAGE_ID_LIMIT = 256
const WECHAT_VIDEO_MAX_BYTES = 100 * 1024 * 1024

export interface WechatDriverOptions {
  stateDir?: string
  fetch?: FetchFunction
  now?: () => number
  contextTokenTtlMs?: number
}

export interface WechatDriver extends ChatDriver {
  readonly stateStore: WechatStateStore
  uploadMedia: (
    options: UploadOptions,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<UploadResult>
  sendMedia: (
    userId: string,
    content: SendContent,
    credentials: ChatCredentials,
    signal?: AbortSignal,
  ) => Promise<ChatOutboundResult>
}

function resolveBaseUrl(credentials: ChatCredentials): string {
  const custom = credentials.domain?.trim().replace(/\/+$/, '')
  return custom || DEFAULT_ILINK_BASE_URL
}

function toSdkCredentials(credentials: ChatCredentials): Credentials {
  const accountId = credentials.appId.trim()
  const token = credentials.appSecret.trim()
  return {
    accountId,
    token,
    baseUrl: resolveBaseUrl(credentials),
    userId: accountId,
    savedAt: new Date().toISOString(),
  }
}

function formatOutboundText(request: ChatOutboundRequest): string {
  let baseText: string
  if (request.kind === 'approval' && request.approval) {
    const titleLine = request.approval.title ? `建单确认：${request.approval.title}` : '建单确认'
    const summaryLine = request.approval.summary ? `\n${request.approval.summary}` : ''
    baseText = `${titleLine}${summaryLine}\n${request.text}\n（直接回复「允许」或「忽略」）`
  }
  else {
    baseText = request.text
  }
  if (request.kind !== 'result' && request.visualPackage) {
    const omitHeadline = Boolean(request.visualPackage.headline?.trim() && baseText.includes(request.visualPackage.headline.trim()))
    const visualLines = formatVisualPackageSummaryLines(request.visualPackage, { omitHeadline })
    if (visualLines.length > 0)
      return `${baseText}\n\n${visualLines.join('\n')}`
  }
  return baseText
}

function formatWechatSendError(error: unknown): Error {
  if (error instanceof NoContextError)
    return new Error(`wechat_context_token_missing: 缺少用户 ${error.userId} 的会话上下文，请先在微信向机器人发一条消息`)
  if (error instanceof ApiError) {
    if (error.isSessionExpired)
      return new Error('wechat_session_expired: 微信登录态已过期（ret=-14），请重新扫码登录')
    if (error.isSendRejected)
      return new Error('wechat_send_rejected: 微信拒绝发送（ret=-2），可能超过 24 小时回复窗口或触发主动发送频率限制，请先在微信发一条消息')
  }
  return error instanceof Error ? error : new Error(String(error))
}

export function isWechatSessionExpiredError(error: unknown): boolean {
  if (error instanceof ApiError && error.isSessionExpired)
    return true
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  return message.includes('wechat_session_expired') || message.includes('ret=-14') || message.includes('errcode=-14')
}

export function isWechatGoneError(_error: unknown): boolean {
  return false
}

async function sendAsWechatFile(bot: WeChatBot, userId: string, bytes: Buffer, fileName: string) {
  const uploaded = await bot.upload({ data: bytes, userId, mediaType: MediaType.FILE })
  const payload = bot.createMessage(userId).file({ media: uploaded.media, fileName, size: bytes.length }).build()
  return bot.sendRaw(payload)
}

export function createWechatDriver(options?: WechatDriverOptions): WechatDriver {
  const stateStore = new WechatStateStore({
    stateDir: options?.stateDir,
    now: options?.now,
    contextTokenTtlMs: options?.contextTokenTtlMs,
  })
  const logger = createLogger({ level: 'silent' })
  const downloader = new MediaDownloader(undefined, logger, options?.fetch)
  const ownMessageIds = new Set<string>()

  interface ActiveWechatRuntime {
    accountId: string
    token: string
    baseUrl: string
    bot: WeChatBot
    markSessionExpired: () => void
  }

  let activeRuntime: ActiveWechatRuntime | null = null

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

  async function createAuthenticatedBot(credentials: ChatCredentials, signal?: AbortSignal): Promise<WeChatBot> {
    await stateStore.load()
    const sdkCreds = toSdkCredentials(credentials)
    const bot = new WeChatBot({
      storage: stateStore.createSdkStorage(sdkCreds),
      autoRelogin: false,
      logLevel: 'silent',
      baseUrl: sdkCreds.baseUrl,
      botAgent: 'dsh-supermesh/1.0',
      ...(signal ? { signal } : {}),
      ...(options?.fetch ? { fetch: options.fetch } : {}),
    })
    await bot.login()
    return bot
  }

  async function resolveBotForSend(credentials: ChatCredentials, signal?: AbortSignal): Promise<WeChatBot> {
    const accountId = credentials.appId.trim()
    const token = credentials.appSecret.trim()
    const baseUrl = resolveBaseUrl(credentials)
    if (
      activeRuntime
      && activeRuntime.accountId === accountId
      && activeRuntime.token === token
      && activeRuntime.baseUrl === baseUrl
    ) {
      return activeRuntime.bot
    }
    const bot = await createAuthenticatedBot(credentials, signal)
    await (bot as unknown as { contextStore?: { load: () => Promise<void> } }).contextStore?.load()
    return bot
  }

  async function deliverWechatVisualMedia(
    bot: WeChatBot,
    userId: string,
    pkg: DeliveryPackage | null | undefined,
    inputImages?: readonly { path: string, name?: string }[],
    signal?: AbortSignal,
  ): Promise<{ sentPaths: string[], failedCount: number }> {
    const sentPaths: string[] = []
    let failedCount = 0

    if (pkg) {
      const imageFiles = collectNonCardDeliverableImageFiles(pkg, 3)
      for (const fileName of imageFiles) {
        if (signal?.aborted)
          return { sentPaths, failedCount }
        const file = await readDeliverableAsset(pkg.ticketId, fileName)
        if (!file || file.bytes.byteLength === 0)
          continue
        try {
          const sent = await bot.send(userId, { image: file.bytes })
          addOwnMessageId(sent.messageId)
        }
        catch (err) {
          failedCount++
          console.warn(`[wechat] deliverable image send failed (${fileName}):`, err instanceof Error ? err.message : String(err))
        }
      }
    }

    for (const img of (inputImages ?? []).slice(0, 2)) {
      if (signal?.aborted)
        return { sentPaths, failedCount }
      if (!img.path)
        continue
      const bytes = await readFile(img.path).catch(() => null)
      if (!bytes || bytes.byteLength === 0)
        continue
      try {
        const sent = await bot.send(userId, { image: bytes })
        addOwnMessageId(sent.messageId)
        sentPaths.push(img.path)
      }
      catch (err) {
        failedCount++
        console.warn(`[wechat] input image send failed (${img.name || img.path}):`, err instanceof Error ? err.message : String(err))
      }
    }

    return { sentPaths, failedCount }
  }

  async function deliverWechatVideoArtifacts(
    bot: WeChatBot,
    userId: string,
    pkg: DeliveryPackage,
    resultUrl?: string | null,
    signal?: AbortSignal,
  ): Promise<void> {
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
      if (fileStat.size > WECHAT_VIDEO_MAX_BYTES) {
        const sizeMb = (fileStat.size / (1024 * 1024)).toFixed(1)
        failures.push({
          title: video.title,
          fileName: video.fileName,
          reason: `${sizeMb} MB，超过 100 MB 上限`,
        })
        continue
      }
      const bytes = await readFile(fileStat.fullPath).catch(() => null)
      if (!bytes || bytes.byteLength === 0)
        continue
      const isMp4 = extname(video.fileName).toLowerCase() === '.mp4'
      if (isMp4) {
        try {
          const sent = await bot.send(userId, { video: bytes })
          addOwnMessageId(sent.messageId)
          continue
        }
        catch (err) {
          if (signal?.aborted)
            return
          console.warn(`[wechat] deliverable video send failed (${video.fileName}), falling back to file:`, err instanceof Error ? err.message : String(err))
        }
      }
      try {
        const sent = await sendAsWechatFile(bot, userId, bytes, video.fileName)
        addOwnMessageId(sent.messageId)
      }
      catch (err) {
        if (signal?.aborted)
          return
        console.warn(`[wechat] deliverable video file send failed (${video.fileName}):`, err instanceof Error ? err.message : String(err))
        failures.push({ title: video.title, fileName: video.fileName })
      }
    }

    if (failures.length > 0 && !signal?.aborted) {
      const fallbackText = formatDeliverableVideoFallbackText(failures, resultUrl)
      try {
        const sent = await bot.send(userId, fallbackText)
        addOwnMessageId(sent.messageId)
      }
      catch (err) {
        console.warn('[wechat] deliverable video fallback notice failed:', err instanceof Error ? err.message : String(err))
      }
    }
  }

  async function sendTextWithBot(
    bot: WeChatBot,
    request: ChatOutboundRequest,
    signal?: AbortSignal,
  ): Promise<ChatOutboundResult> {
    signal?.throwIfAborted()
    await stateStore.load()
    const activeToken = stateStore.getContextToken(request.chatId)
    if (!activeToken) {
      const stale = stateStore.getContextTokenEntry(request.chatId)
      if (stale)
        throw new Error('wechat_context_token_expired: 微信回复窗口（24 小时）已过期，请先在微信中向机器人发送一条消息')
      throw new Error(`wechat_context_token_missing: 缺少用户 ${request.chatId} 的会话上下文，请先在微信向机器人发一条消息`)
    }

    const text = formatOutboundText(request)
    try {
      const result = await bot.send(request.chatId, text)
      const remoteId = result.messageId?.trim() || `wechat:${randomUUID()}`
      addOwnMessageId(remoteId)
      const mediaPkg = request.kind === 'result'
        ? request.resultCard?.deliverables
        : request.visualPackage
      const inputImages = request.kind === 'result'
        ? request.resultCard?.inputImages
        : request.inputImages
      let sentImagePaths: string[] = []
      if (mediaPkg || inputImages?.length) {
        const outcome = await deliverWechatVisualMedia(bot, request.chatId, mediaPkg, inputImages, signal)
        sentImagePaths = outcome.sentPaths
        if (outcome.failedCount > 0 && request.resultCard?.resultUrl) {
          await bot.send(request.chatId, `部分图片（${outcome.failedCount} 张）发送失败，请前往结果页查看：${request.resultCard.resultUrl}`).catch(() => undefined)
        }
      }
      if (request.kind === 'result' && request.resultCard?.deliverables) {
        await deliverWechatVideoArtifacts(
          bot,
          request.chatId,
          request.resultCard.deliverables,
          request.resultCard.resultUrl,
          signal,
        )
      }
      void bot.stopTyping(request.chatId).catch(() => undefined)
      return {
        remoteId,
        ...(sentImagePaths.length > 0 ? { sentImagePaths } : {}),
      }
    }
    catch (error) {
      if (isWechatSessionExpiredError(error))
        activeRuntime?.markSessionExpired()
      throw formatWechatSendError(error)
    }
  }

  const driver: WechatDriver = {
    id: 'wechat',
    name: '微信',
    category: 'chat',
    credentialKeys: {
      appId: 'SUPERMESH_WECHAT_ACCOUNT_ID',
      appSecret: 'SUPERMESH_WECHAT_BOT_TOKEN',
    },
    facets: {
      auth: {
        modes: ['qr'],
        customHost: true,
        startQr(callbacks, qrOptions) {
          return startWechatQrBind(
            {
              onQr: callbacks.onQr,
              onScanned: callbacks.onScanned,
              onExpired: callbacks.onExpired,
              onFailure: callbacks.onFailure,
              onSuccess(creds) {
                void stateStore.resetForRelogin().catch(() => undefined).finally(() => {
                  callbacks.onSuccess({
                    appId: creds.accountId.trim(),
                    appSecret: creds.token.trim(),
                    ...(creds.baseUrl ? { domain: creds.baseUrl } : {}),
                  })
                })
              },
            },
            {
              ...(qrOptions?.signal ? { signal: qrOptions.signal } : {}),
              ...(qrOptions?.baseUrl ? { baseUrl: qrOptions.baseUrl } : {}),
              ...(options?.fetch ? { fetch: options.fetch } : {}),
            },
          )
        },
        resetSession: () => stateStore.clearSessionData(),
      },
      threading: {
        perMessageRoot: false,
        parseRef(refId: string) {
          if (refId.startsWith('dm:'))
            return { scope: 'direct', chatId: refId.slice(3) }
          return { scope: 'direct', chatId: refId }
        },
        formatDirectRef: chatId => `dm:${chatId}`,
        formatGroupRef: chatId => `group:${chatId}`,
        resolveThreadRef(message: ChatInboundMessage) {
          return {
            refId: `dm:${message.senderId}`,
            ...(message.chatTitle ? { title: message.chatTitle } : {}),
            ...(message.url ? { url: message.url } : {}),
          }
        },
      },
      quote: {},
      media: {
        async download(
          attachment: ChatAttachment,
          _credentials: ChatCredentials,
          signal?: AbortSignal,
        ): Promise<Uint8Array> {
          signal?.throwIfAborted()
          const descriptor = decodeWechatMediaKey(attachment.fileKey)
          if (!descriptor)
            throw new Error('wechat_attachment_descriptor_missing')
          const downloadPromise = downloader.download(descriptor.media, descriptor.aeskey)
          const buffer = signal
            ? await Promise.race([
                downloadPromise,
                new Promise<never>((_resolve, reject) => {
                  const onAbort = () => reject(signal.reason instanceof Error ? signal.reason : new Error('attachment_timeout'))
                  if (signal.aborted)
                    onAbort()
                  else
                    signal.addEventListener('abort', onAbort, { once: true })
                }),
              ])
            : await downloadPromise
          if (buffer.byteLength > CHAT_IMAGE_MAX_BYTES)
            throw new Error('attachment_too_large')
          return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
        },
      },
      proactive: {
        supported: false,
        note: '微信仅支持 24 小时会话上下文窗口内被动回复，超时需先由用户在微信发送消息激活上下文。',
      },
    },
    stateStore,

    async probe(credentials: ChatCredentials): Promise<ChatBotProfile> {
      const accountId = credentials.appId?.trim()
      const token = credentials.appSecret?.trim()
      if (!accountId || !token)
        throw new Error('WeChat bot accountId and token are required')
      const baseUrl = resolveBaseUrl(credentials)
      let parsed: URL
      try {
        parsed = new URL(baseUrl)
      }
      catch {
        throw new Error('Invalid WeChat iLink base URL')
      }
      if (parsed.protocol !== 'https:' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost')
        throw new Error('WeChat iLink base URL must use HTTPS')
      return {
        botId: accountId,
        botName: '微信 ClawBot',
      }
    },

    async connect(
      credentials: ChatCredentials,
      hooks: ChatDriverHooks,
      signal?: AbortSignal,
    ): Promise<ChatDriverHandle> {
      signal?.throwIfAborted()
      const accountId = credentials.appId.trim()
      const token = credentials.appSecret.trim()
      if (!accountId || !token)
        throw new Error('WeChat bot accountId and token are required')

      await stateStore.prepareForAccount(accountId)

      const lifecycleController = new AbortController()
      let stopped = false
      const baseUrl = resolveBaseUrl(credentials)
      const sdkCreds = toSdkCredentials(credentials)

      let statusState: ChatDriverStatus = {
        status: 'connecting',
        botId: accountId,
        botName: '微信 ClawBot',
        lastError: null,
      }

      const emitStatus = (patch: Partial<ChatDriverStatus>): void => {
        statusState = { ...statusState, ...patch }
        hooks.onStatusChange({ ...statusState })
      }

      const bot = new WeChatBot({
        storage: stateStore.createSdkStorage(sdkCreds),
        autoRelogin: false,
        logLevel: 'silent',
        baseUrl,
        signal: lifecycleController.signal,
        botAgent: 'dsh-supermesh/1.0',
        ...(options?.fetch ? { fetch: options.fetch } : {}),
      })

      await bot.login()

      const markSessionExpired = (): void => {
        if (stopped)
          return
        void stateStore.resetForRelogin().catch(() => undefined)
        emitStatus({
          status: 'error',
          lastError: '微信登录态已过期（ret=-14），请重新扫码登录',
        })
        bot.stop()
      }

      bot.onMessage(async (incoming) => {
        if (stopped)
          return
        if (incoming.userId && incoming._contextToken)
          await stateStore.setContextToken(incoming.userId, incoming._contextToken)

        const normalized = normalizeWechatMessage(incoming, {
          ownMessageIds,
          botAccountId: accountId,
        })
        if (!normalized)
          return
        if (stateStore.hasDelivered(normalized.messageId))
          return

        void bot.sendTyping(incoming.userId).catch(() => undefined)

        await hooks.onMessage(normalized)
        await stateStore.markDelivered(normalized.messageId)
      })

      let resolveStarted: (() => void) | null = null
      let rejectStarted: ((err: Error) => void) | null = null
      const startedPromise = new Promise<void>((resolve, reject) => {
        resolveStarted = resolve
        rejectStarted = reject
      })

      bot.on('poll:start', () => {
        if (stopped)
          return
        emitStatus({
          status: 'connected',
          botId: accountId,
          botName: statusState.botName ?? '微信 ClawBot',
          lastConnectedAt: new Date().toISOString(),
          lastError: null,
        })
        resolveStarted?.()
        resolveStarted = null
        rejectStarted = null
      })

      bot.on('poll:success', () => {
        if (stopped)
          return
        if (statusState.status !== 'connected' || statusState.lastError) {
          emitStatus({
            status: 'connected',
            lastConnectedAt: new Date().toISOString(),
            lastError: null,
          })
        }
      })

      bot.on('session:expired', () => {
        markSessionExpired()
      })

      bot.on('error', (error: unknown) => {
        if (stopped)
          return
        const message = error instanceof Error ? error.message : String(error)
        if (isWechatSessionExpiredError(error)) {
          markSessionExpired()
          return
        }
        emitStatus({
          status: statusState.status === 'connected' ? 'connecting' : statusState.status,
          lastError: message,
        })
      })

      const onExternalAbort = (): void => {
        lifecycleController.abort(signal?.reason)
        rejectStarted?.(signal?.reason instanceof Error ? signal.reason : new Error('WeChat bot connection aborted'))
        resolveStarted = null
        rejectStarted = null
      }
      signal?.addEventListener('abort', onExternalAbort, { once: true })

      const runPromise = bot.start()
      runPromise.catch((error: unknown) => {
        if (stopped)
          return
        const err = error instanceof Error ? error : new Error(String(error))
        if (rejectStarted) {
          rejectStarted(err)
          resolveStarted = null
          rejectStarted = null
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
        await stateStore.flush().catch(() => undefined)
        emitStatus({ status: 'disconnected' })
      }

      try {
        await startedPromise
      }
      catch (error) {
        await stopBot()
        throw error
      }

      activeRuntime = {
        accountId,
        token,
        baseUrl,
        bot,
        markSessionExpired,
      }

      return {
        stop: stopBot,
        status: () => ({ ...statusState }),
        send: (request, sendSignal) => sendTextWithBot(bot, request, sendSignal),
      }
    },

    async send(
      request: ChatOutboundRequest,
      credentials: ChatCredentials,
      signal?: AbortSignal,
    ): Promise<ChatOutboundResult> {
      const bot = await resolveBotForSend(credentials, signal)
      return sendTextWithBot(bot, request, signal)
    },

    async uploadMedia(
      uploadOptions: UploadOptions,
      credentials: ChatCredentials,
      signal?: AbortSignal,
    ): Promise<UploadResult> {
      signal?.throwIfAborted()
      const bot = await resolveBotForSend(credentials, signal)
      return bot.upload(uploadOptions)
    },

    async sendMedia(
      userId: string,
      content: SendContent,
      credentials: ChatCredentials,
      signal?: AbortSignal,
    ): Promise<ChatOutboundResult> {
      signal?.throwIfAborted()
      await stateStore.load()
      const activeToken = stateStore.getContextToken(userId)
      if (!activeToken)
        throw new Error('wechat_context_token_expired: 微信回复窗口（24 小时）已过期或缺少上下文')
      const bot = await resolveBotForSend(credentials, signal)
      try {
        const result = await bot.send(userId, content)
        const remoteId = result.messageId?.trim() || `wechat:${randomUUID()}`
        addOwnMessageId(remoteId)
        return { remoteId }
      }
      catch (error) {
        if (isWechatSessionExpiredError(error))
          activeRuntime?.markSessionExpired()
        throw formatWechatSendError(error)
      }
    },

    isGoneError: isWechatGoneError,
  }

  return driver
}

export const wechatDriver = createWechatDriver()
