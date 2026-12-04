export interface GhRequest {
  site: string
  method: 'GET' | 'POST' | 'PATCH' | 'PUT'
  path: string
  body?: Record<string, unknown>
  headers?: Record<string, string>
  signal?: AbortSignal
  /** 需要响应头里的 ETag / x-poll-interval 时返回元数据，而不是只有响应体。 */
  withEtag?: boolean
}

export interface GhMetadata {
  body: unknown
  etag: string | null
  pollInterval: number | null
  notModified: boolean
}

export interface GhRunner {
  request: (request: GhRequest) => Promise<unknown>
}
