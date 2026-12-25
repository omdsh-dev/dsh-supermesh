import type { GitMetadataResponse, GitRequest, GitRunner } from '@/channel/git/types'
import process from 'node:process'
import { createRouteDispatcher } from '@deepseek-ai/dsh-http-proxy'
import { fetch } from 'undici'
import { ChannelError } from '@/channel/_shared/error'
import { channelProxyEnvironment } from '@/channel/_shared/proxy'
import { GITLAB_DEFAULT_SITE, gitlabSite } from '@/channel/git/gitlab/site'
import { git } from '@/service/git'

export { GITLAB_DEFAULT_SITE, gitlabSite }

export class GitLabError extends ChannelError {}

export class FetchGitLabRunner implements GitRunner {
  async request(request: GitRequest): Promise<unknown> {
    if (request.signal?.aborted)
      throw new GitLabError('interrupted')
    const configured = await git.connection('gitlab')
    if (!configured?.enabled)
      throw new GitLabError('channel_disabled')
    const site = gitlabSite(configured.host)
    if (request.site !== site || !/^(?:user$|projects(?:\/|$))/.test(request.path) || request.path.includes('\\') || request.path.includes('#') || /[\r\n]/.test(request.path))
      throw new GitLabError('scope_denied')
    const url = new URL(`${site}/api/v4/${request.path}`)
    if (url.origin !== site || !url.pathname.startsWith('/api/v4/'))
      throw new GitLabError('scope_denied')
    const token = configured.token
    if (!token?.trim())
      throw new GitLabError('not_logged_in')
    if (request.signal?.aborted)
      throw new GitLabError('interrupted')
    const env = await channelProxyEnvironment(url, process.env)
    const dispatcher = await createRouteDispatcher({ get: name => env[name] === undefined ? undefined : { value: env[name] } }, { allowH2: false })
    try {
      let response: Awaited<ReturnType<typeof fetch>>
      try {
        response = await fetch(url.href, {
          dispatcher,
          method: request.method,
          // GitLab 11.3.5 rejects Bearer for PATs; always send PRIVATE-TOKEN.
          headers: { 'private-token': token, 'accept': 'application/json', ...(request.body ? { 'content-type': 'application/json' } : {}), ...request.headers },
          ...(request.body ? { body: JSON.stringify(request.body) } : {}),
          redirect: 'follow',
          signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
        })
      }
      catch (error) {
        const cause = (error as { cause?: { message?: string, code?: string } }).cause
        const detail = [error instanceof Error ? error.message : String(error), cause?.message, cause?.code].filter(Boolean).join(' / ')
        throw new GitLabError(request.signal?.aborted ? 'interrupted' : `transport_unknown: ${detail.slice(0, 200)}`)
      }
      if (response.status === 304) {
        await response.body?.cancel()
        return metadata(null, response.headers.get('etag'), true)
      }
      if (!response.ok) {
        await response.body?.cancel()
        const retry = response.headers.get('retry-after')
        const retryAfter = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? Math.max(0, Math.ceil((Date.parse(retry) - Date.now()) / 1000)) : undefined
        throw new GitLabError(
          response.status === 401
            ? 'not_logged_in'
            : response.status === 429
              ? 'rate_limited'
              : response.status === 403
                ? 'forbidden'
                : response.status === 404
                  ? 'not_found'
                  : response.status >= 400 && response.status < 500
                    ? 'remote_rejected'
                    : 'transport_unknown',
          Number.isFinite(retryAfter) ? retryAfter : undefined,
        )
      }
      let body: unknown
      try {
        body = await response.json()
      }
      catch {
        throw new GitLabError('invalid_response')
      }
      return request.withEtag ? metadata(body, response.headers.get('etag'), false) : body
    }
    finally {
      await dispatcher.close()
    }
  }
}

function metadata(body: unknown, etag: string | null, notModified: boolean): GitMetadataResponse {
  return { body, etag, pollInterval: null, oauthScopes: null, notModified }
}
