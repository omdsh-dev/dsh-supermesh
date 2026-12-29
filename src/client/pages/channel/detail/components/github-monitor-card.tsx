import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { putApiSupermeshChannelIdConfiguration } from '@/client/apis'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/channel/detail/components/section'

type ChannelItem = GetApiSupermeshChannelResponse[number]

const PRESETS = [60, 120, 300, 600] as const

function formatTime(iso: string | null | undefined): string {
  if (!iso)
    return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return iso
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function GitHubMonitorCard({
  channelId,
  channel,
  disabled,
  onReload,
}: {
  channelId: string
  channel?: ChannelItem
  disabled: boolean
  onReload: () => Promise<void>
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const currentInterval = channel?.collectIntervalSeconds ?? 120
  const [draft, setDraft] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [errorNotice, setErrorNotice] = useState('')
  const encodedId = encodeURIComponent(channelId)

  const mutation = useMutation({
    mutationFn: (seconds: number) => putApiSupermeshChannelIdConfiguration({ id: encodedId }, { collectIntervalSeconds: seconds }),
    onSuccess: async () => {
      setDraft(null)
      setErrorNotice('')
      setNotice(t('channelGithubPollIntervalSaved'))
      await onReload()
    },
    onError: () => {
      setNotice('')
      setErrorNotice(t('channelSaveFailed'))
    },
  })

  const rawValue = draft ?? String(currentInterval)
  const trimmedValue = rawValue.trim()
  const isStrictInt = /^\d+$/.test(trimmedValue)
  const parsed = isStrictInt ? Number(trimmedValue) : Number.NaN
  const valid = isStrictInt && Number.isSafeInteger(parsed) && parsed >= 60 && parsed <= 3600
  const invalidDraft = draft !== null && !valid
  const dirty = valid && parsed !== currentInterval
  const rateLimit = channel?.githubPool?.rateLimit ?? null
  const ratio = rateLimit?.limit && rateLimit.remaining !== null
    ? Math.max(0, Math.min(100, Math.round((rateLimit.remaining / rateLimit.limit) * 100)))
    : null
  const hasThrottleState = Boolean(rateLimit?.backoffUntil || rateLimit?.throttled)

  return (
    <Section title={t('channelGithubMonitorTitle')} description={t('channelGithubMonitorDescription')}>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-interval`} className="text-xs font-medium">{t('channelGithubPollInterval')}</label>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map(seconds => (
            <Button
              key={seconds}
              size="sm"
              variant={currentInterval === seconds && draft === null ? 'primary' : 'outline'}
              disabled={disabled || mutation.isPending}
              onClick={() => mutation.mutate(seconds)}
            >
              {seconds >= 60 ? `${seconds / 60}m` : `${seconds}s`}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Input
            id={`${id}-interval`}
            type="number"
            min={60}
            max={3600}
            step={10}
            value={rawValue}
            disabled={disabled || mutation.isPending}
            onChange={event => setDraft(event.target.value)}
            className="w-28"
          />
          {dirty && (
            <Button
              size="sm"
              variant="primary"
              disabled={disabled || mutation.isPending || !valid}
              onClick={() => mutation.mutate(parsed)}
            >
              {t('channelSaveConfiguration')}
            </Button>
          )}
        </div>
        {invalidDraft && (
          <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
            {t('channelGithubPollIntervalInvalid')}
          </p>
        )}
        <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelGithubPollIntervalHelp')}</p>
      </div>

      {channel?.kind === 'github' && (
        <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-(--dsw-alias-label-primary)">{t('channelGithubRateLimit')}</span>
            {rateLimit && rateLimit.limit !== null && rateLimit.remaining !== null && (
              <span className="font-mono text-(--dsw-alias-label-primary)">
                {rateLimit.remaining}
                {' / '}
                {rateLimit.limit}
              </span>
            )}
          </div>
          {ratio !== null
            ? (
                <>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--dsw-alias-border-l3)">
                    <div
                      className={`h-full rounded-full transition-all ${ratio < 20 ? 'bg-(--dsw-alias-state-warning-primary)' : 'bg-(--dsw-alias-state-business-primary)'}`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                  <div className="flex flex-col gap-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                    {rateLimit?.resetAt && (
                      <span>{t('channelGithubRateLimitReset', { time: formatTime(rateLimit.resetAt) })}</span>
                    )}
                    {rateLimit?.backoffUntil && (
                      <span className="text-(--dsw-alias-state-warning-primary)">
                        {t('channelGithubRateLimitBackoff', { time: formatTime(rateLimit.backoffUntil) })}
                      </span>
                    )}
                    {rateLimit?.throttled && (
                      <span className="text-(--dsw-alias-state-warning-primary)">
                        {t('channelGithubRateLimitThrottled', { seconds: String(rateLimit.effectiveIntervalSeconds) })}
                      </span>
                    )}
                  </div>
                </>
              )
            : hasThrottleState
              ? (
                  <div className="flex flex-col gap-0.5 text-[11px] leading-4 text-(--dsw-alias-state-warning-primary)">
                    {rateLimit?.backoffUntil && (
                      <span>{t('channelGithubRateLimitBackoff', { time: formatTime(rateLimit.backoffUntil) })}</span>
                    )}
                    {rateLimit?.throttled && (
                      <span>{t('channelGithubRateLimitThrottled', { seconds: String(rateLimit.effectiveIntervalSeconds) })}</span>
                    )}
                  </div>
                )
              : (
                  <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                    {t('channelGithubRateLimitEmpty')}
                  </p>
                )}
        </div>
      )}

      {notice && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{notice}</p>}
      {errorNotice && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{errorNotice}</p>}
    </Section>
  )
}
