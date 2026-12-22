import { Readable } from 'node:stream'
import { defineHandler, HTTPError } from 'h3'
import { deliverable } from '@/service/deliverable'

const ARTIFACT_PATH_RE = /^\/api\/supermesh\/ticket\/([^/]+)\/artifact\/([^/]+)$/
const VISUAL_ARTIFACT_PATH_RE = /^\/api\/supermesh\/visual\/([^/]+)\/artifact\/([^/]+)$/
const SINGLE_BYTE_RANGE_RE = /^bytes=(\d*)-(\d*)$/i

type ParsedByteRange
  = | { kind: 'none' }
    | { kind: 'unsatisfiable' }
    | { kind: 'range', start: number, end: number }

function parseByteRange(rangeHeader: string | null, size: number): ParsedByteRange {
  if (!rangeHeader)
    return { kind: 'none' }
  const trimmed = rangeHeader.trim()
  if (!/^bytes=/i.test(trimmed))
    return { kind: 'none' }
  const match = SINGLE_BYTE_RANGE_RE.exec(trimmed)
  if (!match || size <= 0)
    return { kind: 'unsatisfiable' }

  const startRaw = match[1]!
  const endRaw = match[2]!
  if (!startRaw && !endRaw)
    return { kind: 'unsatisfiable' }

  if (!startRaw) {
    const suffixLength = Number(endRaw)
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0)
      return { kind: 'unsatisfiable' }
    const start = Math.max(0, size - suffixLength)
    return { kind: 'range', start, end: size - 1 }
  }

  const start = Number(startRaw)
  if (!Number.isSafeInteger(start) || start < 0 || start >= size)
    return { kind: 'unsatisfiable' }

  if (!endRaw)
    return { kind: 'range', start, end: size - 1 }

  const requestedEnd = Number(endRaw)
  if (!Number.isSafeInteger(requestedEnd) || requestedEnd < start)
    return { kind: 'unsatisfiable' }

  return { kind: 'range', start, end: Math.min(requestedEnd, size - 1) }
}

export default defineHandler(async (event): Promise<Response | undefined> => {
  if (event.req.method !== 'GET' && event.req.method !== 'HEAD')
    return undefined
  const ticketMatch = ARTIFACT_PATH_RE.exec(event.url.pathname)
  const visualMatch = ticketMatch ? null : VISUAL_ARTIFACT_PATH_RE.exec(event.url.pathname)
  const match = ticketMatch ?? visualMatch
  if (!match)
    return undefined
  let id: string
  let name: string
  try {
    id = decodeURIComponent(match[1]!)
    name = decodeURIComponent(match[2]!)
  }
  catch {
    throw new HTTPError({ status: 400, message: 'invalid_artifact' })
  }
  if (!id.trim() || !name.trim())
    throw new HTTPError({ status: 400, message: 'invalid_artifact' })
  const file = visualMatch
    ? await deliverable.statVisualArtifactFile(id, name)
    : await deliverable.statArtifactFile(id, name)
  if (!file)
    throw new HTTPError({ status: 404, message: 'not_found' })

  const headers: Record<string, string> = {
    'content-type': file.mimeType,
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, max-age=300',
  }
  if (file.mimeType.startsWith('text/html') || file.mimeType.startsWith('image/svg+xml'))
    headers['content-security-policy'] = 'sandbox'

  const parsedRange = parseByteRange(event.req.headers.get('range'), file.size)
  if (parsedRange.kind === 'unsatisfiable') {
    headers['content-range'] = `bytes */${file.size}`
    return new Response(null, { status: 416, headers })
  }

  const openStream = (range?: { start: number, end: number }) => (
    visualMatch
      ? deliverable.createVisualArtifactStream(id, name, range)
      : deliverable.createArtifactStream(id, name, range)
  )

  if (parsedRange.kind === 'range') {
    const contentLength = parsedRange.end - parsedRange.start + 1
    headers['content-range'] = `bytes ${parsedRange.start}-${parsedRange.end}/${file.size}`
    headers['content-length'] = String(contentLength)
    if (event.req.method === 'HEAD')
      return new Response(null, { status: 206, headers })
    const stream = openStream({ start: parsedRange.start, end: parsedRange.end })
    if (!stream)
      throw new HTTPError({ status: 404, message: 'not_found' })
    return new Response(Readable.toWeb(stream) as unknown as BodyInit, { status: 206, headers })
  }

  headers['content-length'] = String(file.size)
  if (event.req.method === 'HEAD')
    return new Response(null, { status: 200, headers })
  if (file.size === 0)
    return new Response(new Uint8Array(0), { status: 200, headers })
  const stream = openStream()
  if (!stream)
    throw new HTTPError({ status: 404, message: 'not_found' })
  return new Response(Readable.toWeb(stream) as unknown as BodyInit, { status: 200, headers })
})
