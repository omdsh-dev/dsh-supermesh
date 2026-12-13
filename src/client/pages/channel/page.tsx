import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshChannel } from '@/client/apis'
import { channelKinds } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { Card } from '@/client/pages/channel/components/card'

export function Channel(): ReactNode {
  const { t } = useTranslation()
  const { data: channels, isLoading, error } = useQuery({ queryKey: keys.channel, queryFn: () => getApiSupermeshChannel() })
  const kinds = channels?.length
    ? [...channels]
        .sort((left, right) => Number(right.status === 'online') - Number(left.status === 'online'))
        .map(channel => channel.kind)
    : channelKinds
  return (
    <section className="@container flex flex-col gap-5 pb-10">
      <header className="flex flex-col gap-1.5">
        <h2 className="m-0 text-base font-medium">{t('tabChannels')}</h2>
        <p className="m-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary)">{t('channelDescription')}</p>
      </header>
      <div className="grid gap-4 @min-[500px]:grid-cols-2 @min-[880px]:grid-cols-3">
        {kinds.map(kind => <Card key={kind} kind={kind} channel={channels?.find(item => item.kind === kind)} isLoading={isLoading} error={error} />)}
      </div>
      <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('channelSingleAccount')}</p>
    </section>
  )
}
