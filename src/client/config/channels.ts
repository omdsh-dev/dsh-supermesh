import type { DshSupermeshKey, T } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import { DsBotIcon, FeishuIcon, GitHubIcon, GitLabIcon, QQIcon, WeChatIcon } from '@/client/components/icons'

export const CHANNELS = {
  'github': { icon: GitHubIcon, label: 'triggerGithub', description: 'channelGithubDescription' },
  'gitlab': { icon: GitLabIcon, label: 'triggerGitlab', description: 'channelGitlabDescription' },
  'feishu': { icon: FeishuIcon, label: 'triggerFeishu', description: 'channelFeishuDescription' },
  'qq': { icon: QQIcon, label: 'triggerQq', description: 'channelQqDescription' },
  'wechat': { icon: WeChatIcon, label: 'triggerWechat', description: 'channelWechatDescription' },
  'ds-bot': { icon: DsBotIcon, label: 'triggerDsBot', description: 'channelDsBotDescription' },
} as const satisfies Record<OverviewChannelKind, { icon: typeof GitHubIcon, label: DshSupermeshKey, description: DshSupermeshKey }>

export function isChannelKind(id: string): id is OverviewChannelKind {
  return Object.hasOwn(CHANNELS, id)
}

export const channelKinds = Object.keys(CHANNELS).filter(isChannelKind)

export function channelFilterItems(t: T): { id: string, label: string }[] {
  return [
    { id: 'all', label: t('triggerAllChannels') },
    ...channelKinds.map(id => ({ id, label: t(CHANNELS[id].label) })),
  ]
}
