import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { RuntimeSettings } from '@/client/store/setting'
import { Button, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { GROUPS, LIMITS, validSettings } from '@/client/store/setting'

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

export function Runtime({ section, value, baseline, pending, failed, onChange, onDiscard, onSave }: {
  section: 'execution' | 'delivery'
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
  const dirty = GROUPS[section].some(key => value[key] !== baseline[key])
  const candidate = {
    ...baseline,
    ...Object.fromEntries(GROUPS[section].map(key => [key, value[key]])),
    administrators: value.administrators,
    autoArchiveWorkers: value.autoArchiveWorkers,
  }
  const valid = validSettings(candidate)
  const primaryFields = section === 'execution' ? EXECUTION_FIELDS : DELIVERY_FIELDS

  return (
    <form
      className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && dirty && !pending)
          void onSave(Object.fromEntries(GROUPS[section].map(key => [key, value[key]])))
      }}
      aria-labelledby={`${prefix}-runtime`}
    >
      <header className="px-5 py-4">
        <h3 id={`${prefix}-runtime`} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t(section === 'execution' ? 'settingExecution' : 'settingDelivery')}</h3>
        <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(section === 'execution' ? 'settingExecutionDescription' : 'settingDeliveryDescription')}</p>
      </header>
      {primaryFields.map((field) => {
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
      {section === 'execution' && (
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
      )}
      {failed && <p role="alert" className="m-0 px-5 pb-3 text-xs text-(--dsw-alias-state-error-primary)">{t('settingSaveFailed')}</p>}
      <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3">
        {dirty && !valid && <p role="status" className="m-0 mr-auto text-xs text-(--dsw-alias-state-error-primary)">{t('settingInvalid')}</p>}
        <Button type="button" size="sm" variant="ghost" disabled={pending || !dirty} onClick={onDiscard}>{t('settingDiscard')}</Button>
        <Button type="submit" size="sm" variant="primary" disabled={pending || !dirty || !valid}>{t(pending ? 'channelSaving' : 'settingSave')}</Button>
      </footer>
    </form>
  )
}
