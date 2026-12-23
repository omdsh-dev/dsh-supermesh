import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse, PutApiSupermeshChannelidConfigurationBody } from '@/client/apis/index.type'
import type { ChatConfigFormDraft, ChatDetailTab, ScenarioPresetId } from '@/client/pages/channel/detail/components/chat-model'
import type { ChatChannelId, ChatObserverConfig, ChatObserverCriteria } from '@/types/chat'
import { Button, SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { CHAT_SCENARIO_PRESET_SPECS } from '@/channel/chat/config'
import {
  deleteApiSupermeshChannelId,
  deleteApiSupermeshChannelIdCredential,
  getApiSupermeshChannel,
  getApiSupermeshChatMember,
  getApiSupermeshProject,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { channelKindOf } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { refreshChatChannels } from '@/client/config/refresh'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { ChatAccessTab } from '@/client/pages/channel/detail/components/chat-access-tab'
import { ChatAdvancedTab } from '@/client/pages/channel/detail/components/chat-advanced-tab'
import { ChatConnectionSection } from '@/client/pages/channel/detail/components/chat-connection'
import { fromGroupDrafts } from '@/client/pages/channel/detail/components/chat-groups'
import { ChatGroupsTab } from '@/client/pages/channel/detail/components/chat-groups-tab'
import {
  isCredentialAuthError,
  serializeDraftSignature,
  toFormDraft,
  validateChatForm,
} from '@/client/pages/channel/detail/components/chat-model'
import { fromBindingDrafts } from '@/client/pages/channel/detail/components/chat-user-bindings'
import { DeleteConfirmation } from '@/client/pages/channel/detail/components/delete-confirmation'
import { Environment } from '@/client/pages/channel/detail/components/environment'
import { DetailHeader } from '@/client/pages/channel/detail/components/header'
import { middleEllipsis } from '@/utils/display'

type ChannelItem = GetApiSupermeshChannelResponse[number]

export function ChatDetail({ kind }: { kind: ChatChannelId }): ReactNode {
  const channels = useQuery({
    queryKey: keys.channel,
    queryFn: ({ signal }) => getApiSupermeshChannel({ signal }),
    refetchInterval: 8_000,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })

  const channel = channels.data?.find(item => item.id === kind)
  return (
    <ChatDetailForm
      key={kind}
      kind={kind}
      channel={channel}
      loading={channels.isLoading}
      loadError={channels.error}
    />
  )
}

function ChatDetailForm({ kind, channel, loading, loadError }: {
  kind: ChatChannelId
  channel?: ChannelItem
  loading: boolean
  loadError: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const { go } = useActions()
  const client = useQueryClient()
  const id = useId()
  const encodedId = encodeURIComponent(kind)
  const isCustomInstance = kind.includes(':')
  const hasCredential = Boolean(channel?.hasCredential)

  const capabilities = channel?.capabilities ?? []
  const authMethods = channel?.authMethods ?? []
  const hasGroup = capabilities.includes('group') && !capabilities.includes('private_only')
  const supportsQr = authMethods.includes('qr') || capabilities.includes('qr_bind')
  const supportsManual = authMethods.includes('app_secret') || (!supportsQr && authMethods.length === 0)

  const projects = useQuery({
    queryKey: keys.project,
    queryFn: () => getApiSupermeshProject(),
    enabled: hasCredential && hasGroup,
  })
  const membersQuery = useQuery({
    queryKey: keys.chatMembers(kind),
    queryFn: ({ signal }) => getApiSupermeshChatMember({ channel: kind }, { signal }),
    enabled: hasCredential,
    refetchInterval: 8_000,
  })
  const knownMembers = membersQuery.data?.members ?? []
  const projectOptions = (projects.data ?? [])
    .filter(project => project.available !== false)
    .map(project => ({ id: project.id, name: project.name }))

  const baseline = toFormDraft(channel?.chatConfig)
  const [activeTab, setActiveTab] = useState<ChatDetailTab>('connection')
  const [editingCredentials, setEditingCredentials] = useState(false)
  const [appIdDraft, setAppIdDraft] = useState<string | null>(null)
  const [appSecret, setAppSecret] = useState('')
  const [formDraft, setFormDraft] = useState<ChatConfigFormDraft | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [bindingError, setBindingError] = useState<string | null>(null)

  const refreshChannel = () => refreshChatChannels(client)

  const saveMutation = useMutation({
    mutationFn: (body: PutApiSupermeshChannelidConfigurationBody) =>
      putApiSupermeshChannelIdConfiguration({ id: encodedId }, body),
    onSettled: refreshChannel,
  })

  const clearMutation = useMutation({
    mutationFn: () => deleteApiSupermeshChannelIdCredential({ id: encodedId }),
    onSettled: refreshChannel,
  })

  const deleteInstanceMutation = useMutation({
    mutationFn: () => deleteApiSupermeshChannelId({ id: encodedId }),
    onSettled: refreshChannel,
  })

  const effectiveAppId = appIdDraft ?? channel?.appId ?? ''
  const effectiveForm = formDraft ?? baseline
  const appIdChanged = appIdDraft !== null && appIdDraft.trim() !== (channel?.appId ?? '').trim()
  const secretEntered = appSecret.trim().length > 0
  const credentialsDirty = appIdChanged || secretEntered
  const credentialsValid = !credentialsDirty || (Boolean(effectiveAppId.trim()) && (hasCredential || secretEntered))

  const validation = validateChatForm(effectiveForm)
  const effectiveBindings = fromBindingDrafts(effectiveForm.bindings)
  const configDirty = formDraft !== null && serializeDraftSignature(formDraft) !== serializeDraftSignature(baseline)
  const dirty = credentialsDirty || configDirty
  const formValid = credentialsValid
    && validation.intervalValid
    && validation.countValid
    && validation.debounceValid
    && validation.quietHoursValid
    && validation.personaValid
    && validation.observerValid
    && validation.bindingsValid
    && validation.groupsValid
  const busy = saveMutation.isPending || clearMutation.isPending || deleteInstanceMutation.isPending

  const applyPreset = (preset: ScenarioPresetId): void => {
    const spec = CHAT_SCENARIO_PRESET_SPECS[preset]
    setFormDraft((prev) => {
      const current = prev ?? baseline
      return {
        ...current,
        scenarioPreset: preset,
        directEnabled: spec.directEnabled,
        passiveGroupEnabled: spec.passiveGroupEnabled,
        passiveIntervalSeconds: spec.passiveIntervalSeconds,
        passiveMessageCount: spec.passiveMessageCount,
        passiveTicketPolicy: spec.passiveTicketPolicy,
        inboundDebounceSeconds: preset === 'active' ? 1.5 : 1.8,
        observer: {
          ...current.observer,
          ...spec.observer,
          criteria: current.observer.criteria,
        },
      }
    })
    setNotice(null)
    setErrorMessage(null)
  }

  const editForm = (patch: Partial<ChatConfigFormDraft>): void => {
    setFormDraft(prev => ({ ...(prev ?? baseline), ...patch }))
    setNotice(null)
    setErrorMessage(null)
  }

  const editObserver = (patch: Partial<Omit<ChatObserverConfig, 'criteria'>>): void => {
    setFormDraft((prev) => {
      const current = prev ?? baseline
      return {
        ...current,
        scenarioPreset: 'custom',
        observer: {
          ...current.observer,
          ...patch,
        },
      }
    })
    setNotice(null)
    setErrorMessage(null)
  }

  const editObserverCriteria = (patch: Partial<ChatObserverCriteria>): void => {
    setFormDraft((prev) => {
      const current = prev ?? baseline
      return {
        ...current,
        observer: {
          ...current.observer,
          criteria: {
            ...current.observer.criteria,
            ...patch,
          },
        },
      }
    })
    setNotice(null)
    setErrorMessage(null)
  }

  const discardDraft = (): void => {
    setAppIdDraft(null)
    setAppSecret('')
    setFormDraft(null)
    setNotice(null)
    setErrorMessage(null)
  }

  const handleToggleEnabled = (nextEnabled: boolean): void => {
    if (!hasCredential || busy)
      return
    setNotice(null)
    setErrorMessage(null)
    setBindingError(null)
    saveMutation.mutate(
      { enabled: nextEnabled },
      {
        onError: (error: unknown) => {
          setBindingError(error instanceof Error ? error.message : t('channelSaveFailed'))
        },
      },
    )
  }

  const handleSave = (scope: 'credentials' | 'all'): void => {
    if (!channel || busy)
      return
    setNotice(null)
    setErrorMessage(null)

    const body: PutApiSupermeshChannelidConfigurationBody = {}
    if (credentialsDirty) {
      if (!credentialsValid) {
        setErrorMessage(t('channelChatCredentialBothRequired'))
        return
      }
      body.appId = effectiveAppId.trim()
      if (secretEntered)
        body.appSecret = appSecret.trim()
      if (!hasCredential)
        body.enabled = true
    }

    if (scope === 'all' && configDirty) {
      if (!validation.intervalValid || !validation.countValid) {
        setErrorMessage(t('channelChatThresholdInvalid'))
        return
      }
      if (!validation.personaValid) {
        setErrorMessage(t('channelChatPersonaInvalid'))
        return
      }
      if (!validation.observerValid) {
        setErrorMessage(t('channelChatObserverInvalid'))
        return
      }
      if (!validation.bindingsValid) {
        setErrorMessage(t('channelChatBindingInvalid'))
        return
      }
      if (!validation.groupsValid) {
        setErrorMessage(t('channelChatGroupInvalid'))
        return
      }
      const trimmedPersona = effectiveForm.chatPersonaMode === 'inherit' ? '' : effectiveForm.chatPersona.trim()
      body.chatConfig = {
        scenarioPreset: effectiveForm.scenarioPreset,
        directEnabled: effectiveForm.directEnabled,
        publicGroupChatEnabled: effectiveForm.memberPermission !== 'disabled',
        memberPermission: effectiveForm.memberPermission,
        chatPersonaMode: effectiveForm.chatPersonaMode,
        chatPersona: trimmedPersona,
        inboundDebounceSeconds: effectiveForm.inboundDebounceSeconds,
        quietHours: effectiveForm.quietHoursEnabled
          ? {
              enabled: true,
              start: effectiveForm.quietHoursStart.trim(),
              end: effectiveForm.quietHoursEnd.trim(),
            }
          : {
              enabled: false,
              start: effectiveForm.quietHoursStart.trim() || '22:00',
              end: effectiveForm.quietHoursEnd.trim() || '09:00',
            },
        groupListenMode: effectiveForm.groupListenMode,
        groups: fromGroupDrafts(effectiveForm.groups),
        access: {
          allowUsers: effectiveForm.allowUsers.map(item => item.trim()).filter(Boolean),
          denyUsers: effectiveForm.denyUsers.map(item => item.trim()).filter(Boolean),
          bindings: fromBindingDrafts(effectiveForm.bindings),
        },
        passiveGroupEnabled: effectiveForm.passiveGroupEnabled,
        passiveIntervalSeconds: effectiveForm.passiveIntervalSeconds,
        passiveMessageCount: effectiveForm.passiveMessageCount,
        passiveTicketPolicy: effectiveForm.passiveTicketPolicy,
        observer: {
          enabled: effectiveForm.observer.enabled,
          quietSeconds: effectiveForm.observer.quietSeconds,
          forceMessageCount: effectiveForm.observer.forceMessageCount,
          forceWaitSeconds: effectiveForm.observer.forceWaitSeconds,
          cooldownSeconds: effectiveForm.observer.cooldownSeconds,
          hourlyBudget: effectiveForm.observer.hourlyBudget,
          keywordCoalesceSeconds: effectiveForm.observer.keywordCoalesceSeconds ?? 3,
          keywordBypassCooldown: effectiveForm.observer.keywordBypassCooldown ?? true,
          criteria: {
            instructions: effectiveForm.observer.criteria.instructions.trim(),
            focusTopics: effectiveForm.observer.criteria.focusTopics.map(item => item.trim()).filter(Boolean),
            ignoreTopics: effectiveForm.observer.criteria.ignoreTopics.map(item => item.trim()).filter(Boolean),
            triggerKeywords: (effectiveForm.observer.criteria.triggerKeywords ?? []).map(item => item.trim()).filter(Boolean),
          },
        },
      }
    }

    if (Object.keys(body).length === 0)
      return

    saveMutation.mutate(body, {
      onSuccess: () => {
        setAppIdDraft(null)
        setAppSecret('')
        setEditingCredentials(false)
        if (scope === 'all')
          setFormDraft(null)
        setNotice(t('channelSaved'))
      },
      onError: (error: unknown) => {
        setErrorMessage(isCredentialAuthError(error) ? t('channelChatAuthRejected') : t('channelSaveFailed'))
      },
    })
  }

  const handleClearCredentials = (): void => {
    if (!hasCredential || busy)
      return
    setNotice(null)
    setErrorMessage(null)
    setBindingError(null)
    clearMutation.mutate(undefined, {
      onSuccess: () => {
        setConfirmingDelete(false)
        setEditingCredentials(false)
        discardDraft()
      },
      onError: () => {
        setConfirmingDelete(false)
        setBindingError(t('channelDeleteFailed'))
      },
    })
  }

  const handleAdminBound = ({ boundSenderId, account }: { boundSenderId?: string, account?: string }): void => {
    const senderId = boundSenderId?.trim()
    if (!senderId)
      return
    setFormDraft((prev) => {
      if (!prev)
        return prev
      const senderKey = senderId.toLowerCase()
      const allowUsers = [...prev.allowUsers]
      let bindings = prev.bindings.map(item => ({ ...item, userIds: [...item.userIds] }))
      const accountName = account?.trim()
      if (accountName) {
        const accountKey = accountName.toLowerCase()
        bindings = bindings.map(item => ({
          ...item,
          userIds: item.account.trim().toLowerCase() === accountKey
            ? item.userIds
            : item.userIds.filter(entry => entry.trim().toLowerCase() !== senderKey),
        }))
        const matched = bindings.find(item => item.account.trim().toLowerCase() === accountKey)
        if (matched) {
          if (!matched.userIds.some(entry => entry.trim().toLowerCase() === senderKey))
            matched.userIds.push(senderId)
        }
        else {
          bindings.push({ key: `bound-${Date.now()}-${senderId}`, account: accountName, userIds: [senderId] })
        }
        if (!allowUsers.some(entry => entry.trim().toLowerCase() === accountKey))
          allowUsers.push(accountName)
      }
      else if (!allowUsers.some(entry => entry.trim().toLowerCase() === senderKey)) {
        allowUsers.push(senderId)
      }
      return { ...prev, allowUsers, bindings }
    })
  }

  const lastDrop = channel?.lastDrop
  const lastDropActor = lastDrop
    ? (lastDrop.senderId && lastDrop.senderId !== lastDrop.actor
        ? `${lastDrop.actor} (${middleEllipsis(lastDrop.senderId, { head: 8, tail: 6 })})`
        : lastDrop.actor)
    : ''
  const lastDropText = lastDrop
    ? lastDrop.reason === 'user_denied'
      ? t('channelChatLastDropDenied', { actor: lastDropActor, time: new Date(lastDrop.at).toLocaleString() })
      : lastDrop.reason === 'user_not_allowed'
        ? t('channelChatLastDropNotAllowed', { actor: lastDropActor, time: new Date(lastDrop.at).toLocaleString() })
        : lastDrop.reason === 'not_administrator'
          ? t('channelLastDropNotAdministrator', { actor: lastDropActor, time: new Date(lastDrop.at).toLocaleString() })
          : t('channelChatLastDropGeneric', { actor: lastDropActor, reason: lastDrop.reason, time: new Date(lastDrop.at).toLocaleString() })
    : null
  const lastDropBoundAccount = lastDrop?.senderId
    ? effectiveBindings.find(binding => binding.userIds.some(userId => userId.toLowerCase() === lastDrop.senderId!.toLowerCase()))?.account
    : undefined
  const canQuickAllowLastDrop = Boolean(
    hasCredential
    && lastDrop?.reason === 'user_not_allowed'
    && lastDrop.senderId
    && !effectiveForm.allowUsers.some(item => item.trim().toLowerCase() === lastDrop.senderId!.toLowerCase())
    && (!lastDropBoundAccount || !effectiveForm.allowUsers.some(item => item.trim().toLowerCase() === lastDropBoundAccount.toLowerCase())),
  )

  const detailTabs: [SegmentedTab<ChatDetailTab>, ...SegmentedTab<ChatDetailTab>[]] = [
    { value: 'connection', label: t('channelChatTabConnection'), id: `${id}-tab-connection`, panelId: `${id}-panel-connection` },
    ...(hasGroup ? [{ value: 'groups' as const, label: t('channelChatTabGroups'), id: `${id}-tab-groups`, panelId: `${id}-panel-groups` }] : []),
    { value: 'access', label: t('channelChatTabAccess'), id: `${id}-tab-access`, panelId: `${id}-panel-access` },
    { value: 'advanced', label: t('channelChatTabAdvanced'), id: `${id}-tab-advanced`, panelId: `${id}-panel-advanced` },
  ]
  const currentTab: ChatDetailTab = detailTabs.some(tab => tab.value === activeTab) ? activeTab : 'connection'

  const validationError = !errorMessage && dirty && !formValid
    ? t(
        !credentialsValid
          ? 'channelChatCredentialBothRequired'
          : !validation.intervalValid || !validation.countValid
              ? 'channelChatThresholdInvalid'
              : !validation.personaValid
                  ? 'channelChatPersonaInvalid'
                  : !validation.observerValid
                      ? 'channelChatObserverInvalid'
                      : !validation.bindingsValid
                          ? 'channelChatBindingInvalid'
                          : 'channelChatGroupInvalid',
      )
    : null

  return (
    <>
      <DetailHeader
        kind={channel?.kind ?? channelKindOf(kind)}
        channel={channel}
        busy={busy}
        onDelete={() => setConfirmingDelete(true)}
        onToggle={handleToggleEnabled}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t('channelChatAvailabilityGeneric')}
      </p>

      {loading && (
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>
      )}
      {loadError && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelLoadFailed', { error: loadError.message })}
        </p>
      )}
      {channel?.connectionError && (
        <div role="alert" className="m-0 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {t('channelChatConnectionErrorDetail', { error: channel.connectionError })}
        </div>
      )}
      {lastDropText && (
        <div role="status" className="m-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          <span className="min-w-0 break-all">{lastDropText}</span>
          {canQuickAllowLastDrop && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => editForm({ allowUsers: [...effectiveForm.allowUsers, lastDropBoundAccount ?? lastDrop!.senderId!] })}
            >
              {t('channelChatLastDropAddAllow')}
            </Button>
          )}
        </div>
      )}
      {!hasCredential && notice && (
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{notice}</p>
      )}
      {(bindingError || (!hasCredential && errorMessage)) && (
        <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{bindingError ?? errorMessage}</p>
      )}

      <div className="grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {hasCredential && (
            <div className="max-w-full overflow-x-auto">
              <SegmentedTabs
                size="sm"
                items={detailTabs}
                value={currentTab}
                onChange={setActiveTab}
                label={t('channelChatTabsLabel')}
                className="w-fit"
              />
            </div>
          )}

          {(!hasCredential || currentTab === 'connection') && (
            <div id={`${id}-panel-connection`} role={hasCredential ? 'tabpanel' : undefined} aria-labelledby={hasCredential ? `${id}-tab-connection` : undefined}>
              <ChatConnectionSection
                channelId={kind}
                channel={channel}
                busy={busy}
                savingCredentials={saveMutation.isPending && credentialsDirty && !configDirty}
                hasCredential={hasCredential}
                isCustomInstance={isCustomInstance}
                supportsQr={supportsQr}
                supportsManual={supportsManual}
                effectiveAppId={effectiveAppId}
                appSecret={appSecret}
                editingCredentials={editingCredentials}
                credentialsDirty={credentialsDirty}
                credentialsValid={credentialsValid}
                form={effectiveForm}
                personaValid={validation.personaValid}
                onEditingCredentialsChange={setEditingCredentials}
                onAppIdChange={(value) => {
                  setAppIdDraft(value)
                  setNotice(null)
                  setErrorMessage(null)
                }}
                onAppSecretChange={(value) => {
                  setAppSecret(value)
                  setNotice(null)
                  setErrorMessage(null)
                }}
                onSaveCredentials={() => handleSave('credentials')}
                onQrBound={(botName) => {
                  setAppIdDraft(null)
                  setAppSecret('')
                  setErrorMessage(null)
                  setNotice(botName ? t('channelChatQrSucceeded', { name: botName }) : t('channelChatQrSucceededGeneric'))
                }}
                onEditForm={editForm}
                onDeleteInstance={() => {
                  setBindingError(null)
                  deleteInstanceMutation.mutate(undefined, {
                    onSuccess: () => go('channel'),
                    onError: error => setBindingError(error.message || t('commonError')),
                  })
                }}
              />
            </div>
          )}

          {hasCredential && hasGroup && currentTab === 'groups' && (
            <div id={`${id}-panel-groups`} role="tabpanel" aria-labelledby={`${id}-tab-groups`}>
              <ChatGroupsTab
                channelId={kind}
                disabled={!channel || busy}
                form={effectiveForm}
                instructionsValid={validation.instructionsValid}
                rooms={channel?.knownRooms}
                projects={projectOptions}
                onApplyPreset={applyPreset}
                onEditForm={editForm}
                onEditObserverCriteria={editObserverCriteria}
              />
            </div>
          )}

          {hasCredential && currentTab === 'access' && (
            <div id={`${id}-panel-access`} role="tabpanel" aria-labelledby={`${id}-tab-access`}>
              <ChatAccessTab
                channelId={kind}
                disabled={!channel || busy}
                hasGroup={hasGroup}
                form={effectiveForm}
                knownMembers={knownMembers}
                effectiveBindings={effectiveBindings}
                onEditForm={editForm}
                onAdminBound={handleAdminBound}
              />
            </div>
          )}

          {hasCredential && currentTab === 'advanced' && (
            <div id={`${id}-panel-advanced`} role="tabpanel" aria-labelledby={`${id}-tab-advanced`}>
              <ChatAdvancedTab
                disabled={!channel || busy}
                hasGroup={hasGroup}
                form={effectiveForm}
                validation={validation}
                onEditForm={editForm}
                onEditObserver={editObserver}
              />
            </div>
          )}

          {hasCredential && (
            <StickySaveBar
              dirty={dirty}
              valid={Boolean(channel) && formValid}
              pending={busy}
              saveLabel={t('channelSaveConfiguration')}
              notice={notice}
              error={errorMessage ?? validationError}
              onDiscard={discardDraft}
              onSave={() => handleSave('all')}
            />
          )}
        </div>

        <Environment channel={channel} description={t(channel?.kind === 'wechat' ? 'channelWechatEnvironment' : channel?.kind === 'qq' ? 'channelQqEnvironment' : channel?.kind === 'feishu' ? 'channelFeishuEnvironment' : 'channelChatEnvironmentGeneric')} />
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
