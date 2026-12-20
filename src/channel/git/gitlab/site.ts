import { ChannelError } from '@/channel/_shared/error'

export const GITLAB_DEFAULT_SITE = 'https://gitlab.com'

export function gitlabSite(host: string | null): string {
  let url: URL
  try {
    url = new URL(host ?? GITLAB_DEFAULT_SITE)
  }
  catch {
    throw new ChannelError('invalid_channel_host')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new ChannelError('invalid_channel_host')
  return url.origin
}
