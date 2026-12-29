import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelidDiagnosticsResponse, GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { GitMergeIdentityMode } from '@/types/git'
import { Button, IconChevronDownOutlineRegular, Menu, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import {
  deleteApiSupermeshChannelIdAccountAccountId,
  getApiSupermeshChannelIdDiagnostics,
  postApiSupermeshChannelIdAccountImportHost,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/channel/detail/components/section'

type ChannelItem = GetApiSupermeshChannelResponse[number]

export function GitHubAccountPool({
  channelId,
  channel,
  disabled,
  onBusyChange,
  onAccountChanged,
  onReload,
}: {
  channelId: string
  channel?: ChannelItem
  disabled: boolean
  onBusyChange?: (busy: boolean) => void
  onAccountChanged?: () => void
  onReload: () => Promise<void>
}): ReactNode {
  const { t } = useTranslation()
  const pool = channel?.githubPool
  const accounts = pool?.accounts ?? []
  const encodedId = encodeURIComponent(channelId)

  const [monitorMenuOpen, setMonitorMenuOpen] = useState(false)
  const [mergeMenuOpen, setMergeMenuOpen] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [diagnostics, setDiagnostics] = useState<GetApiSupermeshChannelidDiagnosticsResponse | null>(null)

  const roleMutation = useMutation({
    mutationFn: (payload: {
      botAccountId?: string | null
      monitorAccountId?: string | null
      mergeMode?: GitMergeIdentityMode
      mergeAccountId?: string | null
    }) => putApiSupermeshChannelIdConfiguration({ id: encodedId }, payload),
    onMutate: () => onBusyChange?.(true),
    onSuccess: async (_data, variables) => {
      setErrorMessage('')
      setStatusMessage(t('channelSaved'))
      if (variables.botAccountId !== undefined)
        onAccountChanged?.()
      await onReload()
    },
    onError: () => {
      setStatusMessage('')
      setErrorMessage(t('channelSaveFailed'))
    },
    onSettled: () => onBusyChange?.(false),
  })

  const importMutation = useMutation({
    mutationFn: () => postApiSupermeshChannelIdAccountImportHost({ id: encodedId }),
    onMutate: () => onBusyChange?.(true),
    onSuccess: async (data) => {
      setErrorMessage('')
      setStatusMessage(t('channelGithubImportHostSuccess', { login: data.account.login }))
      onAccountChanged?.()
      await onReload()
    },
    onError: (error) => {
      setStatusMessage('')
      const msg = error instanceof Error ? error.message : ''
      if (msg.includes('gh_missing'))
        setErrorMessage(t('channelAuthGhMissing'))
      else if (msg.includes('host_gh_not_logged_in'))
        setErrorMessage(t('channelGithubHostNotLoggedIn'))
      else if (msg.includes('channel_auth_failed'))
        setErrorMessage(t('channelAuthRejected'))
      else
        setErrorMessage(t('channelGithubImportHostFailed'))
    },
    onSettled: () => onBusyChange?.(false),
  })

  const removeMutation = useMutation({
    mutationFn: (accountId: string) => deleteApiSupermeshChannelIdAccountAccountId({
      id: encodedId,
      accountId: encodeURIComponent(accountId),
    }),
    onMutate: () => onBusyChange?.(true),
    onSuccess: async () => {
      setErrorMessage('')
      setStatusMessage(t('channelSaved'))
      onAccountChanged?.()
      await onReload()
    },
    onError: () => {
      setStatusMessage('')
      setErrorMessage(t('channelDeleteFailed'))
    },
    onSettled: () => onBusyChange?.(false),
  })

  const diagnosticsMutation = useMutation({
    mutationFn: () => getApiSupermeshChannelIdDiagnostics({ id: encodedId }),
    onSuccess: async (data) => {
      setErrorMessage('')
      setDiagnostics(data)
      await onReload()
    },
    onError: () => {
      setDiagnostics(null)
      setStatusMessage('')
      setErrorMessage(t('channelGithubDiagnosticsFailed'))
    },
  })

  const busy = disabled || roleMutation.isPending || importMutation.isPending || removeMutation.isPending
  const hostDefault = diagnostics?.hostDefault ?? pool?.hostDefault ?? null

  const tokenKindLabel = (kind: string): string => {
    if (kind === 'oauth')
      return t('channelGithubTokenKindOauth')
    if (kind === 'classic_pat')
      return t('channelGithubTokenKindClassic')
    if (kind === 'fine_grained_pat')
      return t('channelGithubTokenKindFineGrained')
    return ''
  }

  const sourceLabel = (source: string): string => {
    if (source === 'device')
      return t('channelGithubSourceDevice')
    if (source === 'host_gh')
      return t('channelGithubSourceHostGh')
    return t('channelGithubSourceToken')
  }

  const monitorAccount = pool?.monitorAccountId
    ? accounts.find(acc => acc.id === pool.monitorAccountId)
    : undefined
  const monitorDisplay = monitorAccount ? monitorAccount.login : t('channelGithubRoleMonitorReuseBot')

  const mergeMode = pool?.mergeMode ?? 'bot'
  const mergeAccount = pool?.mergeAccountId
    ? accounts.find(acc => acc.id === pool.mergeAccountId)
    : undefined
  const mergeDisplay = mergeMode === 'host_default'
    ? t('channelGithubMergeModeHostDefault')
    : mergeMode === 'account' && mergeAccount
      ? t('channelGithubMergeModeAccount', { login: mergeAccount.login })
      : t('channelGithubMergeModeBot')

  const hostStatusText = !hostDefault
    ? '—'
    : !hostDefault.cliInstalled
        ? t('channelGithubHostDefaultMissing')
        : hostDefault.authenticated && hostDefault.login
          ? t('channelGithubHostDefaultReady', { login: hostDefault.login })
          : t('channelGithubHostDefaultNotLoggedIn')

  return (
    <Section title={t('channelGithubPoolTitle')} description={t('channelGithubPoolDescription')}>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => importMutation.mutate()}>
          {t(importMutation.isPending ? 'channelGithubImportingHost' : 'channelGithubImportHost')}
        </Button>
        <Button size="sm" variant="outline" disabled={diagnosticsMutation.isPending} onClick={() => diagnosticsMutation.mutate()}>
          {t(diagnosticsMutation.isPending ? 'channelGithubDiagnosticsRunning' : 'channelGithubDiagnosticsRun')}
        </Button>
        <span className="text-xs text-(--dsw-alias-label-secondary)">
          {t('channelGithubHostDefaultLabel')}
          {': '}
          <span className="text-(--dsw-alias-label-primary)">{hostStatusText}</span>
        </span>
      </div>

      {diagnostics && (
        <div className="flex flex-col gap-1.5">
          {!diagnostics.cliInstalled && (
            <p role="alert" className="m-0 rounded-lg border border-(--dsw-alias-state-warning-primary)/30 bg-(--dsw-alias-state-warning-primary)/10 px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-warning-primary)">
              {t('channelGithubDiagnosticsCliMissing')}
            </p>
          )}
          {!diagnostics.proxyReachable && (
            <p role="alert" className="m-0 rounded-lg border border-(--dsw-alias-state-error-primary)/30 bg-(--dsw-alias-state-error-primary)/10 px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
              {t('channelGithubDiagnosticsProxyFailed', { error: diagnostics.proxyError || 'network error' })}
            </p>
          )}
          {diagnostics.cliInstalled && diagnostics.proxyReachable && (
            <p role="status" className="m-0 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {t('channelGithubDiagnosticsOk', { version: diagnostics.cliVersion || 'gh' })}
            </p>
          )}
        </div>
      )}

      {accounts.length === 0
        ? (
            <p className="m-0 rounded-lg border border-dashed border-(--dsw-alias-border-l3) px-3 py-2.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {t('channelGithubPoolEmpty')}
            </p>
          )
        : (
            <div className="flex flex-col gap-2">
              {accounts.map((acc) => {
                const isBot = pool?.botAccountId === acc.id
                const isMonitor = pool?.monitorAccountId === acc.id
                const isMerge = mergeMode === 'account' && pool?.mergeAccountId === acc.id
                const kindText = tokenKindLabel(acc.tokenKind)
                return (
                  <div
                    key={acc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{acc.login}</span>
                        {kindText && <Tag tone="quiet">{kindText}</Tag>}
                        <Tag tone="quiet">{sourceLabel(acc.source)}</Tag>
                        {isBot && <Tag tone="info">{t('channelGithubAccountActiveBot')}</Tag>}
                        {isMonitor && <Tag tone="success">{t('channelGithubAccountActiveMonitor')}</Tag>}
                        {isMerge && <Tag tone="warning">{t('channelGithubAccountActiveMerge')}</Tag>}
                      </div>
                      <p className="m-0 mt-0.5 truncate text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                        {acc.commitName}
                        {' '}
                        &lt;
                        {acc.commitEmail || acc.commitEmailSuggestion}
                        &gt;
                      </p>
                      {acc.missingScopes.length > 0 && (
                        <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-state-warning-primary)">
                          {acc.missingScopes.length === 1 && acc.missingScopes[0] === 'workflow'
                            ? t('channelGithubMissingWorkflowScope')
                            : t('channelGithubMissingScopes', { scopes: acc.missingScopes.join(', ') })}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isBot && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || !acc.hasCredential}
                          onClick={() => roleMutation.mutate({ botAccountId: acc.id })}
                        >
                          {t('channelGithubAccountSetBot')}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => removeMutation.mutate(acc.id)}
                      >
                        {t('channelGithubAccountRemove')}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

      <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelGithubRoleMonitor')}</div>
            <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelGithubRoleMonitorHelp')}</p>
          </div>
          <Menu
            open={monitorMenuOpen}
            onClose={() => setMonitorMenuOpen(false)}
            items={[
              { id: '__bot__', label: t('channelGithubRoleMonitorReuseBot') },
              ...accounts.filter(acc => acc.hasCredential).map(acc => ({ id: acc.id, label: acc.login })),
            ]}
            selectedId={pool?.monitorAccountId ?? '__bot__'}
            onSelect={(selected) => {
              setMonitorMenuOpen(false)
              roleMutation.mutate({ monitorAccountId: selected === '__bot__' ? null : selected })
            }}
            align="end"
            side="bottom"
            portal
            dense
            anchor={(
              <Button
                size="sm"
                variant="outline"
                disabled={busy || accounts.length === 0}
                aria-haspopup="menu"
                aria-expanded={monitorMenuOpen}
                onClick={() => setMonitorMenuOpen(prev => !prev)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>{monitorDisplay}</span>
                  <IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${monitorMenuOpen ? 'rotate-180' : ''}`} />
                </span>
              </Button>
            )}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelGithubRoleMerge')}</div>
            <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelGithubRoleMergeHelp')}</p>
          </div>
          <Menu
            open={mergeMenuOpen}
            onClose={() => setMergeMenuOpen(false)}
            items={[
              { id: 'mode:bot', label: t('channelGithubMergeModeBot') },
              { id: 'mode:host_default', label: t('channelGithubMergeModeHostDefault') },
              ...accounts.filter(acc => acc.hasCredential).map(acc => ({
                id: `acc:${acc.id}`,
                label: t('channelGithubMergeModeAccount', { login: acc.login }),
              })),
            ]}
            selectedId={mergeMode === 'account' && pool?.mergeAccountId ? `acc:${pool.mergeAccountId}` : `mode:${mergeMode}`}
            onSelect={(selected) => {
              setMergeMenuOpen(false)
              if (selected === 'mode:bot')
                roleMutation.mutate({ mergeMode: 'bot', mergeAccountId: null })
              else if (selected === 'mode:host_default')
                roleMutation.mutate({ mergeMode: 'host_default', mergeAccountId: null })
              else if (selected.startsWith('acc:'))
                roleMutation.mutate({ mergeMode: 'account', mergeAccountId: selected.slice(4) })
            }}
            align="end"
            side="bottom"
            portal
            dense
            anchor={(
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                aria-haspopup="menu"
                aria-expanded={mergeMenuOpen}
                onClick={() => setMergeMenuOpen(prev => !prev)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>{mergeDisplay}</span>
                  <IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${mergeMenuOpen ? 'rotate-180' : ''}`} />
                </span>
              </Button>
            )}
          />
        </div>
      </div>

      {statusMessage && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{statusMessage}</p>}
      {errorMessage && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{errorMessage}</p>}
    </Section>
  )
}
