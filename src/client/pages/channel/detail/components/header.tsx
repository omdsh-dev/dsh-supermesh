import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { OverviewChannelKind } from '@/client/types'
import { Button, StateDot, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { CHANNELS } from '@/client/config/channels'
import { useTranslation } from '@/client/hooks/use-translation'

type Channel = GetApiSupermeshChannelResponse[number]

const statuses = {
  connected: { dot: 'done', tone: 'success', label: 'channelChatStatusConnected' },
  connecting: { dot: 'ongoing', tone: 'info', label: 'channelChatStatusConnecting' },
  error: { dot: 'error', tone: 'danger', label: 'channelChatStatusError' },
  disconnected: { dot: 'idle', tone: 'quiet', label: 'channelChatStatusDisconnected' },
  configured: { dot: 'done', tone: 'success', label: 'channelConfigured' },
  unconfigured: { dot: 'idle', tone: 'quiet', label: 'channelNotConfigured' },
  disabled: { dot: 'idle', tone: 'quiet', label: 'channelDisabled' },
  unsupported: { dot: 'idle', tone: 'quiet', label: 'channelUnsupported' },
} as const

export function channelStatus(channel?: Channel) {
  if (!channel?.supported)
    return statuses.unsupported
  if (channel.hasCredential && !channel.enabled)
    return statuses.disabled
  if (channel.category === 'git')
    return channel.hasCredential ? statuses.configured : statuses.unconfigured
  return statuses[channel.connectionStatus ?? 'disconnected']
}

export function DetailHeader({ kind, channel, busy, onDelete, onToggle }: {
  kind: OverviewChannelKind
  channel?: Channel
  busy: boolean
  onDelete?: () => void
  onToggle: (enabled: boolean) => void
}): ReactNode {
  const { t } = useTranslation()
  const { icon: Icon, label } = CHANNELS[kind]
  const status = channelStatus(channel)
  const isBot = channel?.category === 'bot' || CHANNELS[kind].category === 'bot'
  const isPrivateOnly = Boolean(channel?.capabilities?.includes('private_only'))
  const canDelete = !isBot || Boolean(channel?.dsBotAvailable && channel.providerId)
  return (
    <header className="flex flex-wrap items-center gap-3">
      <span className="flex size-11 items-center justify-center rounded-xl bg-(--dsw-alias-card-fill)"><Icon width={27} height={27} /></span>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[13px] leading-5 font-medium">{channel?.name ?? t(label)}</h2>
        <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('channelSettings')}</p>
      </div>
      {channel && (
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          {isPrivateOnly && <Tag tone="quiet">{t('channelWechatPrivateBadge')}</Tag>}
          <Tag tone={status.tone}>
            <span className="inline-flex items-center gap-1.5">
              <StateDot state={status.dot} size={status.dot === 'ongoing' ? 12 : 7} />
              <span>{t(status.label)}</span>
            </span>
          </Tag>
          {channel.hasCredential && (
            <>
              {onDelete && (
                <Button
                  size="sm"
                  variant="outline"
                  className="[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!"
                  disabled={busy || !canDelete}
                  onClick={onDelete}
                >
                  {t(isBot ? 'channelDsBotDelete' : 'channelChatClearCredentials')}
                </Button>
              )}
              <Switch checked={channel.enabled} disabled={busy} label={t('channelChatEnableSwitch')} onChange={onToggle} />
            </>
          )}
        </div>
      )}
    </header>
  )
}
