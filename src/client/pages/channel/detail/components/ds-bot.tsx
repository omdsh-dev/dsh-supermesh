import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { ChatMemberOption } from '@/client/pages/channel/detail/components/chat-user-list'
import { Button, StateDot, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import {
  deleteApiSupermeshChannelDsBotRoleBotId,
  getApiSupermeshChatMember,
  getApiSupermeshProject,
  putApiSupermeshChannelIdConfiguration,
} from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdmissionNotice } from '@/client/pages/channel/detail/components/admission'
import { InlineChoiceMenu, MAX_CHAT_PERSONA_LENGTH } from '@/client/pages/channel/detail/components/chat-groups'
import { ChatUserList } from '@/client/pages/channel/detail/components/chat-user-list'
import { DeleteConfirmation } from '@/client/pages/channel/detail/components/delete-confirmation'
import { channelStatus, DetailHeader } from '@/client/pages/channel/detail/components/header'
import { MeshBotCreate } from '@/client/pages/channel/detail/components/mesh-bot-create'
import { Section } from '@/client/pages/channel/detail/components/section'
import { middleEllipsis } from '@/utils/display'

type Channel = GetApiSupermeshChannelResponse[number]
type RoomProjectStatus = NonNullable<Channel['meshRooms']>[number]['projectStatus']

interface RoomDraft {
  chatId: string
  name: string
  enabled: boolean
  defaultProjectId: string
  joined: boolean
  projectSource: 'override' | 'workspace' | 'none'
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
  const saved = new Map((config?.groups ?? []).map(group => [group.chatId, group]))
  const rooms: RoomDraft[] = (channel?.meshRooms ?? []).map(room => ({
    chatId: room.chatId,
    name: room.name,
    enabled: saved.get(room.chatId)?.enabled !== false,
    defaultProjectId: saved.get(room.chatId)?.defaultProjectId ?? '',
    joined: true,
    projectSource: room.projectSource,
    projectStatus: room.projectStatus,
    directories: [...room.directories],
  }))
  const listed = new Set(rooms.map(room => room.chatId))
  for (const group of config?.groups ?? []) {
    if (listed.has(group.chatId))
      continue
    rooms.push({
      chatId: group.chatId,
      name: group.name ?? group.chatId,
      enabled: group.enabled !== false,
      defaultProjectId: group.defaultProjectId ?? '',
      joined: false,
      projectSource: 'none',
      projectStatus: 'unmatched',
      directories: [],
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

export function DsBotDetail({ channel, loading, loadError }: {
  channel?: Channel
  loading: boolean
  loadError: Error | null
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const { go, setSettingSection } = useActions()
  const [saved, setSaved] = useState<DsBotDraft | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [dangerOpen, setDangerOpen] = useState(false)

  const projects = useQuery({
    queryKey: keys.project,
    queryFn: () => getApiSupermeshProject(),
    enabled: Boolean(channel?.hasCredential),
  })
  const members = useQuery({
    queryKey: keys.chatMembers('ds-bot', channel?.appId),
    queryFn: ({ signal }) => getApiSupermeshChatMember({ channel: 'ds-bot' }, { signal }),
    enabled: Boolean(channel?.hasCredential),
    refetchInterval: 8_000,
  })

  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: keys.channel }),
    client.invalidateQueries({ queryKey: keys.chatMembers('ds-bot', channel?.appId) }),
  ])
  const save = useMutation({
    mutationFn: (body: Parameters<typeof putApiSupermeshChannelIdConfiguration>[1]) => putApiSupermeshChannelIdConfiguration({ id: 'ds-bot' }, body),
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
  const canSave = dirty && personaValid && roomsValid && !busy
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

  const saveDraft = (): void => {
    if (!canSave)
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

  const statusLabel = draft.rooms.length === 0
    ? t('channelDsBotNoJoinedRooms')
    : t('channelDsBotRoomCount', { count: draft.rooms.length })

  return (
    <>
      <DetailHeader
        kind="ds-bot"
        channel={channel}
        busy={busy}
        onToggle={toggleEnabled}
      />

      <p className="m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">
        {t('channelDsBotAvailability')}
      </p>

      {loading && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>}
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

      <AdmissionNotice channel={channel} />

      <Section title={t('channelDsBotTitle')} description={t('channelDsBotStatusHelp')}>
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
              </span>
              <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('channelDsBotEnableHelp')}</span>
            </div>
          </div>
        )}

        {!hasCredential && channel && !loadError && (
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

          <Section title={t('channelDsBotRoomsTitle')} description={t('channelDsBotRoomsHelp')}>
            <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{statusLabel}</p>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {draft.rooms.map((room) => {
                const selected = room.defaultProjectId.trim()
                const options = [
                  { id: '', label: t('channelDsBotProjectAuto') },
                  ...projectOptions,
                  ...(selected && !projectOptions.some(option => option.id === selected)
                    ? [{ id: selected, label: t('channelDsBotProjectUnavailable') }]
                    : []),
                ]
                const statusText = {
                  matched: t('channelDsBotProjectMatched'),
                  ambiguous: t('channelDsBotProjectAmbiguous'),
                  disabled: t('channelDsBotProjectDisabled'),
                  unregistered: t('channelDsBotProjectUnregistered'),
                  unmatched: t('channelDsBotProjectUnmatched'),
                  none: t('channelDsBotProjectNoDirectory'),
                }[room.projectStatus]
                return (
                  <li key={room.chatId} className="flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{room.name}</span>
                        <span className="truncate font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{middleEllipsis(room.chatId, { head: 16, tail: 8 })}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {!room.joined && <Tag tone="quiet">{t('channelDsBotGroupUnavailable')}</Tag>}
                        <Tag tone={room.enabled ? statusTone[room.projectStatus] : 'quiet'}>
                          {room.enabled ? statusText : t('channelDsBotGroupDisabled')}
                        </Tag>
                        <Switch
                          checked={room.enabled}
                          disabled={busy || !room.joined}
                          label={`${room.name} · ${t('channelChatGroupEnabled')}`}
                          onChange={enabled => editRoom(room.chatId, { enabled })}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3 @min-[620px]:grid-cols-2">
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelDsBotRoomProject')}</span>
                        <InlineChoiceMenu
                          label={t('channelDsBotRoomProject')}
                          value={selected}
                          placeholder={t('channelDsBotProjectAuto')}
                          options={options}
                          disabled={busy || !room.joined}
                          onChange={defaultProjectId => editRoom(room.chatId, { defaultProjectId })}
                        />
                        {room.projectSource === 'override' && selected && (
                          <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('channelDsBotProjectManual')}</span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelDsBotRoomWorkspace')}</span>
                        <span title={room.directories[0]} className="truncate text-xs leading-5 text-(--dsw-alias-label-primary)">
                          {room.directories[0] ?? t('channelDsBotProjectNoDirectory')}
                        </span>
                        <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{statusText}</span>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Section>

          <section className="flex flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen(open => !open)}
              className="flex cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-sm font-medium text-(--dsw-alias-label-primary) outline-none"
            >
              <span>{t('channelDsBotAdvanced')}</span>
              <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{t(advancedOpen ? 'channelChatHide' : 'channelChatShow')}</span>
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

          <section className="flex flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5">
            <button
              type="button"
              aria-expanded={dangerOpen}
              onClick={() => setDangerOpen(open => !open)}
              className="flex cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-sm font-medium text-(--dsw-alias-label-primary) outline-none"
            >
              <span>{t('channelDsBotDanger')}</span>
              <span className="text-xs font-normal text-(--dsw-alias-label-tertiary)">{t(dangerOpen ? 'channelChatHide' : 'channelChatShow')}</span>
            </button>
            {dangerOpen && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) pt-4">
                <p className="m-0 min-w-0 flex-1 basis-64 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotDeleteDescription')}</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!"
                  disabled={busy || !channel?.dsBotAvailable || !channel.providerId}
                  onClick={() => setConfirmingDelete(true)}
                >
                  {t('channelDsBotDelete')}
                </Button>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-5 py-3.5">
            {notice && <p role="status" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-label-secondary)">{notice}</p>}
            {errorMessage && <p role="alert" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">{errorMessage}</p>}
            {!errorMessage && !personaValid && <p role="alert" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('channelChatPersonaInvalid')}</p>}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy || !dirty}
              onClick={() => {
                setSaved(null)
                setNotice(null)
                setErrorMessage(null)
              }}
            >
              {t('settingDiscard')}
            </Button>
            <Button type="button" size="sm" variant="primary" disabled={!canSave} onClick={saveDraft}>
              {t(save.isPending ? 'channelSaving' : 'channelSaveConfiguration')}
            </Button>
          </div>
        </>
      )}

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
