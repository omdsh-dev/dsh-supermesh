import type { ChatAttachment, ChatAttachmentRecord } from '@/channel/chat/types'
import type { ChatChannelId } from '@/types/chat'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { DSH_PLUGIN_HOME } from '@/config/paths'

export const CHAT_IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const CHAT_IMAGE_TIMEOUT_MS = 15_000
export const CHAT_FILE_MAX_BYTES = 25 * 1024 * 1024
export const CHAT_FILE_TIMEOUT_MS = 30_000
export const CHAT_FILE_PREVIEW_CHARS = 3_000

const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*]/
const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
const SAFE_EXTENSION_RE = /^\.[A-Z0-9]{1,16}$/i
const DISPLAY_FILENAME_MAX_LENGTH = 160
const SAFE_EXT_RE = /^\.[a-z0-9]{1,10}$/i
const TEXT_PREVIEW_EXTENSIONS = new Set([
  '.txt',
  '.log',
  '.md',
  '.markdown',
  '.json',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.yaml',
  '.yml',
  '.csv',
  '.xml',
  '.ini',
  '.conf',
  '.sh',
  '.sql',
  '.html',
  '.css',
])

export interface LandedChatFile {
  localPath: string
  fileName: string
  originalName: string
  size: number
  sha256Prefix: string
  textPreview?: string
}

export interface SniffedImageFormat {
  mimeType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'
  ext: '.png' | '.jpg' | '.gif' | '.webp'
}

export interface LandedChatImage {
  localPath: string
  fileName: string
  mimeType: SniffedImageFormat['mimeType']
  size: number
  sha256Prefix: string
}

export interface LandChatImagesOptions {
  channelId: ChatChannelId
  attachments: readonly ChatAttachment[]
  uploadDir?: string
  maxBytes?: number
  timeoutMs?: number
  downloadAttachment?: (
    attachment: ChatAttachment,
    signal: AbortSignal,
  ) => Promise<Uint8Array | ArrayBuffer | { data: Uint8Array, mimeType?: string }>
  signal?: AbortSignal
}

export interface FailedChatImage {
  fileName?: string
  error: string
}

export interface LandedChatAttachments {
  images: LandedChatImage[]
  files: ChatAttachmentRecord[]
  imageErrors?: FailedChatImage[]
}

export interface LandChatAttachmentsOptions {
  channelId: ChatChannelId
  attachments: readonly ChatAttachment[]
  uploadDir?: string
  maxImageBytes?: number
  maxFileBytes?: number
  timeoutMs?: number
  downloadAttachment?: LandChatImagesOptions['downloadAttachment']
  signal?: AbortSignal
}

interface AttachmentDownloadContext {
  dir: string
  maxBytes: number
  timeoutMs: number
  downloadAttachment?: LandChatImagesOptions['downloadAttachment']
  signal?: AbortSignal
}

export function sniffImageMagicBytes(bytes: Uint8Array): SniffedImageFormat | null {
  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4E
    && bytes[3] === 0x47
    && bytes[4] === 0x0D
    && bytes[5] === 0x0A
    && bytes[6] === 0x1A
    && bytes[7] === 0x0A
  ) {
    return { mimeType: 'image/png', ext: '.png' }
  }

  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF)
    return { mimeType: 'image/jpeg', ext: '.jpg' }

  if (
    bytes.length >= 6
    && bytes[0] === 0x47
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x38
    && (bytes[4] === 0x37 || bytes[4] === 0x39)
    && bytes[5] === 0x61
  ) {
    return { mimeType: 'image/gif', ext: '.gif' }
  }

  if (
    bytes.length >= 12
    && bytes[0] === 0x52
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x46
    && bytes[8] === 0x57
    && bytes[9] === 0x45
    && bytes[10] === 0x42
    && bytes[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: '.webp' }
  }

  return null
}

function toUint8Array(payload: Uint8Array | ArrayBuffer | { data: Uint8Array, mimeType?: string }): Uint8Array {
  if (payload instanceof Uint8Array)
    return payload
  if (payload instanceof ArrayBuffer)
    return new Uint8Array(payload)
  return payload.data
}

function raceWithSignal<T>(task: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted)
    return Promise.reject(signal.reason instanceof Error ? signal.reason : new Error('aborted'))
  return new Promise<T>((resolveTask, rejectTask) => {
    const onAbort = (): void => rejectTask(signal.reason instanceof Error ? signal.reason : new Error('aborted'))
    signal.addEventListener('abort', onAbort, { once: true })
    task.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolveTask(value)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        rejectTask(error)
      },
    )
  })
}

async function fetchAttachmentFromUrl(url: string, maxBytes: number, signal: AbortSignal): Promise<Uint8Array> {
  let parsed: URL
  try {
    parsed = new URL(url)
  }
  catch {
    throw new Error('invalid_attachment_url')
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password)
    throw new Error('invalid_attachment_url')

  const response = await fetch(parsed, { signal, redirect: 'follow' })
  if (!response.ok)
    throw new Error(`attachment_http_${response.status}`)

  const declaredLength = response.headers.get('content-length')
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength)
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes)
      throw new Error('attachment_too_large')
  }

  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer())
    if (buffer.byteLength > maxBytes)
      throw new Error('attachment_too_large')
    return buffer
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done)
        break
      if (value) {
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined)
          throw new Error('attachment_too_large')
        }
        chunks.push(value)
      }
    }
  }
  finally {
    reader.releaseLock()
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

async function downloadAttachmentBytes(
  attachment: ChatAttachment,
  context: Pick<AttachmentDownloadContext, 'maxBytes' | 'downloadAttachment'>,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (context.downloadAttachment && (attachment.fileKey || !attachment.url)) {
    const payload = await raceWithSignal(Promise.resolve(context.downloadAttachment(attachment, signal)), signal)
    return toUint8Array(payload)
  }
  if (attachment.url)
    return fetchAttachmentFromUrl(attachment.url, context.maxBytes, signal)
  if (context.downloadAttachment) {
    const payload = await raceWithSignal(Promise.resolve(context.downloadAttachment(attachment, signal)), signal)
    return toUint8Array(payload)
  }
  throw new Error('attachment_missing_source')
}

async function persistAttachmentFile(dir: string, fileName: string, bytes: Uint8Array): Promise<string> {
  await mkdir(dir, { recursive: true })
  const root = resolve(dir)
  const targetPath = resolve(root, fileName)
  if (targetPath === root || !targetPath.startsWith(`${root}${sep}`))
    throw new Error('invalid_attachment_filename')
  if (existsSync(targetPath))
    return targetPath

  const tempPath = resolve(root, `.tmp-${randomUUID()}-${fileName}`)
  try {
    await writeFile(tempPath, bytes)
    await rename(tempPath, targetPath)
  }
  catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined)
    if (existsSync(targetPath))
      return targetPath
    throw error
  }
  return targetPath
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7F)
      return true
  }
  return false
}

function stripControlChars(value: string): string {
  let result = ''
  for (const char of value) {
    const code = char.charCodeAt(0)
    result += code < 0x20 || code === 0x7F ? ' ' : char
  }
  return result
}

function sanitizeDisplayName(value: string | undefined): string {
  if (!value)
    return ''
  return stripControlChars(value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, DISPLAY_FILENAME_MAX_LENGTH)
}

function validateAttachmentFileName(raw: string | undefined): { ok: true, name?: string } | { ok: false, displayName: string } {
  const trimmed = raw?.trim() ?? ''
  if (!trimmed)
    return { ok: true }
  const displayName = sanitizeDisplayName(trimmed)
  if (
    hasControlChars(trimmed)
    || INVALID_FILENAME_CHARS_RE.test(trimmed)
    || trimmed === '.'
    || trimmed === '..'
    || /[. ]$/.test(trimmed)
    || WINDOWS_RESERVED_NAME_RE.test(trimmed)
  ) {
    return { ok: false, displayName: displayName || '未命名文件' }
  }
  return { ok: true, name: trimmed }
}

function normalizeRecordKind(kind: ChatAttachment['kind']): ChatAttachmentRecord['kind'] {
  return kind === 'audio' || kind === 'video' ? kind : 'file'
}

function fallbackFileName(kind: ChatAttachmentRecord['kind']): string {
  if (kind === 'audio')
    return 'voice.silk'
  if (kind === 'video')
    return 'video.mp4'
  return 'attachment.bin'
}

function buildLocalFileName(originalName: string | undefined, kind: ChatAttachmentRecord['kind']): string {
  if (!originalName)
    return fallbackFileName(kind)
  const rawExt = extname(originalName)
  const safeExt = SAFE_EXTENSION_RE.test(rawExt) ? rawExt : ''
  const base = safeExt ? originalName.slice(0, -safeExt.length) : originalName
  const stem = [...base].slice(0, 80).join('') || 'attachment'
  return `${stem}${safeExt}`
}

function classifyDownloadFailure(error: unknown, timeoutSignal: AbortSignal): string {
  if (timeoutSignal.aborted || (error instanceof Error && error.name === 'TimeoutError'))
    return 'attachment_timeout'
  const message = error instanceof Error ? error.message : ''
  if (
    message === 'attachment_too_large'
    || message === 'attachment_timeout'
    || message === 'attachment_missing_source'
    || message === 'attachment_empty'
    || message === 'invalid_attachment_url'
    || /^attachment_http_\d+$/.test(message)
  ) {
    return message
  }
  return 'attachment_download_failed'
}

async function landImageAttachment(
  attachment: ChatAttachment,
  context: AttachmentDownloadContext,
): Promise<{ ok: true, image: LandedChatImage } | { ok: false, error: string }> {
  if (attachment.size !== undefined && attachment.size > context.maxBytes)
    return { ok: false, error: 'attachment_too_large' }

  const timeoutSignal = AbortSignal.timeout(context.timeoutMs)
  const combinedSignal = context.signal ? AbortSignal.any([context.signal, timeoutSignal]) : timeoutSignal

  try {
    const bytes = await downloadAttachmentBytes(attachment, context, combinedSignal)
    if (bytes.byteLength === 0)
      return { ok: false, error: 'attachment_empty' }
    if (bytes.byteLength > context.maxBytes)
      return { ok: false, error: 'attachment_too_large' }

    const sniffed = sniffImageMagicBytes(bytes)
    if (!sniffed)
      return { ok: false, error: 'unsupported_image_format' }

    const sha256Prefix = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
    const fileName = `${sha256Prefix}${sniffed.ext}`
    const localPath = await persistAttachmentFile(context.dir, fileName, bytes)
    return {
      ok: true,
      image: {
        localPath,
        fileName,
        mimeType: sniffed.mimeType,
        size: bytes.byteLength,
        sha256Prefix,
      },
    }
  }
  catch (error) {
    if (context.signal?.aborted)
      throw error
    return { ok: false, error: classifyDownloadFailure(error, timeoutSignal) }
  }
}

async function landFileAttachment(
  attachment: ChatAttachment,
  context: AttachmentDownloadContext,
): Promise<ChatAttachmentRecord> {
  const kind = normalizeRecordKind(attachment.kind)
  const mimeType = typeof attachment.mimeType === 'string' && attachment.mimeType.trim() ? attachment.mimeType.trim() : undefined
  const declaredSize = typeof attachment.size === 'number' && Number.isFinite(attachment.size) && attachment.size >= 0
    ? attachment.size
    : undefined
  const baseFields = {
    kind,
    ...(mimeType ? { mimeType } : {}),
    ...(declaredSize !== undefined ? { size: declaredSize } : {}),
  }
  const validation = validateAttachmentFileName(attachment.fileName)
  if (!validation.ok)
    return { ...baseFields, fileName: validation.displayName, error: 'invalid_attachment_filename' }

  const displayName = validation.name ?? fallbackFileName(kind)
  const baseRecord: ChatAttachmentRecord = { ...baseFields, fileName: displayName }
  if (declaredSize !== undefined && declaredSize > context.maxBytes)
    return { ...baseRecord, error: 'attachment_too_large' }

  const timeoutSignal = AbortSignal.timeout(context.timeoutMs)
  const combinedSignal = context.signal ? AbortSignal.any([context.signal, timeoutSignal]) : timeoutSignal

  try {
    const bytes = await downloadAttachmentBytes(attachment, context, combinedSignal)
    if (bytes.byteLength === 0)
      return { ...baseRecord, error: 'attachment_empty' }
    if (bytes.byteLength > context.maxBytes)
      return { ...baseRecord, error: 'attachment_too_large' }

    const sha256Prefix = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
    const localFileName = buildLocalFileName(validation.name, kind)
    let localPath: string
    try {
      localPath = await persistAttachmentFile(join(context.dir, sha256Prefix), localFileName, bytes)
    }
    catch {
      return { ...baseRecord, error: 'attachment_persist_failed' }
    }
    return { ...baseRecord, size: bytes.byteLength, localPath }
  }
  catch (error) {
    if (context.signal?.aborted)
      throw error
    return { ...baseRecord, error: classifyDownloadFailure(error, timeoutSignal) }
  }
}

export async function landChatAttachments(options: LandChatAttachmentsOptions): Promise<LandedChatAttachments> {
  const dir = options.uploadDir ?? join(DSH_PLUGIN_HOME, 'uploads', options.channelId)
  const maxImageBytes = options.maxImageBytes ?? CHAT_IMAGE_MAX_BYTES
  const maxFileBytes = options.maxFileBytes ?? CHAT_FILE_MAX_BYTES
  const images: LandedChatImage[] = []
  const files: ChatAttachmentRecord[] = []
  const imageErrors: FailedChatImage[] = []

  for (const attachment of options.attachments) {
    options.signal?.throwIfAborted()
    if (attachment.kind === 'image') {
      const outcome = await landImageAttachment(attachment, {
        dir,
        maxBytes: maxImageBytes,
        timeoutMs: options.timeoutMs ?? CHAT_IMAGE_TIMEOUT_MS,
        downloadAttachment: options.downloadAttachment,
        signal: options.signal,
      })
      if (outcome.ok)
        images.push(outcome.image)
      else
        imageErrors.push({ ...(attachment.fileName ? { fileName: attachment.fileName } : {}), error: outcome.error })
      continue
    }
    files.push(await landFileAttachment(attachment, {
      dir,
      maxBytes: maxFileBytes,
      timeoutMs: options.timeoutMs ?? CHAT_FILE_TIMEOUT_MS,
      downloadAttachment: options.downloadAttachment,
      signal: options.signal,
    }))
  }

  return { images, files, ...(imageErrors.length ? { imageErrors } : {}) }
}

export async function landChatImages(options: LandChatImagesOptions): Promise<LandedChatImage[]> {
  const images = options.attachments.filter(item => item.kind === 'image')
  if (images.length === 0)
    return []

  const dir = options.uploadDir ?? join(DSH_PLUGIN_HOME, 'uploads', options.channelId)
  const maxBytes = options.maxBytes ?? CHAT_IMAGE_MAX_BYTES
  const timeoutMs = options.timeoutMs ?? CHAT_IMAGE_TIMEOUT_MS
  const landed: LandedChatImage[] = []

  for (const attachment of images) {
    options.signal?.throwIfAborted()
    const outcome = await landImageAttachment(attachment, {
      dir,
      maxBytes,
      timeoutMs,
      downloadAttachment: options.downloadAttachment,
      signal: options.signal,
    })
    if (outcome.ok)
      landed.push(outcome.image)
  }

  return landed
}

export function formatLandedImageLines(paths: readonly string[]): string {
  return paths.map(path => `[图片附件: ${path}]`).join('\n')
}

export function formatFailedImageLines(errors: readonly FailedChatImage[] | undefined): string {
  if (!errors?.length)
    return ''
  return errors.map((item) => {
    const label = item.fileName ? `${sanitizeDisplayName(item.fileName)} ` : ''
    const reason = item.error === 'unsupported_image_format'
      ? '不支持的图片格式'
      : formatAttachmentFailureReason(item.error)
    return `[图片附件下载失败: ${label}（${reason}）]`
  }).join('\n')
}

function attachmentKindLabel(kind: ChatAttachmentRecord['kind'], landed: boolean): string {
  if (kind === 'audio')
    return landed ? '语音附件' : '语音'
  if (kind === 'video')
    return landed ? '视频附件' : '视频'
  return landed ? '文件附件' : '文件'
}

export function formatAttachmentFailureReason(error: string | undefined): string {
  if (!error)
    return ''
  switch (error) {
    case 'attachment_too_large':
      return '超过大小上限'
    case 'attachment_timeout':
      return '下载超时'
    case 'attachment_empty':
      return '空响应'
    case 'attachment_missing_source':
      return '缺少下载地址'
    case 'invalid_attachment_url':
      return '下载地址非法'
    case 'attachment_persist_failed':
      return '本地保存失败'
    case 'attachment_download_failed':
      return '网络请求失败'
    default:
      if (error.startsWith('attachment_http_'))
        return `HTTP ${error.slice('attachment_http_'.length)}`
      return '下载失败'
  }
}

export function formatAttachmentLine(record: ChatAttachmentRecord): string {
  if (record.localPath)
    return `[${attachmentKindLabel(record.kind, true)}: ${record.localPath}]`
  const name = sanitizeDisplayName(record.fileName) || '未命名文件'
  const reason = formatAttachmentFailureReason(record.error)
  if (record.error === 'invalid_attachment_filename')
    return `[${attachmentKindLabel(record.kind, false)}: ${name}（文件名非法）]`
  return `[${attachmentKindLabel(record.kind, false)}: ${name}（下载失败${reason ? `：${reason}` : ''}）]`
}

export function formatAttachmentLines(records: readonly ChatAttachmentRecord[] | undefined): string {
  if (!records?.length)
    return ''
  return records.map(formatAttachmentLine).join('\n')
}

export function formatAttachmentPreview(records: readonly ChatAttachmentRecord[] | undefined, imageCount = 0): string {
  if (imageCount > 0)
    return `[图片x${imageCount}]`
  if (!records?.length)
    return ''
  const first = records[0]!
  if (first.localPath)
    return `[${attachmentKindLabel(first.kind, true)}x${records.length}]`
  return sanitizeDisplayName(formatAttachmentLine(first)).slice(0, 140)
}

function isLikelyTextBytes(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.byteLength, 4096)
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0)
      return false
  }
  return true
}

export async function landChatFiles(options: LandChatImagesOptions): Promise<LandedChatFile[]> {
  const files = options.attachments.filter(item => item.kind === 'file')
  if (files.length === 0)
    return []

  const dir = options.uploadDir ?? join(DSH_PLUGIN_HOME, 'uploads', options.channelId)
  const maxBytes = options.maxBytes ?? CHAT_FILE_MAX_BYTES
  const timeoutMs = options.timeoutMs ?? CHAT_FILE_TIMEOUT_MS
  const landed: LandedChatFile[] = []

  for (const attachment of files) {
    options.signal?.throwIfAborted()
    if (attachment.size !== undefined && attachment.size > maxBytes)
      continue

    const timeoutSignal = AbortSignal.timeout(timeoutMs)
    const combinedSignal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal

    try {
      let bytes: Uint8Array
      if (options.downloadAttachment && (attachment.fileKey || !attachment.url)) {
        bytes = toUint8Array(await options.downloadAttachment(attachment, combinedSignal))
      }
      else if (attachment.url) {
        bytes = await fetchAttachmentFromUrl(attachment.url, maxBytes, combinedSignal)
      }
      else if (options.downloadAttachment) {
        bytes = toUint8Array(await options.downloadAttachment(attachment, combinedSignal))
      }
      else {
        continue
      }

      if (bytes.byteLength === 0 || bytes.byteLength > maxBytes)
        continue

      const originalName = attachment.fileName?.trim() || 'attachment.bin'
      const rawExt = extname(originalName).toLowerCase()
      const safeExt = SAFE_EXT_RE.test(rawExt) ? rawExt : '.bin'
      const sha256Prefix = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
      const fileName = `${sha256Prefix}${safeExt}`
      const localPath = await persistAttachmentFile(dir, fileName, bytes)

      let textPreview: string | undefined
      if (TEXT_PREVIEW_EXTENSIONS.has(safeExt) && isLikelyTextBytes(bytes)) {
        const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim()
        if (decoded) {
          textPreview = decoded.length > CHAT_FILE_PREVIEW_CHARS
            ? `${decoded.slice(0, CHAT_FILE_PREVIEW_CHARS)}\n…（文件内容已截断，完整内容请读取本地路径）`
            : decoded
        }
      }

      landed.push({
        localPath,
        fileName,
        originalName,
        size: bytes.byteLength,
        sha256Prefix,
        ...(textPreview ? { textPreview } : {}),
      })
    }
    catch (error) {
      if (options.signal?.aborted)
        throw error
    }
  }

  return landed
}

export function formatLandedFileLines(files: readonly LandedChatFile[]): string {
  return files
    .map((file) => {
      const header = `[文件附件: ${file.originalName} (${file.localPath})]`
      if (!file.textPreview)
        return header
      return `${header}\n\`\`\`\n${file.textPreview}\n\`\`\``
    })
    .join('\n')
}
