import type { DshSupermeshKey, T } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import { DsBotIcon, FeishuIcon, GitHubIcon, GitLabIcon, QQIcon, WeChatIcon } from '@/client/components/icons'

export const CHANNELS = {
  'github': { icon: GitHubIcon, label: 'triggerGithub', description: 'channelGithubDescription' },
  'gitlab': { icon: GitLabIcon, label: 'triggerGitlab', description: 'channelGitlabDescription' },
  'feishu': { icon: FeishuIcon, label: 'triggerFeishu', description: 'channelFeishuDescription' },
  'qq': { icon: QQIcon, label: 'triggerQq', description: 'channelQqDescription' },
  'ds-bot': { icon: DsBotIcon, label: 'triggerDsBot', description: 'channelDsBotDescription' },
  'wechat': { icon: WeChatIcon, label: 'triggerWechat', description: 'channelWechatDescription' },
} as const satisfies Record<OverviewChannelKind, { icon: typeof GitHubIcon, label: DshSupermeshKey, description: DshSupermeshKey }>

export function isChannelKind(id: string): id is OverviewChannelKind {
  return Object.hasOwn(CHANNELS, id)
}

export function channelKindOf(id: string): OverviewChannelKind {
  if (isChannelKind(id))
    return id
  const sep = id.indexOf(':')
  const prefix = sep > 0 ? id.slice(0, sep) : id
  return isChannelKind(prefix) ? prefix : 'feishu'
}

export function channelMeta(id: string) {
  return CHANNELS[channelKindOf(id)]
}

export const channelKinds = Object.keys(CHANNELS).filter(isChannelKind)

export function channelFilterItems(t: T): { id: string, label: string }[] {
  return [
    { id: 'all', label: t('triggerAllChannels') },
    ...channelKinds.map(id => ({ id, label: t(CHANNELS[id].label) })),
  ]
}
