import type { ReactNode } from 'react'
import type { PostApiSupermeshChannelidAuthenticationResponse } from '@/client/apis/index.type'
import type { ChatChannelId } from '@/types/chat'
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  deleteApiSupermeshChannelId,
  deleteApiSupermeshChannelIdCredential,
  getApiSupermeshChannel,
  getApiSupermeshChannelIdAuthenticationAuthenticationId,
  postApiSupermeshChannelIdAuthentication,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { DeleteConfirmation } from '@/client/pages/channel/detail/components/delete-confirmation'
import { Environment } from '@/client/pages/channel/detail/components/environment'
import { channelStatus, DetailHeader } from '@/client/pages/channel/detail/components/header'
import { Section } from '@/client/pages/channel/detail/components/section'

function WechatQrLogin({
  channelId,
  disabled,
  primary,
  relogin,
  onBound,
}: {
  channelId: ChatChannelId
  disabled: boolean
  primary: boolean
  relogin: boolean
  onBound: (botName?: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [session, setSession] = useState<PostApiSupermeshChannelidAuthenticationResponse | null>(null)
  const [startError, setStartError] = useState<string | null>(null)

  const startAuth = useMutation({
    mutationFn: () => postApiSupermeshChannelIdAuthentication({ id: encodeURIComponent(channelId) }, {}),
    onSuccess: (data) => {
      setStartError(null)
      if (data.status === 'succeeded') {
        setSession(null)
        onBound(data.account?.login)
        return
      }
      setSession(data)
    },
    onError: (error: unknown) => {
      setStartError(error instanceof Error ? error.message : 'qr_start_failed')
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.channel }),
  })

  const authId = session?.id ?? ''
  const poll = useQuery({
    queryKey: keys.channelAuthentication(channelId, authId),
    queryFn: async ({ signal }) => {
      const next = await getApiSupermeshChannelIdAuthenticationAuthenticationId({ id: encodeURIComponent(channelId), authenticationId: authId }, { signal })
      if (next.status === 'succeeded') {
        setSession(null)
        await client.invalidateQueries({ queryKey: keys.channel })
        onBound(next.account?.login)
      }
      return next
    },
    enabled: Boolean(authId),
    staleTime: 0,
    refetchInterval: query => (query.state.data?.status ?? session?.status) === 'pending' ? 1_500 : false,
  })

  const current = session ? (poll.data ?? session) : null
  const safeQrDataUrl = current?.qrCodeDataUrl?.startsWith('data:image/') ? current.qrCodeDataUrl : null
  const isPending = startAuth.isPending || current?.status === 'pending'
  const isScanned = current?.status === 'pending' && current.qrStatus === 'scanned'

  const handleRefresh = (): void => {
    setStartError(null)
    startAuth.mutate(undefined, {
      onSuccess: (next) => {
        if (next.status !== 'succeeded' && next.id === authId)
          void poll.refetch()
      },
    })
  }

  const handleCancel = (): void => {
    setSession(null)
    setStartError(null)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelWechatQrSectionTitle')}</h4>
          <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelWechatQrSectionHelp')}</p>
        </div>
        {!current && (
          <Button size="sm" variant={primary ? 'primary' : 'outline'} disabled={disabled || startAuth.isPending} onClick={() => startAuth.mutate()}>
            {t(startAuth.isPending ? 'channelWechatQrGenerating' : relogin ? 'channelWechatQrRelogin' : 'channelWechatQrBind')}
          </Button>
        )}
      </div>

      {startError && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelWechatQrFailed', { error: startError })}
        </p>
      )}

      {current && current.status !== 'succeeded' && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-4">
          {safeQrDataUrl && current.status === 'pending' && (
            <img
              src={safeQrDataUrl}
              alt={t('channelWechatQrAlt')}
              className="size-40 shrink-0 rounded-xl border border-(--dsw-alias-border-l3) bg-white p-2"
            />
          )}
          <div className="flex min-w-48 flex-1 flex-col gap-2.5">
            {current.status === 'pending' && (
              <p role="status" className="m-0 inline-flex items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-primary)">
                <StateDot state="ongoing" size={12} />
                <span>
                  {t(
                    isScanned
                      ? 'channelWechatQrScannedHint'
                      : safeQrDataUrl
                        ? 'channelWechatQrScanHint'
                        : 'channelWechatQrGenerating',
                  )}
                </span>
              </p>
            )}
            {current.status === 'failed' && (
              <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                {current.error === 'qr_expired' ? t('channelQqQrExpired') : t('channelWechatQrFailed', { error: current.error || current.output })}
              </p>
            )}
            {poll.error && (
              <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                {t('channelWechatQrFailed', { error: poll.error instanceof Error ? poll.error.message : 'poll_failed' })}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" disabled={disabled || startAuth.isPending} onClick={handleRefresh}>
                {t('channelQqQrRefresh')}
              </Button>
              <Button size="sm" variant="ghost" disabled={startAuth.isPending} onClick={handleCancel}>
                {t(isPending ? 'channelQqQrCancel' : 'channelCancel')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function WechatDetail({ kind = 'wechat' }: { kind?: ChatChannelId }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { go } = useActions()
  const channels = useQuery({
    queryKey: keys.channel,
    queryFn: () => getApiSupermeshChannel(),
    refetchInterval: 8_000,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })

  const channel = channels.data?.find(item => item.id === kind)
  const hasCredential = Boolean(channel?.hasCredential)
  const isCustomInstance = kind.includes(':')

  const [showRelogin, setShowRelogin] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => putApiSupermeshChannelIdConfiguration({ id: encodeURIComponent(kind) }, { enabled }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.channel }),
  })

  const clearMutation = useMutation({
    mutationFn: () => deleteApiSupermeshChannelIdCredential({ id: encodeURIComponent(kind) }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.channel }),
  })

  const deleteInstanceMutation = useMutation({
    mutationFn: () => deleteApiSupermeshChannelId({ id: encodeURIComponent(kind) }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.channel })
      void client.invalidateQueries({ queryKey: keys.mainAgent })
      go('channel')
    },
  })

  const busy = toggleMutation.isPending || clearMutation.isPending || deleteInstanceMutation.isPending

  const handleToggleEnabled = (nextEnabled: boolean): void => {
    if (!hasCredential || busy)
      return
    setNotice(null)
    setErrorMessage(null)
    toggleMutation.mutate(nextEnabled, {
      onError: (error: unknown) => {
        setErrorMessage(error instanceof Error ? error.message : t('channelSaveFailed'))
      },
    })
  }

  const handleClearCredentials = (): void => {
    if (!hasCredential || clearMutation.isPending)
      return
    setNotice(null)
    setErrorMessage(null)
    clearMutation.mutate(undefined, {
      onSuccess: () => {
        setConfirmingDelete(false)
        setShowRelogin(false)
      },
      onError: () => {
        setConfirmingDelete(false)
        setErrorMessage(t('channelDeleteFailed'))
      },
    })
  }

  const status = channelStatus(channel)
  const botAccount = channel?.accounts.find(account => account.role === 'bot')?.name

  return (
    <>
      <DetailHeader
        kind="wechat"
        channel={channel}
        busy={busy}
        onDelete={() => setConfirmingDelete(true)}
        onToggle={handleToggleEnabled}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t('channelWechatAvailability')}
      </p>

      {channels.isLoading && (
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>
      )}

      {channels.error && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelLoadFailed', { error: channels.error.message })}
        </p>
      )}

      {channel?.connectionError && (
        <div role="alert" className="m-0 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelChatConnectionErrorDetail', { error: channel.connectionError })}
        </div>
      )}

      {notice && (
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{notice}</p>
      )}

      {errorMessage && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{errorMessage}</p>
      )}

      <div className="grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            title={t(hasCredential ? 'channelWechatConnectionTitle' : 'channelWechatOnboardingTitle')}
            description={t(hasCredential ? 'channelWechatConnectionDescription' : 'channelWechatOnboardingDescription')}
          >
            {hasCredential && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="inline-flex flex-wrap items-center gap-2 text-xs font-medium text-(--dsw-alias-label-primary)">
                    <StateDot state={status.dot} size={status.dot === 'ongoing' ? 12 : 8} />
                    <span>{t(status.label)}</span>
                    {botAccount && (
                      <span className="font-normal text-(--dsw-alias-label-secondary)">
                        {`· ${t('channelChatBotIdentity', { name: botAccount })}`}
                      </span>
                    )}
                    {channel?.appId && (
                      <span className="font-mono text-[11px] font-normal text-(--dsw-alias-label-tertiary)">
                        {`(${channel.appId})`}
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('channelWechatEnableSwitchHelp')}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setShowRelogin(open => !open)}
                >
                  {t(showRelogin ? 'channelChatHideCredentials' : 'channelWechatQrRelogin')}
                </Button>
              </div>
            )}

            {!hasCredential && (
              <div className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-3 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)">
                {t('channelWechatSetupSteps')}
              </div>
            )}

            {(!hasCredential || showRelogin) && (
              <div className={hasCredential ? 'border-t border-(--dsw-alias-border-l3) pt-4' : ''}>
                <WechatQrLogin
                  channelId={kind}
                  disabled={!channel || busy}
                  primary={!hasCredential}
                  relogin={hasCredential}
                  onBound={(botName) => {
                    setShowRelogin(false)
                    setErrorMessage(null)
                    setNotice(botName ? t('channelWechatQrSucceeded', { name: botName }) : t('channelWechatQrSucceededGeneric'))
                  }}
                />
              </div>
            )}
          </Section>

          <Section title={t('channelWechatLimitsTitle')}>
            <p className="m-0 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)">
              {t('channelWechatLimitsBody')}
            </p>
            {isCustomInstance && (
              <div className="flex justify-end border-t border-(--dsw-alias-border-l3) pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-(--dsw-alias-state-error-primary)!"
                  disabled={busy}
                  onClick={() => deleteInstanceMutation.mutate()}
                >
                  {t('channelDeleteInstance')}
                </Button>
              </div>
            )}
          </Section>
        </div>

        <Environment description={t('channelWechatEnvironment')} />
      </div>

      <DeleteConfirmation
        open={confirmingDelete}
        deleting={clearMutation.isPending}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={handleClearCredentials}
      />
    </>
  )
}
