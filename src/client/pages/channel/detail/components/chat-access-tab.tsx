import type { ReactNode } from 'react'
import type { ChatConfigFormDraft } from '@/client/pages/channel/detail/components/chat-model'
import type { ChatMemberOption } from '@/client/pages/channel/detail/components/chat-user-list'
import type { ChatChannelId, ChatMemberPermission, ChatUserBinding } from '@/types/chat'
import { Button, IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { ChatAdminBind } from '@/client/components/chat-admin-bind'
import { useTranslation } from '@/client/hooks/use-translation'
import { ChatUserBindings } from '@/client/pages/channel/detail/components/chat-user-bindings'
import { ChatUserList } from '@/client/pages/channel/detail/components/chat-user-list'
import { Section } from '@/client/pages/channel/detail/components/section'

export function ChatAccessTab({
  channelId,
  disabled,
  hasGroup,
  form,
  knownMembers,
  effectiveBindings,
  onEditForm,
  onAdminBound,
}: {
  channelId: ChatChannelId
  disabled: boolean
  hasGroup: boolean
  form: ChatConfigFormDraft
  knownMembers: readonly ChatMemberOption[]
  effectiveBindings: readonly ChatUserBinding[]
  onEditForm: (patch: Partial<ChatConfigFormDraft>) => void
  onAdminBound: (bound: { boundSenderId?: string, account?: string }) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const [memberPermissionMenuOpen, setMemberPermissionMenuOpen] = useState(false)

  const permissionLabel: Record<ChatMemberPermission, string> = {
    disabled: t('channelChatMemberPermissionDisabled'),
    chat_only: t('channelChatMemberPermissionChatOnly'),
    readonly: t('channelChatMemberPermissionReadonly'),
    propose: t('channelChatMemberPermissionPropose'),
    admin: t('channelChatMemberPermissionAdmin'),
  }

  return (
    <Section title={t('channelChatAccessTitle')} description={t('channelChatAccessDescription')}>
      {hasGroup && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-(--dsw-alias-border-l3) pb-4">
          <div className="min-w-0 flex-1">
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatMemberPermission')}</h4>
            <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatMemberPermissionHelp')}</p>
          </div>
          <Menu
            open={memberPermissionMenuOpen}
            onClose={() => setMemberPermissionMenuOpen(false)}
            items={[
              { id: 'disabled', label: permissionLabel.disabled },
              { id: 'chat_only', label: permissionLabel.chat_only },
              { id: 'readonly', label: permissionLabel.readonly },
              { id: 'propose', label: permissionLabel.propose },
              { id: 'admin', label: permissionLabel.admin },
            ]}
            selectedId={form.memberPermission}
            onSelect={(selected) => {
              setMemberPermissionMenuOpen(false)
              if (selected === 'disabled' || selected === 'chat_only' || selected === 'readonly' || selected === 'propose' || selected === 'admin')
                onEditForm({ memberPermission: selected })
            }}
            align="end"
            side="bottom"
            portal
            dense
            anchor={(
              <Button
                size="sm"
                variant="outline"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={memberPermissionMenuOpen}
                onClick={() => setMemberPermissionMenuOpen(prev => !prev)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>{permissionLabel[form.memberPermission]}</span>
                  <IconChevronDownOutlineRegular size={13} className={`transition-transform duration-120 ${memberPermissionMenuOpen ? 'rotate-180' : ''}`} />
                </span>
              </Button>
            )}
          />
        </div>
      )}

      <ChatAdminBind
        channelId={channelId}
        disabled={disabled}
        onBound={onAdminBound}
      />

      <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
        <div>
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatAllowUsers')}</h4>
          <p id={`${id}-allow-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatAllowUsersHelp')}</p>
        </div>
        <ChatUserList
          id={`${id}-allow-users`}
          value={form.allowUsers}
          disabled={disabled}
          describedBy={`${id}-allow-help`}
          members={knownMembers}
          bindings={effectiveBindings}
          onChange={allowUsers => onEditForm({ allowUsers })}
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
        <div>
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatDenyUsers')}</h4>
          <p id={`${id}-deny-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatDenyUsersHelp')}</p>
        </div>
        <ChatUserList
          id={`${id}-deny-users`}
          value={form.denyUsers}
          disabled={disabled}
          describedBy={`${id}-deny-help`}
          members={knownMembers}
          bindings={effectiveBindings}
          onChange={denyUsers => onEditForm({ denyUsers })}
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
        <ChatUserBindings
          rows={form.bindings}
          members={knownMembers}
          disabled={disabled}
          onChange={bindings => onEditForm({ bindings })}
        />
      </div>
    </Section>
  )
}
