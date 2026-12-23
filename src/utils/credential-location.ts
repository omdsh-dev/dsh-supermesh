import type { Context } from '@deepseek-ai/cordis'
import type { ChannelCredentialLocation } from '@/service/channel.types'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_HOME } from '@/config/paths'
import { server } from '@/server'

export function credentialLocation(ref: string, source?: string): ChannelCredentialLocation {
  const ctx = getServerContext<Context>(server)
  if (source === 'env')
    return { ref, source }
  if (source === 'project-env' || source === 'user-env') {
    const env: unknown = ctx.get('launchEnvironment')
    if (env && typeof env === 'object' && 'getFrom' in env && typeof env.getFrom === 'function') {
      const entry: unknown = env.getFrom(ref, [source])
      if (entry && typeof entry === 'object' && 'path' in entry && typeof entry.path === 'string')
        return { ref, source, path: entry.path }
    }
    return { ref, source }
  }
  if (source !== undefined && source !== 'file')
    return { ref, source: 'other' }
  const provider = ctx.credentials
  const config = 'config' in provider ? provider.config : null
  const location: ChannelCredentialLocation = { ref, source: source ?? 'unset' }
  if (!config || typeof config !== 'object' || !('watch' in config || 'path' in config || 'dshHome' in config))
    return location
  if ('path' in config && typeof config.path === 'string')
    return { ...location, path: resolve(config.path) }
  const home = 'dshHome' in config && typeof config.dshHome === 'string' ? config.dshHome : DSH_HOME
  const root = /^~(?:[\\/]|$)/.test(home) ? resolve(homedir(), home.slice(2)) : home
  return { ...location, path: resolve(root, '.credentials.yaml') }
}
