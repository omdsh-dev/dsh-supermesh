import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { OverviewChannelKind } from '@/client/types'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { CHANNELS } from '@/client/config/channels'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

export function Card({ kind, channelId, mainAgentName, channel, isLoading, error }: {
  kind: OverviewChannelKind
  channelId?: string
  mainAgentName?: string | null
  channel?: GetApiSupermeshChannelResponse[number]
  isLoading: boolean
  error: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const { openChannel } = useActions()
  const connected = channel?.status === 'online'
  const configured = channel?.configured ?? Boolean(channel?.accounts.length)
  const unsupported = channel?.supported === false || channel?.status === 'unsupported'
  const status = t(!configured ? 'channelNotConfigured' : unsupported ? 'channelUnsupported' : connected ? 'channelConnected' : channel?.status === 'disabled' ? 'channelDisabled' : 'overviewDisconnected')
  const { icon: Icon, label, description } = CHANNELS[kind]
  const name = channel?.name ?? t(label)
  const targetId = channelId ?? channel?.id ?? kind
  return (
    <button type="button" onClick={() => openChannel(targetId)} aria-label={`${name} · ${t('channelSettings')}`} className="group flex min-h-48 min-w-0 cursor-pointer flex-col gap-4 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5 text-left font-[inherit] outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)">
      <span className="flex w-full items-center justify-between gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-(--dsw-alias-card-fill)"><Icon width={27} height={27} /></span>
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          {mainAgentName && <Tag tone="info">{mainAgentName}</Tag>}
          <Tag tone="quiet">{isLoading ? t('channelLoading') : status}</Tag>
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="text-sm font-medium text-(--dsw-alias-label-primary)">{name}</span>
        <span className="text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(description)}</span>
      </span>
      {error
        ? <span role="alert" className="mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('channelLoadFailed', { error: error.message })}</span>
        : <span className="mt-auto text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 group-hover:underline">{t(unsupported ? 'channelUnsupported' : 'channelConfigure')}</span>}
    </button>
  )
}
