import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { ChatMemberOption } from '@/client/pages/channel/detail/components/chat-user-list'
import { Button, IconChevronDownOutlineRegular, Menu, StateDot, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import {
  deleteApiSupermeshChannelDsBotRoleBotId,
  getApiSupermeshChannel,
  getApiSupermeshChatMember,
  getApiSupermeshProject,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { InlineChoiceMenu } from '@/client/components/inline-choice-menu'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { keys } from '@/client/config/query-keys'
import { refreshChatChannels } from '@/client/config/refresh'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdmissionNotice } from '@/client/pages/channel/detail/components/admission'
import { MAX_CHAT_PERSONA_LENGTH } from '@/client/pages/channel/detail/components/chat-groups'
import { ChatUserList } from '@/client/pages/channel/detail/components/chat-user-list'
import { DeleteConfirmation } from '@/client/pages/channel/detail/components/delete-confirmation'
import { channelStatus, DetailHeader } from '@/client/pages/channel/detail/components/header'
import { MeshBotCreate } from '@/client/pages/channel/detail/components/mesh-bot-create'
import { Section } from '@/client/pages/channel/detail/components/section'

type Channel = GetApiSupermeshChannelResponse[number]
type RoomProjectStatus = NonNullable<Channel['meshRooms']>[number]['projectStatus']

interface RoomDraft {
  chatId: string
  name: string
  enabled: boolean
  defaultProjectId: string
  joined: boolean
  projectStatus: RoomProjectStatus
  directories: string[]
}

interface DsBotDraft {
  directEnabled: boolean
  publicGroupChatEnabled: boolean
  chatPersona: string
  allowUsers: string[]
  denyUsers: string[]
  rooms: RoomDraft[]
}

function roomDrafts(channel: Channel | undefined): RoomDraft[] {
  const config = channel?.chatConfig
  const joinedById = new Map((channel?.meshRooms ?? []).map(room => [room.chatId, room]))
  const rooms: RoomDraft[] = []
  for (const group of config?.groups ?? []) {
    const joined = joinedById.get(group.chatId)
    rooms.push({
      chatId: group.chatId,
      name: group.name ?? joined?.name ?? group.chatId,
      enabled: group.enabled !== false,
      defaultProjectId: group.defaultProjectId ?? '',
      joined: Boolean(joined),
      projectStatus: joined?.projectStatus ?? 'unmatched',
      directories: joined ? [...joined.directories] : [],
    })
  }
  return rooms
}

function draftOf(channel: Channel | undefined): DsBotDraft {
  const config = channel?.chatConfig
  return {
    directEnabled: config?.directEnabled ?? true,
    publicGroupChatEnabled: config?.publicGroupChatEnabled ?? true,
    chatPersona: config?.chatPersona ?? '',
    allowUsers: (config?.access?.allowUsers ?? []).filter(userId => userId.includes(':bot:')),
    denyUsers: [...(config?.access?.denyUsers ?? [])],
    rooms: roomDrafts(channel),
  }
}

function signature(draft: DsBotDraft): string {
  return JSON.stringify({
    directEnabled: draft.directEnabled,
    publicGroupChatEnabled: draft.publicGroupChatEnabled,
    chatPersona: draft.chatPersona.trim(),
    allowUsers: draft.allowUsers.map(item => item.trim()).filter(Boolean),
    denyUsers: draft.denyUsers.map(item => item.trim()).filter(Boolean),
    rooms: draft.rooms.map(room => ({
      chatId: room.chatId.trim(),
      name: room.name.trim(),
      enabled: room.enabled,
      defaultProjectId: room.defaultProjectId.trim(),
    })),
  })
}

const statusTone: Record<RoomProjectStatus, 'success' | 'info' | 'danger' | 'quiet'> = {
  matched: 'success',
  ambiguous: 'info',
  disabled: 'info',
  unregistered: 'danger',
  unmatched: 'quiet',
  none: 'quiet',
}

export function DsBotDetail({ channelId = 'ds-bot' }: { channelId?: string }): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const { go, setSettingSection } = useActions()
  const encodedId = encodeURIComponent(channelId)

  const channels = useQuery({
    queryKey: keys.channel,
    queryFn: ({ signal }) => getApiSupermeshChannel({ signal }),
    refetchInterval: 8_000,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })
  const channel = channels.data?.find(item => item.id === channelId)

  const [saved, setSaved] = useState<DsBotDraft | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [roomPickerOpen, setRoomPickerOpen] = useState(false)

  const projects = useQuery({
    queryKey: keys.project,
    queryFn: () => getApiSupermeshProject(),
    enabled: Boolean(channel?.hasCredential),
  })
  const members = useQuery({
    queryKey: keys.chatMembers(channelId, channel?.appId),
    queryFn: ({ signal }) => getApiSupermeshChatMember({ channel: channelId }, { signal }),
    enabled: Boolean(channel?.hasCredential),
    refetchInterval: 8_000,
  })

  const refresh = () => refreshChatChannels(client)
  const save = useMutation({
    mutationFn: (body: Parameters<typeof putApiSupermeshChannelIdConfiguration>[1]) =>
      putApiSupermeshChannelIdConfiguration({ id: encodedId }, body),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (botId: string) => deleteApiSupermeshChannelDsBotRoleBotId({ botId }),
    onSettled: refresh,
  })

  const baseline = draftOf(channel)
  const draft = saved ?? baseline
  const dirty = saved !== null && signature(saved) !== signature(baseline)
  const busy = save.isPending || remove.isPending
  const botAccount = channel?.accounts.find(account => account.role === 'bot')?.name
  const status = channelStatus(channel)
  const knownMembers: ChatMemberOption[] = members.data?.members ?? []
  const botMembers = knownMembers.filter(member => member.senderId.includes(':bot:'))
  const projectOptions = (projects.data ?? [])
    .filter(project => project.available !== false)
    .map(project => ({ id: project.id, label: project.name }))
  const personaValid = draft.chatPersona.trim().length <= MAX_CHAT_PERSONA_LENGTH
  const roomsValid = new Set(draft.rooms.map(room => room.chatId)).size === draft.rooms.length
  const formValid = personaValid && roomsValid
  const hasCredential = Boolean(channel?.hasCredential)

  const edit = (patch: Partial<DsBotDraft>): void => {
    setSaved(current => ({ ...(current ?? baseline), ...patch }))
    setNotice(null)
    setErrorMessage(null)
  }

  const editRoom = (chatId: string, patch: Partial<RoomDraft>): void => {
    setSaved((current) => {
      const base = current ?? baseline
      return { ...base, rooms: base.rooms.map(room => room.chatId === chatId ? { ...room, ...patch } : room) }
    })
    setNotice(null)
    setErrorMessage(null)
  }

  const addRoomOverride = (chatId: string): void => {
    const joined = (channel?.meshRooms ?? []).find(room => room.chatId === chatId)
    if (!joined)
      return
    setSaved((current) => {
      const base = current ?? baseline
      if (base.rooms.some(room => room.chatId === chatId))
        return base
      return {
        ...base,
        rooms: [
          ...base.rooms,
          {
            chatId: joined.chatId,
            name: joined.name,
            enabled: true,
            defaultProjectId: '',
            joined: true,
            projectStatus: joined.projectStatus,
            directories: [...joined.directories],
          },
        ],
      }
    })
    setNotice(null)
    setErrorMessage(null)
  }

  const removeRoomOverride = (chatId: string): void => {
    setSaved((current) => {
      const base = current ?? baseline
      return { ...base, rooms: base.rooms.filter(room => room.chatId !== chatId) }
    })
    setNotice(null)
    setErrorMessage(null)
  }

  const saveDraft = (): void => {
    if (!dirty || !formValid || busy)
      return
    setNotice(null)
    setErrorMessage(null)
    save.mutate({
      chatConfig: {
        directEnabled: draft.directEnabled,
        publicGroupChatEnabled: draft.publicGroupChatEnabled,
        chatPersona: draft.chatPersona.trim(),
        groupListenMode: 'all',
        groups: draft.rooms.map(room => ({
          chatId: room.chatId,
          ...(room.name.trim() && room.name.trim() !== room.chatId ? { name: room.name.trim() } : {}),
          ...(room.enabled ? {} : { enabled: false }),
          ...(room.defaultProjectId.trim() ? { defaultProjectId: room.defaultProjectId.trim() } : {}),
        })),
        access: {
          allowUsers: draft.allowUsers.map(item => item.trim()).filter(Boolean),
          denyUsers: draft.denyUsers.map(item => item.trim()).filter(Boolean),
        },
      },
    }, {
      onSuccess: () => {
        setSaved(null)
        setNotice(t('channelSaved'))
      },
      onError: () => setErrorMessage(t('channelDsBotSaveFailed')),
    })
  }

  const toggleEnabled = (enabled: boolean): void => {
    if (!hasCredential || busy)
      return
    setNotice(null)
    setErrorMessage(null)
    save.mutate({ enabled }, {
      onError: () => setErrorMessage(t('channelDsBotSaveFailed')),
    })
  }

  const createBot = (meshBotName: string): void => {
    save.mutate({ createMeshBot: true, meshBotName, enabled: true }, {
      onError: () => setErrorMessage(t('channelDsBotCreateFailed')),
    })
  }

  const deleteBot = (): void => {
    if (!channel?.providerId)
      return
    setErrorMessage(null)
    remove.mutate(channel.providerId, {
      onSuccess: () => setConfirmingDelete(false),
      onError: (error) => {
        setConfirmingDelete(false)
        if (error.message.includes('mesh_bot_main'))
          setErrorMessage(t('channelDsBotDeleteMain'))
        else if (error.message.includes('mesh_bot_changed'))
          setErrorMessage(t('channelDsBotDeleteChanged'))
        else
          setErrorMessage(t('channelDsBotDeleteFailed'))
      },
    })
  }

  const joinedRooms = channel?.meshRooms ?? []
  const joinedCount = joinedRooms.length
  const availableRoomItems = joinedRooms
    .filter(room => !draft.rooms.some(item => item.chatId === room.chatId))
    .map(room => ({ id: room.chatId, label: room.name }))

  return (
    <>
      <DetailHeader
        kind="ds-bot"
        channel={channel}
        busy={busy}
        onDelete={() => setConfirmingDelete(true)}
        onToggle={toggleEnabled}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t('channelDsBotAvailability')}
      </p>

      {channels.isLoading && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>}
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

      <AdmissionNotice channel={channel} />

      <div className="grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section title={t('channelDsBotTitle')} description={t('channelDsBotStatusHelp')}>
            {hasCredential && (
              <div className="flex flex-col gap-1 border-b border-(--dsw-alias-border-l3) pb-3.5">
                <span className="inline-flex flex-wrap items-center gap-2 text-xs font-medium text-(--dsw-alias-label-primary)">
                  <StateDot state={status.dot} size={status.dot === 'ongoing' ? 12 : 8} />
                  <span>{t(status.label)}</span>
                  {botAccount && (
                    <span className="font-normal break-all text-(--dsw-alias-label-secondary)">
                      {`· ${t('channelChatBotIdentity', { name: botAccount })}`}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('channelDsBotEnableHelp')}</span>
              </div>
            )}

            {!hasCredential && channel && !channels.error && (
              <MeshBotCreate
                available={channel.dsBotAvailable === true}
                recreate={channel.configured}
                busy={busy}
                error={save.error}
                onClearError={save.reset}
                onCreate={createBot}
              />
            )}
            {hasCredential && <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotConnectedHelp')}</p>}
          </Section>

          {hasCredential && (
            <>
              <Section title={t('channelDsBotCollaborationTitle')} description={t('channelDsBotCollaborationHelp')}>
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelDsBotBotCollab')}</h4>
                    <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotBotCollabHelp')}</p>
                  </div>
                  <Switch
                    checked={draft.publicGroupChatEnabled}
                    disabled={busy}
                    label={t('channelDsBotBotCollab')}
                    onChange={publicGroupChatEnabled => edit({ publicGroupChatEnabled })}
                  />
                </div>

                <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                  <div>
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelDsBotAllowBots')}</h4>
                    <p id={`${id}-allow-bots-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotAllowBotsHelp')}</p>
                  </div>
                  <ChatUserList
                    id={`${id}-allow-bots`}
                    value={draft.allowUsers}
                    disabled={busy}
                    describedBy={`${id}-allow-bots-help`}
                    members={botMembers}
                    pickMode="member_id"
                    placeholder={t('channelDsBotAllowBotsPlaceholder')}
                    onChange={allowUsers => edit({ allowUsers })}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) pt-4">
                  <p className="m-0 min-w-0 flex-1 basis-64 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotDispatchNote')}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSettingSection('general')
                      go('setting')
                    }}
                  >
                    {t('channelDsBotManageAdmins')}
                  </Button>
                </div>
              </Section>

              <Section title={t('channelDsBotRoomsTitle')} description={joinedCount ? `${t('channelDsBotRoomCount', { count: joinedCount })} · ${t('channelDsBotRoomsHelp')}` : t('channelDsBotRoomsHelp')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {!joinedCount
                    ? <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotNoJoinedRooms')}</p>
                    : <span className="text-xs text-(--dsw-alias-label-tertiary)">{draft.rooms.length === 0 ? t('channelDsBotGroupsEmpty') : ''}</span>}
                  {availableRoomItems.length > 0 && (
                    <Menu
                      open={roomPickerOpen}
                      onClose={() => setRoomPickerOpen(false)}
                      items={availableRoomItems}
                      onSelect={(chatId) => {
                        setRoomPickerOpen(false)
                        addRoomOverride(chatId)
                      }}
                      align="end"
                      side="bottom"
                      portal
                      dense
                      anchor={(
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => setRoomPickerOpen(prev => !prev)}>
                          <span>{t('channelDsBotAddRoomOverride')}</span>
                          <IconChevronDownOutlineRegular size={13} />
                        </Button>
                      )}
                    />
                  )}
                </div>
                {draft.rooms.length > 0 && (
                  <ul className="@container m-0 min-w-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
                    {draft.rooms.map((room) => {
                      const selected = room.defaultProjectId.trim()
                      const options = [
                        { id: '', label: t('channelDsBotProjectAuto') },
                        ...projectOptions,
                        ...(selected && !projectOptions.some(option => option.id === selected)
                          ? [{ id: selected, label: t('channelDsBotProjectUnavailable') }]
                          : []),
                      ]
                      const projectStatus = {
                        matched: t('channelDsBotProjectMatched'),
                        ambiguous: t('channelDsBotProjectAmbiguous'),
                        disabled: t('channelDsBotProjectDisabled'),
                        unregistered: t('channelDsBotProjectUnregistered'),
                        unmatched: t('channelDsBotProjectUnmatched'),
                        none: t('channelDsBotProjectNoDirectory'),
                      }[room.projectStatus]
                      const directory = room.directories[0]
                      const disabled = busy || !room.joined
                      const statusText = !room.joined
                        ? t('channelDsBotGroupUnavailable')
                        : !room.enabled
                            ? t('channelDsBotGroupDisabled')
                            : room.projectStatus === 'none' && !directory ? null : projectStatus
                      return (
                        <li key={room.chatId} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 @min-[480px]:grid-cols-[minmax(0,1fr)_clamp(9rem,28%,13rem)_auto]">
                          <div className="min-w-0">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="max-w-full truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)" title={`${room.name}\n${room.chatId}`}>{room.name}</span>
                              {statusText && <Tag tone={room.joined && room.enabled ? statusTone[room.projectStatus] : 'quiet'}>{statusText}</Tag>}
                            </div>
                            <p className="m-0 mt-0.5 truncate text-xs leading-5 text-(--dsw-alias-label-secondary)" title={room.directories.join('\n') || undefined}>
                              {directory ?? t('channelDsBotProjectNoDirectory')}
                            </p>
                          </div>
                          <div className="col-span-full row-start-2 flex min-w-0 flex-col @min-[480px]:col-span-1 @min-[480px]:col-start-2 @min-[480px]:row-start-1" title={selected ? `${t('channelDsBotProjectManual')} · ${options.find(option => option.id === selected)?.label}` : undefined}>
                            <InlineChoiceMenu
                              label={`${room.name} · ${t('channelDsBotRoomProject')}`}
                              value={selected}
                              placeholder={t('channelDsBotProjectAuto')}
                              options={options}
                              disabled={disabled}
                              onChange={defaultProjectId => editRoom(room.chatId, { defaultProjectId })}
                            />
                          </div>
                          <div className="col-start-2 row-start-1 flex items-center gap-2 @min-[480px]:col-start-3">
                            <Switch
                              checked={room.enabled}
                              disabled={disabled}
                              label={`${room.name} · ${t('channelChatGroupEnabled')}`}
                              onChange={enabled => editRoom(room.chatId, { enabled })}
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-(--dsw-alias-state-error-primary)!"
                              disabled={busy}
                              onClick={() => removeRoomOverride(room.chatId)}
                            >
                              {t('channelChatGroupRemove')}
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Section>

              <section className="flex flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5">
                <button
                  type="button"
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen(open => !open)}
                  className="flex cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-sm font-medium text-(--dsw-alias-label-primary) outline-none"
                >
                  <span>{t('channelDsBotAdvanced')}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-normal text-(--dsw-alias-label-tertiary)">
                    {t(advancedOpen ? 'channelChatHide' : 'channelChatShow')}
                    <IconChevronDownOutlineRegular size={12} className={`transition-transform duration-120 ${advancedOpen ? 'rotate-180' : ''}`} />
                  </span>
                </button>
                {advancedOpen && (
                  <div className="flex flex-col gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatDirectEnabled')}</h4>
                        <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotDirectHelp')}</p>
                      </div>
                      <Switch
                        checked={draft.directEnabled}
                        disabled={busy}
                        label={t('channelChatDirectEnabled')}
                        onChange={directEnabled => edit({ directEnabled })}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-4">
                      <label htmlFor={`${id}-persona`} className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
                        {t('channelChatPersona')}
                      </label>
                      <textarea
                        id={`${id}-persona`}
                        rows={3}
                        maxLength={MAX_CHAT_PERSONA_LENGTH}
                        disabled={busy}
                        aria-invalid={!personaValid}
                        aria-describedby={`${id}-persona-help`}
                        placeholder={t('channelChatPersonaPlaceholder')}
                        value={draft.chatPersona}
                        onChange={event => edit({ chatPersona: event.target.value })}
                        className="min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                      />
                      <p id={`${id}-persona-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                        {t('channelChatPersonaHelp')}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                      <div>
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatDenyUsers')}</h4>
                        <p id={`${id}-deny-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatDenyUsersHelp')}</p>
                      </div>
                      <ChatUserList
                        id={`${id}-deny-users`}
                        value={draft.denyUsers}
                        disabled={busy}
                        describedBy={`${id}-deny-help`}
                        members={knownMembers}
                        pickMode="member_id"
                        onChange={denyUsers => edit({ denyUsers })}
                      />
                    </div>
                  </div>
                )}
              </section>

              <StickySaveBar
                dirty={dirty}
                valid={formValid}
                pending={busy}
                saveLabel={t('channelSaveConfiguration')}
                notice={notice}
                error={errorMessage ?? (!personaValid ? t('channelChatPersonaInvalid') : null)}
                onDiscard={() => {
                  setSaved(null)
                  setNotice(null)
                  setErrorMessage(null)
                }}
                onSave={saveDraft}
              />
            </>
          )}
        </div>

        <Section title={t('channelDsBotIdentity')} description={t('channelDsBotIdentityHelp')}>
          <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotAccessHelp')}</p>
        </Section>
      </div>

      <DeleteConfirmation
        open={confirmingDelete}
        deleting={remove.isPending}
        botName={botAccount || channel?.providerId}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={deleteBot}
      />
    </>
  )
}
