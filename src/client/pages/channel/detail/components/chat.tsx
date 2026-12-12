import type { MenuEntry, SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse, PutApiSupermeshChannelidConfigurationBody } from '@/client/apis/index.type'
import type { ChatGroupDraft } from '@/client/pages/channel/detail/components/chat-groups'
import type { ChatUserBindingDraft } from '@/client/pages/channel/detail/components/chat-user-bindings'
import type {
  ChatChannelConfig,
  ChatChannelId,
  ChatConnectionStatus,
  ChatGroupListenMode,
  ChatObserverConfig,
  ChatObserverCriteria,
  PassiveTicketPolicy,
} from '@/types/chat'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal, SegmentedTabs, StateDot, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import {
  deleteApiSupermeshChannelIdCredential,
  getApiSupermeshChannel,
  getApiSupermeshChatMember,
  getApiSupermeshProject,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { CHANNELS } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  areGroupDraftsValid,
  ChatGroupOverrides,
  fromGroupDrafts,
  isTopicListValid,
  MAX_CHAT_INTERVAL_SECONDS,
  MAX_CHAT_MESSAGE_COUNT,
  MAX_CHAT_PERSONA_LENGTH,
  MAX_OBSERVER_COOLDOWN_SECONDS,
  MAX_OBSERVER_FORCE_MESSAGE_COUNT,
  MAX_OBSERVER_FORCE_WAIT_SECONDS,
  MAX_OBSERVER_HOURLY_BUDGET,
  MAX_OBSERVER_INSTRUCTIONS_LENGTH,
  MAX_OBSERVER_QUIET_SECONDS,
  ObserverTopicList,
  toGroupDrafts,
} from '@/client/pages/channel/detail/components/chat-groups'
import { ChatQrBind } from '@/client/pages/channel/detail/components/chat-qr-bind'
import {
  areBindingDraftsValid,
  ChatUserBindings,
  fromBindingDrafts,
  toBindingDrafts,
} from '@/client/pages/channel/detail/components/chat-user-bindings'
import { ChatUserList } from '@/client/pages/channel/detail/components/chat-user-list'
import { Environment } from '@/client/pages/channel/detail/components/environment'
import { DetailHeader } from '@/client/pages/channel/detail/components/header'
import { MeshBotCreate } from '@/client/pages/channel/detail/components/mesh-bot-create'
import { Section } from '@/client/pages/channel/detail/components/section'
import { formatActorDisplay, middleEllipsis } from '@/utils/display'

type CredentialMethod = 'qr' | 'manual'

interface ChatConfigFormDraft {
  directEnabled: boolean
  publicGroupChatEnabled: boolean
  chatPersona: string
  passiveGroupEnabled: boolean
  passiveIntervalSeconds: number
  passiveMessageCount: number
  passiveTicketPolicy: PassiveTicketPolicy
  groupListenMode: ChatGroupListenMode
  allowUsers: string[]
  denyUsers: string[]
  bindings: ChatUserBindingDraft[]
  observer: ChatObserverConfig
  groups: ChatGroupDraft[]
}

function createDefaultObserverDraft(): ChatObserverConfig {
  return {
    enabled: true,
    quietSeconds: 15,
    forceMessageCount: 30,
    forceWaitSeconds: 60,
    cooldownSeconds: 300,
    hourlyBudget: 120,
    criteria: {
      instructions: '',
      focusTopics: [],
      ignoreTopics: [],
    },
  }
}

const DEFAULT_CHAT_FORM: Omit<ChatConfigFormDraft, 'groups' | 'observer' | 'bindings'> = {
  directEnabled: true,
  publicGroupChatEnabled: true,
  chatPersona: '',
  passiveGroupEnabled: false,
  passiveIntervalSeconds: 300,
  passiveMessageCount: 20,
  passiveTicketPolicy: 'require_approval',
  groupListenMode: 'all',
  allowUsers: [],
  denyUsers: [],
}

function isWholeNumberInRange(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max
}

function toFormDraft(config?: ChatChannelConfig): ChatConfigFormDraft {
  if (!config) {
    return {
      ...DEFAULT_CHAT_FORM,
      allowUsers: [],
      denyUsers: [],
      bindings: [],
      observer: createDefaultObserverDraft(),
      groups: [],
    }
  }
  const observer = config.observer
  return {
    directEnabled: config.directEnabled,
    publicGroupChatEnabled: config.publicGroupChatEnabled ?? true,
    chatPersona: config.chatPersona ?? '',
    passiveGroupEnabled: config.passiveGroupEnabled,
    passiveIntervalSeconds: config.passiveIntervalSeconds,
    passiveMessageCount: config.passiveMessageCount,
    passiveTicketPolicy: config.passiveTicketPolicy,
    groupListenMode: config.groupListenMode,
    allowUsers: [...config.access.allowUsers],
    denyUsers: [...config.access.denyUsers],
    bindings: toBindingDrafts(config.access.bindings),
    observer: observer
      ? {
          enabled: observer.enabled,
          quietSeconds: observer.quietSeconds,
          forceMessageCount: observer.forceMessageCount,
          forceWaitSeconds: observer.forceWaitSeconds,
          cooldownSeconds: observer.cooldownSeconds,
          hourlyBudget: observer.hourlyBudget,
          criteria: {
            instructions: observer.criteria.instructions,
            focusTopics: [...observer.criteria.focusTopics],
            ignoreTopics: [...observer.criteria.ignoreTopics],
          },
        }
      : createDefaultObserverDraft(),
    groups: toGroupDrafts(config.groups),
  }
}

function serializeDraftSignature(form: ChatConfigFormDraft): string {
  return JSON.stringify({
    directEnabled: form.directEnabled,
    publicGroupChatEnabled: form.publicGroupChatEnabled,
    chatPersona: form.chatPersona.trim(),
    passiveGroupEnabled: form.passiveGroupEnabled,
    passiveIntervalSeconds: form.passiveIntervalSeconds,
    passiveMessageCount: form.passiveMessageCount,
    passiveTicketPolicy: form.passiveTicketPolicy,
    groupListenMode: form.groupListenMode,
    allowUsers: form.allowUsers.map(item => item.trim()).filter(Boolean),
    denyUsers: form.denyUsers.map(item => item.trim()).filter(Boolean),
    bindings: form.bindings.map(binding => ({
      account: binding.account.trim(),
      userIds: binding.userIds.map(item => item.trim()).filter(Boolean),
    })),
    observer: {
      enabled: form.observer.enabled,
      quietSeconds: form.observer.quietSeconds,
      forceMessageCount: form.observer.forceMessageCount,
      forceWaitSeconds: form.observer.forceWaitSeconds,
      cooldownSeconds: form.observer.cooldownSeconds,
      hourlyBudget: form.observer.hourlyBudget,
      criteria: {
        instructions: form.observer.criteria.instructions.trim(),
        focusTopics: form.observer.criteria.focusTopics.map(item => item.trim()).filter(Boolean),
        ignoreTopics: form.observer.criteria.ignoreTopics.map(item => item.trim()).filter(Boolean),
      },
    },
    groups: form.groups.map(group => ({
      chatId: group.chatId.trim(),
      name: group.name.trim(),
      enabled: group.enabled,
      directEnabled: group.directEnabled,
      publicGroupChatEnabled: group.publicGroupChatEnabled,
      passiveGroupEnabled: group.passiveGroupEnabled,
      passiveIntervalSeconds: group.passiveIntervalSeconds.trim(),
      passiveMessageCount: group.passiveMessageCount.trim(),
      passiveTicketPolicy: group.passiveTicketPolicy,
      defaultProjectId: group.defaultProjectId.trim(),
      observerInstructions: group.observerInstructions.trim(),
      observerFocusTopics: group.observerFocusTopics.map(item => item.trim()).filter(Boolean),
      observerIgnoreTopics: group.observerIgnoreTopics.map(item => item.trim()).filter(Boolean),
    })),
  })
}

function isCredentialAuthError(error: unknown): boolean {
  return error instanceof Error && (error.message.includes('channel_auth_failed') || error.message.includes('invalid_channel_token'))
}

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
      key={kind === 'ds-bot' ? channel?.appId : kind}
      kind={kind}
      channel={channel}
      loading={channels.isLoading}
      loadError={channels.error}
    />
  )
}

function ChatDetailForm({ kind, channel, loading, loadError }: {
  kind: ChatChannelId
  channel?: GetApiSupermeshChannelResponse[number]
  loading: boolean
  loadError: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const hasCredential = Boolean(channel?.hasCredential)
  const isDsBot = kind === 'ds-bot'
  const groupError = isDsBot ? 'channelDsBotGroupInvalid' : 'channelChatGroupInvalid'
  const projects = useQuery({
    queryKey: keys.project,
    queryFn: () => getApiSupermeshProject(),
    enabled: hasCredential,
  })
  const membersQuery = useQuery({
    queryKey: keys.chatMembers(kind, isDsBot ? channel?.appId : undefined),
    queryFn: ({ signal }) => getApiSupermeshChatMember({ channel: kind }, { signal }),
    enabled: hasCredential,
    refetchInterval: 8_000,
  })
  const knownMembers = membersQuery.data?.members ?? []
  const projectOptions = (projects.data ?? [])
    .filter(project => project.available !== false)
    .map(project => ({ id: project.id, name: project.name }))
  const baseline = toFormDraft(channel?.chatConfig)
  const supportsQrBind = Boolean(channel?.capabilities?.includes('qr_bind') || kind === 'qq')

  const [bindMethod, setBindMethod] = useState<CredentialMethod>(kind === 'qq' ? 'qr' : 'manual')
  const [editingCredentials, setEditingCredentials] = useState(false)
  const [appIdDraft, setAppIdDraft] = useState<string | null>(null)
  const [appSecret, setAppSecret] = useState('')
  const [formDraft, setFormDraft] = useState<ChatConfigFormDraft | null>(null)
  const [policyMenuOpen, setPolicyMenuOpen] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [bindingError, setBindingError] = useState<string | null>(null)

  const saveMutation = useMutation({
    mutationFn: (body: PutApiSupermeshChannelidConfigurationBody) => putApiSupermeshChannelIdConfiguration({ id: kind }, body),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.channel }),
      client.invalidateQueries({ queryKey: keys.chatMembers(kind) }),
    ]),
  })

  const clearMutation = useMutation({
    mutationFn: () => deleteApiSupermeshChannelIdCredential({ id: kind }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.channel }),
  })

  const effectiveMethod: CredentialMethod = supportsQrBind ? bindMethod : 'manual'
  const effectiveAppId = appIdDraft ?? channel?.appId ?? ''
  const effectiveForm = formDraft ?? baseline
  const appIdChanged = appIdDraft !== null && appIdDraft.trim() !== (channel?.appId ?? '').trim()
  const secretEntered = appSecret.trim().length > 0
  const credentialsDirty = appIdChanged || secretEntered
  const credentialsValid = !credentialsDirty || (
    Boolean(effectiveAppId.trim())
    && (hasCredential || secretEntered)
  )

  const intervalValid = isWholeNumberInRange(effectiveForm.passiveIntervalSeconds, MAX_CHAT_INTERVAL_SECONDS)
  const countValid = isWholeNumberInRange(effectiveForm.passiveMessageCount, MAX_CHAT_MESSAGE_COUNT)
  const personaValid = effectiveForm.chatPersona.trim().length <= MAX_CHAT_PERSONA_LENGTH
  const quietValid = isWholeNumberInRange(effectiveForm.observer.quietSeconds, MAX_OBSERVER_QUIET_SECONDS)
  const forceCountValid = isWholeNumberInRange(effectiveForm.observer.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT)
  const forceWaitValid = isWholeNumberInRange(effectiveForm.observer.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS)
  const cooldownValid = isWholeNumberInRange(effectiveForm.observer.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS)
  const budgetValid = isWholeNumberInRange(effectiveForm.observer.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET)
  const instructionsValid = effectiveForm.observer.criteria.instructions.trim().length <= MAX_OBSERVER_INSTRUCTIONS_LENGTH
  const observerTopicsValid = isTopicListValid(effectiveForm.observer.criteria.focusTopics)
    && isTopicListValid(effectiveForm.observer.criteria.ignoreTopics)
  const observerValid = quietValid
    && forceCountValid
    && forceWaitValid
    && cooldownValid
    && budgetValid
    && instructionsValid
    && observerTopicsValid
  const groupsValid = areGroupDraftsValid(effectiveForm.groups)
  const bindingsValid = areBindingDraftsValid(effectiveForm.bindings)
  const effectiveBindings = fromBindingDrafts(effectiveForm.bindings)
  const configDirty = formDraft !== null && serializeDraftSignature(formDraft) !== serializeDraftSignature(baseline)
  const dirty = credentialsDirty || configDirty
  const formValid = credentialsValid && intervalValid && countValid && personaValid && observerValid && bindingsValid && groupsValid
  const busy = saveMutation.isPending || clearMutation.isPending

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
          setBindingError(isDsBot ? t('channelDsBotSaveFailed') : error instanceof Error ? error.message : t('channelSaveFailed'))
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
      if (!intervalValid || !countValid) {
        setErrorMessage(t('channelChatThresholdInvalid'))
        return
      }
      if (!personaValid) {
        setErrorMessage(t('channelChatPersonaInvalid'))
        return
      }
      if (!observerValid) {
        setErrorMessage(t('channelChatObserverInvalid'))
        return
      }
      if (!bindingsValid) {
        setErrorMessage(t('channelChatBindingInvalid'))
        return
      }
      if (!groupsValid) {
        setErrorMessage(t(groupError))
        return
      }
      const trimmedPersona = effectiveForm.chatPersona.trim()
      body.chatConfig = {
        directEnabled: effectiveForm.directEnabled,
        publicGroupChatEnabled: effectiveForm.publicGroupChatEnabled,
        chatPersona: trimmedPersona,
        groupListenMode: effectiveForm.groupListenMode,
        groups: fromGroupDrafts(effectiveForm.groups, kind),
        access: {
          allowUsers: effectiveForm.allowUsers.map(item => item.trim()).filter(Boolean),
          denyUsers: effectiveForm.denyUsers.map(item => item.trim()).filter(Boolean),
          bindings: fromBindingDrafts(effectiveForm.bindings),
        },
      }
      if (!isDsBot) {
        body.chatConfig.passiveGroupEnabled = effectiveForm.passiveGroupEnabled
        body.chatConfig.passiveIntervalSeconds = effectiveForm.passiveIntervalSeconds
        body.chatConfig.passiveMessageCount = effectiveForm.passiveMessageCount
        body.chatConfig.passiveTicketPolicy = effectiveForm.passiveTicketPolicy
        body.chatConfig.observer = {
          enabled: effectiveForm.observer.enabled,
          quietSeconds: effectiveForm.observer.quietSeconds,
          forceMessageCount: effectiveForm.observer.forceMessageCount,
          forceWaitSeconds: effectiveForm.observer.forceWaitSeconds,
          cooldownSeconds: effectiveForm.observer.cooldownSeconds,
          hourlyBudget: effectiveForm.observer.hourlyBudget,
          criteria: {
            instructions: effectiveForm.observer.criteria.instructions.trim(),
            focusTopics: effectiveForm.observer.criteria.focusTopics.map(item => item.trim()).filter(Boolean),
            ignoreTopics: effectiveForm.observer.criteria.ignoreTopics.map(item => item.trim()).filter(Boolean),
          },
        }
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
        setErrorMessage(isDsBot ? t('channelDsBotSaveFailed') : isCredentialAuthError(error) ? t('channelChatAuthRejected') : t('channelSaveFailed'))
      },
    })
  }

  const handleClearCredentials = (): void => {
    if (!hasCredential || clearMutation.isPending)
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

  const connectionStatus: ChatConnectionStatus = channel?.connectionStatus ?? 'disconnected'
  const statusMap = {
    connected: { dot: 'done' as const, tone: 'success' as const, label: 'channelChatStatusConnected' as const },
    connecting: { dot: 'ongoing' as const, tone: 'info' as const, label: 'channelChatStatusConnecting' as const },
    error: { dot: 'error' as const, tone: 'danger' as const, label: 'channelChatStatusError' as const },
    disconnected: { dot: 'idle' as const, tone: 'quiet' as const, label: 'channelChatStatusDisconnected' as const },
  }[connectionStatus]

  const { icon: Icon, label } = CHANNELS[kind]
  const botAccount = channel?.accounts.find(account => account.role === 'bot')?.name
  const statusLabel = isDsBot && hasCredential && !channel?.enabled ? t('channelDisabled') : t(statusMap.label)

  const methodTabs: [SegmentedTab<CredentialMethod>, SegmentedTab<CredentialMethod>] = [
    { value: 'qr', label: t('channelChatMethodQr'), id: `${id}-method-qr`, panelId: `${id}-method-panel` },
    { value: 'manual', label: t('channelChatMethodManual'), id: `${id}-method-manual`, panelId: `${id}-method-panel` },
  ]

  const policyItems: MenuEntry[] = [
    {
      id: 'require_approval',
      label: (
        <span className="flex max-w-72 flex-col gap-0.5 py-0.5">
          <span className="text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">{t('channelChatPolicyRequireApproval')}</span>
          <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{t('channelChatPolicyRequireApprovalDesc')}</span>
        </span>
      ),
    },
    {
      id: 'auto_create',
      label: (
        <span className="flex max-w-72 flex-col gap-0.5 py-0.5">
          <span className="text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">{t('channelChatPolicyAutoCreate')}</span>
          <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{t('channelChatPolicyAutoCreateDesc')}</span>
        </span>
      ),
    },
  ]

  const listenModeTabs: [SegmentedTab<ChatGroupListenMode>, SegmentedTab<ChatGroupListenMode>] = [
    { value: 'all', label: t('channelChatGroupListenAll'), id: `${id}-listen-all`, panelId: `${id}-listen-panel` },
    { value: 'allowlist', label: t('channelChatGroupListenAllowlist'), id: `${id}-listen-allowlist`, panelId: `${id}-listen-panel` },
  ]

  const lastDrop = channel?.lastDrop
  const lastDropActor = lastDrop
    ? isDsBot
      ? formatActorDisplay(lastDrop.actor, lastDrop.senderId)
      : (lastDrop.senderId && lastDrop.senderId !== lastDrop.actor ? `${lastDrop.actor} (${middleEllipsis(lastDrop.senderId, { head: 8, tail: 6 })})` : lastDrop.actor)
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
    && !isDsBot
    && lastDrop?.reason === 'user_not_allowed'
    && lastDrop.senderId
    && !effectiveForm.allowUsers.some(item => item.trim().toLowerCase() === lastDrop.senderId!.toLowerCase())
    && (!lastDropBoundAccount || !effectiveForm.allowUsers.some(item => item.trim().toLowerCase() === lastDropBoundAccount.toLowerCase())),
  )

  const showCredentialForm = !hasCredential || editingCredentials

  const manualCredentialFields = (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 @min-[540px]:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-app-id`} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatAppId')}</label>
          <Input
            id={`${id}-app-id`}
            value={effectiveAppId}
            disabled={!channel || busy}
            placeholder={kind === 'feishu' ? 'cli_xxxxxxxxxxxxxxxx' : '1020xxxxxxxx'}
            autoComplete="off"
            spellCheck={false}
            maxLength={512}
            className="font-mono !text-xs"
            onChange={(event) => {
              setAppIdDraft(event.target.value)
              setNotice(null)
              setErrorMessage(null)
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-app-secret`} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatAppSecret')}</label>
          <Input
            id={`${id}-app-secret`}
            type="password"
            value={appSecret}
            disabled={!channel || busy}
            placeholder={t(hasCredential ? 'channelChatSecretSavedPlaceholder' : 'channelChatSecretPlaceholder')}
            autoComplete="new-password"
            maxLength={2048}
            aria-describedby={`${id}-cred-help`}
            className="!text-xs"
            onChange={(event) => {
              setAppSecret(event.target.value)
              setNotice(null)
              setErrorMessage(null)
            }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={`${id}-cred-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatCredentialHelp')}</p>
        <Button
          size="sm"
          variant="primary"
          disabled={!channel || busy || !credentialsDirty || !credentialsValid}
          onClick={() => handleSave('credentials')}
        >
          {t(saveMutation.isPending && credentialsDirty && !configDirty ? 'channelSaving' : hasCredential ? 'channelChatSaveCredentials' : 'channelChatSaveAndConnect')}
        </Button>
      </div>
    </div>
  )

  return (
    <>
      <DetailHeader
        name={channel?.name ?? t(label)}
        icon={<Icon width={27} height={27} />}
        actions={(
          <div className="flex flex-wrap items-center gap-2.5">
            <Tag tone={statusMap.tone}>
              <span className="inline-flex items-center gap-1.5">
                <StateDot state={statusMap.dot} size={statusMap.dot === 'ongoing' ? 12 : 7} />
                <span>{statusLabel}</span>
              </span>
            </Tag>
            {hasCredential && isDsBot && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => handleToggleEnabled(!channel?.enabled)}>
                {t(channel?.enabled ? 'channelDsBotDisable' : 'channelDsBotResume')}
              </Button>
            )}
            {hasCredential && !isDsBot && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!"
                  disabled={busy}
                  onClick={() => setConfirmingDelete(true)}
                >
                  {t('channelChatClearCredentials')}
                </Button>
                <Switch
                  checked={Boolean(channel?.enabled)}
                  disabled={busy}
                  label={t('channelChatEnableSwitch')}
                  onChange={handleToggleEnabled}
                />
              </>
            )}
          </div>
        )}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t(isDsBot ? 'channelDsBotAvailability' : kind === 'feishu' ? 'channelFeishuAvailability' : 'channelQqAvailability')}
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
          <Section
            title={t(isDsBot ? 'channelDsBotTitle' : hasCredential ? 'channelChatConnectionTitle' : 'channelChatOnboardingTitle')}
            description={isDsBot
              ? t(hasCredential ? 'channelDsBotConnectedHelp' : channel?.configured ? 'channelDsBotMissing' : 'channelDsBotCreateHelp')
              : t(hasCredential ? 'channelChatConnectionDescription' : 'channelChatOnboardingDescription')}
          >
            {hasCredential && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="inline-flex flex-wrap items-center gap-2 text-xs font-medium text-(--dsw-alias-label-primary)">
                    <StateDot state={statusMap.dot} size={statusMap.dot === 'ongoing' ? 12 : 8} />
                    <span>{statusLabel}</span>
                    {botAccount && (
                      <span className="font-normal break-all text-(--dsw-alias-label-secondary)">
                        {`· ${t('channelChatBotIdentity', { name: botAccount })}`}
                      </span>
                    )}
                    {!isDsBot && channel?.appId && (
                      <span className="font-mono text-[11px] font-normal text-(--dsw-alias-label-tertiary)">
                        {`(${middleEllipsis(channel.appId, { head: 8, tail: 6 })})`}
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t(isDsBot ? 'channelDsBotEnableHelp' : 'channelChatEnableSwitchHelp')}</span>
                </div>
                {!isDsBot && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setEditingCredentials(open => !open)}
                  >
                    {t(editingCredentials ? 'channelChatHideCredentials' : 'channelChatUpdateCredentials')}
                  </Button>
                )}
              </div>
            )}

            {isDsBot && !hasCredential && channel && !loadError && (
              <MeshBotCreate
                available={channel.dsBotAvailable === true}
                recreate={channel.configured}
                busy={busy}
                error={saveMutation.error}
                onClearError={saveMutation.reset}
                onCreate={(meshBotName) => {
                  saveMutation.reset()
                  saveMutation.mutate({ createMeshBot: true, meshBotName, enabled: true })
                }}
              />
            )}

            {!isDsBot && !hasCredential && (
              <div className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-3 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)">
                {t(kind === 'feishu' ? 'channelFeishuSetupSteps' : 'channelQqSetupSteps')}
              </div>
            )}

            {!isDsBot && showCredentialForm && (
              <div className={hasCredential ? 'flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4' : 'flex flex-col gap-3'}>
                {supportsQrBind && (
                  <div className="max-w-full overflow-x-auto">
                    <SegmentedTabs
                      size="sm"
                      items={methodTabs}
                      value={effectiveMethod}
                      onChange={setBindMethod}
                      label={t('channelChatBindMethod')}
                      className="w-fit"
                    />
                  </div>
                )}

                <div id={`${id}-method-panel`} className="flex flex-col gap-3">
                  {effectiveMethod === 'qr' && supportsQrBind
                    ? (
                        <ChatQrBind
                          kind={kind}
                          disabled={!channel || busy}
                          primary={!hasCredential}
                          onBound={(botName) => {
                            setAppIdDraft(null)
                            setAppSecret('')
                            setEditingCredentials(false)
                            setErrorMessage(null)
                            setNotice(botName ? t('channelQqQrSucceeded', { name: botName }) : t('channelQqQrSucceededGeneric'))
                          }}
                        />
                      )
                    : manualCredentialFields}
                </div>
              </div>
            )}
          </Section>

          {hasCredential && (
            <>
              <Section title={t('channelChatTriggerTitle')} description={t(isDsBot ? 'channelDsBotTriggerDescription' : 'channelChatTriggerDescription')}>
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatDirectEnabled')}</h4>
                    <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(isDsBot ? 'channelDsBotDirectHelp' : 'channelChatDirectEnabledHelp')}</p>
                  </div>
                  <Switch
                    checked={effectiveForm.directEnabled}
                    disabled={!channel || busy}
                    label={t('channelChatDirectEnabled')}
                    onChange={directEnabled => editForm({ directEnabled })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
                  <div className="min-w-0">
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatPublicGroupChat')}</h4>
                    <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(isDsBot ? 'channelDsBotPublicGroupChatHelp' : 'channelChatPublicGroupChatHelp')}</p>
                  </div>
                  <Switch
                    checked={effectiveForm.publicGroupChatEnabled}
                    disabled={!channel || busy}
                    label={t('channelChatPublicGroupChat')}
                    onChange={publicGroupChatEnabled => editForm({ publicGroupChatEnabled })}
                  />
                </div>

                <div className="flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-4">
                  <label htmlFor={`${id}-chat-persona`} className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                    {t('channelChatPersona')}
                  </label>
                  <textarea
                    id={`${id}-chat-persona`}
                    rows={3}
                    maxLength={MAX_CHAT_PERSONA_LENGTH}
                    disabled={!channel || busy}
                    aria-invalid={!personaValid}
                    aria-describedby={`${id}-chat-persona-help`}
                    placeholder={t('channelChatPersonaPlaceholder')}
                    value={effectiveForm.chatPersona}
                    onChange={event => editForm({ chatPersona: event.target.value })}
                    className="min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                  />
                  <p id={`${id}-chat-persona-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                    {t('channelChatPersonaHelp')}
                  </p>
                </div>

                {!isDsBot && (
                  <>
                    <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
                      <div className="min-w-0">
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatPassiveEnabled')}</h4>
                        <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveEnabledHelp')}</p>
                      </div>
                      <Switch
                        checked={effectiveForm.passiveGroupEnabled}
                        disabled={!channel || busy}
                        label={t('channelChatPassiveEnabled')}
                        onChange={passiveGroupEnabled => editForm({ passiveGroupEnabled })}
                      />
                    </div>

                    <div className="grid gap-3 border-t border-(--dsw-alias-border-l3) pt-4 @min-[540px]:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor={`${id}-passive-interval`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                          {`${t('channelChatPassiveInterval')} (${t('settingSecondsUnit')})`}
                        </label>
                        <Input
                          id={`${id}-passive-interval`}
                          type="number"
                          min={0}
                          max={MAX_CHAT_INTERVAL_SECONDS}
                          step={1}
                          disabled={!channel || busy}
                          aria-invalid={!intervalValid}
                          aria-describedby={`${id}-passive-interval-help`}
                          value={Number.isFinite(effectiveForm.passiveIntervalSeconds) ? String(effectiveForm.passiveIntervalSeconds) : ''}
                          className="tabular-nums !text-xs"
                          onChange={event => editForm({ passiveIntervalSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                        />
                        <p id={`${id}-passive-interval-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveIntervalHelp')}</p>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor={`${id}-passive-count`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                          {`${t('channelChatPassiveCount')} (${t('channelChatMessagesUnit')})`}
                        </label>
                        <Input
                          id={`${id}-passive-count`}
                          type="number"
                          min={0}
                          max={MAX_CHAT_MESSAGE_COUNT}
                          step={1}
                          disabled={!channel || busy}
                          aria-invalid={!countValid}
                          aria-describedby={`${id}-passive-count-help`}
                          value={Number.isFinite(effectiveForm.passiveMessageCount) ? String(effectiveForm.passiveMessageCount) : ''}
                          className="tabular-nums !text-xs"
                          onChange={event => editForm({ passiveMessageCount: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                        />
                        <p id={`${id}-passive-count-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveCountHelp')}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
                      <div className="min-w-0 flex-1 basis-52">
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatTicketPolicy')}</h4>
                        <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatTicketPolicyHelp')}</p>
                      </div>
                      <Menu
                        open={policyMenuOpen}
                        onClose={() => setPolicyMenuOpen(false)}
                        items={policyItems}
                        selectedId={effectiveForm.passiveTicketPolicy}
                        onSelect={(selected) => {
                          setPolicyMenuOpen(false)
                          editForm({ passiveTicketPolicy: selected as PassiveTicketPolicy })
                        }}
                        align="end"
                        side="bottom"
                        portal
                        anchor={(
                          <button
                            type="button"
                            disabled={!channel || busy}
                            aria-haspopup="menu"
                            aria-expanded={policyMenuOpen}
                            aria-label={t('channelChatTicketPolicy')}
                            onClick={() => setPolicyMenuOpen(open => !open)}
                            className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                          >
                            <span className="truncate">
                              {t(effectiveForm.passiveTicketPolicy === 'auto_create' ? 'channelChatPolicyAutoCreate' : 'channelChatPolicyRequireApproval')}
                            </span>
                            <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${policyMenuOpen ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      />
                    </div>
                  </>
                )}
              </Section>

              {!isDsBot && (
                <Section title={t('channelChatObserverTitle')} description={t('channelChatObserverDescription')}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverEnabled')}</h4>
                      <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatObserverEnabledHelp')}</p>
                    </div>
                    <Switch
                      checked={effectiveForm.observer.enabled}
                      disabled={!channel || busy}
                      label={t('channelChatObserverEnabled')}
                      onChange={enabled => editObserver({ enabled })}
                    />
                  </div>

                  <div className="grid gap-3 border-t border-(--dsw-alias-border-l3) pt-4 @min-[540px]:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-observer-quiet`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                        {`${t('channelChatObserverQuietSeconds')} (${t('settingSecondsUnit')})`}
                      </label>
                      <Input
                        id={`${id}-observer-quiet`}
                        type="number"
                        min={0}
                        max={MAX_OBSERVER_QUIET_SECONDS}
                        step={1}
                        disabled={!channel || busy}
                        aria-invalid={!quietValid}
                        aria-describedby={`${id}-observer-quiet-help`}
                        value={Number.isFinite(effectiveForm.observer.quietSeconds) ? String(effectiveForm.observer.quietSeconds) : ''}
                        className="tabular-nums !text-xs"
                        onChange={event => editObserver({ quietSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                      />
                      <p id={`${id}-observer-quiet-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverQuietSecondsHelp')}</p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-observer-force-count`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                        {`${t('channelChatObserverForceCount')} (${t('channelChatMessagesUnit')})`}
                      </label>
                      <Input
                        id={`${id}-observer-force-count`}
                        type="number"
                        min={0}
                        max={MAX_OBSERVER_FORCE_MESSAGE_COUNT}
                        step={1}
                        disabled={!channel || busy}
                        aria-invalid={!forceCountValid}
                        aria-describedby={`${id}-observer-force-count-help`}
                        value={Number.isFinite(effectiveForm.observer.forceMessageCount) ? String(effectiveForm.observer.forceMessageCount) : ''}
                        className="tabular-nums !text-xs"
                        onChange={event => editObserver({ forceMessageCount: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                      />
                      <p id={`${id}-observer-force-count-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverForceCountHelp')}</p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-observer-force-wait`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                        {`${t('channelChatObserverForceWait')} (${t('settingSecondsUnit')})`}
                      </label>
                      <Input
                        id={`${id}-observer-force-wait`}
                        type="number"
                        min={0}
                        max={MAX_OBSERVER_FORCE_WAIT_SECONDS}
                        step={1}
                        disabled={!channel || busy}
                        aria-invalid={!forceWaitValid}
                        aria-describedby={`${id}-observer-force-wait-help`}
                        value={Number.isFinite(effectiveForm.observer.forceWaitSeconds) ? String(effectiveForm.observer.forceWaitSeconds) : ''}
                        className="tabular-nums !text-xs"
                        onChange={event => editObserver({ forceWaitSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                      />
                      <p id={`${id}-observer-force-wait-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverForceWaitHelp')}</p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-observer-cooldown`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                        {`${t('channelChatObserverCooldown')} (${t('settingSecondsUnit')})`}
                      </label>
                      <Input
                        id={`${id}-observer-cooldown`}
                        type="number"
                        min={0}
                        max={MAX_OBSERVER_COOLDOWN_SECONDS}
                        step={1}
                        disabled={!channel || busy}
                        aria-invalid={!cooldownValid}
                        aria-describedby={`${id}-observer-cooldown-help`}
                        value={Number.isFinite(effectiveForm.observer.cooldownSeconds) ? String(effectiveForm.observer.cooldownSeconds) : ''}
                        className="tabular-nums !text-xs"
                        onChange={event => editObserver({ cooldownSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                      />
                      <p id={`${id}-observer-cooldown-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverCooldownHelp')}</p>
                    </div>

                    <div className="flex flex-col gap-1.5 @min-[540px]:col-span-2">
                      <label htmlFor={`${id}-observer-budget`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                        {`${t('channelChatObserverBudget')} (${t('channelChatObserverCallsUnit')})`}
                      </label>
                      <Input
                        id={`${id}-observer-budget`}
                        type="number"
                        min={0}
                        max={MAX_OBSERVER_HOURLY_BUDGET}
                        step={1}
                        disabled={!channel || busy}
                        aria-invalid={!budgetValid}
                        aria-describedby={`${id}-observer-budget-help`}
                        value={Number.isFinite(effectiveForm.observer.hourlyBudget) ? String(effectiveForm.observer.hourlyBudget) : ''}
                        className="tabular-nums !text-xs @min-[540px]:max-w-64"
                        onChange={event => editObserver({ hourlyBudget: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                      />
                      <p id={`${id}-observer-budget-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverBudgetHelp')}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-observer-instructions`} className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                        {t('channelChatObserverInstructions')}
                      </label>
                      <textarea
                        id={`${id}-observer-instructions`}
                        rows={3}
                        maxLength={MAX_OBSERVER_INSTRUCTIONS_LENGTH}
                        disabled={!channel || busy}
                        aria-invalid={!instructionsValid}
                        aria-describedby={`${id}-observer-instructions-help`}
                        placeholder={t('channelChatObserverInstructionsPlaceholder')}
                        value={effectiveForm.observer.criteria.instructions}
                        onChange={event => editObserverCriteria({ instructions: event.target.value })}
                        className="min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                      />
                      <p id={`${id}-observer-instructions-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                        {t('channelChatObserverInstructionsHelp')}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                      <div>
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverFocusTopics')}</h4>
                        <p id={`${id}-focus-topics-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatObserverFocusTopicsHelp')}</p>
                      </div>
                      <ObserverTopicList
                        id={`${id}-focus-topics`}
                        value={effectiveForm.observer.criteria.focusTopics}
                        disabled={!channel || busy}
                        describedBy={`${id}-focus-topics-help`}
                        onChange={focusTopics => editObserverCriteria({ focusTopics })}
                      />
                    </div>

                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                      <div>
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverIgnoreTopics')}</h4>
                        <p id={`${id}-ignore-topics-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatObserverIgnoreTopicsHelp')}</p>
                      </div>
                      <ObserverTopicList
                        id={`${id}-ignore-topics`}
                        value={effectiveForm.observer.criteria.ignoreTopics}
                        disabled={!channel || busy}
                        describedBy={`${id}-ignore-topics-help`}
                        onChange={ignoreTopics => editObserverCriteria({ ignoreTopics })}
                      />
                    </div>
                  </div>
                </Section>
              )}

              <Section title={t(isDsBot ? 'channelDsBotAccessTitle' : 'channelChatAccessTitle')} description={t(isDsBot ? 'channelDsBotAccessDescription' : 'channelChatAccessDescription')}>
                {!isDsBot && (
                  <>
                    <div className="flex flex-col gap-2">
                      <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatGroupListenMode')}</span>
                      <div className="max-w-full overflow-x-auto">
                        <SegmentedTabs
                          size="sm"
                          items={listenModeTabs}
                          value={effectiveForm.groupListenMode}
                          onChange={groupListenMode => editForm({ groupListenMode })}
                          label={t('channelChatGroupListenMode')}
                          className="w-fit"
                        />
                      </div>
                      <p id={`${id}-listen-panel`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                        {t(effectiveForm.groupListenMode === 'allowlist' ? 'channelChatGroupListenAllowlistHelp' : 'channelChatGroupListenAllHelp')}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                      <ChatUserBindings
                        rows={effectiveForm.bindings}
                        members={knownMembers}
                        disabled={!channel || busy}
                        onChange={bindings => editForm({ bindings })}
                      />
                    </div>
                  </>
                )}

                <div className={isDsBot ? 'flex flex-col gap-2' : 'flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4'}>
                  <div>
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatAllowUsers')}</h4>
                    <p id={`${id}-allow-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(isDsBot ? 'channelDsBotAllowHelp' : 'channelChatAllowUsersHelp')}</p>
                  </div>
                  <ChatUserList
                    id={`${id}-allow-users`}
                    value={effectiveForm.allowUsers}
                    disabled={!channel || busy}
                    describedBy={`${id}-allow-help`}
                    members={knownMembers}
                    bindings={effectiveBindings}
                    onChange={allowUsers => editForm({ allowUsers })}
                  />
                </div>

                <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                  <div>
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatDenyUsers')}</h4>
                    <p id={`${id}-deny-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatDenyUsersHelp')}</p>
                  </div>
                  <ChatUserList
                    id={`${id}-deny-users`}
                    value={effectiveForm.denyUsers}
                    disabled={!channel || busy}
                    describedBy={`${id}-deny-help`}
                    members={knownMembers}
                    bindings={effectiveBindings}
                    onChange={denyUsers => editForm({ denyUsers })}
                  />
                </div>
              </Section>

              <Section title={t('channelChatGroupsTitle')} description={t(isDsBot ? 'channelDsBotGroupsHelp' : 'channelChatGroupsDescription')}>
                <ChatGroupOverrides
                  kind={kind}
                  listenMode={effectiveForm.groupListenMode}
                  rows={effectiveForm.groups}
                  projects={projectOptions}
                  disabled={!channel || busy}
                  onChange={groups => editForm({ groups })}
                />
              </Section>

              <div className="flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-5 py-3.5">
                {notice && <p role="status" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-label-secondary)">{notice}</p>}
                {errorMessage && <p role="alert" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">{errorMessage}</p>}
                {!errorMessage && dirty && !formValid && (
                  <p role="alert" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                    {t(
                      !credentialsValid
                        ? 'channelChatCredentialBothRequired'
                        : !intervalValid || !countValid
                            ? 'channelChatThresholdInvalid'
                            : !personaValid
                                ? 'channelChatPersonaInvalid'
                                : !observerValid
                                    ? 'channelChatObserverInvalid'
                                    : !bindingsValid
                                        ? 'channelChatBindingInvalid'
                                        : groupError,
                    )}
                  </p>
                )}
                <Button type="button" size="sm" variant="ghost" disabled={busy || !dirty} onClick={discardDraft}>{t('settingDiscard')}</Button>
                <Button type="button" size="sm" variant="primary" disabled={!channel || busy || !dirty || !formValid} onClick={() => handleSave('all')}>
                  {t(saveMutation.isPending ? 'channelSaving' : 'channelSaveConfiguration')}
                </Button>
              </div>
            </>
          )}
        </div>

        {isDsBot
          ? (
              <Section title={t('channelDsBotIdentity')} description={t('channelDsBotIdentityHelp')}>
                <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotAccessHelp')}</p>
              </Section>
            )
          : <Environment description={t(kind === 'feishu' ? 'channelFeishuEnvironment' : 'channelQqEnvironment')} />}
      </div>

      <Modal
        open={confirmingDelete}
        onClose={() => {
          if (!clearMutation.isPending)
            setConfirmingDelete(false)
        }}
        title={t('channelDeleteTitle')}
        closeLabel={t('channelCancel')}
        description={t('channelDeleteDescription')}
        footer={(
          <>
            <Button variant="outline" disabled={clearMutation.isPending} onClick={() => setConfirmingDelete(false)}>
              {t('channelCancel')}
            </Button>
            <Button
              variant="outline"
              className="[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!"
              disabled={clearMutation.isPending}
              onClick={handleClearCredentials}
            >
              {t(clearMutation.isPending ? 'channelDeleting' : 'channelDeleteConfirm')}
            </Button>
          </>
        )}
      />
    </>
  )
}
