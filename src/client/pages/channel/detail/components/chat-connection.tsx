import type { SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { ChatConfigFormDraft, CredentialMethod } from '@/client/pages/channel/detail/components/chat-model'
import type { ChatChannelId, ChatPersonaMode } from '@/types/chat'
import { Button, IconChevronDownOutlineRegular, Input, Menu, SegmentedTabs, StateDot, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { MAX_CHAT_PERSONA_LENGTH } from '@/client/pages/channel/detail/components/chat-groups'
import { ChatQrBind } from '@/client/pages/channel/detail/components/chat-qr-bind'
import { channelStatus } from '@/client/pages/channel/detail/components/header'
import { Section } from '@/client/pages/channel/detail/components/section'
import { middleEllipsis } from '@/utils/display'

type ChannelItem = GetApiSupermeshChannelResponse[number]

export function ChatConnectionSection({
  channelId,
  channel,
  busy,
  savingCredentials,
  hasCredential,
  isCustomInstance,
  supportsQr,
  supportsManual,
  effectiveAppId,
  appSecret,
  editingCredentials,
  credentialsDirty,
  credentialsValid,
  form,
  personaValid,
  onEditingCredentialsChange,
  onAppIdChange,
  onAppSecretChange,
  onSaveCredentials,
  onQrBound,
  onEditForm,
  onDeleteInstance,
}: {
  channelId: ChatChannelId
  channel?: ChannelItem
  busy: boolean
  savingCredentials: boolean
  hasCredential: boolean
  isCustomInstance: boolean
  supportsQr: boolean
  supportsManual: boolean
  effectiveAppId: string
  appSecret: string
  editingCredentials: boolean
  credentialsDirty: boolean
  credentialsValid: boolean
  form: ChatConfigFormDraft
  personaValid: boolean
  onEditingCredentialsChange: (open: boolean) => void
  onAppIdChange: (value: string) => void
  onAppSecretChange: (value: string) => void
  onSaveCredentials: () => void
  onQrBound: (botName?: string) => void
  onEditForm: (patch: Partial<ChatConfigFormDraft>) => void
  onDeleteInstance: () => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const [bindMethod, setBindMethod] = useState<CredentialMethod | null>(null)
  const [personaModeMenuOpen, setPersonaModeMenuOpen] = useState(false)

  const status = channelStatus(channel)
  const botAccount = channel?.accounts.find(account => account.role === 'bot')?.name
  const effectiveMethod: CredentialMethod = supportsQr && supportsManual
    ? (bindMethod ?? 'qr')
    : supportsQr
      ? 'qr'
      : 'manual'
  const showCredentialForm = !hasCredential || editingCredentials
  const proactiveNote = channel?.proactiveNote?.trim() || null

  const methodTabs: [SegmentedTab<CredentialMethod>, SegmentedTab<CredentialMethod>] = [
    { value: 'qr', label: t('channelChatMethodQr'), id: `${id}-method-qr`, panelId: `${id}-method-panel` },
    { value: 'manual', label: t('channelChatMethodManual'), id: `${id}-method-manual`, panelId: `${id}-method-panel` },
  ]

  const manualCredentialFields = (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 @min-[540px]:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-app-id`} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatAppId')}</label>
          <Input
            id={`${id}-app-id`}
            value={effectiveAppId}
            disabled={!channel || busy}
            placeholder={t('channelChatAppIdPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            maxLength={512}
            className="font-mono !text-xs"
            onChange={event => onAppIdChange(event.target.value)}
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
            onChange={event => onAppSecretChange(event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={`${id}-cred-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatCredentialHelp')}</p>
        <Button
          size="sm"
          variant="primary"
          disabled={!channel || busy || !credentialsDirty || !credentialsValid}
          onClick={onSaveCredentials}
        >
          {t(savingCredentials ? 'channelSaving' : hasCredential ? 'channelChatSaveCredentials' : 'channelChatSaveAndConnect')}
        </Button>
      </div>
    </div>
  )

  return (
    <Section
      title={t(hasCredential ? 'channelChatTabConnection' : 'channelChatOnboardingTitle')}
      description={t(hasCredential ? 'channelChatConnectionDescription' : 'channelChatOnboardingDescription')}
    >
      {hasCredential && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) pb-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-5 font-medium text-(--dsw-alias-label-primary)">
              <span className="inline-flex items-center gap-2">
                <StateDot state={status.dot} size={status.dot === 'ongoing' ? 12 : 8} />
                <span>{t(status.label)}</span>
              </span>
              {botAccount && (
                <span className="font-normal break-all text-(--dsw-alias-label-secondary)">
                  {`· ${t('channelChatBotIdentity', { name: botAccount })}`}
                </span>
              )}
              {channel?.appId && (
                <span className="font-normal text-(--dsw-alias-label-tertiary) tabular-nums">
                  {`(${middleEllipsis(channel.appId, { head: 8, tail: 6 })})`}
                </span>
              )}
            </span>
            <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('channelChatEnableSwitchHelp')}</span>
          </div>
          {(supportsQr || supportsManual) && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onEditingCredentialsChange(!editingCredentials)}
            >
              {t(editingCredentials
                ? 'channelChatHideCredentials'
                : (supportsQr && !supportsManual ? 'channelChatQrRelogin' : 'channelChatUpdateCredentials'))}
            </Button>
          )}
        </div>
      )}

      {showCredentialForm && (supportsQr || supportsManual) && (
        <div className={hasCredential ? 'flex flex-col gap-3 border-b border-(--dsw-alias-border-l3) pb-4' : 'flex flex-col gap-3'}>
          {supportsQr && supportsManual && (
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
            {effectiveMethod === 'qr' && supportsQr
              ? (
                  <ChatQrBind
                    kind={channelId}
                    disabled={!channel || busy}
                    primary={!hasCredential}
                    relogin={hasCredential}
                    onBound={(botName) => {
                      onEditingCredentialsChange(false)
                      onQrBound(botName)
                    }}
                  />
                )
              : manualCredentialFields}
          </div>
        </div>
      )}

      {hasCredential && (
        <>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatDirectEnabled')}</h4>
              <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatDirectEnabledHelp')}</p>
            </div>
            <Switch
              checked={form.directEnabled}
              disabled={!channel || busy}
              label={t('channelChatDirectEnabled')}
              onChange={directEnabled => onEditForm({ directEnabled })}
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
                selectedId={form.chatPersonaMode}
                onSelect={(selected) => {
                  setPersonaModeMenuOpen(false)
                  onEditForm({ chatPersonaMode: selected as ChatPersonaMode })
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
                      {t(form.chatPersonaMode === 'append' ? 'channelPersonaModeAppend' : form.chatPersonaMode === 'override' ? 'channelPersonaModeOverride' : 'channelPersonaModeInherit')}
                    </span>
                    <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${personaModeMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                )}
              />
            </div>
            {form.chatPersonaMode === 'inherit'
              ? <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">{t('channelPersonaInheritHint')}</p>
              : (
                  <textarea
                    id={`${id}-chat-persona`}
                    rows={3}
                    maxLength={MAX_CHAT_PERSONA_LENGTH}
                    disabled={!channel || busy}
                    aria-invalid={!personaValid}
                    aria-describedby={`${id}-chat-persona-help`}
                    placeholder={t('channelChatPersonaPlaceholder')}
                    value={form.chatPersona}
                    onChange={event => onEditForm({ chatPersona: event.target.value })}
                    className="min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                  />
                )}
          </div>
        </>
      )}

      {proactiveNote && (
        <div className="flex flex-col gap-1 border-t border-(--dsw-alias-border-l3) pt-3.5">
          <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatProactiveNoteTitle')}</span>
          <p className="m-0 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)">{proactiveNote}</p>
        </div>
      )}

      {isCustomInstance && (
        <div className="flex justify-end border-t border-(--dsw-alias-border-l3) pt-3.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-(--dsw-alias-state-error-primary)!"
            disabled={busy}
            onClick={onDeleteInstance}
          >
            {t('channelDeleteInstance')}
          </Button>
        </div>
      )}
    </Section>
  )
}
