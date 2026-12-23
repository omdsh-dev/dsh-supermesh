import type { ReactNode } from 'react'
import type { PostApiSupermeshChannelidAuthenticationResponse } from '@/client/apis/index.type'
import type { ChatChannelId } from '@/types/chat'
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshChannelIdAuthenticationAuthenticationId, postApiSupermeshChannelIdAuthentication } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { refreshChatChannels } from '@/client/config/refresh'
import { useTranslation } from '@/client/hooks/use-translation'

export function ChatQrBind({
  kind,
  disabled,
  primary = false,
  relogin = false,
  onBound,
}: {
  kind: ChatChannelId
  disabled: boolean
  primary?: boolean
  relogin?: boolean
  onBound?: (botName?: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [session, setSession] = useState<PostApiSupermeshChannelidAuthenticationResponse | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const encodedId = encodeURIComponent(kind)

  const startAuth = useMutation({
    mutationFn: () => postApiSupermeshChannelIdAuthentication({ id: encodedId }, {}),
    onSuccess: (data) => {
      setStartError(null)
      if (data.status === 'succeeded') {
        setSession(null)
        onBound?.(data.account?.login)
        return
      }
      setSession(data)
    },
    onError: (error: unknown) => {
      setStartError(error instanceof Error ? error.message : 'qr_start_failed')
    },
    onSettled: data => data?.status === 'pending' ? undefined : refreshChatChannels(client),
  })

  const authId = session?.id ?? ''
  const poll = useQuery({
    queryKey: keys.channelAuthentication(kind, authId),
    queryFn: async ({ signal }) => {
      const next = await getApiSupermeshChannelIdAuthenticationAuthenticationId(
        { id: encodedId, authenticationId: authId },
        { signal },
      )
      if (!signal.aborted && next.status === 'succeeded') {
        setSession(null)
        onBound?.(next.account?.login)
        await refreshChatChannels(client)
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
          <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatQrTitle')}</h4>
          <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatQrHelp')}</p>
        </div>
        {!current && (
          <Button size="sm" variant={primary ? 'primary' : 'outline'} disabled={disabled || startAuth.isPending} onClick={() => startAuth.mutate()}>
            {t(startAuth.isPending ? 'channelChatQrGenerating' : relogin ? 'channelChatQrRelogin' : 'channelChatQrBind')}
          </Button>
        )}
      </div>

      {startError && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelChatQrFailed', { error: startError })}
        </p>
      )}

      {current && current.status !== 'succeeded' && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-4">
          {safeQrDataUrl && current.status === 'pending' && (
            <img
              src={safeQrDataUrl}
              alt={t('channelChatQrAlt')}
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
                      ? 'channelChatQrScannedHint'
                      : safeQrDataUrl
                        ? 'channelChatQrScanHint'
                        : 'channelChatQrGenerating',
                  )}
                </span>
              </p>
            )}
            {current.status === 'failed' && (
              <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                {current.error === 'qr_expired' ? t('channelQqQrExpired') : t('channelChatQrFailed', { error: current.error || current.output })}
              </p>
            )}
            {poll.error && (
              <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                {t('channelChatQrFailed', { error: poll.error instanceof Error ? poll.error.message : 'poll_failed' })}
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
