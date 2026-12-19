import type { ReactNode } from 'react'
import type { ChatChannelId } from '@/types/chat'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { Empty } from '@/client/components/empty'
import { ArrowLeftIcon } from '@/client/components/icons'
import { channelKindOf } from '@/client/config/channels'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { ChatDetail } from '@/client/pages/channel/detail/components/chat'
import { GithubDetail } from '@/client/pages/channel/detail/components/github'
import { GitlabDetail } from '@/client/pages/channel/detail/components/gitlab'
import { WechatDetail } from '@/client/pages/channel/detail/components/wechat'

export function ChannelDetail(): ReactNode {
  const { t } = useTranslation()
  const { go } = useActions()
  const selected = useStore(state => state.channel.selected)
  const kind = selected ? channelKindOf(selected) : null
  let content: ReactNode
  if (!selected || !kind)
    content = <Empty compact title={t('channelMissing')} />
  else if (kind === 'github')
    content = <GithubDetail />
  else if (kind === 'gitlab')
    content = <GitlabDetail />
  else if (kind === 'wechat')
    content = <WechatDetail key={selected} kind={selected as ChatChannelId} />
  else
    content = <ChatDetail key={selected} kind={selected as ChatChannelId} />

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10">
      <div><Button size="sm" variant="ghost" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go('channel')}>{t('channelBack')}</Button></div>
      {content}
    </section>
  )
}
