import type { Selectable } from 'kysely'
import type { Buffer } from 'node:buffer'
import type { DB, TicketMediaRole } from '@/database/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import { access, readFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { DSH_PLUGIN_HOME, ticketArtifactsDir } from '@/config/paths'
import { db } from '@/database'
import { defineService } from '@/utils/service'

const IMAGE_LINE_RE = /\[图片附件:([^\]]+)\]/g
const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
}
const UPLOADS_ROOT = resolve(join(DSH_PLUGIN_HOME, 'uploads'))

function isSafeSegment(value: string): boolean {
  const trimmed = value.trim()
  return Boolean(trimmed) && trimmed !== '.' && trimmed !== '..' && !/[/\\\0]/.test(trimmed)
}

function mimeForImagePath(filePath: string): string | null {
  return IMAGE_MIME_BY_EXT[extname(filePath).toLowerCase()] ?? null
}

async function fileExists(filePath: string): Promise<boolean> {
  return access(filePath).then(() => true, () => false)
}

export function extractImagePathsFromText(text: string): string[] {
  if (!text)
    return []
  const seen = new Set<string>()
  const paths: string[] = []
  for (const match of text.matchAll(IMAGE_LINE_RE)) {
    const raw = match[1]?.trim()
    if (!raw || !isAbsolute(raw) || seen.has(raw))
      continue
    seen.add(raw)
    paths.push(raw)
  }
  return paths
}

export function chatUploadUrlFromPath(localPath: string): string | null {
  const resolved = resolve(localPath)
  const rel = relative(UPLOADS_ROOT, resolved)
  if (!rel || rel.startsWith('..') || isAbsolute(rel))
    return null
  const parts = rel.split(sep).filter(Boolean)
  if (parts.length !== 2 || !isSafeSegment(parts[0]!) || !isSafeSegment(parts[1]!))
    return null
  return `/api/supermesh/chat/upload/${encodeURIComponent(parts[0]!)}/${encodeURIComponent(parts[1]!)}`
}

export const ticketMedia = defineService({
  async list(ticketId: string, role?: TicketMediaRole): Promise<Selectable<DB['ticket_media']>[]> {
    return db.ticketMedia.listByTicket(ticketId, role)
  },

  async ingestFromText(
    ticketId: string,
    text: string,
    options?: { sourceTriggerId?: string | null, createdAt?: string },
  ): Promise<Selectable<DB['ticket_media']>[]> {
    const paths = extractImagePathsFromText(text)
    if (!paths.length)
      return []
    const attached: Selectable<DB['ticket_media']>[] = []
    for (const filePath of paths) {
      const mimeType = mimeForImagePath(filePath)
      if (!mimeType || !(await fileExists(filePath)))
        continue
      attached.push(await db.ticketMedia.attach({
        ticketId,
        role: 'input',
        kind: 'image',
        name: basename(filePath),
        mimeType,
        path: filePath,
        sourceTriggerId: options?.sourceTriggerId ?? null,
        createdAt: options?.createdAt,
      }))
    }
    return attached
  },

  async ingestFromTriggers(
    ticketId: string,
    threadIds?: readonly string[],
    triggerIds?: readonly string[],
  ): Promise<Selectable<DB['ticket_media']>[]> {
    const triggers: Selectable<DB['trigger']>[] = []
    const seenTrigger = new Set<string>()
    const addTrigger = (row: Selectable<DB['trigger']> | undefined) => {
      if (!row || seenTrigger.has(row.id))
        return
      seenTrigger.add(row.id)
      triggers.push(row)
    }

    if (triggerIds?.length) {
      for (const id of triggerIds)
        addTrigger(await db.trigger.findById(id))
    }

    const resolvedThreads = threadIds?.length
      ? [...new Set(threadIds)]
      : (await db.ticketThread.listSubscriptionsByTicket(ticketId)).map(link => link.threadId)

    for (const threadId of resolvedThreads) {
      const rows = await db.trigger.listByThread(threadId, 30)
      for (const row of rows) {
        if (row.human === 1)
          addTrigger(row)
      }
    }

    triggers.sort((left, right) => left.at.localeCompare(right.at) || left.id.localeCompare(right.id))
    const attached: Selectable<DB['ticket_media']>[] = []
    for (const trigger of triggers) {
      const items = await ticketMedia.ingestFromText(ticketId, trigger.text, {
        sourceTriggerId: trigger.id,
        createdAt: trigger.at,
      })
      attached.push(...items)
    }
    return attached
  },

  async syncOutputsFromDeliverables(ticketId: string, pkg: DeliveryPackage | null): Promise<Selectable<DB['ticket_media']>[]> {
    if (!pkg) {
      await db.ticketMedia.removeByTicket(ticketId, 'output')
      return []
    }
    const filesDir = join(ticketArtifactsDir(ticketId), 'files')
    const outputs: Array<{
      kind: 'image'
      name: string
      mimeType: string | null
      path: string
      caption: string | null
      createdAt: string
    }> = []
    const seen = new Set<string>()
    const pushFile = async (fileName: string | undefined, caption: string | null, mimeType?: string | null) => {
      const trimmed = fileName?.trim()
      if (!trimmed || !isSafeSegment(trimmed))
        return
      const fullPath = join(filesDir, trimmed)
      if (seen.has(fullPath) || !(await fileExists(fullPath)))
        return
      const resolvedMime = mimeType ?? mimeForImagePath(fullPath)
      if (!resolvedMime)
        return
      seen.add(fullPath)
      outputs.push({
        kind: 'image',
        name: trimmed,
        mimeType: resolvedMime,
        path: fullPath,
        caption,
        createdAt: pkg.createdAt,
      })
    }

    for (const visual of pkg.visuals) {
      if (visual.kind === 'image') {
        await pushFile(visual.fileName, visual.caption ? `${visual.title} · ${visual.caption}` : visual.title, visual.mimeType)
      }
      else if (visual.kind === 'compare') {
        await pushFile(visual.beforeFileName, `${visual.title} (${visual.beforeLabel})`, visual.beforeMimeType)
        await pushFile(visual.afterFileName, `${visual.title} (${visual.afterLabel})`, visual.afterMimeType)
      }
      else if (visual.kind === 'mermaid') {
        await pushFile(visual.renderedFileName, visual.caption ? `${visual.title} · ${visual.caption}` : visual.title, 'image/png')
      }
    }

    return db.ticketMedia.replaceOutputs(ticketId, outputs)
  },

  async readMediaFile(ticketId: string, mediaId: string): Promise<{ bytes: Buffer, mimeType: string, fileName: string } | null> {
    const row = await db.ticketMedia.findByTicketAndId(ticketId, mediaId)
    if (!row)
      return null
    const resolved = resolve(row.path)
    const allowedRoot = resolve(DSH_PLUGIN_HOME)
    if (!resolved.startsWith(`${allowedRoot}${sep}`) && !mimeForImagePath(resolved))
      return null
    try {
      const bytes = await readFile(resolved)
      return {
        bytes,
        mimeType: row.mimeType || mimeForImagePath(resolved) || 'application/octet-stream',
        fileName: row.name,
      }
    }
    catch {
      return null
    }
  },

  async readUploadFile(channelId: string, fileName: string): Promise<{ bytes: Buffer, mimeType: string, fileName: string } | null> {
    if (!isSafeSegment(channelId) || !isSafeSegment(fileName))
      return null
    const fullPath = resolve(UPLOADS_ROOT, channelId, fileName)
    if (!fullPath.startsWith(`${UPLOADS_ROOT}${sep}`))
      return null
    const mimeType = mimeForImagePath(fullPath)
    if (!mimeType)
      return null
    try {
      const bytes = await readFile(fullPath)
      return { bytes, mimeType, fileName }
    }
    catch {
      return null
    }
  },
})
