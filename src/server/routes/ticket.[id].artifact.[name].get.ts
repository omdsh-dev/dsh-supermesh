import { defineHandler, HTTPError } from 'h3'
import { deliverable } from '@/service/deliverable'

const ARTIFACT_PATH_RE = /^\/api\/supermesh\/ticket\/([^/]+)\/artifact\/([^/]+)$/
const VISUAL_ARTIFACT_PATH_RE = /^\/api\/supermesh\/visual\/([^/]+)\/artifact\/([^/]+)$/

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
    ? await deliverable.readVisualArtifactFile(id, name)
    : await deliverable.readArtifactFile(id, name)
  if (!file)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const headers: Record<string, string> = {
    'content-type': file.mimeType,
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, max-age=300',
  }
  if (file.mimeType.startsWith('text/html') || file.mimeType.startsWith('image/svg+xml'))
    headers['content-security-policy'] = 'sandbox'
  return new Response(event.req.method === 'HEAD' ? null : new Uint8Array(file.bytes), { status: 200, headers })
})
