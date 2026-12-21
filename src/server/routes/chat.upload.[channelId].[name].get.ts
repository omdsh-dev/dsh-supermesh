import { defineHandler, HTTPError } from 'h3'
import { ticketMedia } from '@/service/ticket-media'

const CHAT_UPLOAD_PATH_RE = /^\/api\/supermesh\/chat\/upload\/([^/]+)\/([^/]+)$/

export default defineHandler(async (event): Promise<Response | undefined> => {
  if (event.req.method !== 'GET' && event.req.method !== 'HEAD')
    return undefined
  const match = CHAT_UPLOAD_PATH_RE.exec(event.url.pathname)
  if (!match)
    return undefined
  let channelId: string
  let name: string
  try {
    channelId = decodeURIComponent(match[1]!)
    name = decodeURIComponent(match[2]!)
  }
  catch {
    throw new HTTPError({ status: 400, message: 'invalid_upload' })
  }
  if (!channelId.trim() || !name.trim())
    throw new HTTPError({ status: 400, message: 'invalid_upload' })
  const file = await ticketMedia.readUploadFile(channelId, name)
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
