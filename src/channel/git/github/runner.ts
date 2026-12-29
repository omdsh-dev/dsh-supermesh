import type { GitMetadataResponse, GitRequest, GitRunner } from '@/channel/git/types'
import { AsyncLocalStorage } from 'node:async_hooks'
import process from 'node:process'
import { createRouteDispatcher } from '@deepseek-ai/dsh-http-proxy'
import { fetch } from 'undici'
import { ChannelError } from '@/channel/_shared/error'
import { channelProxyEnvironment } from '@/channel/_shared/proxy'
import { githubRateLimit } from '@/channel/git/github/rate-limit'
import { git } from '@/service/git'
import { computeRateLimitBackoffSeconds, parseGitHubRateLimitHeaders } from '@/utils/github-rate-limit'

export class GhError extends ChannelError {}

const GITHUB_API_ORIGIN = 'https://api.github.com'
const monitorAccountContext = new AsyncLocalStorage<{ monitorAccountId: string | null }>()

export function runWithGitMonitorAccount<T>(monitorAccountId: string | null | undefined, operation: () => Promise<T>): Promise<T> {
  return monitorAccountContext.run({ monitorAccountId: monitorAccountId?.trim() || null }, operation)
}

export function currentGitMonitorAccountId(): string | null {
  return monitorAccountContext.getStore()?.monitorAccountId ?? null
}

function resolveApiUrl(site: string, path: string): URL {
  const cleanPath = path.replace(/^\/+/, '')
  const siteUrl = new URL(site.includes('://') ? site : `https://${site}`)
  const base = siteUrl.hostname.toLowerCase() === 'github.com'
    ? GITHUB_API_ORIGIN
    : `${siteUrl.origin}/api/v3`
  return new URL(`${base}/${cleanPath}`)
}

export class FetchGitHubRunner implements GitRunner {
  async request(request: GitRequest): Promise<unknown> {
    if (request.signal?.aborted)
      throw new GhError('interrupted')
    const role = request.authRole ?? (request.method === 'GET' ? 'monitor' : 'bot')
    const overrideAccountId = role === 'monitor' ? (request.accountId?.trim() || currentGitMonitorAccountId() || undefined) : undefined
    const resolved = await git.resolveCredentialForRole('github', role, overrideAccountId)
    const token = resolved.token?.trim()
    if (request.signal?.aborted)
      throw new GhError('interrupted')
    if (!token)
      throw new GhError('not_logged_in')

    const bucket = resolved.accountId ? `account:${resolved.accountId}` : role
    const url = resolveApiUrl(request.site, request.path)
    const location = `${request.method} ${request.path.split('?')[0]}`
    if (role === 'monitor') {
      const remainingBackoffMs = githubRateLimit.backoffRemainingMs(bucket)
      if (remainingBackoffMs > 0)
        throw new GhError('rate_limited', Math.ceil(remainingBackoffMs / 1000), location)
    }
    const env = await channelProxyEnvironment(url, process.env)
    const dispatcher = await createRouteDispatcher({ get: name => env[name] === undefined ? undefined : { value: env[name] } }, { allowH2: false })
    try {
      const headers: Record<string, string> = {
        'authorization': `Bearer ${token}`,
        'accept': 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'dsh-supermesh',
        ...(request.body ? { 'content-type': 'application/json' } : {}),
        ...request.headers,
      }
      let response: Awaited<ReturnType<typeof fetch>>
      try {
        response = await fetch(url.href, {
          dispatcher,
          method: request.method,
          headers,
          ...(request.body ? { body: JSON.stringify(request.body) } : {}),
          redirect: 'follow',
          signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
        })
      }
      catch (error) {
        if (request.signal?.aborted || (error instanceof Error && error.name === 'AbortError'))
          throw new GhError('interrupted', undefined, location)
        throw new GhError('transport_unknown', undefined, location)
      }

      githubRateLimit.observe(response.headers, bucket)
      if (role === 'monitor' && !overrideAccountId && bucket !== 'monitor')
        githubRateLimit.observe(response.headers, 'monitor')

      if (response.status === 304) {
        await response.body?.cancel()
        return metadata(null, response.headers, true)
      }

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '')
        const parsedRate = parseGitHubRateLimitHeaders(response.headers)
        const rateDecision = computeRateLimitBackoffSeconds(response.status, parsedRate, bodyText)
        if (rateDecision.rateLimited) {
          if (rateDecision.retryAfterSeconds) {
            githubRateLimit.recordBackoff(rateDecision.retryAfterSeconds, bucket)
            if (role === 'monitor' && !overrideAccountId && bucket !== 'monitor')
              githubRateLimit.recordBackoff(rateDecision.retryAfterSeconds, 'monitor')
          }
          throw new GhError('rate_limited', rateDecision.retryAfterSeconds, location)
        }
        throw new GhError(
          response.status === 401
            ? 'not_logged_in'
            : response.status === 403
              ? 'forbidden'
              : response.status === 404
                ? 'not_found'
                : response.status >= 400 && response.status < 500
                  ? 'remote_rejected'
                  : 'transport_unknown',
          parsedRate.retryAfterSeconds ?? undefined,
          location,
        )
      }

      if (response.status === 204) {
        await response.body?.cancel()
        return request.withEtag ? metadata(null, response.headers, false) : null
      }

      let body: unknown
      try {
        body = await response.json()
      }
      catch {
        throw new GhError('invalid_response', undefined, location)
      }
      return request.withEtag ? metadata(body, response.headers, false) : body
    }
    finally {
      await dispatcher.close()
    }
  }
}

function metadata(body: unknown, headers: { get: (name: string) => string | null }, notModified: boolean): GitMetadataResponse {
  const poll = headers.get('x-poll-interval')
  return {
    body: notModified ? null : body,
    etag: headers.get('etag') ?? null,
    pollInterval: poll && /^\d+$/.test(poll) ? Number(poll) : null,
    oauthScopes: headers.get('x-oauth-scopes') ?? null,
    notModified,
  }
}
