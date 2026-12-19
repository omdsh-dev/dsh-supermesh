import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { RuntimeSettings } from '@/client/store/setting'
import { Button, IconChevronDownOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { useTranslation } from '@/client/hooks/use-translation'
import { GROUPS, LIMITS, RECOMMENDED_RUNTIME_DEFAULTS, validSettings } from '@/client/store/setting'

interface NumericFieldSpec {
  key: keyof typeof LIMITS
  label: DshSupermeshKey
  help: DshSupermeshKey
  unit: DshSupermeshKey
}

const EXECUTION_FIELDS: readonly NumericFieldSpec[] = [
  { key: 'maxWorkers', label: 'settingMaxWorkers', help: 'settingMaxWorkersHelp', unit: 'settingWorkersUnit' },
  { key: 'humanReservedSlots', label: 'settingHumanReservedSlots', help: 'settingHumanReservedSlotsHelp', unit: 'settingWorkersUnit' },
  { key: 'backgroundLimitMinutes', label: 'settingBackgroundLimit', help: 'settingBackgroundLimitHelp', unit: 'settingMinutesUnit' },
]

const AUTO_MERGE_LINES_FIELD: NumericFieldSpec = {
  key: 'autoMergeMaxLines',
  label: 'settingAutoMergeLines',
  help: 'settingAutoMergeLinesHelp',
  unit: 'settingLinesUnit',
}

const DELIVERY_FIELDS: readonly NumericFieldSpec[] = [
  { key: 'deliveryMaxAttempts', label: 'settingDeliveryAttempts', help: 'settingDeliveryAttemptsHelp', unit: 'settingAttemptsUnit' },
  { key: 'deliveryRetryCeilingSeconds', label: 'settingRetryCeiling', help: 'settingRetryCeilingHelp', unit: 'settingSecondsUnit' },
]

const MEMORY_LIMIT_FIELDS: readonly NumericFieldSpec[] = [
  { key: 'memoryMaxTotalChars', label: 'settingMemoryMaxTotalChars', help: 'settingMemoryMaxTotalCharsHelp', unit: 'settingCharsUnit' },
  { key: 'memoryMaxEntries', label: 'settingMemoryMaxEntries', help: 'settingMemoryMaxEntriesHelp', unit: 'settingItemsUnit' },
  { key: 'memoryMaxEntryChars', label: 'settingMemoryMaxEntryChars', help: 'settingMemoryMaxEntryCharsHelp', unit: 'settingCharsUnit' },
]

function NumericControl({
  id,
  field,
  value,
  disabled,
  onChange,
}: {
  id: string
  field: NumericFieldSpec
  value: number
  disabled: boolean
  onChange: (next: number) => void
}): ReactNode {
  const { t } = useTranslation()
  const limits = LIMITS[field.key]
  const invalid = !Number.isInteger(value) || value < limits.min || value > limits.max
  const rangeText = t('settingRange', { min: limits.min, max: limits.max })

  return (
    <div className="flex shrink-0 flex-col items-end">
      <div
        title={rangeText}
        className={`inline-flex h-8 w-28 items-center gap-2 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 transition-colors focus-within:border-(--dsw-alias-state-business-primary) ${invalid && !disabled ? 'border-(--dsw-alias-state-error-primary)' : 'border-(--dsw-alias-border-l3)'} ${disabled ? 'opacity-60' : ''}`}
      >
        <input
          id={id}
          type="number"
          min={limits.min}
          max={limits.max}
          step={1}
          required
          value={Number.isFinite(value) ? value : ''}
          aria-describedby={invalid && !disabled ? `${id}-help ${id}-range` : `${id}-help`}
          aria-invalid={invalid && !disabled}
          disabled={disabled}
          onChange={event => onChange(event.currentTarget.value === '' ? Number.NaN : Number(event.currentTarget.value))}
          className="min-w-0 flex-1 [appearance:textfield] border-0 bg-transparent p-0 text-left font-[inherit] text-xs tabular-nums text-(--dsw-alias-label-primary) outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="shrink-0 text-xs text-(--dsw-alias-label-tertiary) select-none">{t(field.unit)}</span>
      </div>
      {invalid && !disabled && (
        <span id={`${id}-range`} role="alert" className="mt-1 text-[11px] text-(--dsw-alias-state-error-primary)">{rangeText}</span>
      )}
    </div>
  )
}

export function Runtime({ value, baseline, pending, failed, onChange, onDiscard, onSave }: {
  value: RuntimeSettings
  baseline: RuntimeSettings
  pending: boolean
  failed: boolean
  onChange: (patch: Partial<RuntimeSettings>) => void
  onDiscard: () => void
  onSave: (patch: PatchApiSupermeshSettingBody) => Promise<void>
}): ReactNode {
  const { t } = useTranslation()
  const prefix = useId()
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const dirty = GROUPS.runtime.some(key => value[key] !== baseline[key])
  const candidate = {
    ...baseline,
    ...Object.fromEntries(GROUPS.runtime.map(key => [key, value[key]])),
    administrators: value.administrators,
    autoArchiveWorkers: value.autoArchiveWorkers,
  }
  const valid = validSettings(candidate)
  const isAtRecommended = GROUPS.runtime.every(key => value[key] === RECOMMENDED_RUNTIME_DEFAULTS[key])

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && dirty && !pending) {
          void onSave({
            maxWorkers: value.maxWorkers,
            humanReservedSlots: value.humanReservedSlots,
            backgroundLimitMinutes: value.backgroundLimitMinutes,
            autoMerge: value.autoMerge,
            autoMergeMaxLines: value.autoMergeMaxLines,
            deliveryMaxAttempts: value.deliveryMaxAttempts,
            deliveryRetryCeilingSeconds: value.deliveryRetryCeilingSeconds,
            memoryLimits: {
              maxTotalChars: value.memoryMaxTotalChars,
              maxEntries: value.memoryMaxEntries,
              maxEntryChars: value.memoryMaxEntryChars,
            },
          })
        }
      }}
      aria-labelledby={`${prefix}-runtime`}
    >
      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h3 id={`${prefix}-runtime`} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingRuntime')}</h3>
            <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingRuntimeDescription')}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending || isAtRecommended}
            onClick={() => onChange({ ...RECOMMENDED_RUNTIME_DEFAULTS })}
          >
            {t('settingResetRecommended')}
          </Button>
        </header>
        {EXECUTION_FIELDS.map((field) => {
          const id = `${prefix}-${field.key}`
          return (
            <div key={field.key} className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4">
              <div className="min-w-0 flex-1 basis-52">
                <label htmlFor={id} className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t(field.label)}</label>
                <p id={`${id}-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(field.help)}</p>
              </div>
              <NumericControl
                id={id}
                field={field}
                value={value[field.key]}
                disabled={pending}
                onChange={next => onChange({ [field.key]: next })}
              />
            </div>
          )
        })}
        <div className="border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAutoMerge')}</h4>
              <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAutoMergeHelp')}</p>
            </div>
            <Switch disabled={pending} checked={value.autoMerge} label={t('settingAutoMerge')} onChange={autoMerge => onChange({ autoMerge })} />
          </div>
          {value.autoMerge && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <label htmlFor={`${prefix}-${AUTO_MERGE_LINES_FIELD.key}`} className="text-xs leading-5 font-medium text-(--dsw-alias-label-primary)">{t(AUTO_MERGE_LINES_FIELD.label)}</label>
                <p id={`${prefix}-${AUTO_MERGE_LINES_FIELD.key}-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t(AUTO_MERGE_LINES_FIELD.help)}</p>
              </div>
              <NumericControl
                id={`${prefix}-${AUTO_MERGE_LINES_FIELD.key}`}
                field={AUTO_MERGE_LINES_FIELD}
                value={value.autoMergeMaxLines}
                disabled={pending}
                onChange={next => onChange({ autoMergeMaxLines: next })}
              />
            </div>
          )}
        </div>
        <div className="border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="mb-3">
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingMemoryLimitsTitle')}</h4>
            <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingMemoryLimitsDesc')}</p>
          </div>
          <div className="flex flex-col divide-y divide-(--dsw-alias-border-l3) rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill)">
            {MEMORY_LIMIT_FIELDS.map((field) => {
              const id = `${prefix}-${field.key}`
              return (
                <div key={field.key} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-52">
                    <label htmlFor={id} className="text-xs leading-5 font-medium text-(--dsw-alias-label-primary)">{t(field.label)}</label>
                    <p id={`${id}-help`} className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t(field.help)}</p>
                  </div>
                  <NumericControl
                    id={id}
                    field={field}
                    value={value[field.key]}
                    disabled={pending}
                    onChange={next => onChange({ [field.key]: next })}
                  />
                </div>
              )
            })}
          </div>
        </div>
        <div className="border-t border-(--dsw-alias-border-l3) px-5 py-3.5">
          <button
            type="button"
            aria-expanded={deliveryOpen}
            onClick={() => setDeliveryOpen(prev => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 py-1 text-left font-[inherit] text-[13px] font-medium text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-card-fill)"
          >
            <span className="inline-flex items-center gap-1.5">
              <IconChevronDownOutlineRegular size={14} className={`text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${deliveryOpen ? '' : '-rotate-90'}`} />
              <span>{t('settingRuntimeDeliveryAdvanced')}</span>
            </span>
            <span className="text-[11px] font-normal text-(--dsw-alias-label-tertiary)">{t('channelChatAdvancedHint')}</span>
          </button>
          {deliveryOpen && (
            <div className="mt-3 flex flex-col divide-y divide-(--dsw-alias-border-l3) rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill)">
              {DELIVERY_FIELDS.map((field) => {
                const id = `${prefix}-${field.key}`
                return (
                  <div key={field.key} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                    <div className="min-w-0 flex-1 basis-52">
                      <label htmlFor={id} className="text-xs leading-5 font-medium text-(--dsw-alias-label-primary)">{t(field.label)}</label>
                      <p id={`${id}-help`} className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t(field.help)}</p>
                    </div>
                    <NumericControl
                      id={id}
                      field={field}
                      value={value[field.key]}
                      disabled={pending}
                      onChange={next => onChange({ [field.key]: next })}
                    />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
      <StickySaveBar
        dirty={dirty}
        valid={valid}
        pending={pending}
        submit
        error={failed ? t('settingSaveFailed') : (dirty && !valid ? t('settingInvalid') : null)}
        onDiscard={onDiscard}
      />
    </form>
  )
}
