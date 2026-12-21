import type { ChatCredentials, ChatResultCardData, ChatTicketImageRef } from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import {
  collectDeliverableImageFiles,
  isUploadableDeliverableImage,
  readDeliverableAsset,
} from '@/channel/chat/deliverable-media'
import {
  resolveFeishuBaseUrl,
  uploadFeishuImage,
} from '@/channel/chat/providers/feishu/api'

export const MAX_FEISHU_DELIVERABLE_IMAGES = 6
export const MAX_FEISHU_INPUT_IMAGES = 4
const FEISHU_IMAGE_CACHE_LIMIT = 256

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
