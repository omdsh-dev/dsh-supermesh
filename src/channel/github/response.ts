import { ChannelError } from '@/channel/_shared/error'

export interface ParsedResponse {
  status: number
  headers: Record<string, string>
  body: unknown
}

/** gh 的 --include 输出是 HTTP 头 + 空行 + 正文；304 只有头没有正文。 */
export function parseResponse(raw: string): ParsedResponse {
  const text = raw.replaceAll('\r\n', '\n')
  const separator = text.indexOf('\n\n')
  const header = separator < 0 ? text : text.slice(0, separator)
  const body = separator < 0 ? '' : text.slice(separator + 2).trim()
  const status = Number(/^HTTP\/\S+ (\d+)/m.exec(header)?.[1])
  if (!Number.isSafeInteger(status))
    throw new ChannelError('invalid_response')
  const headers: Record<string, string> = {}
  for (const line of header.split('\n')) {
    const colon = line.indexOf(':')
    if (colon <= 0)
      continue
    const name = line.slice(0, colon).trim().toLowerCase()
    if (!/^[\w-]+$/.test(name))
      continue
    headers[name] = line.slice(colon + 1).trim()
  }
  if (!body)
    return { status, headers, body: null }
  try {
    return { status, headers, body: JSON.parse(body) }
  }
  catch {
    throw new ChannelError('invalid_response')
  }
}
