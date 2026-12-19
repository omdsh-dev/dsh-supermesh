import type {
  ChannelGitCapabilities,
  GitCapability,
  GitPlatformId,
  GitProvider,
  GitRemoteTarget,
  GitResource,
  GitVerificationRequest,
} from '@/channel/git/types'

const providers = new Map<string, GitProvider>()
const builtinIds: GitPlatformId[] = ['github', 'gitlab']
const builtinNames = new Set<string>(builtinIds)

export function registerGitProvider(provider: GitProvider): void {
  providers.set(provider.id, provider)
}

export function getGitProvider(id: string): GitProvider | undefined {
  return providers.get(id)
}

export function listGitProviders(): GitProvider[] {
  return [...providers.values()]
}

export function listGitChannelIds(): GitPlatformId[] {
  if (providers.size > 0)
    return listGitProviders().map(provider => provider.id)
  return [...builtinIds]
}

export function isGitChannelId(value: string): value is GitPlatformId {
  return builtinNames.has(value) || providers.has(value)
}

export function hasGitCapability(
  capabilities: ReadonlySet<GitCapability> | readonly GitCapability[],
  capability: GitCapability,
): boolean {
  if (capabilities instanceof Set)
    return capabilities.has(capability)
  return (capabilities as readonly GitCapability[]).includes(capability)
}

export function toChannelGitCapabilities(provider: GitProvider): ChannelGitCapabilities {
  return {
    customHost: hasGitCapability(provider.capabilities, 'custom_host'),
    allowHttp: hasGitCapability(provider.capabilities, 'allow_http'),
    deviceAuth: hasGitCapability(provider.capabilities, 'device_auth'),
    tokenAuth: hasGitCapability(provider.capabilities, 'token_auth'),
    pollInterval: hasGitCapability(provider.capabilities, 'poll_interval'),
  }
}

export function verificationRequest(id: GitPlatformId, site: URL, token: string): GitVerificationRequest {
  const provider = getGitProvider(id)
  if (!provider)
    throw new TypeError('channel_unsupported')
  return provider.verificationRequest(site, token)
}

export async function resolveGitProviderForRemote(
  url: string | null,
  host?: string,
): Promise<{ provider: GitProvider, target: GitRemoteTarget } | null> {
  if (!url)
    return null
  for (const provider of listGitProviders()) {
    let site: string
    try {
      site = host !== undefined ? provider.normalizeSite(host) : await provider.site()
    }
    catch {
      continue
    }
    const target = provider.remote(url, site)
    if (target)
      return { provider, target }
  }
  return null
}

export async function resolveGitProviderForResource(
  value: string,
  host?: string,
): Promise<{ provider: GitProvider, resource: GitResource } | null> {
  for (const provider of listGitProviders()) {
    let site: string
    try {
      site = host !== undefined ? provider.normalizeSite(host) : await provider.site()
    }
    catch {
      continue
    }
    try {
      const resource = provider.parse(value, site)
      return { provider, resource }
    }
    catch {
      continue
    }
  }
  return null
}
