import type { ReactNode } from 'react'
import type { ChatConfigFormDraft, ChatFormValidation } from '@/client/pages/channel/detail/components/chat-model'
import type { ChatObserverConfig } from '@/types/chat'
import { Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  MAX_CHAT_INTERVAL_SECONDS,
  MAX_CHAT_MESSAGE_COUNT,
  MAX_OBSERVER_COOLDOWN_SECONDS,
  MAX_OBSERVER_FORCE_MESSAGE_COUNT,
  MAX_OBSERVER_FORCE_WAIT_SECONDS,
  MAX_OBSERVER_HOURLY_BUDGET,
  MAX_OBSERVER_QUIET_SECONDS,
} from '@/client/pages/channel/detail/components/chat-groups'
import { Section } from '@/client/pages/channel/detail/components/section'

function NumberRow({
  id,
  label,
  help,
  value,
  min = 0,
  max,
  step = 1,
  invalid,
  disabled,
  onChange,
}: {
  id: string
  label: string
  help: string
  value: number
  min?: number
  max: number
  step?: number
  invalid: boolean
  disabled: boolean
  onChange: (next: number) => void
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-3.5">
      <div className="min-w-0 flex-1 basis-52">
        <label htmlFor={id} className="text-xs font-medium text-(--dsw-alias-label-primary)">{label}</label>
        <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{help}</p>
      </div>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-invalid={invalid}
        value={Number.isFinite(value) ? String(value) : ''}
        className="w-28 shrink-0 tabular-nums !text-xs"
        onChange={event => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
      />
    </div>
  )
}

export function ChatAdvancedTab({
  disabled,
  hasGroup,
  form,
  validation,
  onEditForm,
  onEditObserver,
}: {
  disabled: boolean
  hasGroup: boolean
  form: ChatConfigFormDraft
  validation: ChatFormValidation
  onEditForm: (patch: Partial<ChatConfigFormDraft>) => void
  onEditObserver: (patch: Partial<Omit<ChatObserverConfig, 'criteria'>>) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()

  return (
    <div className="flex flex-col gap-4">
      <Section title={t('channelChatTimingTitle')} description={t('channelChatAdvancedHint')}>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('channelChatQuietHours')}</h4>
              <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelChatQuietHoursHelp')}</p>
            </div>
            <Switch
              checked={form.quietHoursEnabled}
              disabled={disabled}
              label={t('channelChatQuietHours')}
              onChange={quietHoursEnabled => onEditForm({ quietHoursEnabled })}
            />
          </div>
          {form.quietHoursEnabled && (
            <div className="flex items-center gap-2 pt-1">
              <Input
                value={form.quietHoursStart}
                disabled={disabled}
                aria-invalid={!validation.quietHoursValid}
                placeholder="22:00"
                className="w-24 font-mono !text-xs"
                onChange={event => onEditForm({ quietHoursStart: event.target.value })}
              />
              <span className="text-xs text-(--dsw-alias-label-tertiary)">–</span>
              <Input
                value={form.quietHoursEnd}
                disabled={disabled}
                aria-invalid={!validation.quietHoursValid}
                placeholder="09:00"
                className="w-24 font-mono !text-xs"
                onChange={event => onEditForm({ quietHoursEnd: event.target.value })}
              />
            </div>
          )}
        </div>

        <NumberRow
          id={`${id}-inbound-debounce`}
          label={`${t('channelChatInboundDebounce')} (${t('settingSecondsUnit')})`}
          help={t('channelChatInboundDebounceHelp')}
          value={form.inboundDebounceSeconds}
          max={10}
          step={0.1}
          invalid={!validation.debounceValid}
          disabled={disabled}
          onChange={inboundDebounceSeconds => onEditForm({ inboundDebounceSeconds })}
        />
      </Section>

      {hasGroup && (
        <Section title={t('channelChatObserverThresholdsTitle')}>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatObserverEnabled')}</h4>
              <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatObserverEnabledHelp')}</p>
            </div>
            <Switch
              checked={form.observer.enabled}
              disabled={disabled}
              label={t('channelChatObserverEnabled')}
              onChange={enabled => onEditObserver({ enabled })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-3.5">
            <div className="min-w-0">
              <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelChatKeywordBypassCooldown')}</h4>
              <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('channelChatKeywordBypassCooldownHelp')}</p>
            </div>
            <Switch
              checked={form.observer.keywordBypassCooldown ?? true}
              disabled={disabled}
              label={t('channelChatKeywordBypassCooldown')}
              onChange={keywordBypassCooldown => onEditObserver({ keywordBypassCooldown })}
            />
          </div>

          <NumberRow
            id={`${id}-keyword-coalesce`}
            label={`${t('channelChatKeywordCoalesce')} (${t('settingSecondsUnit')})`}
            help={t('channelChatKeywordCoalesceHelp')}
            value={form.observer.keywordCoalesceSeconds ?? 3}
            max={15}
            invalid={!validation.coalesceValid}
            disabled={disabled}
            onChange={keywordCoalesceSeconds => onEditObserver({ keywordCoalesceSeconds })}
          />

          <NumberRow
            id={`${id}-passive-interval`}
            label={`${t('channelChatPassiveInterval')} (${t('settingSecondsUnit')})`}
            help={t('channelChatPassiveIntervalHelp')}
            value={form.passiveIntervalSeconds}
            max={MAX_CHAT_INTERVAL_SECONDS}
            invalid={!validation.intervalValid}
            disabled={disabled}
            onChange={passiveIntervalSeconds => onEditForm({ passiveIntervalSeconds, scenarioPreset: 'custom' })}
          />

          <NumberRow
            id={`${id}-passive-count`}
            label={`${t('channelChatPassiveCount')} (${t('channelChatMessagesUnit')})`}
            help={t('channelChatPassiveCountHelp')}
            value={form.passiveMessageCount}
            max={MAX_CHAT_MESSAGE_COUNT}
            invalid={!validation.countValid}
            disabled={disabled}
            onChange={passiveMessageCount => onEditForm({ passiveMessageCount, scenarioPreset: 'custom' })}
          />

          <NumberRow
            id={`${id}-observer-quiet`}
            label={`${t('channelChatObserverQuietSeconds')} (${t('settingSecondsUnit')})`}
            help={t('channelChatObserverQuietSecondsHelp')}
            value={form.observer.quietSeconds}
            max={MAX_OBSERVER_QUIET_SECONDS}
            invalid={!validation.quietValid}
            disabled={disabled}
            onChange={quietSeconds => onEditObserver({ quietSeconds })}
          />

          <NumberRow
            id={`${id}-observer-force-count`}
            label={`${t('channelChatObserverForceCount')} (${t('channelChatMessagesUnit')})`}
            help={t('channelChatObserverForceCountHelp')}
            value={form.observer.forceMessageCount}
            max={MAX_OBSERVER_FORCE_MESSAGE_COUNT}
            invalid={!validation.forceCountValid}
            disabled={disabled}
            onChange={forceMessageCount => onEditObserver({ forceMessageCount })}
          />

          <NumberRow
            id={`${id}-observer-force-wait`}
            label={`${t('channelChatObserverForceWait')} (${t('settingSecondsUnit')})`}
            help={t('channelChatObserverForceWaitHelp')}
            value={form.observer.forceWaitSeconds}
            max={MAX_OBSERVER_FORCE_WAIT_SECONDS}
            invalid={!validation.forceWaitValid}
            disabled={disabled}
            onChange={forceWaitSeconds => onEditObserver({ forceWaitSeconds })}
          />

          <NumberRow
            id={`${id}-observer-cooldown`}
            label={`${t('channelChatObserverCooldown')} (${t('settingSecondsUnit')})`}
            help={t('channelChatObserverCooldownHelp')}
            value={form.observer.cooldownSeconds}
            max={MAX_OBSERVER_COOLDOWN_SECONDS}
            invalid={!validation.cooldownValid}
            disabled={disabled}
            onChange={cooldownSeconds => onEditObserver({ cooldownSeconds })}
          />

          <NumberRow
            id={`${id}-observer-budget`}
            label={`${t('channelChatObserverBudget')} (${t('channelChatObserverCallsUnit')})`}
            help={t('channelChatObserverBudgetHelp')}
            value={form.observer.hourlyBudget}
            max={MAX_OBSERVER_HOURLY_BUDGET}
            invalid={!validation.budgetValid}
            disabled={disabled}
            onChange={hourlyBudget => onEditObserver({ hourlyBudget })}
          />
        </Section>
      )}
    </div>
  )
}
