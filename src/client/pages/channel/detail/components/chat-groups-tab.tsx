import type { MenuEntry, SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { ChatProjectOption } from '@/client/pages/channel/detail/components/chat-groups'
import type { ChatConfigFormDraft, ScenarioPresetId } from '@/client/pages/channel/detail/components/chat-model'
import type { ChatChannelId, ChatGroupListenMode, ChatObserverCriteria, PassiveTicketPolicy } from '@/types/chat'
import { IconChevronDownOutlineRegular, Menu, SegmentedTabs, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  ChatGroupOverrides,
  MAX_OBSERVER_INSTRUCTIONS_LENGTH,
  ObserverTopicList,
} from '@/client/pages/channel/detail/components/chat-groups'
import { Section } from '@/client/pages/channel/detail/components/section'

const SCENARIO_PRESETS = [
  { id: 'quiet', title: 'channelPresetQuiet', desc: 'channelPresetQuietDesc' },
  { id: 'smart', title: 'channelPresetSmart', desc: 'channelPresetSmartDesc' },
  { id: 'active', title: 'channelPresetActive', desc: 'channelPresetActiveDesc' },
] as const

export function ChatGroupsTab({
  channelId,
  disabled,
  form,
  instructionsValid,
  rooms,
  projects,
  onApplyPreset,
  onEditForm,
  onEditObserverCriteria,
}: {
  channelId: ChatChannelId
  disabled: boolean
  form: ChatConfigFormDraft
  instructionsValid: boolean
  rooms?: readonly { chatId: string, name: string, chatMode?: 'group' | 'topic' }[]
  projects: readonly ChatProjectOption[]
  onApplyPreset: (preset: ScenarioPresetId) => void
  onEditForm: (patch: Partial<ChatConfigFormDraft>) => void
  onEditObserverCriteria: (patch: Partial<ChatObserverCriteria>) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const [policyMenuOpen, setPolicyMenuOpen] = useState(false)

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

  return (
    <div className="flex flex-col gap-4">
      <Section title={t('channelPresetTitle')} description={t('channelPresetDescription')}>
        <div className="grid gap-2.5 @min-[540px]:grid-cols-3">
          {SCENARIO_PRESETS.map(preset => (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onApplyPreset(preset.id)}
              className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left font-[inherit] transition-colors ${form.scenarioPreset === preset.id ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill)' : 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) hover:bg-(--dsw-alias-card-fill)'}`}
            >
              <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t(preset.title)}</span>
              <span className="text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t(preset.desc)}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4">
          <div className="min-w-0">
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatPassiveEnabled')}</h4>
            <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatPassiveEnabledHelp')}</p>
          </div>
          <Switch
            checked={form.passiveGroupEnabled}
            disabled={disabled}
            label={t('channelChatPassiveEnabled')}
            onChange={passiveGroupEnabled => onEditForm({ passiveGroupEnabled, scenarioPreset: 'custom' })}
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
            selectedId={form.passiveTicketPolicy}
            onSelect={(selected) => {
              setPolicyMenuOpen(false)
              onEditForm({ passiveTicketPolicy: selected as PassiveTicketPolicy })
            }}
            align="end"
            side="bottom"
            portal
            anchor={(
              <button
                type="button"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={policyMenuOpen}
                aria-label={t('channelChatTicketPolicy')}
                onClick={() => setPolicyMenuOpen(open => !open)}
                className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
              >
                <span className="truncate">
                  {t(form.passiveTicketPolicy === 'auto_create' ? 'channelChatPolicyAutoCreate' : 'channelChatPolicyRequireApproval')}
                </span>
                <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${policyMenuOpen ? 'rotate-180' : ''}`} />
              </button>
            )}
          />
        </div>
      </Section>

      <Section title={t('channelChatObserverTitle')} description={t('channelChatObserverDescription')}>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatTriggerKeywords')}</h4>
            <Tag tone="info">{t('settingAgentMaintainedBadge')}</Tag>
          </div>
          <p id={`${id}-trigger-keywords-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            {t('channelChatTriggerKeywordsHelp')}
          </p>
          <ObserverTopicList
            id={`${id}-trigger-keywords`}
            value={form.observer.criteria.triggerKeywords ?? []}
            disabled={disabled}
            describedBy={`${id}-trigger-keywords-help`}
            onChange={triggerKeywords => onEditObserverCriteria({ triggerKeywords })}
          />
        </div>

        <div className="grid gap-4 border-t border-(--dsw-alias-border-l3) pt-4 @min-[540px]:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div>
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverFocusTopics')}</h4>
              <p id={`${id}-focus-topics-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                {t('channelChatObserverFocusTopicsHelp')}
              </p>
            </div>
            <ObserverTopicList
              id={`${id}-focus-topics`}
              value={form.observer.criteria.focusTopics}
              disabled={disabled}
              describedBy={`${id}-focus-topics-help`}
              onChange={focusTopics => onEditObserverCriteria({ focusTopics })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div>
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverIgnoreTopics')}</h4>
              <p id={`${id}-ignore-topics-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                {t('channelChatObserverIgnoreTopicsHelp')}
              </p>
            </div>
            <ObserverTopicList
              id={`${id}-ignore-topics`}
              value={form.observer.criteria.ignoreTopics}
              disabled={disabled}
              describedBy={`${id}-ignore-topics-help`}
              onChange={ignoreTopics => onEditObserverCriteria({ ignoreTopics })}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-4">
          <label htmlFor={`${id}-observer-instructions`} className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
            {t('channelChatObserverInstructions')}
          </label>
          <textarea
            id={`${id}-observer-instructions`}
            rows={3}
            maxLength={MAX_OBSERVER_INSTRUCTIONS_LENGTH}
            disabled={disabled}
            aria-invalid={!instructionsValid}
            aria-describedby={`${id}-observer-instructions-help`}
            placeholder={t('channelChatObserverInstructionsPlaceholder')}
            value={form.observer.criteria.instructions}
            onChange={event => onEditObserverCriteria({ instructions: event.target.value })}
            className="min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
          />
          <p id={`${id}-observer-instructions-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            {t('channelChatObserverInstructionsHelp')}
          </p>
        </div>
      </Section>

      <Section title={t('channelChatGroupsTitle')} description={t('channelChatGroupsDescription')}>
        <div className="flex flex-col gap-2 border-b border-(--dsw-alias-border-l3) pb-4">
          <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatGroupListenMode')}</span>
          <div className="max-w-full overflow-x-auto">
            <SegmentedTabs
              size="sm"
              items={listenModeTabs}
              value={form.groupListenMode}
              onChange={groupListenMode => onEditForm({ groupListenMode })}
              label={t('channelChatGroupListenMode')}
              className="w-fit"
            />
          </div>
          <p id={`${id}-listen-panel`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            {t(form.groupListenMode === 'allowlist' ? 'channelChatGroupListenAllowlistHelp' : 'channelChatGroupListenAllHelp')}
          </p>
        </div>

        <ChatGroupOverrides
          kind={channelId}
          rooms={rooms}
          listenMode={form.groupListenMode}
          rows={form.groups}
          projects={projects}
          disabled={disabled}
          onChange={groups => onEditForm({ groups })}
        />
      </Section>
    </div>
  )
}
