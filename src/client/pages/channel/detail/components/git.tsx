import type { ReactNode } from 'react'
import type { PostApiSupermeshChannelidAuthenticationResponse } from '@/client/apis/index.type'
import { Button, Input, Modal, SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { useTimeoutPoll } from '@reause/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import {
  deleteApiSupermeshChannelIdAuthentication,
  deleteApiSupermeshChannelIdCredential,
  getApiSupermeshChannel,
  getApiSupermeshChannelIdAuthenticationAuthenticationId,
  postApiSupermeshChannelIdAuthentication,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { channelKindOf, CHANNELS } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdmissionNotice } from '@/client/pages/channel/detail/components/admission'
import { DeleteConfirmation } from '@/client/pages/channel/detail/components/delete-confirmation'
import { Environment } from '@/client/pages/channel/detail/components/environment'
import { GitHubAccountPool } from '@/client/pages/channel/detail/components/github-account-pool'
import { GitHubMonitorCard } from '@/client/pages/channel/detail/components/github-monitor-card'
import { DetailHeader } from '@/client/pages/channel/detail/components/header'
import { Section } from '@/client/pages/channel/detail/components/section'

type GitAuthTab = 'device' | 'token'

function credentialRejected(error: unknown): boolean {
  return error instanceof Error && error.message.includes('channel_auth_failed')
}

function normalizeHost(value: string): string {
  const trimmed = value.trim()
  return URL.canParse(trimmed) ? new URL(trimmed).href : trimmed
}

export function GitDetail({ channelId }: { channelId: string }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const channels = useQuery({
    queryKey: keys.channel,
    queryFn: ({ signal }) => getApiSupermeshChannel({ signal }),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })

  const channel = channels.data?.find(item => item.id === channelId)
  const kind = channel?.kind ?? channelKindOf(channelId)
  const displayName = channel?.name ?? t(CHANNELS[kind].label)
  const gitCaps = channel?.gitCapabilities
  const authMethods = channel?.authMethods ?? []
  const supportsCustomHost = Boolean(gitCaps?.customHost)
  const allowHttp = Boolean(gitCaps?.allowHttp ?? gitCaps?.customHost)
  const supportsDeviceAuth = Boolean(gitCaps?.deviceAuth || authMethods.includes('device'))
  const supportsTokenAuth = Boolean(gitCaps?.tokenAuth ?? (authMethods.includes('token') || !supportsDeviceAuth))
  const defaultHost = channel?.defaultHost ?? ''

  const savingRequest = useRef(false)
  const deletingRequest = useRef(false)
  const authRequest = useRef(false)
  const authId = useRef<string | null>(null)
  const lifetime = useRef(new AbortController())

  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState('')
  const [errorNotice, setErrorNotice] = useState('')
  const [token, setToken] = useState('')
  const [hostDraft, setHostDraft] = useState<string | null>(null)
  const [hostInvalid, setHostInvalid] = useState(false)
  const [commitName, setCommitName] = useState<string | null>(null)
  const [commitEmail, setCommitEmail] = useState<string | null>(null)
  const [confirmingEmail, setConfirmingEmail] = useState(false)
  const [methodDraft, setMethodDraft] = useState<GitAuthTab | null>(null)
  const [authentication, setAuthentication] = useState<PostApiSupermeshChannelidAuthenticationResponse | null>(null)
  const [authenticating, setAuthenticating] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [copyNotice, setCopyNotice] = useState('')
  const [poolBusy, setPoolBusy] = useState(false)

  // keep:effect Abort in-flight authentication and save requests when this channel view unmounts.
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])

  const effectiveHost = hostDraft ?? channel?.host ?? defaultHost
  const suggestion = channel?.commitEmailSuggestion ?? ''
  const nameValue = commitName ?? channel?.commitName ?? ''
  const emailValue = commitEmail ?? channel?.commitEmail ?? suggestion
  const emailMismatch = Boolean(suggestion) && Boolean(emailValue.trim()) && emailValue.trim().toLowerCase() !== suggestion.toLowerCase()
  const hasCredential = Boolean(channel?.hasCredential)
  const hostDirty = supportsCustomHost && normalizeHost(effectiveHost) !== normalizeHost(channel?.host ?? defaultHost)
  const identityDirty = nameValue.trim() !== (channel?.commitName ?? '').trim() || emailValue.trim() !== (channel?.commitEmail ?? '').trim()
  const dirty = hostDirty || identityDirty || token.length > 0
  const canSave = (hasCredential || Boolean(token.trim())) && (hostDirty || identityDirty || Boolean(token.trim()))

  const activeMethod: GitAuthTab = supportsDeviceAuth && supportsTokenAuth
    ? (methodDraft ?? 'device')
    : supportsDeviceAuth
      ? 'device'
      : 'token'

  const encodedId = encodeURIComponent(channelId)

  async function reload(): Promise<void> {
    await Promise.all([
      client.invalidateQueries({ queryKey: keys.channel, exact: true }),
      client.invalidateQueries({ queryKey: keys.node }),
    ])
  }

  function validateHost(): boolean {
    if (!supportsCustomHost)
      return true
    const trimmed = effectiveHost.trim()
    const url = URL.canParse(trimmed) ? new URL(trimmed) : null
    const protocolAllowed = Boolean(url && (url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')))
    const valid = Boolean(url && protocolAllowed && !url.username && !url.password && !url.search && !url.hash && url.pathname === '/')
    setHostInvalid(!valid)
    return valid
  }

  const hostInsecure = supportsCustomHost
    && allowHttp
    && URL.canParse(effectiveHost.trim())
    && new URL(effectiveHost.trim()).protocol === 'http:'

  const { pause, resume } = useTimeoutPoll(async () => {
    if (!authId.current || lifetime.current.signal.aborted)
      return
    try {
      const next = await getApiSupermeshChannelIdAuthenticationAuthenticationId(
        { id: encodedId, authenticationId: authId.current },
        { signal: lifetime.current.signal },
      )
      if (next.status === 'succeeded')
        await reload()
      applyAuthentication(next)
    }
    catch {
      failAuthentication()
    }
  }, 1000, { immediate: false })

  function applyAuthentication(value: PostApiSupermeshChannelidAuthenticationResponse): void {
    if (lifetime.current.signal.aborted)
      return
    if (
      !value
      || typeof value.id !== 'string'
      || !value.id
      || value.channelId !== channelId
      || typeof value.output !== 'string'
      || !['pending', 'succeeded', 'failed'].includes(value.status)
      || (authId.current && authId.current !== value.id)
      || (value.userCode !== undefined && typeof value.userCode !== 'string')
      || (value.verificationUri !== undefined && typeof value.verificationUri !== 'string')
    ) {
      throw new Error('invalid_authentication')
    }
    authId.current = value.id
    setAuthentication(value)
    if (value.status === 'pending') {
      setAuthNotice(t('channelAuthPending'))
      return
    }
    pause()
    if (value.status === 'succeeded') {
      setAuthNotice(t('channelAuthSucceeded'))
    }
    else if (value.error === 'gh_missing' || value.error === 'glab_missing') {
      setAuthNotice(t('channelAuthGhMissing'))
    }
    else if (value.error === 'channel_auth_network_timeout') {
      setAuthNotice(t('channelAuthNetworkTimeout'))
    }
    else if (value.error === 'channel_auth_cancelled') {
      setAuthNotice(t('channelAuthCancelled'))
    }
    else {
      setAuthNotice(t('channelAuthFailed'))
    }
    authRequest.current = false
    setAuthenticating(false)
  }

  function failAuthentication(): void {
    if (lifetime.current.signal.aborted)
      return
    pause()
    authRequest.current = false
    setAuthenticating(false)
    setAuthNotice(t('channelAuthFailed'))
  }

  const cancelAuth = async (): Promise<void> => {
    pause()
    try {
      await deleteApiSupermeshChannelIdAuthentication({ id: encodedId })
    }
    catch {}
    if (lifetime.current.signal.aborted)
      return
    authRequest.current = false
    authId.current = null
    setAuthenticating(false)
    setAuthNotice(t('channelAuthCancelled'))
  }

  const startAuth = useMutation({
    mutationFn: () => postApiSupermeshChannelIdAuthentication(
      { id: encodedId },
      supportsCustomHost && effectiveHost.trim() ? { host: effectiveHost.trim() } : {},
      { signal: lifetime.current.signal },
    ),
    onSettled: data => data?.status === 'pending' ? undefined : reload(),
  })

  const authorize = async (): Promise<void> => {
    if (!supportsDeviceAuth || authRequest.current || savingRequest.current)
      return
    if (!validateHost())
      return
    authRequest.current = true
    authId.current = null
    setAuthenticating(true)
    setAuthentication(null)
    setCopyNotice('')
    setAuthNotice(t('channelAuthStarting'))
    try {
      const value = await startAuth.mutateAsync()
      applyAuthentication(value)
      if (!lifetime.current.signal.aborted && value.status === 'pending')
        resume()
    }
    catch {
      failAuthentication()
    }
  }

  const copyCode = async (): Promise<void> => {
    if (!authentication?.userCode)
      return
    try {
      await navigator.clipboard.writeText(authentication.userCode)
      if (!lifetime.current.signal.aborted)
        setCopyNotice(t('channelAuthCopied'))
    }
    catch {
      if (!lifetime.current.signal.aborted)
        setCopyNotice(t('channelAuthCopyFailed'))
    }
  }

  const authHostOrigin = URL.canParse(effectiveHost || defaultHost)
    ? new URL(effectiveHost || defaultHost).origin
    : null
  const verification = authentication?.verificationUri && URL.canParse(authentication.verificationUri)
    ? new URL(authentication.verificationUri)
    : null
  const verificationUri = verification
    && authHostOrigin
    && (verification.protocol === 'https:' || (allowHttp && verification.protocol === 'http:'))
    && verification.origin === authHostOrigin
    && !verification.username
    && !verification.password
    ? verification.href
    : null

  const cancel = (): void => {
    setHostDraft(null)
    setHostInvalid(false)
    setCommitName(null)
    setCommitEmail(null)
    setToken('')
    setNotice('')
    setErrorNotice('')
    setAuthNotice('')
    setCopyNotice('')
    setAuthentication(null)
    setConfirmingEmail(false)
    authId.current = null
  }

  const saveMutation = useMutation({
    mutationFn: async (enabled: boolean | undefined) => {
      const payload = enabled !== undefined
        ? { enabled }
        : {
            ...(supportsCustomHost ? { host: effectiveHost.trim() } : {}),
            ...(commitName !== null ? { commitName: commitName.trim() } : {}),
            ...(commitEmail !== null ? { commitEmail: commitEmail.trim() } : {}),
            ...(token.trim()
              ? { token: token.trim(), ...(hasCredential ? {} : { enabled: true }) }
              : {}),
          }
      const result = await putApiSupermeshChannelIdConfiguration(
        { id: encodedId },
        payload,
        { signal: lifetime.current.signal },
      )
      if (!('channel' in result))
        throw new Error('channel_save_failed')
    },
    onSettled: reload,
  })
  const saving = saveMutation.isPending

  const commit = async (toggle: boolean): Promise<void> => {
    if (!channel || savingRequest.current || authRequest.current)
      return
    savingRequest.current = true
    setNotice('')
    setErrorNotice('')
    try {
      await saveMutation.mutateAsync(toggle ? !channel.enabled : undefined)
      if (lifetime.current.signal.aborted)
        return
      if (!toggle)
        cancel()
      setNotice(t('channelSaved'))
    }
    catch (error) {
      if (!lifetime.current.signal.aborted)
        setErrorNotice(t(credentialRejected(error) ? (kind === 'gitlab' ? 'channelGitlabAuthRejected' : 'channelAuthRejected') : 'channelSaveFailed'))
    }
    finally {
      savingRequest.current = false
    }
  }

  const save = async (toggle = false): Promise<void> => {
    if (!channel || savingRequest.current || authRequest.current || (toggle ? !hasCredential : !canSave))
      return
    if (!toggle && !validateHost())
      return
    if (!toggle && commitEmail !== null && emailMismatch) {
      setConfirmingEmail(true)
      return
    }
    await commit(toggle)
  }

  const openDelete = (): void => {
    if (!hasCredential || savingRequest.current || authRequest.current)
      return
    savingRequest.current = true
    setConfirmingDelete(true)
  }

  const closeDelete = (): void => {
    if (deletingRequest.current)
      return
    savingRequest.current = false
    setConfirmingDelete(false)
  }

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const result = await deleteApiSupermeshChannelIdCredential(
        { id: encodedId },
        { signal: lifetime.current.signal },
      )
      if (!('channel' in result))
        throw new Error('channel_delete_failed')
    },
    onSettled: reload,
  })

  const deleteCredentials = async (): Promise<void> => {
    if (!confirmingDelete || deletingRequest.current || !hasCredential)
      return
    deletingRequest.current = true
    setNotice('')
    setErrorNotice('')
    try {
      await deleteMutation.mutateAsync()
      if (lifetime.current.signal.aborted)
        return
      cancel()
    }
    catch {
      if (!lifetime.current.signal.aborted)
        setErrorNotice(t('channelDeleteFailed'))
    }
    finally {
      deletingRequest.current = false
      savingRequest.current = false
      if (!lifetime.current.signal.aborted)
        setConfirmingDelete(false)
    }
  }

  const busy = saving || authenticating || confirmingDelete || poolBusy
  const authTabs = [
    { value: 'device' as const, label: t('channelAuthorize'), id: `${id}-device`, panelId: `${id}-device-panel` },
    { value: 'token' as const, label: t('channelToken'), id: `${id}-token`, panelId: `${id}-token-panel` },
  ] as const

  return (
    <>
      <DetailHeader
        kind={kind}
        channel={channel}
        busy={busy}
        onDelete={openDelete}
        onToggle={() => void save(true)}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t(supportsCustomHost ? 'channelGitAvailabilityCustomHost' : 'channelGitAvailabilityDevice')}
      </p>

      {channels.isLoading && (
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>
      )}
      {channels.error && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelLoadFailed', { error: channels.error.message })}
        </p>
      )}

      <AdmissionNotice channel={channel} />
      {kind !== 'github' && <p className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('channelSingleAccount')}</p>}

      <div className="grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {kind === 'github' && (
            <GitHubAccountPool
              channelId={channelId}
              channel={channel}
              disabled={busy}
              onBusyChange={setPoolBusy}
              onAccountChanged={() => {
                setCommitName(null)
                setCommitEmail(null)
              }}
              onReload={reload}
            />
          )}

          {supportsCustomHost && (
            <Section title={t('channelSite')} description={t('channelSiteDescription')}>
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-host`} className="text-xs font-medium">{t('channelHost')}</label>
                <Input
                  id={`${id}-host`}
                  type="url"
                  value={effectiveHost}
                  disabled={busy}
                  onChange={(event) => {
                    setHostDraft(event.target.value)
                    setHostInvalid(false)
                  }}
                  onBlur={validateHost}
                  spellCheck={false}
                  autoComplete="url"
                  aria-invalid={hostInvalid}
                  aria-describedby={`${id}-host-help${hostInsecure ? ` ${id}-host-warning` : ''}${hostInvalid ? ` ${id}-host-error` : ''}`}
                />
                <p id={`${id}-host-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelHostHelp')}</p>
                {hostInsecure && (
                  <p id={`${id}-host-warning`} role="status" className="m-0 rounded-lg border border-(--dsw-alias-state-error-primary) px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                    {t('channelHostInsecure')}
                  </p>
                )}
                {hostInvalid && (
                  <p id={`${id}-host-error`} role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
                    {t('channelHostInvalid')}
                  </p>
                )}
              </div>
            </Section>
          )}

          <Section title={t('channelAccount')} description={t('channelAccountDescription')}>
            <div className="grid gap-3 @min-[540px]:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-commit-name`} className="text-xs font-medium">{t('channelCommitName')}</label>
                <Input
                  id={`${id}-commit-name`}
                  placeholder="Supermesh Bot"
                  value={nameValue}
                  onChange={event => setCommitName(event.target.value)}
                  disabled={busy}
                  maxLength={200}
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-commit-email`} className="text-xs font-medium">{t('channelCommitEmail')}</label>
                <Input
                  id={`${id}-commit-email`}
                  type="email"
                  placeholder={suggestion || 'bot@example.com'}
                  value={emailValue}
                  onChange={event => setCommitEmail(event.target.value)}
                  disabled={busy}
                  maxLength={254}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={`${id}-commit-help`}
                />
              </div>
            </div>
            <p id={`${id}-commit-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelCommitHelp')}</p>

            {(supportsDeviceAuth || supportsTokenAuth) && (
              <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4">
                {supportsDeviceAuth && supportsTokenAuth && (
                  <div className="max-w-full overflow-x-auto">
                    <SegmentedTabs
                      value={activeMethod}
                      onChange={setMethodDraft}
                      items={authTabs}
                      label={t('channelLoginMethod')}
                      size="sm"
                      className="w-fit"
                    />
                  </div>
                )}

                <div
                  key={activeMethod}
                  id={`${id}-${activeMethod}-panel`}
                  role={supportsDeviceAuth && supportsTokenAuth ? 'tabpanel' : undefined}
                  aria-labelledby={supportsDeviceAuth && supportsTokenAuth ? `${id}-${activeMethod}` : undefined}
                  className="flex min-w-0 flex-col items-start gap-3"
                >
                  {activeMethod === 'device' && supportsDeviceAuth
                    ? (
                        <>
                          <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                            {kind === 'github'
                              ? t('channelGithubAuthorizeDescription')
                              : t('channelGitAuthorizeDescription', { name: displayName })}
                          </p>
                          {kind === 'github' && Boolean(channel?.missingScopes?.includes('workflow')) && (
                            <p role="alert" className="m-0 w-full rounded-lg border border-(--dsw-alias-state-warning-primary)/30 bg-(--dsw-alias-state-warning-primary)/10 px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-warning-primary)">
                              {t('channelGithubMissingWorkflowScope')}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" variant="primary" disabled={busy} onClick={() => void authorize()}>
                              {t('channelAuthorizeAction', { name: displayName })}
                            </Button>
                            {authenticating && (
                              <Button size="sm" variant="outline" onClick={() => void cancelAuth()}>
                                {t('channelAuthCancel')}
                              </Button>
                            )}
                            {authNotice && <p role="status" className="m-0 text-xs leading-5">{authNotice}</p>}
                          </div>
                          {authentication?.userCode && (
                            <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-(--dsw-alias-label-secondary)">{t('channelAuthCode')}</span>
                                <code className="rounded bg-(--dsw-alias-bg-secondary) px-2 py-0.5 font-mono text-sm font-semibold tracking-wider text-(--dsw-alias-label-primary)">
                                  {authentication.userCode}
                                </code>
                                <Button size="sm" variant="outline" onClick={() => void copyCode()}>{t('channelAuthCopyCode')}</Button>
                                {copyNotice && <span role="status" className="text-(--dsw-alias-label-secondary)">{copyNotice}</span>}
                              </div>
                              {verificationUri && (
                                <a
                                  href={verificationUri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center rounded-md bg-(--dsw-alias-state-business-primary) px-2.5 py-1 text-xs font-medium text-white no-underline hover:opacity-90"
                                >
                                  {t('channelAuthOpenVerification')}
                                </a>
                              )}
                            </div>
                          )}
                          {!authentication?.userCode && verificationUri && (
                            <a href={verificationUri} target="_blank" rel="noopener noreferrer" className="text-xs text-(--dsw-alias-state-business-primary) underline">
                              {t('channelAuthOpenVerification')}
                            </a>
                          )}
                          {authentication?.output && (
                            <pre aria-label={t('channelAuthOutput')} className="m-0 w-full whitespace-pre-wrap break-words rounded-lg bg-(--dsw-alias-card-fill) px-3 py-2 font-mono text-xs leading-5">
                              {authentication.output}
                            </pre>
                          )}
                        </>
                      )
                    : (
                        <>
                          <label htmlFor={`${id}-token-value`} className="text-xs font-medium">{t('channelTokenLabel')}</label>
                          <Input
                            id={`${id}-token-value`}
                            className="w-full min-w-0"
                            type="password"
                            value={token}
                            onChange={event => setToken(event.target.value)}
                            disabled={busy}
                            autoComplete="new-password"
                            placeholder={t('channelTokenPlaceholder')}
                            aria-describedby={`${id}-token-help`}
                          />
                          <p id={`${id}-token-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                            {t('channelGitTokenDescription')}
                          </p>
                        </>
                      )}
                </div>
              </div>
            )}

            {notice && <p role="status" className="m-0 text-xs leading-5">{notice}</p>}
            {errorNotice && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{errorNotice}</p>}

            {dirty && (
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={cancel}>{t('channelCancel')}</Button>
                <Button size="sm" variant="primary" disabled={busy || !canSave} onClick={() => void save()}>
                  {t(saving ? 'channelSaving' : 'channelSaveConfiguration')}
                </Button>
              </div>
            )}
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {Boolean(gitCaps?.pollInterval) && (
            <GitHubMonitorCard
              channelId={channelId}
              channel={channel}
              disabled={busy}
              onReload={reload}
            />
          )}
          <Environment channel={channel} description={t('channelGitWorkerIdentity', { name: displayName })} />
        </div>
      </div>

      <Modal
        open={confirmingEmail}
        onClose={() => setConfirmingEmail(false)}
        title={t('channelCommitEmailMismatchTitle')}
        closeLabel={t('channelCancel')}
        description={t('channelCommitEmailMismatchDescription', { email: emailValue.trim(), suggestion })}
        footer={(
          <>
            <Button variant="outline" disabled={saving} onClick={() => setConfirmingEmail(false)}>{t('channelCancel')}</Button>
            <Button
              variant="primary"
              disabled={saving}
              onClick={() => {
                setConfirmingEmail(false)
                void commit(false)
              }}
            >
              {t('channelCommitEmailMismatchConfirm')}
            </Button>
          </>
        )}
      />

      <DeleteConfirmation
        open={confirmingDelete}
        deleting={deleteMutation.isPending}
        onClose={closeDelete}
        onConfirm={() => void deleteCredentials()}
      />
    </>
  )
}
