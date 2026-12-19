import { Buffer } from 'node:buffer'
import { startQrConnect } from '@tencent-connect/qqbot-connector'
import { toString as qrToString } from 'qrcode'

export interface QqQrBindInfo {
  qrUrl: string
  qrCodeDataUrl: string
}

export interface QqQrBindCredentials {
  appId: string
  appSecret: string
  userOpenid?: string
}

export interface QqQrBindCallbacks {
  onQr: (info: QqQrBindInfo) => void
  onSuccess: (creds: QqQrBindCredentials) => void
  onExpired: () => void
  onFailure: (error: Error) => void
}

export async function renderQrSvgDataUrl(url: string): Promise<string> {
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

export function startQqQrBind(callbacks: QqQrBindCallbacks, signal?: AbortSignal): () => void {
  const controller = new AbortController()
  let cancelled = false
  let qrSeq = 0

  const cancel = (): void => {
    if (cancelled)
      return
    cancelled = true
    controller.abort()
  }

  if (signal?.aborted) {
    cancelled = true
    return cancel
  }

  const onExternalAbort = (): void => {
    cancel()
  }
  signal?.addEventListener('abort', onExternalAbort, { once: true })

  const disposeConnector = startQrConnect(
    {
      onQrDisplayed: (qrUrl: string) => {
        if (cancelled)
          return
        const seq = ++qrSeq
        renderQrSvgDataUrl(qrUrl)
          .then((qrCodeDataUrl) => {
            if (cancelled || seq !== qrSeq)
              return
            callbacks.onQr({ qrUrl, qrCodeDataUrl })
          })
          .catch((error: unknown) => {
            if (cancelled || seq !== qrSeq)
              return
            callbacks.onFailure(error instanceof Error ? error : new Error(String(error)))
          })
      },
      onQrExpired: () => {
        if (cancelled)
          return
        callbacks.onExpired()
      },
      onSuccess: (list) => {
        signal?.removeEventListener('abort', onExternalAbort)
        if (cancelled)
          return
        const cred = list[0]
        if (!cred?.appId || !cred?.appSecret) {
          callbacks.onFailure(new Error('QQ QR bind returned empty credentials'))
          return
        }
        callbacks.onSuccess({
          appId: cred.appId,
          appSecret: cred.appSecret,
          ...(cred.userOpenid ? { userOpenid: cred.userOpenid } : {}),
        })
      },
      onFailure: (error) => {
        signal?.removeEventListener('abort', onExternalAbort)
        if (cancelled)
          return
        callbacks.onFailure(error instanceof Error ? error : new Error(String(error)))
      },
    },
    {
      displayQrCodeToConsole: false,
      signal: controller.signal,
      source: 'dsh-supermesh',
    },
  )

  return () => {
    signal?.removeEventListener('abort', onExternalAbort)
    cancel()
    disposeConnector()
  }
}
