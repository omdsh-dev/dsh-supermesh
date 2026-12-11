import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshAgentPresetResponse } from '@/client/apis/index.type'
import type { T } from '@/client/locale'
import {
  IconChevronDownOutlineRegular,
  Menu,
  StateDot,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

type PresetOption = GetApiSupermeshAgentPresetResponse['presets'][number]

const BUILTIN_COPY = {
  standard: { name: 'presetStandardName', description: 'presetStandardDescription' },
  ptc: { name: 'presetPtcName', description: 'presetPtcDescription' },
  minimal: { name: 'presetMinimalName', description: 'presetMinimalDescription' },
  cordis: { name: 'presetCordisName', description: 'presetCordisDescription' },
} as const

function presetCopy(preset: Pick<PresetOption, 'id' | 'name' | 'description'>, t: T): { name: string, description?: string } {
  const builtin = BUILTIN_COPY[preset.id as keyof typeof BUILTIN_COPY]
  if (builtin)
    return { name: t(builtin.name), description: t(builtin.description) }
  return { name: preset.name ?? preset.id, description: preset.description }
}

export function PresetSelect({
  catalog,
  value,
  pending,
  disabled = false,
  onSelect,
}: {
  catalog: GetApiSupermeshAgentPresetResponse
  value: string | null
  pending: boolean
  disabled?: boolean
  onSelect: (preset: string | null) => Promise<void>
}): ReactNode {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const defaultPreset = catalog.presets.find(preset => preset.id === catalog.defaultId)
  const defaultName = defaultPreset ? presetCopy(defaultPreset, t).name : (catalog.defaultId ?? t('settingWorkerPresetDefaultTag'))
  const selectedPreset = value ? catalog.presets.find(preset => preset.id === value) : undefined
  const isDefault = value === null
  const primaryLabel = isDefault
    ? defaultName
    : selectedPreset
      ? presetCopy(selectedPreset, t).name
      : value

  const items: MenuEntry[] = [
    {
      id: '',
      label: (
        <span className="flex max-w-72 flex-col gap-0.5 py-0.5">
          <span className="text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">{t('settingWorkerPresetDefault', { name: defaultName })}</span>
          <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{t('settingWorkerPresetDefaultDesc')}</span>
        </span>
      ),
    },
    ...(catalog.presets.length > 0 ? [{ type: 'separator' as const, id: 'preset-divider' }] : []),
    ...catalog.presets.map((preset) => {
      const copy = presetCopy(preset, t)
      return {
        id: preset.id,
        disabled: Boolean(preset.broken),
        label: (
          <span className="flex max-w-72 flex-col gap-0.5 py-0.5">
            <span className="flex items-center gap-1.5 text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)">
              <span className="truncate">{copy.name}</span>
              {preset.broken && <Tag tone="warning">{t('settingWorkerPresetBroken')}</Tag>}
            </span>
            {copy.description && (
              <span className="text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)">{copy.description}</span>
            )}
          </span>
        ),
      }
    }),
  ]

  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      items={items}
      selectedId={value ?? ''}
      onSelect={(id) => {
        setOpen(false)
        void onSelect(id === '' ? null : id)
      }}
      align="end"
      side="bottom"
      portal
      anchor={(
        <button
          type="button"
          className="inline-flex h-8 max-w-[240px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={t('settingWorkerPreset')}
          title={`${t('settingWorkerPreset')} · ${primaryLabel}`}
          disabled={disabled || pending}
          onClick={() => setOpen(current => !current)}
        >
          <span className="min-w-0 truncate">{primaryLabel}</span>
          {isDefault && <span className="min-w-0 shrink-[1000] truncate text-(--dsw-alias-label-tertiary)">{t('settingWorkerPresetDefaultTag')}</span>}
          {pending
            ? <StateDot state="ongoing" />
            : <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? 'rotate-180' : ''}`} />}
        </button>
      )}
    />
  )
}
