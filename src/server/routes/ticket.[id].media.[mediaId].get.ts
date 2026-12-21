import { defineHandler, HTTPError } from 'h3'
import { ticketMedia } from '@/service/ticket-media'

const TICKET_MEDIA_PATH_RE = /^\/api\/supermesh\/ticket\/([^/]+)\/media\/([^/]+)$/

export default defineHandler(async (event): Promise<Response | undefined> => {
  if (event.req.method !== 'GET' && event.req.method !== 'HEAD')
    return undefined
  const match = TICKET_MEDIA_PATH_RE.exec(event.url.pathname)
  if (!match)
    return undefined
  let ticketId: string
  let mediaId: string
  try {
    ticketId = decodeURIComponent(match[1]!)
    mediaId = decodeURIComponent(match[2]!)
  }
  catch {
    throw new HTTPError({ status: 400, message: 'invalid_media' })
  }
  if (!ticketId.trim() || !mediaId.trim())
    throw new HTTPError({ status: 400, message: 'invalid_media' })
  const file = await ticketMedia.readMediaFile(ticketId, mediaId)
  if (!file)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const headers: Record<string, string> = {
    'content-type': file.mimeType,
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, max-age=300',
  }
  if (file.mimeType.startsWith('image/svg+xml'))
    headers['content-security-policy'] = 'sandbox'
  return new Response(event.req.method === 'HEAD' ? null : new Uint8Array(file.bytes), { status: 200, headers })
})
