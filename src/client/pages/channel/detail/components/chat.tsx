import type { MenuEntry, SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse, PutApiSupermeshChannelidConfigurationBody } from '@/client/apis/index.type'
import type { ChatGroupDraft } from '@/client/pages/channel/detail/components/chat-groups'
import type { ChatUserBindingDraft } from '@/client/pages/channel/detail/components/chat-user-bindings'
import type {
  ChatChannelConfig,
  ChatChannelId,
  ChatGroupListenMode,
  ChatMemberPermission,
  ChatObserverConfig,
  ChatObserverCriteria,
  ChatPersonaMode,
  ChatScenarioPreset,
  PassiveTicketPolicy,
} from '@/types/chat'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal, SegmentedTabs, StateDot, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { CHAT_SCENARIO_PRESET_SPECS } from '@/channel/chat/config'
import { chatPlatformOf } from '@/channel/chat/registry'
import {
  deleteApiSupermeshChannelDsBotRoleBotId,
  deleteApiSupermeshChannelId,
  deleteApiSupermeshChannelIdCredential,
  getApiSupermeshChannel,
  getApiSupermeshChatMember,
  getApiSupermeshProject,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { ChatAdminBind } from '@/client/components/chat-admin-bind'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  areGroupDraftsValid,
  ChatGroupOverrides,
  fromGroupDrafts,
  isQuietHoursValid,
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
import { DeleteConfirmation } from '@/client/pages/channel/detail/components/delete-confirmation'
import { DsBotDetail } from '@/client/pages/channel/detail/components/ds-bot'
import { Environment } from '@/client/pages/channel/detail/components/environment'
import { channelStatus, DetailHeader } from '@/client/pages/channel/detail/components/header'
import { MeshBotCreate } from '@/client/pages/channel/detail/components/mesh-bot-create'
import { Section } from '@/client/pages/channel/detail/components/section'
import { formatActorDisplay, middleEllipsis } from '@/utils/display'

type CredentialMethod = 'qr' | 'manual'
type ScenarioPresetId = 'quiet' | 'smart' | 'active'

interface ChatConfigFormDraft {
  scenarioPreset: ChatScenarioPreset
  directEnabled: boolean
  memberPermission: ChatMemberPermission
  chatPersonaMode: ChatPersonaMode
  chatPersona: string
  inboundDebounceSeconds: number
  quietHoursEnabled: boolean
  quietHoursStart: string
  quietHoursEnd: string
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
    keywordCoalesceSeconds: 3,
    keywordBypassCooldown: true,
    criteria: {
      instructions: '',
      focusTopics: [],
      ignoreTopics: [],
      triggerKeywords: [],
    },
  }
}

const DEFAULT_CHAT_FORM: Omit<ChatConfigFormDraft, 'groups' | 'observer' | 'bindings'> = {
  scenarioPreset: 'quiet',
  directEnabled: true,
  memberPermission: 'propose',
  chatPersonaMode: 'inherit',
  chatPersona: '',
  inboundDebounceSeconds: 1.8,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '09:00',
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

function isNumberInRange(value: number, max: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= max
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
  const inferredPreset: ChatScenarioPreset = config.scenarioPreset
    ?? (!config.passiveGroupEnabled ? 'quiet' : (observer?.cooldownSeconds <= 150 && observer?.quietSeconds <= 10) ? 'active' : 'smart')
  const memberPermission: ChatMemberPermission = config.memberPermission
    ?? (config.publicGroupChatEnabled === false ? 'disabled' : 'propose')
  return {
    scenarioPreset: inferredPreset,
    directEnabled: config.directEnabled,
    memberPermission,
    chatPersonaMode: config.chatPersonaMode ?? (config.chatPersona?.trim() ? 'override' : 'inherit'),
    chatPersona: config.chatPersona ?? '',
    inboundDebounceSeconds: config.inboundDebounceSeconds ?? 1.8,
    quietHoursEnabled: Boolean(config.quietHours?.enabled),
    quietHoursStart: config.quietHours?.start ?? '22:00',
    quietHoursEnd: config.quietHours?.end ?? '09:00',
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
          keywordCoalesceSeconds: observer.keywordCoalesceSeconds ?? 3,
          keywordBypassCooldown: observer.keywordBypassCooldown ?? true,
          criteria: {
            instructions: observer.criteria.instructions,
            focusTopics: [...observer.criteria.focusTopics],
            ignoreTopics: [...observer.criteria.ignoreTopics],
            triggerKeywords: [...(observer.criteria.triggerKeywords ?? [])],
          },
        }
      : createDefaultObserverDraft(),
    groups: toGroupDrafts(config.groups),
  }
}

function serializeDraftSignature(form: ChatConfigFormDraft): string {
  return JSON.stringify({
    scenarioPreset: form.scenarioPreset,
    directEnabled: form.directEnabled,
    memberPermission: form.memberPermission,
    chatPersonaMode: form.chatPersonaMode,
    chatPersona: form.chatPersona.trim(),
    inboundDebounceSeconds: form.inboundDebounceSeconds,
    quietHoursEnabled: form.quietHoursEnabled,
    quietHoursStart: form.quietHoursStart.trim(),
    quietHoursEnd: form.quietHoursEnd.trim(),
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
      keywordCoalesceSeconds: form.observer.keywordCoalesceSeconds ?? 3,
      keywordBypassCooldown: form.observer.keywordBypassCooldown ?? true,
      criteria: {
        instructions: form.observer.criteria.instructions.trim(),
        focusTopics: form.observer.criteria.focusTopics.map(item => item.trim()).filter(Boolean),
        ignoreTopics: form.observer.criteria.ignoreTopics.map(item => item.trim()).filter(Boolean),
        triggerKeywords: (form.observer.criteria.triggerKeywords ?? []).map(item => item.trim()).filter(Boolean),
      },
    },
    groups: form.groups.map(group => ({
      chatId: group.chatId.trim(),
      name: group.name.trim(),
      enabled: group.enabled,
      scenarioPreset: group.scenarioPreset,
      directEnabled: group.directEnabled,
      memberPermission: group.memberPermission,
      passiveGroupEnabled: group.passiveGroupEnabled,
      passiveIntervalSeconds: group.passiveIntervalSeconds.trim(),
      passiveMessageCount: group.passiveMessageCount.trim(),
      passiveTicketPolicy: group.passiveTicketPolicy,
      defaultProjectId: group.defaultProjectId.trim(),
      chatPersonaMode: group.chatPersonaMode,
      chatPersona: group.chatPersona.trim(),
      quietHoursEnabled: group.quietHoursEnabled,
      quietHoursStart: group.quietHoursStart.trim(),
      quietHoursEnd: group.quietHoursEnd.trim(),
      observerInstructions: group.observerInstructions.trim(),
      observerFocusTopics: group.observerFocusTopics.map(item => item.trim()).filter(Boolean),
      observerIgnoreTopics: group.observerIgnoreTopics.map(item => item.trim()).filter(Boolean),
      observerTriggerKeywords: group.observerTriggerKeywords.map(item => item.trim()).filter(Boolean),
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
  if (kind === 'ds-bot')
    return <DsBotDetail channel={channel} loading={channels.isLoading} loadError={channels.error} />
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
  channel?: GetApiSupermeshChannelResponse[number]
  loading: boolean
  loadError: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const { go } = useActions()
  const client = useQueryClient()
  const id = useId()
  const platform = chatPlatformOf(kind)
  const isCustomInstance = kind.includes(':')
  const hasCredential = Boolean(channel?.hasCredential)
  const isDsBot = platform === 'ds-bot'
  const isFeishu = platform === 'feishu'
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
  const supportsQrBind = Boolean(channel?.capabilities?.includes('qr_bind') || platform === 'qq')

  const [bindMethod, setBindMethod] = useState<CredentialMethod>(platform === 'qq' ? 'qr' : 'manual')
  const [editingCredentials, setEditingCredentials] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [rulesModalOpen, setRulesModalOpen] = useState(false)
  const [personaModeMenuOpen, setPersonaModeMenuOpen] = useState(false)
  const [memberPermissionMenuOpen, setMemberPermissionMenuOpen] = useState(false)
  const [appIdDraft, setAppIdDraft] = useState<string | null>(null)
  const [appSecret, setAppSecret] = useState('')
  const [formDraft, setFormDraft] = useState<ChatConfigFormDraft | null>(null)
  const [policyMenuOpen, setPolicyMenuOpen] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [bindingError, setBindingError] = useState<string | null>(null)

  const refreshChannel = () => Promise.all([
    client.invalidateQueries({ queryKey: keys.channel }),
    client.invalidateQueries({ queryKey: keys.chatMembers(kind) }),
  ])
  const saveMutation = useMutation({
    mutationFn: (body: PutApiSupermeshChannelidConfigurationBody) =>
      putApiSupermeshChannelIdConfiguration({ id: encodeURIComponent(kind) }, body),
    onSettled: refreshChannel,
  })

  const clearMutation = useMutation({
    mutationFn: async (botId?: string) => {
      if (botId)
        await deleteApiSupermeshChannelDsBotRoleBotId({ botId })
      else
        await deleteApiSupermeshChannelIdCredential({ id: encodeURIComponent(kind) })
    },
    onSettled: refreshChannel,
  })

  const deleteInstanceMutation = useMutation({
    mutationFn: () => deleteApiSupermeshChannelId({ id: encodeURIComponent(kind) }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.channel })
      void client.invalidateQueries({ queryKey: keys.mainAgent })
      go('channel')
    },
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
  const debounceValid = isNumberInRange(effectiveForm.inboundDebounceSeconds, 10)
  const quietHoursValid = isQuietHoursValid(effectiveForm.quietHoursEnabled, effectiveForm.quietHoursStart, effectiveForm.quietHoursEnd)
  const personaValid = effectiveForm.chatPersona.trim().length <= MAX_CHAT_PERSONA_LENGTH
  const quietValid = isWholeNumberInRange(effectiveForm.observer.quietSeconds, MAX_OBSERVER_QUIET_SECONDS)
  const forceCountValid = isWholeNumberInRange(effectiveForm.observer.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT)
  const forceWaitValid = isWholeNumberInRange(effectiveForm.observer.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS)
  const cooldownValid = isWholeNumberInRange(effectiveForm.observer.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS)
  const budgetValid = isWholeNumberInRange(effectiveForm.observer.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET)
  const coalesceValid = isNumberInRange(effectiveForm.observer.keywordCoalesceSeconds ?? 3, 15)
  const instructionsValid = effectiveForm.observer.criteria.instructions.trim().length <= MAX_OBSERVER_INSTRUCTIONS_LENGTH
  const observerTopicsValid = isTopicListValid(effectiveForm.observer.criteria.focusTopics)
    && isTopicListValid(effectiveForm.observer.criteria.ignoreTopics)
    && isTopicListValid(effectiveForm.observer.criteria.triggerKeywords ?? [])
  const observerValid = quietValid
    && forceCountValid
    && forceWaitValid
    && cooldownValid
    && budgetValid
    && coalesceValid
    && instructionsValid
    && observerTopicsValid
  const groupsValid = areGroupDraftsValid(effectiveForm.groups)
  const bindingsValid = areBindingDraftsValid(effectiveForm.bindings)
  const effectiveBindings = fromBindingDrafts(effectiveForm.bindings)
  const configDirty = formDraft !== null && serializeDraftSignature(formDraft) !== serializeDraftSignature(baseline)
  const dirty = credentialsDirty || configDirty
  const formValid = credentialsValid && intervalValid && countValid && debounceValid && quietHoursValid && personaValid && observerValid && bindingsValid && groupsValid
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
        inboundDebounceSeconds: isDsBot ? 0 : (preset === 'active' ? 1.5 : 1.8),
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

  const activePreset = effectiveForm.scenarioPreset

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
      const trimmedPersona = effectiveForm.chatPersonaMode === 'inherit' ? '' : effectiveForm.chatPersona.trim()
      body.chatConfig = {
        scenarioPreset: effectiveForm.scenarioPreset,
        directEnabled: effectiveForm.directEnabled,
        publicGroupChatEnabled: effectiveForm.memberPermission !== 'disabled',
        memberPermission: effectiveForm.memberPermission,
        chatPersonaMode: effectiveForm.chatPersonaMode,
        chatPersona: trimmedPersona,
        inboundDebounceSeconds: effectiveForm.inboundDebounceSeconds,
        ...(effectiveForm.quietHoursEnabled
          ? {
              quietHours: {
                enabled: true,
                start: effectiveForm.quietHoursStart.trim(),
                end: effectiveForm.quietHoursEnd.trim(),
              },
            }
          : { quietHours: { enabled: false, start: effectiveForm.quietHoursStart.trim() || '22:00', end: effectiveForm.quietHoursEnd.trim() || '09:00' } }),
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
        setErrorMessage(isDsBot ? t('channelDsBotSaveFailed') : isCredentialAuthError(error) ? t('channelChatAuthRejected') : t('channelSaveFailed'))
      },
    })
  }

  const handleClearCredentials = (): void => {
    if (!hasCredential || busy || (isDsBot && (!channel?.dsBotAvailable || !channel.providerId)))
      return
    setNotice(null)
    setErrorMessage(null)
    setBindingError(null)
    clearMutation.mutate(isDsBot ? channel?.providerId : undefined, {
      onSuccess: () => {
        setConfirmingDelete(false)
        setEditingCredentials(false)
        discardDraft()
      },
      onError: (error) => {
        setConfirmingDelete(false)
        if (!isDsBot)
          setBindingError(t('channelDeleteFailed'))
        else if (error.message.includes('mesh_bot_main'))
          setBindingError(t('channelDsBotDeleteMain'))
        else if (error.message.includes('mesh_bot_changed'))
          setBindingError(t('channelDsBotDeleteChanged'))
        else
          setBindingError(t('channelDsBotDeleteFailed'))
      },
    })
  }

  const status = channelStatus(channel)
  const botAccount = channel?.accounts.find(account => account.role === 'bot')?.name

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
            placeholder={isFeishu ? 'cli_xxxxxxxxxxxxxxxx' : '1020xxxxxxxx'}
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
        kind={channel?.kind ?? chatPlatformOf(kind) ?? 'feishu'}
        channel={channel}
        busy={busy}
        onDelete={() => setConfirmingDelete(true)}
        onToggle={handleToggleEnabled}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t(isDsBot ? 'channelDsBotAvailability' : isFeishu ? 'channelFeishuAvailability' : 'channelQqAvailability')}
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
                    <StateDot state={status.dot} size={status.dot === 'ongoing' ? 12 : 8} />
                    <span>{t(status.label)}</span>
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
                {t(isFeishu ? 'channelFeishuSetupSteps' : 'channelQqSetupSteps')}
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
              <Section title={t('channelPresetTitle')} description={t('channelPresetDescription')}>
                <div className="grid gap-2.5 @min-[540px]:grid-cols-3">
                  {(
                    [
                      { id: 'quiet', title: 'channelPresetQuiet', desc: 'channelPresetQuietDesc' },
                      { id: 'smart', title: 'channelPresetSmart', desc: 'channelPresetSmartDesc' },
                      { id: 'active', title: 'channelPresetActive', desc: 'channelPresetActiveDesc' },
                    ] as const
                  ).map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={!channel || busy}
                      onClick={() => applyPreset(preset.id)}
                      className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left font-[inherit] transition-colors ${activePreset === preset.id ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill)' : 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) hover:bg-(--dsw-alias-card-fill)'}`}
                    >
                      <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t(preset.title)}</span>
                      <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t(preset.desc)}</span>
                    </button>
                  ))}
                </div>
              </Section>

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

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
                  <div className="min-w-0 flex-1">
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatMemberPermission')}</h4>
                    <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(isDsBot ? 'channelDsBotPublicGroupChatHelp' : 'channelChatMemberPermissionHelp')}</p>
                  </div>
                  <Menu
                    open={memberPermissionMenuOpen}
                    onClose={() => setMemberPermissionMenuOpen(false)}
                    items={[
                      { id: 'disabled', label: t('channelChatMemberPermissionDisabled') },
                      { id: 'chat_only', label: t('channelChatMemberPermissionChatOnly') },
                      { id: 'readonly', label: t('channelChatMemberPermissionReadonly') },
                      { id: 'propose', label: t('channelChatMemberPermissionPropose') },
                    ]}
                    selectedId={effectiveForm.memberPermission}
                    onSelect={(selected) => {
                      setMemberPermissionMenuOpen(false)
                      if (selected === 'disabled' || selected === 'chat_only' || selected === 'readonly' || selected === 'propose')
                        editForm({ memberPermission: selected })
                    }}
                    align="end"
                    side="bottom"
                    portal
                    dense
                    anchor={(
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!channel || busy}
                        aria-haspopup="menu"
                        aria-expanded={memberPermissionMenuOpen}
                        onClick={() => setMemberPermissionMenuOpen(prev => !prev)}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span>
                            {effectiveForm.memberPermission === 'disabled'
                              ? t('channelChatMemberPermissionDisabled')
                              : effectiveForm.memberPermission === 'chat_only'
                                ? t('channelChatMemberPermissionChatOnly')
                                : effectiveForm.memberPermission === 'readonly'
                                  ? t('channelChatMemberPermissionReadonly')
                                  : t('channelChatMemberPermissionPropose')}
                          </span>
                          <IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${memberPermissionMenuOpen ? 'rotate-180' : ''}`} />
                        </span>
                      </Button>
                    )}
                  />
                </div>

                <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <label htmlFor={`${id}-chat-persona`} className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                        {t('channelChatPersona')}
                      </label>
                      <p id={`${id}-chat-persona-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                        {t('channelChatPersonaHelp')}
                      </p>
                    </div>
                    <Menu
                      open={personaModeMenuOpen}
                      onClose={() => setPersonaModeMenuOpen(false)}
                      items={[
                        { id: 'inherit', label: t('channelPersonaModeInherit') },
                        { id: 'append', label: t('channelPersonaModeAppend') },
                        { id: 'override', label: t('channelPersonaModeOverride') },
                      ]}
                      selectedId={effectiveForm.chatPersonaMode}
                      onSelect={(selected) => {
                        setPersonaModeMenuOpen(false)
                        editForm({ chatPersonaMode: selected as ChatPersonaMode })
                      }}
                      align="end"
                      side="bottom"
                      portal
                      dense
                      anchor={(
                        <button
                          type="button"
                          disabled={!channel || busy}
                          aria-haspopup="menu"
                          aria-expanded={personaModeMenuOpen}
                          aria-label={t('channelPersonaModeLabel')}
                          onClick={() => setPersonaModeMenuOpen(open => !open)}
                          className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                        >
                          <span className="truncate">
                            {t(effectiveForm.chatPersonaMode === 'append' ? 'channelPersonaModeAppend' : effectiveForm.chatPersonaMode === 'override' ? 'channelPersonaModeOverride' : 'channelPersonaModeInherit')}
                          </span>
                          <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${personaModeMenuOpen ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                    />
                  </div>
                  {effectiveForm.chatPersonaMode === 'inherit'
                    ? (
                        <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">{t('channelPersonaInheritHint')}</p>
                      )
                    : (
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
                      )}
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
                  <div className="min-w-0">
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatPassiveEnabled')}</h4>
                    <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveEnabledHelp')}</p>
                  </div>
                  <Switch
                    checked={effectiveForm.passiveGroupEnabled}
                    disabled={!channel || busy}
                    label={t('channelChatPassiveEnabled')}
                    onChange={passiveGroupEnabled => editForm({ passiveGroupEnabled, scenarioPreset: 'custom' })}
                  />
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
              </Section>

              <Section title={t('channelChatObserverTitle')} description={t('channelChatObserverDescription')}>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelObserverRulesRowTitle')}</h4>
                      <Tag tone="info">{t('settingAgentMaintainedBadge')}</Tag>
                    </div>
                    <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                      {t('channelObserverRulesSummary', {
                        keywords: (effectiveForm.observer.criteria.triggerKeywords ?? []).length,
                        focus: effectiveForm.observer.criteria.focusTopics.length,
                        ignore: effectiveForm.observer.criteria.ignoreTopics.length,
                        instructions: t(effectiveForm.observer.criteria.instructions.trim() ? 'channelObserverRulesInstSet' : 'channelObserverRulesInstEmpty'),
                      })}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" disabled={!channel || busy} onClick={() => setRulesModalOpen(true)}>
                    {t('channelObserverRulesManage')}
                  </Button>
                </div>

                <Modal
                  open={rulesModalOpen}
                  onClose={() => setRulesModalOpen(false)}
                  title={t('channelObserverRulesRowTitle')}
                  description={t('channelChatObserverDescription')}
                  closeLabel={t('modalDone')}
                  footer={(
                    <Button type="button" size="sm" variant="primary" onClick={() => setRulesModalOpen(false)}>
                      {t('modalDone')}
                    </Button>
                  )}
                >
                  <div className="flex max-h-[65vh] min-w-0 flex-col gap-4 overflow-y-auto pr-1">
                    <div className="flex flex-col gap-2">
                      <div>
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatTriggerKeywords')}</h4>
                        <p id={`${id}-trigger-keywords-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatTriggerKeywordsHelp')}</p>
                      </div>
                      <ObserverTopicList
                        id={`${id}-trigger-keywords`}
                        value={effectiveForm.observer.criteria.triggerKeywords ?? []}
                        disabled={!channel || busy}
                        describedBy={`${id}-trigger-keywords-help`}
                        onChange={triggerKeywords => editObserverCriteria({ triggerKeywords })}
                      />
                    </div>

                    <div className="grid gap-3 border-t border-(--dsw-alias-border-l3) pt-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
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

                      <div className="flex flex-col gap-2">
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

                    <div className="flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-3">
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
                  </div>
                </Modal>

                <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-3">
                  <button
                    type="button"
                    aria-expanded={advancedOpen}
                    onClick={() => setAdvancedOpen(prev => !prev)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 py-1 text-left font-[inherit] text-[13px] font-medium text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-card-fill)"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <IconChevronDownOutlineRegular size={14} className={`text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${advancedOpen ? '' : '-rotate-90'}`} />
                      <span>{t('channelChatAdvancedTitle')}</span>
                    </span>
                    <span className="text-[11px] font-normal text-(--dsw-alias-label-tertiary)">{t('channelChatAdvancedHint')}</span>
                  </button>

                  {advancedOpen && (
                    <div className="flex flex-col gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverEnabled')}</h4>
                          <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverEnabledHelp')}</p>
                        </div>
                        <Switch
                          checked={effectiveForm.observer.enabled}
                          disabled={!channel || busy}
                          label={t('channelChatObserverEnabled')}
                          onChange={enabled => editObserver({ enabled })}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-3">
                        <div className="min-w-0">
                          <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatKeywordBypassCooldown')}</h4>
                          <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatKeywordBypassCooldownHelp')}</p>
                        </div>
                        <Switch
                          checked={effectiveForm.observer.keywordBypassCooldown ?? true}
                          disabled={!channel || busy}
                          label={t('channelChatKeywordBypassCooldown')}
                          onChange={keywordBypassCooldown => editObserver({ keywordBypassCooldown })}
                        />
                      </div>

                      <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatQuietHours')}</h4>
                            <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatQuietHoursHelp')}</p>
                          </div>
                          <Switch
                            checked={effectiveForm.quietHoursEnabled}
                            disabled={!channel || busy}
                            label={t('channelChatQuietHours')}
                            onChange={quietHoursEnabled => editForm({ quietHoursEnabled })}
                          />
                        </div>
                        {effectiveForm.quietHoursEnabled && (
                          <div className="flex items-center gap-2">
                            <Input
                              value={effectiveForm.quietHoursStart}
                              disabled={!channel || busy}
                              placeholder="22:00"
                              className="w-24 font-mono !text-xs"
                              onChange={event => editForm({ quietHoursStart: event.target.value })}
                            />
                            <span className="text-xs text-(--dsw-alias-label-tertiary)">–</span>
                            <Input
                              value={effectiveForm.quietHoursEnd}
                              disabled={!channel || busy}
                              placeholder="09:00"
                              className="w-24 font-mono !text-xs"
                              onChange={event => editForm({ quietHoursEnd: event.target.value })}
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid gap-3 border-t border-(--dsw-alias-border-l3) pt-3 @min-[540px]:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <label htmlFor={`${id}-inbound-debounce`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                            {`${t('channelChatInboundDebounce')} (${t('settingSecondsUnit')})`}
                          </label>
                          <Input
                            id={`${id}-inbound-debounce`}
                            type="number"
                            min={0}
                            max={10}
                            step={0.1}
                            disabled={!channel || busy}
                            aria-invalid={!debounceValid}
                            value={Number.isFinite(effectiveForm.inboundDebounceSeconds) ? String(effectiveForm.inboundDebounceSeconds) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editForm({ inboundDebounceSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatInboundDebounceHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label htmlFor={`${id}-keyword-coalesce`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                            {`${t('channelChatKeywordCoalesce')} (${t('settingSecondsUnit')})`}
                          </label>
                          <Input
                            id={`${id}-keyword-coalesce`}
                            type="number"
                            min={0}
                            max={15}
                            step={1}
                            disabled={!channel || busy}
                            aria-invalid={!coalesceValid}
                            value={Number.isFinite(effectiveForm.observer.keywordCoalesceSeconds ?? 3) ? String(effectiveForm.observer.keywordCoalesceSeconds ?? 3) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editObserver({ keywordCoalesceSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatKeywordCoalesceHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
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
                            value={Number.isFinite(effectiveForm.passiveIntervalSeconds) ? String(effectiveForm.passiveIntervalSeconds) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editForm({ passiveIntervalSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveIntervalHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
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
                            value={Number.isFinite(effectiveForm.passiveMessageCount) ? String(effectiveForm.passiveMessageCount) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editForm({ passiveMessageCount: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveCountHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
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
                            value={Number.isFinite(effectiveForm.observer.quietSeconds) ? String(effectiveForm.observer.quietSeconds) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editObserver({ quietSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverQuietSecondsHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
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
                            value={Number.isFinite(effectiveForm.observer.forceMessageCount) ? String(effectiveForm.observer.forceMessageCount) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editObserver({ forceMessageCount: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverForceCountHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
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
                            value={Number.isFinite(effectiveForm.observer.forceWaitSeconds) ? String(effectiveForm.observer.forceWaitSeconds) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editObserver({ forceWaitSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverForceWaitHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1">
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
                            value={Number.isFinite(effectiveForm.observer.cooldownSeconds) ? String(effectiveForm.observer.cooldownSeconds) : ''}
                            className="tabular-nums !text-xs"
                            onChange={event => editObserver({ cooldownSeconds: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverCooldownHelp')}</p>
                        </div>

                        <div className="flex flex-col gap-1 @min-[540px]:col-span-2">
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
                            value={Number.isFinite(effectiveForm.observer.hourlyBudget) ? String(effectiveForm.observer.hourlyBudget) : ''}
                            className="tabular-nums !text-xs @min-[540px]:max-w-64"
                            onChange={event => editObserver({ hourlyBudget: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                          />
                          <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverBudgetHelp')}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </Section>

              <Section title={t(isDsBot ? 'channelDsBotAccessTitle' : 'channelChatAccessTitle')} description={t(isDsBot ? 'channelDsBotAccessDescription' : 'channelChatAccessDescription')}>
                {!isDsBot && (
                  <>
                    <ChatAdminBind
                      channelId={kind}
                      disabled={!channel || busy}
                      onBound={({ boundSenderId, account }) => {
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
                                : item.userIds.filter(id => id.trim().toLowerCase() !== senderKey),
                            }))
                            const matched = bindings.find(item => item.account.trim().toLowerCase() === accountKey)
                            if (matched) {
                              if (!matched.userIds.some(id => id.trim().toLowerCase() === senderKey))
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
                      }}
                    />

                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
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
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t(isDsBot ? 'channelDsBotAllowUsers' : 'channelChatAllowUsers')}</h4>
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
                  rooms={isDsBot ? channel?.meshRooms : channel?.knownRooms}
                  listenMode={effectiveForm.groupListenMode}
                  rows={effectiveForm.groups}
                  projects={projectOptions}
                  disabled={!channel || busy}
                  onChange={groups => editForm({ groups })}
                />
              </Section>

              <StickySaveBar
                dirty={dirty}
                valid={Boolean(channel) && formValid}
                pending={busy}
                saveLabel={t('channelSaveConfiguration')}
                notice={notice}
                error={errorMessage ?? (!errorMessage && dirty && !formValid
                  ? t(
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
                    )
                  : null)}
                onDiscard={discardDraft}
                onSave={() => handleSave('all')}
              />
            </>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {isDsBot
            ? (
                <Section title={t('channelDsBotIdentity')} description={t('channelDsBotIdentityHelp')}>
                  <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotAccessHelp')}</p>
                </Section>
              )
            : <Environment description={t(isFeishu ? 'channelFeishuEnvironment' : 'channelQqEnvironment')} />}
          {isCustomInstance && (
            <div className="flex justify-end">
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
        </div>
      </div>

      <DeleteConfirmation
        open={confirmingDelete}
        deleting={clearMutation.isPending}
        botName={isDsBot ? botAccount || channel?.providerId : undefined}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={handleClearCredentials}
      />
    </>
  )
}
