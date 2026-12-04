import type { GhMetadata, GhRequest, GhRunner } from '@/channel/github/types'
import { execFile } from 'node:child_process'
import { ChannelError } from '@/channel/_shared/error'
import { channelProxyEnvironment } from '@/channel/_shared/proxy'
import { parseResponse } from '@/channel/github/response'
import { channel } from '@/service/channel'
import { shell } from '@/service/shell'

export class GhError extends ChannelError {}

export class ExecFileGhRunner implements GhRunner {
  async request(request: GhRequest): Promise<unknown> {
    if (request.signal?.aborted)
      throw new GhError('interrupted')
    const token = await channel.resolveCredential('github')
    if (request.signal?.aborted)
      throw new GhError('interrupted')
    if (!token?.trim())
      throw new GhError('not_logged_in')
    const env = await channelProxyEnvironment(new URL(`https://${request.site}`), shell.commandEnvironment())
    for (const key of Object.keys(env)) {
      if (['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'].includes(key.toUpperCase()))
        delete env[key]
    }
    env.GH_TOKEN = token
    const args = ['api', '--hostname', request.site, '--method', request.method, '--include', request.path]
    for (const [key, value] of Object.entries(request.headers ?? {}))
      args.push('-H', `${key}: ${value}`)
    if (request.body)
      args.push('--input', '-')
    // 响应异常时把接口带回失败原因，否则调用方只剩一个 invalid_response，定位不到是哪一步。
    const location = `${request.method} ${request.path.split('?')[0]}`
    return new Promise((resolve, reject) => {
      const child = execFile('gh', args, { signal: request.signal, timeout: 30000, maxBuffer: 16 * 1024 * 1024, env }, (error, stdout, stderr) => {
        let parsed: ReturnType<typeof parseResponse> | undefined
        try {
          parsed = parseResponse(stdout)
        }
        catch {}
        // 304 不是错误：条件请求命中未变更。gh 对 304 也返回非零退出码，所以先判状态再判 error。
        if (parsed?.status === 304) {
          resolve(metadata(parsed, true))
          return
        }
        if (error) {
          const code = (error as NodeJS.ErrnoException).code
          const status = parsed?.status
          const retryAfter = parsed?.headers['retry-after']
          reject(new GhError(code === 'ENOENT' ? 'gh_missing' : status === 401 || /gh auth login|not logged/i.test(stderr) ? 'not_logged_in' : status === 429 || /rate limit/i.test(stderr) ? 'rate_limited' : status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status !== undefined && status >= 400 && status < 500 ? 'remote_rejected' : code === 'ABORT_ERR' ? 'interrupted' : 'transport_unknown', retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined, location))
          return
        }
        if (!parsed) {
          reject(new GhError('invalid_response', undefined, location))
          return
        }
        resolve(request.withEtag ? metadata(parsed, false) : parsed.body)
      })
      if (request.body)
        child.stdin!.end(JSON.stringify(request.body))
    })
  }
}

function metadata(parsed: ReturnType<typeof parseResponse>, notModified: boolean): GhMetadata {
  const poll = parsed.headers['x-poll-interval']
  return {
    body: notModified ? null : parsed.body,
    etag: parsed.headers.etag ?? null,
    pollInterval: poll && /^\d+$/.test(poll) ? Number(poll) : null,
    notModified,
  }
}
