import type { ChatCredentials, ChatResultCardData } from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import type { ChatChannelId } from '@/types/chat'
import {
  collectDeliverableImageFiles,
  readDeliverableAsset,
} from '@/channel/chat/deliverable-media'
import {
  resolveFeishuBaseUrl,
  uploadFeishuImage,
} from '@/channel/chat/providers/feishu/api'

export const MAX_FEISHU_DELIVERABLE_IMAGES = 6
const FEISHU_IMAGE_CACHE_LIMIT = 256

const feishuImageKeyCache = new Map<string, string>()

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
      const imageKey = await uploadFeishuImage(credentials, file.bytes, signal)
      if (imageKey) {
        rememberImageKey(cacheKey, imageKey)
        keys[fileName] = imageKey
      }
    }
    catch {}
  }

  return keys
}

export async function prepareFeishuDeliverableMedia(
  credentials: ChatCredentials,
  cardData: ChatResultCardData,
  signal?: AbortSignal,
): Promise<ChatResultCardData> {
  if (!cardData.deliverables)
    return cardData
  const keys = await prepareFeishuVisualMedia(
    credentials,
    cardData.deliverables,
    signal,
    cardData.feishuImageKeys,
  )
  return Object.keys(keys).length > 0
    ? { ...cardData, feishuImageKeys: keys }
    : cardData
}

export interface FeishuDeliverablePdfTarget {
  channelId?: ChatChannelId
  chatId?: string
  replyToMessageId?: string
  replyInThread?: boolean
}

export async function deliverFeishuVisualPdfs(
  _credentials: ChatCredentials,
  _target: FeishuDeliverablePdfTarget,
  _pkg: DeliveryPackage | null | undefined,
  _options?: {
    signal?: AbortSignal
    onMessageSent?: (messageId: string) => void
  },
): Promise<string[]> {
  return []
}

export async function deliverFeishuDeliverablePdfs(
  _credentials: ChatCredentials,
  _target: FeishuDeliverablePdfTarget,
  _cardData: ChatResultCardData,
  _options?: {
    signal?: AbortSignal
    onMessageSent?: (messageId: string) => void
  },
): Promise<string[]> {
  return []
}
