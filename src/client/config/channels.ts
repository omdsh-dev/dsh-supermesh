import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey, T } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import { DsBotIcon, FeishuIcon, GitHubIcon, GitLabIcon, QQIcon, WeChatIcon } from '@/client/components/icons'

export type ChannelCategory = GetApiSupermeshChannelResponse[number]['category']

export const CHANNELS = {
  'github': { icon: GitHubIcon, label: 'triggerGithub', description: 'channelGithubDescription', category: 'git' },
  'gitlab': { icon: GitLabIcon, label: 'triggerGitlab', description: 'channelGitlabDescription', category: 'git' },
  'feishu': { icon: FeishuIcon, label: 'triggerFeishu', description: 'channelFeishuDescription', category: 'chat' },
  'qq': { icon: QQIcon, label: 'triggerQq', description: 'channelQqDescription', category: 'chat' },
  'ds-bot': { icon: DsBotIcon, label: 'triggerDsBot', description: 'channelDsBotDescription', category: 'bot' },
  'wechat': { icon: WeChatIcon, label: 'triggerWechat', description: 'channelWechatDescription', category: 'chat' },
} as const satisfies Record<OverviewChannelKind, {
  icon: typeof GitHubIcon
  label: DshSupermeshKey
  description: DshSupermeshKey
  category: ChannelCategory
}>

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
