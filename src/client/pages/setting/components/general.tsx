import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { RuntimeSettings } from '@/client/store/setting'
import type { InferredMode } from '@/types/admission'
import { Button, IconChevronDownOutlineRegular, Menu, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdministratorsInput, isValidAdministrator } from '@/client/pages/setting/components/administrators-input'
import { administratorSignature, INFERRED_MODES } from '@/client/store/setting'

const INFERRED_COPY = {
  off: { label: 'settingInferredOff', description: 'settingInferredOffDesc' },
  observe: { label: 'settingInferredObserve', description: 'settingInferredObserveDesc' },
  auto: { label: 'settingInferredAuto', description: 'settingInferredAutoDesc' },
} as const

export function General({ value, baseline, pending, failed, onChange, onDiscard, onSave }: {
  value: RuntimeSettings
  baseline: RuntimeSettings
  pending: boolean
  failed: boolean
  onChange: (patch: Partial<RuntimeSettings>) => void
  onDiscard: () => void
  onSave: (patch: PatchApiSupermeshSettingBody) => Promise<void>
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const [policyOpen, setPolicyOpen] = useState(false)
  const names = value.administrators.map(name => name.trim()).filter(Boolean)
  const valid = names.length <= 100 && names.every(isValidAdministrator)
  const dirty = administratorSignature(value.administrators) !== administratorSignature(baseline.administrators)
    || value.inferred !== baseline.inferred
    || value.autoArchiveWorkers !== baseline.autoArchiveWorkers

  const inferredItems: MenuEntry[] = INFERRED_MODES.map(mode => ({
    id: mode,
    label: (
      <span className="flex max-w-64 flex-col gap-0.5 py-0.5">
        <span className="text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">{t(INFERRED_COPY[mode].label)}</span>
        <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{t(INFERRED_COPY[mode].description)}</span>
      </span>
    ),
  }))

  return (
    <form
      className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        if (dirty && valid && !pending)
          void onSave({ administrators: names, inferred: value.inferred, autoArchiveWorkers: value.autoArchiveWorkers })
      }}
    >
      <header className="px-5 py-4">
        <h3 id={`${id}-title`} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingGeneral')}</h3>
        <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingGeneralDescription')}</p>
      </header>
      <div className="flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) px-5 py-4">
        <div className="min-w-0">
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAdministrators')}</h4>
          <p id={`${id}-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdministratorsHelp')}</p>
        </div>
        <AdministratorsInput
          id={`${id}-administrators`}
          value={value.administrators}
          disabled={pending}
          invalid={!valid}
          describedBy={`${id}-help`}
          onChange={administrators => onChange({ administrators })}
        />
        <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingLegacyAdministratorsHelp')}</p>
        {failed && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('settingGeneralSaveFailed')}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4">
        <div className="min-w-0 flex-1 basis-56">
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingInferred')}</h4>
          <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingInferredHelp')}</p>
        </div>
        <Menu
          open={policyOpen}
          onClose={() => setPolicyOpen(false)}
          items={inferredItems}
          selectedId={value.inferred}
          onSelect={(mode) => {
            setPolicyOpen(false)
            onChange({ inferred: mode as InferredMode })
          }}
          align="end"
          side="bottom"
          portal
          anchor={(
            <button
              type="button"
              disabled={pending}
              aria-haspopup="menu"
              aria-expanded={policyOpen}
              aria-label={t('settingInferred')}
              onClick={() => setPolicyOpen(open => !open)}
              className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
            >
              <span className="truncate">{t(INFERRED_COPY[value.inferred].label)}</span>
              <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${policyOpen ? 'rotate-180' : ''}`} />
            </button>
          )}
        />
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4">
        <div className="min-w-0">
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAutoArchiveWorkers')}</h4>
          <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAutoArchiveWorkersHelp')}</p>
        </div>
        <Switch disabled={pending} checked={value.autoArchiveWorkers} label={t('settingAutoArchiveWorkers')} onChange={autoArchiveWorkers => onChange({ autoArchiveWorkers })} />
      </div>
      <footer className="flex items-center justify-end gap-2 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3">
        <Button type="button" size="sm" variant="ghost" disabled={pending || !dirty} onClick={onDiscard}>{t('settingDiscard')}</Button>
        <Button type="submit" size="sm" variant="primary" disabled={pending || !dirty || !valid}>{t(pending ? 'channelSaving' : 'settingSave')}</Button>
      </footer>
    </form>
  )
}
