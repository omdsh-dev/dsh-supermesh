import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { ChatChannelId, ChatTriggerPolicy, PassiveTicketPolicy } from '@/types/chat'
import { Button, IconChevronDownOutlineRegular, IconRightUpOutlineRegular, Menu, StateDot, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { getApiSupermeshChannel, putApiSupermeshChannelIdConfiguration } from '@/client/apis'
import { CHANNELS } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

function isChatChannel(item: GetApiSupermeshChannelResponse[number]): item is GetApiSupermeshChannelResponse[number] & { kind: ChatChannelId } {
  return item.kind === 'feishu' || item.kind === 'qq' || item.kind === 'ds-bot'
}

export function ChatTriggerSettings(): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const { openChannel } = useActions()
  const [openMenuFor, setOpenMenuFor] = useState<ChatChannelId | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)

  const channels = useQuery({
    queryKey: keys.channel,
    queryFn: () => getApiSupermeshChannel(),
  })

  const updateConfig = useMutation({
    mutationFn: (input: { id: ChatChannelId, patch: Partial<ChatTriggerPolicy> }) =>
      putApiSupermeshChannelIdConfiguration({ id: input.id }, { chatConfig: input.patch }),
    onSuccess: () => {
      setMutationError(null)
    },
    onError: (error: unknown) => {
      setMutationError(error instanceof Error ? error.message : 'update_failed')
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.channel }),
  })

  const chatChannels = (channels.data ?? []).filter(isChatChannel)

  const policyItems: MenuEntry[] = [
    {
      id: 'require_approval',
      label: (
        <span className="flex max-w-64 flex-col gap-0.5 py-0.5">
          <span className="text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">{t('channelChatPolicyRequireApproval')}</span>
          <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{t('channelChatPolicyRequireApprovalDesc')}</span>
        </span>
      ),
    },
    {
      id: 'auto_create',
      label: (
        <span className="flex max-w-64 flex-col gap-0.5 py-0.5">
          <span className="text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">{t('channelChatPolicyAutoCreate')}</span>
          <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{t('channelChatPolicyAutoCreateDesc')}</span>
        </span>
      ),
    },
  ]

  return (
    <section
      className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)"
      aria-labelledby={`${id}-chat-title`}
    >
      <header className="px-5 py-4">
        <h3 id={`${id}-chat-title`} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingChatTriggersTitle')}</h3>
        <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingChatTriggersDescription')}</p>
      </header>

      {channels.isLoading && (
        <p role="status" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {t('channelLoading')}
        </p>
      )}

      {channels.error && (
        <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelLoadFailed', { error: channels.error.message })}
        </p>
      )}

      {chatChannels.map((channel) => {
        const Icon = CHANNELS[channel.kind].icon
        const directEnabled = channel.chatConfig?.directEnabled ?? true
        const passiveGroupEnabled = channel.chatConfig?.passiveGroupEnabled ?? false
        const passiveTicketPolicy: PassiveTicketPolicy = channel.chatConfig?.passiveTicketPolicy ?? 'require_approval'
        const isSavingThis = updateConfig.isPending && updateConfig.variables?.id === channel.kind
        const connected = channel.status === 'online'
        const statusLabel = !channel.configured
          ? t('channelNotConfigured')
          : connected
            ? t('channelConnected')
            : channel.status === 'disabled'
              ? t('channelDisabled')
              : t('overviewDisconnected')

        return (
          <div key={channel.kind} className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-(--dsw-alias-card-fill)">
                  <Icon width={18} height={18} />
                </span>
                <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{channel.name}</span>
                <Tag tone={connected ? 'success' : 'quiet'}>
                  <span className="inline-flex items-center gap-1.5">
                    <StateDot state={connected ? 'done' : 'idle'} size={6} />
                    <span>{statusLabel}</span>
                  </span>
                </Tag>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openChannel(channel.kind)}
                aria-label={`${channel.name} · ${t('settingChatOpenChannel')}`}
              >
                <span>{t('settingChatOpenChannel')}</span>
                <IconRightUpOutlineRegular size={13} />
              </Button>
            </div>

            {channel.kind === 'ds-bot'
              ? (
                  <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingChatDsBotManageHint')}</p>
                )
              : (
                  <div className="grid gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatDirectEnabled')}</span>
                        <span className="block text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatDirectEnabledHelp')}</span>
                      </div>
                      <Switch
                        checked={directEnabled}
                        disabled={isSavingThis}
                        label={`${channel.name} · ${t('channelChatDirectEnabled')}`}
                        onChange={next => updateConfig.mutate({ id: channel.kind, patch: { directEnabled: next } })}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-2.5">
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatPassiveEnabled')}</span>
                        <span className="block text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveEnabledHelp')}</span>
                      </div>
                      <Switch
                        checked={passiveGroupEnabled}
                        disabled={isSavingThis}
                        label={`${channel.name} · ${t('channelChatPassiveEnabled')}`}
                        onChange={next => updateConfig.mutate({ id: channel.kind, patch: { passiveGroupEnabled: next } })}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) pt-2.5">
                      <div className="min-w-0 flex-1 basis-48">
                        <span className="block text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatTicketPolicy')}</span>
                        <span className="block text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatTicketPolicyHelp')}</span>
                      </div>
                      <Menu
                        open={openMenuFor === channel.kind}
                        onClose={() => setOpenMenuFor(null)}
                        items={policyItems}
                        selectedId={passiveTicketPolicy}
                        onSelect={(mode) => {
                          setOpenMenuFor(null)
                          updateConfig.mutate({ id: channel.kind, patch: { passiveTicketPolicy: mode as PassiveTicketPolicy } })
                        }}
                        align="end"
                        side="bottom"
                        portal
                        anchor={(
                          <button
                            type="button"
                            disabled={isSavingThis}
                            aria-haspopup="menu"
                            aria-expanded={openMenuFor === channel.kind}
                            aria-label={`${channel.name} · ${t('channelChatTicketPolicy')}`}
                            onClick={() => setOpenMenuFor(current => current === channel.kind ? null : channel.kind)}
                            className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                          >
                            <span className="truncate">
                              {t(passiveTicketPolicy === 'auto_create' ? 'channelChatPolicyAutoCreate' : 'channelChatPolicyRequireApproval')}
                            </span>
                            <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${openMenuFor === channel.kind ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      />
                    </div>
                  </div>
                )}
          </div>
        )
      })}

      {mutationError && (
        <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('settingChatUpdateFailed', { error: mutationError })}
        </p>
      )}
    </section>
  )
}
