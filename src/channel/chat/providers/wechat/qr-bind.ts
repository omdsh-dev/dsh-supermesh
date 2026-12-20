import type { Credentials, FetchFunction } from '@wechatbot/wechatbot'
import { Buffer } from 'node:buffer'
import { MemoryStorage, WeChatBot } from '@wechatbot/wechatbot'
import { toString as qrToString } from 'qrcode'

export interface WechatQrBindInfo {
  qrUrl: string
  qrCodeDataUrl: string
}

export interface WechatQrBindCallbacks {
  onQr: (info: WechatQrBindInfo) => void
  onScanned?: () => void
  onSuccess: (creds: Credentials) => void
  onExpired?: () => void
  onFailure: (error: Error) => void
}

export interface WechatQrBindOptions {
  signal?: AbortSignal
  baseUrl?: string
  fetch?: FetchFunction
}

export async function renderWechatQrSvgDataUrl(url: string): Promise<string> {
  const trimmed = url.trim()
  if (!trimmed)
    throw new Error('QR URL must not be empty')
  const svg = await qrToString(trimmed, {
    type: 'svg',
    margin: 1,
    width: 240,
  })
  if (typeof svg !== 'string' || !svg.trimStart().startsWith('<svg'))
    throw new Error('Failed to render QR SVG')
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
}

export function startWechatQrBind(
  callbacks: WechatQrBindCallbacks,
  options?: WechatQrBindOptions,
): () => void {
  const controller = new AbortController()
  let cancelled = false
  let qrSeq = 0

  const cancel = (): void => {
    if (cancelled)
      return
    cancelled = true
    controller.abort()
  }

  const externalSignal = options?.signal
  if (externalSignal?.aborted) {
    cancelled = true
    return cancel
  }

  const onExternalAbort = (): void => {
    cancel()
  }
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true })

  const bot = new WeChatBot({
    storage: new MemoryStorage(),
    autoRelogin: false,
    logLevel: 'silent',
    signal: controller.signal,
    botAgent: 'dsh-supermesh/1.0',
    ...(options?.baseUrl ? { baseUrl: options.baseUrl } : {}),
    ...(options?.fetch ? { fetch: options.fetch } : {}),
  })

  void bot.login({
    force: true,
    callbacks: {
      onQrUrl: async (qrUrl: string) => {
        if (cancelled)
          return
        const seq = ++qrSeq
        const qrCodeDataUrl = await renderWechatQrSvgDataUrl(qrUrl)
        if (cancelled || seq !== qrSeq)
          return
        callbacks.onQr({ qrUrl, qrCodeDataUrl })
      },
      onScanned: () => {
        if (cancelled)
          return
        callbacks.onScanned?.()
      },
      onExpired: () => {
        if (cancelled)
          return
        callbacks.onExpired?.()
      },
      onVerifyCode: () => {
        throw new Error('wechat_verify_code_required')
      },
    },
  }).then((creds) => {
    externalSignal?.removeEventListener('abort', onExternalAbort)
    if (cancelled)
      return
    callbacks.onSuccess(creds)
  }).catch((error: unknown) => {
    externalSignal?.removeEventListener('abort', onExternalAbort)
    if (cancelled)
      return
    const err = error instanceof Error ? error : new Error(String(error))
    if (err.message.toLowerCase().includes('expired')) {
      callbacks.onFailure(new Error('qr_expired'))
      return
    }
    callbacks.onFailure(err)
  })

  return () => {
    externalSignal?.removeEventListener('abort', onExternalAbort)
    cancel()
    bot.stop()
  }
}
