import type { DeliverableVideoFailure } from '@/channel/chat/deliverable-media'
import type { FeishuSendResponse } from '@/channel/chat/providers/feishu/api'
import type { ChatCredentials, ChatResultCardData, ChatTicketImageRef } from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import {
  collectDeliverableImageFiles,
  collectDeliverableVideoFiles,
  formatDeliverableVideoFallbackText,
  isUploadableDeliverableImage,
  readDeliverableAsset,
  statDeliverableAsset,
} from '@/channel/chat/deliverable-media'
import {
  resolveFeishuBaseUrl,
  uploadFeishuFile,
  uploadFeishuImage,
} from '@/channel/chat/providers/feishu/api'

export const MAX_FEISHU_DELIVERABLE_IMAGES = 6
export const MAX_FEISHU_INPUT_IMAGES = 4
const FEISHU_IMAGE_CACHE_LIMIT = 256
const FEISHU_VIDEO_MAX_BYTES = 30 * 1024 * 1024

const feishuImageKeyCache = new Map<string, string>()
const feishuAskPreservedImages = new Map<string, Array<{ imageKey: string, caption?: string }>>()

function rememberImageKey(cacheKey: string, imageKey: string): void {
  if (feishuImageKeyCache.has(cacheKey)) {
    feishuImageKeyCache.delete(cacheKey)
  }
  else {
    while (feishuImageKeyCache.size >= FEISHU_IMAGE_CACHE_LIMIT) {
      const oldest = feishuImageKeyCache.keys().next().value
      if (oldest === undefined)
        break
      feishuImageKeyCache.delete(oldest)
    }
  }
  feishuImageKeyCache.set(cacheKey, imageKey)
}

export function rememberFeishuAskImages(
  askId: string,
  images: readonly { imageKey: string, caption?: string }[],
): void {
  const key = askId.trim()
  if (!key || !images.length)
    return
  if (feishuAskPreservedImages.has(key)) {
    feishuAskPreservedImages.delete(key)
  }
  else {
    while (feishuAskPreservedImages.size >= FEISHU_IMAGE_CACHE_LIMIT) {
      const oldest = feishuAskPreservedImages.keys().next().value
      if (oldest === undefined)
        break
      feishuAskPreservedImages.delete(oldest)
    }
  }
  feishuAskPreservedImages.set(key, [...images])
}

export function getFeishuAskImages(askId: string): Array<{ imageKey: string, caption?: string }> {
  return feishuAskPreservedImages.get(askId.trim()) ?? []
}

export async function prepareFeishuVisualMedia(
  credentials: ChatCredentials,
  pkg: DeliveryPackage | null | undefined,
  signal?: AbortSignal,
  existingKeys?: Record<string, string>,
): Promise<Record<string, string>> {
  const keys: Record<string, string> = { ...(existingKeys ?? {}) }
  if (!pkg)
    return keys
  const candidates = collectDeliverableImageFiles(pkg, MAX_FEISHU_DELIVERABLE_IMAGES, { includeExportedImage: false })
  if (candidates.length === 0)
    return keys

  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  const appId = credentials.appId.trim()

  for (const fileName of candidates) {
    if (signal?.aborted)
      break
    if (keys[fileName])
      continue
    const cacheKey = `${baseUrl}\0${appId}\0${pkg.ticketId}\0${fileName}`
    const cached = feishuImageKeyCache.get(cacheKey)
    if (cached) {
      keys[fileName] = cached
      continue
    }
    const file = await readDeliverableAsset(pkg.ticketId, fileName)
    if (!file || file.bytes.byteLength === 0)
      continue
    try {
      const imageKey = await uploadFeishuImage(credentials, file.bytes, signal, file.fileName)
      if (imageKey) {
        rememberImageKey(cacheKey, imageKey)
        keys[fileName] = imageKey
      }
    }
    catch (error) {
      console.warn(`[feishu] upload deliverable image failed (${fileName}):`, error instanceof Error ? error.message : String(error))
    }
  }

  return keys
}

export async function prepareFeishuInputImages(
  credentials: ChatCredentials,
  inputImages: readonly ChatTicketImageRef[] | undefined,
  signal?: AbortSignal,
  existingKeys?: Record<string, string>,
): Promise<Record<string, string>> {
  const keys: Record<string, string> = { ...(existingKeys ?? {}) }
  if (!inputImages?.length)
    return keys

  const baseUrl = resolveFeishuBaseUrl(credentials.domain)
  const appId = credentials.appId.trim()

  for (const item of inputImages.slice(0, MAX_FEISHU_INPUT_IMAGES)) {
    if (signal?.aborted)
      break
    if (!item.path || keys[item.path] || !isUploadableDeliverableImage(item.name || item.path))
      continue
    const cacheKey = `${baseUrl}\0${appId}\0input\0${item.path}`
    const cached = feishuImageKeyCache.get(cacheKey)
    if (cached) {
      keys[item.path] = cached
      continue
    }
    try {
      const bytes = await readFile(item.path)
      if (bytes.byteLength === 0)
        continue
      const imageKey = await uploadFeishuImage(credentials, bytes, signal, item.name || basename(item.path))
      if (imageKey) {
        rememberImageKey(cacheKey, imageKey)
        keys[item.path] = imageKey
      }
    }
    catch (error) {
      console.warn(`[feishu] upload input image failed (${item.name || item.path}):`, error instanceof Error ? error.message : String(error))
    }
  }

  return keys
}

export async function prepareFeishuDeliverableMedia(
  credentials: ChatCredentials,
  cardData: ChatResultCardData,
  signal?: AbortSignal,
): Promise<ChatResultCardData> {
  const [outputKeys, inputKeys] = await Promise.all([
    cardData.deliverables
      ? prepareFeishuVisualMedia(credentials, cardData.deliverables, signal, cardData.feishuImageKeys)
      : Promise.resolve(cardData.feishuImageKeys ?? {}),
    cardData.inputImages?.length
      ? prepareFeishuInputImages(credentials, cardData.inputImages, signal, cardData.feishuInputImageKeys)
      : Promise.resolve(cardData.feishuInputImageKeys ?? {}),
  ])
  const next: ChatResultCardData = { ...cardData }
  if (Object.keys(outputKeys).length > 0)
    next.feishuImageKeys = outputKeys
  if (Object.keys(inputKeys).length > 0)
    next.feishuInputImageKeys = inputKeys
  return next
}

export async function deliverFeishuVideoArtifacts(options: {
  credentials: ChatCredentials
  pkg: DeliveryPackage
  resultUrl?: string | null
  inboxId: string
  sendMedia: (fileKey: string, inboxKey: string) => Promise<FeishuSendResponse>
  sendFile: (fileKey: string, inboxKey: string) => Promise<FeishuSendResponse>
  sendText: (text: string, inboxKey: string) => Promise<FeishuSendResponse>
  onSent?: (messageId: string) => void
  signal?: AbortSignal
}): Promise<void> {
  if (options.signal?.aborted)
    return
  const videos = collectDeliverableVideoFiles(options.pkg)
  if (videos.length === 0)
    return

  const failures: DeliverableVideoFailure[] = []
  for (const [index, video] of videos.entries()) {
    if (options.signal?.aborted)
      return
    const fileStat = await statDeliverableAsset(options.pkg.ticketId, video.fileName)
    if (!fileStat)
      continue
    if (fileStat.size > FEISHU_VIDEO_MAX_BYTES) {
      const sizeMb = (fileStat.size / (1024 * 1024)).toFixed(1)
      failures.push({
        title: video.title,
        fileName: video.fileName,
        reason: `${sizeMb} MB，超过 30 MB 上限`,
      })
      continue
    }
    const bytes = await readFile(fileStat.fullPath).catch(() => null)
    if (!bytes || bytes.byteLength === 0)
      continue
    const isMp4 = extname(video.fileName).toLowerCase() === '.mp4'
    if (isMp4) {
      try {
        const fileKey = await uploadFeishuFile(
          options.credentials,
          { fileName: video.fileName, data: bytes, fileType: 'mp4' },
          options.signal,
        )
        const sent = await options.sendMedia(fileKey, `${options.inboxId}:video:${index}`)
        options.onSent?.(sent.messageId)
        continue
      }
      catch (error) {
        if (options.signal?.aborted)
          return
        console.warn(`[feishu] deliverable video media send failed (${video.fileName}), falling back to file:`, error instanceof Error ? error.message : String(error))
      }
    }
    try {
      const fileKey = await uploadFeishuFile(
        options.credentials,
        { fileName: video.fileName, data: bytes, fileType: 'stream' },
        options.signal,
      )
      const inboxKey = isMp4 ? `${options.inboxId}:video:${index}:file` : `${options.inboxId}:video:${index}`
      const sent = await options.sendFile(fileKey, inboxKey)
      options.onSent?.(sent.messageId)
    }
    catch (error) {
      if (options.signal?.aborted)
        return
      console.warn(`[feishu] deliverable video send failed (${video.fileName}):`, error instanceof Error ? error.message : String(error))
      failures.push({ title: video.title, fileName: video.fileName })
    }
  }

  if (failures.length > 0 && !options.signal?.aborted) {
    const fallbackText = formatDeliverableVideoFallbackText(failures, options.resultUrl)
    try {
      const sent = await options.sendText(fallbackText, `${options.inboxId}:video:fallback`)
      options.onSent?.(sent.messageId)
    }
    catch (error) {
      console.warn(`[feishu] deliverable video fallback notice failed:`, error instanceof Error ? error.message : String(error))
    }
  }
}
