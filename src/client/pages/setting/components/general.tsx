import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { RuntimeSettings } from '@/client/store/setting'
import type { InferredMode } from '@/types/admission'
import { IconChevronDownOutlineRegular, Input, Menu, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { useTranslation } from '@/client/hooks/use-translation'
import { isValidAdministrator } from '@/client/pages/setting/components/administrators-input'
import { AdministratorsSetting } from '@/client/pages/setting/components/administrators-setting'
import { administratorSignature, INFERRED_MODES, isValidPublicBaseUrl, isValidReposBaseDir } from '@/client/store/setting'

const INFERRED_COPY = {
  off: { label: 'settingInferredOff', description: 'settingInferredOffDesc' },
  observe: { label: 'settingInferredObserve', description: 'settingInferredObserveDesc' },
  auto: { label: 'settingInferredAuto', description: 'settingInferredAutoDesc' },
} as const

export function General({ value, baseline, defaultReposBaseDir, pending, failed, onChange, onDiscard, onSave }: {
  value: RuntimeSettings
  baseline: RuntimeSettings
  defaultReposBaseDir?: string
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
  const adminsValid = names.length <= 100 && names.every(isValidAdministrator)
  const publicUrlValid = isValidPublicBaseUrl(value.publicBaseUrl)
  const reposBaseDirValid = isValidReposBaseDir(value.reposBaseDir)
  const valid = adminsValid && publicUrlValid && reposBaseDirValid
  const dirty = administratorSignature(value.administrators) !== administratorSignature(baseline.administrators)
    || value.inferred !== baseline.inferred
    || value.publicBaseUrl.trim() !== baseline.publicBaseUrl.trim()
    || value.reposBaseDir.trim() !== baseline.reposBaseDir.trim()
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
      className="flex flex-col gap-4"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        if (dirty && valid && !pending) {
          const trimmedBase = value.publicBaseUrl.trim()
          const trimmedReposBaseDir = value.reposBaseDir.trim()
          void onSave({
            administrators: names,
            inferred: value.inferred,
            publicBaseUrl: trimmedBase || null,
            reposBaseDir: trimmedReposBaseDir || null,
            autoArchiveWorkers: value.autoArchiveWorkers,
          })
        }
      }}
    >
      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <header className="flex flex-none flex-wrap items-center justify-between gap-3 px-5 py-2">
          <div className="min-w-0">
            <h3 id={`${id}-title`} className="mb-0 mt-1 text-[13px] font-medium text-(--dsw-alias-label-primary)">{t('settingGeneral')}</h3>
            <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingGeneralDescription')}</p>
          </div>
        </header>
        <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="min-w-0">
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAdministrators')}</h4>
            <p id={`${id}-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdministratorsHelp')}</p>
          </div>
          <AdministratorsSetting
            value={value.administrators}
            disabled={pending}
            invalid={!adminsValid}
            describedBy={`${id}-help`}
            onChange={administrators => onChange({ administrators })}
          />
        </div>
        <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="min-w-0">
            <label htmlFor={`${id}-public-url`} className="block text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
              {t('settingPublicBaseUrl')}
            </label>
            <p id={`${id}-public-url-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {t('settingPublicBaseUrlHelp')}
            </p>
          </div>
          <Input
            id={`${id}-public-url`}
            type="url"
            value={value.publicBaseUrl}
            disabled={pending}
            placeholder={t('settingPublicBaseUrlPlaceholder')}
            aria-invalid={!publicUrlValid}
            aria-describedby={`${id}-public-url-help`}
            onChange={event => onChange({ publicBaseUrl: event.currentTarget.value })}
            className="max-w-lg !text-xs"
          />
          {!publicUrlValid && (
            <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
              {t('settingPublicBaseUrlInvalid')}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="min-w-0">
            <label htmlFor={`${id}-repos-base-dir`} className="block text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
              {t('settingReposBaseDir')}
            </label>
            <p id={`${id}-repos-base-dir-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {t('settingReposBaseDirHelp', { defaultDir: defaultReposBaseDir || '~/.dsh/.supermesh/repos' })}
            </p>
          </div>
          <Input
            id={`${id}-repos-base-dir`}
            type="text"
            value={value.reposBaseDir}
            disabled={pending}
            placeholder={defaultReposBaseDir || t('settingReposBaseDirPlaceholder')}
            aria-invalid={!reposBaseDirValid}
            aria-describedby={`${id}-repos-base-dir-help`}
            onChange={event => onChange({ reposBaseDir: event.currentTarget.value })}
            className="max-w-lg font-mono !text-xs"
          />
          {!reposBaseDirValid && (
            <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">
              {t('settingReposBaseDirInvalid')}
            </p>
          )}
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
      </div>
      <StickySaveBar
        dirty={dirty}
        valid={valid}
        pending={pending}
        submit
        error={failed ? t('settingGeneralSaveFailed') : null}
        onDiscard={onDiscard}
      />
    </form>
  )
}
