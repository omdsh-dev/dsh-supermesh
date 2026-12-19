import type { ReactNode } from 'react'
import type { ChatChannelId } from '@/types/chat'
import { Button, Input, StateDot, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import {
  deleteApiSupermeshChatAdminBindId,
  getApiSupermeshChatAdminBind,
  getApiSupermeshSetting,
  postApiSupermeshChatAdminBind,
} from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatChannelName, middleEllipsis } from '@/utils/display'

interface CreatedSecretState {
  id: string
  code: string
  expiresAt: string
  account?: string
}

function formatClockTime(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime()))
    return iso
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function ChatAdminBind({
  channelId,
  administrators,
  disabled = false,
  flat = false,
  onBound,
}: {
  channelId?: ChatChannelId
  administrators?: readonly string[]
  disabled?: boolean
  flat?: boolean
  onBound?: (bound: { boundSenderId?: string, account?: string }) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const [account, setAccount] = useState('')
  const [created, setCreated] = useState<CreatedSecretState | null>(null)
  const [copied, setCopied] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const syncedUsedIdsRef = useRef<Set<string>>(new Set())

  const settingQuery = useQuery({
    queryKey: keys.setting,
    queryFn: () => getApiSupermeshSetting(),
    enabled: administrators === undefined,
  })
  const adminAccounts = (administrators ?? settingQuery.data?.administrators ?? [])
    .map(name => name.trim())
    .filter(Boolean)

  const listQuery = useQuery({
    queryKey: keys.chatAdminBind(channelId),
    queryFn: () => getApiSupermeshChatAdminBind(channelId ? { channel: channelId } : undefined),
    refetchInterval: (query) => {
      const items = query.state.data?.tokens ?? []
      const hasPending = Boolean(created) || items.some(item => item.status === 'pending')
      return hasPending ? 2_500 : false
    },
  })

  const tokens = listQuery.data?.tokens ?? []
  const createdToken = created ? tokens.find(item => item.id === created.id) : undefined
  const createdUsed = createdToken?.status === 'used'
  const createdInactive = createdToken && createdToken.status !== 'pending' && createdToken.status !== 'used'

  // keep:effect Refresh channel and member queries immediately when a polled bind token transitions to used.
  useEffect(() => {
    const newlyUsed = tokens.filter(item => item.status === 'used' && !syncedUsedIdsRef.current.has(item.id))
    if (newlyUsed.length === 0)
      return
    for (const item of newlyUsed) {
      syncedUsedIdsRef.current.add(item.id)
      onBound?.({ boundSenderId: item.boundSenderId, account: item.account })
    }
    void client.invalidateQueries({ queryKey: keys.channel })
    void client.invalidateQueries({ queryKey: keys.chat })
    void client.invalidateQueries({ queryKey: keys.setting })
  }, [client, onBound, tokens])

  const createMutation = useMutation({
    mutationFn: () => postApiSupermeshChatAdminBind({
      ...(channelId ? { channelId } : {}),
      ...(account.trim() ? { account: account.trim() } : {}),
    }),
    onSuccess: (res) => {
      setErrorMessage(null)
      setCopied(false)
      setCreated({
        id: res.token.id,
        code: res.code,
        expiresAt: res.token.expiresAt,
        account: res.token.account,
      })
      void client.invalidateQueries({ queryKey: keys.chatAdminBind(channelId) })
    },
    onError: (error: unknown) => {
      setErrorMessage(error instanceof Error ? error.message : String(error))
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (tokenId: string) => deleteApiSupermeshChatAdminBindId({ id: tokenId }),
    onSuccess: (_res, tokenId) => {
      setErrorMessage(null)
      if (created?.id === tokenId)
        setCreated(null)
      void client.invalidateQueries({ queryKey: keys.chatAdminBind(channelId) })
    },
    onError: (error: unknown) => {
      setErrorMessage(error instanceof Error ? error.message : String(error))
    },
  })

  const copyCode = async (): Promise<void> => {
    if (!created?.code)
      return
    try {
      await navigator.clipboard.writeText(created.code)
      setCopied(true)
      window.setTimeout(setCopied, 2_000, false)
    }
    catch {}
  }

  const busy = disabled || createMutation.isPending || revokeMutation.isPending
  const pendingTokens = tokens.filter(item => item.status === 'pending' && item.id !== created?.id)
  const recentUsedTokens = tokens.filter(item => item.status === 'used' && item.id !== created?.id).slice(0, 3)

  return (
    <div className={flat ? 'flex flex-col gap-3' : 'flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
            {t('channelChatAdminBindTitle')}
          </h4>
          <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            {t(channelId ? 'channelChatAdminBindHelp' : 'channelChatAdminBindGlobalHelp')}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={`${id}-account`}
          value={account}
          disabled={busy}
          maxLength={100}
          autoComplete="off"
          placeholder={t('channelChatAdminBindAccountPlaceholder')}
          className="min-w-52 flex-1 !text-xs"
          onChange={event => setAccount(event.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => createMutation.mutate()}
        >
          {createMutation.isPending ? t('channelChatAdminBindGenerating') : t('channelChatAdminBindGenerate')}
        </Button>
      </div>

      {adminAccounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {adminAccounts.slice(0, 6).map((name) => {
            const active = account.trim().toLowerCase() === name.toLowerCase()
            return (
              <button
                key={name}
                type="button"
                disabled={busy}
                onClick={() => setAccount(active ? '' : name)}
                className={`inline-flex h-6 cursor-pointer items-center rounded-md border px-2 font-[inherit] text-[11px] leading-4 transition-colors disabled:cursor-default disabled:opacity-50 ${
                  active
                    ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-interactive-bg-hover) text-(--dsw-alias-label-primary)'
                    : 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)'
                }`}
              >
                {name}
              </button>
            )
          })}
        </div>
      )}

      {created && !createdInactive && (
        <div className="flex flex-col gap-2 rounded-lg border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) p-3">
          {createdUsed && createdToken
            ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-(--dsw-alias-state-success-primary)">
                    <StateDot state="done" size={7} />
                    <span>
                      {t('channelChatAdminBindSuccess', {
                        member: createdToken.boundSenderName || createdToken.boundSenderId || '',
                        id: middleEllipsis(createdToken.boundSenderId || '', { head: 8, tail: 6 }),
                      })}
                    </span>
                  </span>
                  {createdToken.boundChannelId && (
                    <Tag tone="success">{formatChannelName(createdToken.boundChannelId)}</Tag>
                  )}
                </div>
              )
            : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <code className="select-all rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2.5 py-1 font-mono text-sm font-semibold tracking-wider text-(--dsw-alias-label-primary)">
                      {created.code}
                    </code>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => void copyCode()}>
                        {copied ? t('channelChatAdminBindCopied') : t('channelChatAdminBindCopy')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-(--dsw-alias-state-error-primary)!"
                        disabled={revokeMutation.isPending}
                        onClick={() => revokeMutation.mutate(created.id)}
                      >
                        {t('channelChatAdminBindRevoke')}
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                    <span className="inline-flex items-center gap-1.5">
                      <StateDot state="ongoing" size={8} />
                      <span>{t('channelChatAdminBindWaiting')}</span>
                    </span>
                    <span className="tabular-nums text-(--dsw-alias-label-tertiary)">
                      {t('channelChatAdminBindExpiresAt', { time: formatClockTime(created.expiresAt) })}
                    </span>
                  </div>
                  <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
                    {t('channelChatAdminBindSendHint')}
                  </p>
                </>
              )}
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelChatAdminBindError', { error: errorMessage })}
        </p>
      )}

      {(pendingTokens.length > 0 || recentUsedTokens.length > 0) && (
        <div className="flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-2.5">
          <span className="text-[11px] leading-4 font-medium text-(--dsw-alias-label-secondary)">
            {t('channelChatAdminBindRecentTitle')}
          </span>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {pendingTokens.map(item => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 text-xs"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <span className="font-mono text-(--dsw-alias-label-primary)">{item.codeHint}</span>
                  <Tag tone="warning">{t('channelChatAdminBindStatusPending')}</Tag>
                  {item.account && <span className="truncate text-[11px] text-(--dsw-alias-label-secondary)">{item.account}</span>}
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums">
                    {t('channelChatAdminBindExpiresAt', { time: formatClockTime(item.expiresAt) })}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6! px-2! text-[11px]! text-(--dsw-alias-state-error-primary)!"
                    disabled={revokeMutation.isPending}
                    onClick={() => revokeMutation.mutate(item.id)}
                  >
                    {t('channelChatAdminBindRevoke')}
                  </Button>
                </span>
              </li>
            ))}
            {recentUsedTokens.map(item => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 text-xs"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Tag tone="success">{t('channelChatAdminBindStatusUsed')}</Tag>
                  <span className="truncate font-medium text-(--dsw-alias-label-primary)">
                    {item.boundSenderName || middleEllipsis(item.boundSenderId || '', { head: 8, tail: 6 })}
                  </span>
                  {item.account && <span className="truncate text-[11px] text-(--dsw-alias-label-secondary)">{`→ ${item.account}`}</span>}
                  {item.boundChannelId && <Tag tone="quiet">{formatChannelName(item.boundChannelId)}</Tag>}
                </span>
                {item.usedAt && (
                  <span className="text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums">
                    {formatClockTime(item.usedAt)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
