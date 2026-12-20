import type { ReactNode } from 'react'
import type { ChatChannelId } from '@/types/chat'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshChannel } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { ArrowLeftIcon } from '@/client/components/icons'
import { channelKindOf, CHANNELS } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { ChatDetail } from '@/client/pages/channel/detail/components/chat'
import { DsBotDetail } from '@/client/pages/channel/detail/components/ds-bot'
import { GitDetail } from '@/client/pages/channel/detail/components/git'

export function ChannelDetail(): ReactNode {
  const { t } = useTranslation()
  const { go } = useActions()
  const selected = useStore(state => state.channel.selected)
  const channels = useQuery({
    queryKey: keys.channel,
    queryFn: ({ signal }) => getApiSupermeshChannel({ signal }),
  })
  const matched = selected ? channels.data?.find(item => item.id === selected) : undefined
  const category = matched?.category ?? (selected ? CHANNELS[channelKindOf(selected)].category : null)

  let content: ReactNode
  if (!selected || !category)
    content = <Empty compact title={t('channelMissing')} />
  else if (category === 'git')
    content = <GitDetail key={selected} channelId={selected} />
  else if (category === 'bot')
    content = <DsBotDetail key={selected} channelId={selected} />
  else
    content = <ChatDetail key={selected} kind={selected as ChatChannelId} />

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10">
      <div><Button size="sm" variant="ghost" icon={<ArrowLeftIcon width={16} height={16} />} onClick={() => go('channel')}>{t('channelBack')}</Button></div>
      {content}
    </section>
  )
}
