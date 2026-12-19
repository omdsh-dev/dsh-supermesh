import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ModelSelectionValue } from 'dsh-unified-model'
import type { ReactNode, SVGProps } from 'react'
import type {
  GetApiSupermeshAgentModelCatalogResponse,
  PatchApiSupermeshAgentModelBody,
} from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { AgentSettingsDraft, RoleModelEntry, RoleName, RoleOverrideMode } from '@/client/pages/setting/model'
import { Button, IconChevronDownOutlineRegular, Menu, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ModelSelect } from 'dsh-unified-model'
import { useEffect, useState } from 'react'
import {
  getApiSupermeshAgentModel,
  getApiSupermeshAgentModelCatalog,
  getApiSupermeshAgentPreset,
  patchApiSupermeshAgentModel,
  patchApiSupermeshAgentPreset,
} from '@/client/apis'
import { AgentIcon, GitForkIcon, Layers2Icon, UsersRoundIcon } from '@/client/components/icons'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { PresetSelect } from '@/client/pages/setting/components/preset-select'
import { copyAgentSettings, roleOverrideModeOf, sameAgentSettings, sameRoleModel } from '@/client/pages/setting/model'

function ObserverIcon(props: SVGProps<SVGSVGElement>): ReactNode {
  return (
    <svg width={16} height={16} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function ReceptionIcon(props: SVGProps<SVGSVGElement>): ReactNode {
  return (
    <svg width={16} height={16} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  )
}

const ROLES: readonly {
  role: RoleName
  label: DshSupermeshKey
  description: DshSupermeshKey
  icon: typeof GitForkIcon
}[] = [
  { role: 'reception', label: 'settingAgentsReception', description: 'settingAgentsReceptionDesc', icon: ReceptionIcon },
  { role: 'orchestrator', label: 'settingAgentsOrchestrator', description: 'settingAgentsOrchestratorDesc', icon: GitForkIcon },
  { role: 'manager', label: 'settingAgentsManager', description: 'settingAgentsManagerDesc', icon: Layers2Icon },
  { role: 'supervisor', label: 'settingAgentsSupervisor', description: 'settingAgentsSupervisorDesc', icon: UsersRoundIcon },
  { role: 'worker', label: 'settingAgentsWorker', description: 'settingAgentsWorkerDesc', icon: AgentIcon },
  { role: 'observer', label: 'settingAgentsObserver', description: 'settingAgentsObserverDesc', icon: ObserverIcon },
]

function hasReasoningEfforts(catalog: GetApiSupermeshAgentModelCatalogResponse, provider: string, modelId: string): boolean {
  const model = catalog.groups.find(group => group.id === provider)?.models.find(item => item.id === modelId)
  return Boolean(model?.reasoning?.efforts?.length)
}

function effortsForModel(catalog: GetApiSupermeshAgentModelCatalogResponse, target: RoleModelEntry): { id: string, label: string }[] {
  if (!target?.provider || !target.model)
    return []
  const model = catalog.groups.find(group => group.id === target.provider)?.models.find(item => item.id === target.model)
  return (model?.reasoning?.efforts ?? []).map(effort => ({ id: effort.id, label: effort.name || effort.id }))
}

function formatModelLabel(entry: RoleModelEntry): string {
  if (!entry?.provider || !entry.model)
    return '—'
  return `${entry.provider} / ${entry.model}${entry.reasoningEffort ? ` · ${entry.reasoningEffort}` : ''}`
}

function CompactSelect({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  value: string
  options: readonly { id: string, label: string }[]
  disabled: boolean
  onChange: (next: string) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const items: MenuEntry[] = options.map(opt => ({ id: opt.id, label: opt.label }))
  const currentLabel = options.find(opt => opt.id === value)?.label ?? value
  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      items={items}
      selectedId={value}
      onSelect={(next) => {
        setOpen(false)
        onChange(next)
      }}
      align="end"
      side="bottom"
      portal
      dense
      anchor={(
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${label}: ${currentLabel}`}
          onClick={() => setOpen(prev => !prev)}
          className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
        >
          <span className="truncate">{currentLabel}</span>
          <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
    />
  )
}

export function Agents({ onNotice }: { onNotice: () => void }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const models = useQuery({ queryKey: keys.agentModel, queryFn: () => getApiSupermeshAgentModel() })
  const catalog = useQuery({ queryKey: keys.agentModelCatalog, queryFn: () => getApiSupermeshAgentModelCatalog() })
  const presets = useQuery({ queryKey: keys.agentPreset, queryFn: () => getApiSupermeshAgentPreset() })
  const saveModel = useMutation({
    mutationFn: (input: PatchApiSupermeshAgentModelBody) => patchApiSupermeshAgentModel(input),
  })
  const savePreset = useMutation({
    mutationFn: (preset: string | null) => patchApiSupermeshAgentPreset({ preset }),
  })
  const [draft, setDraft] = useState<AgentSettingsDraft | null>(null)
  const [failed, setFailed] = useState<RoleName | 'default' | null>(null)
  const [presetFailed, setPresetFailed] = useState(false)
  const baseline: AgentSettingsDraft | null = models.data && presets.data
    ? {
        defaultModel: models.data.defaultModel,
        models: models.data.models,
        workerPreset: presets.data.selected,
      }
    : null

  // keep:effect Follow the refreshed server baseline while the local draft is untouched.
  useEffect(() => {
    if (!baseline)
      return
    setDraft(current => current === null || sameAgentSettings(current, baseline) ? copyAgentSettings(baseline) : current)
  }, [baseline])

  const pending = saveModel.isPending || savePreset.isPending
  const dirty = draft !== null && baseline !== null && !sameAgentSettings(draft, baseline)

  const changeDefaultModel = (selection: ModelSelectionValue | null): void => {
    setDraft(current => current && { ...current, defaultModel: selection })
    setFailed(null)
  }

  const changeRoleEntry = (role: RoleName, next: RoleModelEntry): void => {
    setDraft(current => current && { ...current, models: { ...current.models, [role]: next } })
    setFailed(null)
  }

  const changePreset = (preset: string | null): void => {
    setDraft(current => current && { ...current, workerPreset: preset })
    setPresetFailed(false)
  }

  const discard = (): void => {
    if (baseline)
      setDraft(copyAgentSettings(baseline))
    setFailed(null)
    setPresetFailed(false)
  }

  const save = async (): Promise<void> => {
    if (!draft || !baseline)
      return
    setFailed(null)
    setPresetFailed(false)
    let currentTarget: RoleName | 'default' = 'default'
    try {
      if (!sameRoleModel(draft.defaultModel, baseline.defaultModel)) {
        const def = draft.defaultModel
        await saveModel.mutateAsync(
          def
            ? { role: 'default', provider: def.provider, model: def.model, ...(def.reasoningEffort ? { reasoningEffort: def.reasoningEffort } : {}) }
            : { role: 'default', provider: '', model: '' },
        )
      }
      for (const { role } of ROLES) {
        currentTarget = role
        if (sameRoleModel(draft.models[role], baseline.models[role]))
          continue
        const entry = draft.models[role]
        if (!entry) {
          await saveModel.mutateAsync({ role, provider: '', model: '' })
          continue
        }
        await saveModel.mutateAsync({
          role,
          provider: entry.provider,
          model: entry.model,
          ...(entry.reasoningEffort ? { reasoningEffort: entry.reasoningEffort } : {}),
        })
      }
      if (draft.workerPreset !== baseline.workerPreset)
        await savePreset.mutateAsync(draft.workerPreset)
      await client.invalidateQueries({ queryKey: keys.agentModel })
      await client.invalidateQueries({ queryKey: keys.agentPreset })
      onNotice()
    }
    catch {
      if (draft.workerPreset !== baseline.workerPreset)
        setPresetFailed(true)
      setFailed(currentTarget)
    }
  }

  const error = (!models.data ? models.error : null) ?? (!catalog.data ? catalog.error : null) ?? (!presets.data ? presets.error : null)
  if (!draft || !baseline || !models.data || !catalog.data || !presets.data) {
    if (error)
      return <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsCatalogError', { error: error.message })}</p>
    return <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAgentsLoading')}</p>
  }

  const catalogue = catalog.data
  const activeDefault = draft.defaultModel ?? models.data.resolvedDefault
  const defaultEfforts = effortsForModel(catalogue, activeDefault)
  const effortOptions: { id: string, label: string }[] = [
    { id: 'off', label: t('settingAgentsEffortOff') },
    ...defaultEfforts.filter(item => item.id.toLowerCase() !== 'off'),
  ]
  const modeOptions: { id: RoleOverrideMode, label: string }[] = [
    { id: 'follow', label: t('settingAgentsModeFollow') },
    { id: 'effort', label: t('settingAgentsModeEffort') },
    { id: 'custom', label: t('settingAgentsModeCustom') },
  ]

  const oneShotSelectHandler = (
    prev: ModelSelectionValue | null,
    next: ModelSelectionValue,
    apply: (selection: ModelSelectionValue) => void,
  ): Promise<boolean> => {
    apply(next)
    const modelChanged = !prev || prev.provider !== next.provider || prev.model !== next.model
    // 切换到支持推理等级的模型时保持菜单展开，让用户在同一次展开内一次性调完模型与思考等级。
    if (modelChanged && hasReasoningEfforts(catalogue, next.provider, next.model))
      return Promise.resolve(false)
    return Promise.resolve(true)
  }

  return (
    <form
      className="flex flex-col gap-4"
      aria-labelledby="supermesh-agents"
      onSubmit={(event) => {
        event.preventDefault()
        if (dirty && !pending)
          void save()
      }}
    >
      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <header className="px-5 py-4">
          <h3 id="supermesh-agents" className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingAgents')}</h3>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAgentsHelp')}</p>
          {catalogue.groups.length === 0 && (
            <p role="status" className="m-0 mt-1.5 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)">{t('settingAgentsEmpty')}</p>
          )}
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3.5">
          <div className="min-w-56 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAgentsDefaultTitle')}</h4>
              {draft.defaultModel
                ? <Tag tone="info">{t('settingAgentsDefaultCustom')}</Tag>
                : (
                    <Tag tone="quiet">
                      {t(models.data.defaultSource === 'auto_deepseek_flash' ? 'settingAgentsDefaultAutoFlash' : 'settingAgentsDefaultDsh')}
                    </Tag>
                  )}
            </div>
            <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAgentsDefaultDesc')}</p>
            {failed === 'default' && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsFailed')}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {draft.defaultModel && (
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => changeDefaultModel(null)}>
                {t('settingAgentsDefaultReset')}
              </Button>
            )}
            <ModelSelect
              variant="outline"
              catalog={catalogue}
              value={activeDefault}
              pending={null}
              disabled={pending}
              loading={catalog.isFetching}
              error={catalog.error?.message ?? null}
              reasoningSlider={{ closeOnCommit: false }}
              onReload={() => { void catalog.refetch() }}
              onChange={selection => oneShotSelectHandler(activeDefault, selection, changeDefaultModel)}
            />
          </div>
        </div>

        {ROLES.map(({ role, label, description, icon: Icon }) => {
          const entry = draft.models[role]
          const mode = roleOverrideModeOf(entry)
          const currentEffort = entry?.reasoningEffort ?? 'off'
          const previewEntry: RoleModelEntry = mode === 'custom'
            ? entry
            : mode === 'effort'
              ? (activeDefault ? { ...activeDefault, reasoningEffort: currentEffort } : null)
              : activeDefault

          const handleModeChange = (nextMode: RoleOverrideMode): void => {
            if (nextMode === 'follow') {
              changeRoleEntry(role, null)
            }
            else if (nextMode === 'effort') {
              changeRoleEntry(role, { provider: '', model: '', reasoningEffort: entry?.reasoningEffort ?? 'off' })
            }
            else {
              const seed = activeDefault
                ? { ...activeDefault }
                : (catalogue.default.provider && catalogue.default.model ? { ...catalogue.default } : null)
              changeRoleEntry(role, seed)
            }
          }

          return (
            <div key={role} className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-3.5">
              <div className="flex min-w-56 flex-1 items-start gap-2.5">
                <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-secondary)">
                  <Icon width={14} height={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t(label)}</h4>
                    <span className="text-[11px] text-(--dsw-alias-label-tertiary)">
                      {t('settingAgentsEffectivePreview', { model: formatModelLabel(previewEntry) })}
                    </span>
                  </div>
                  <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(description)}</p>
                  {failed === role && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsFailed')}</p>}
                  {role === 'worker' && presetFailed && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingWorkerPresetFailed')}</p>}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {role === 'worker' && (
                  <PresetSelect
                    catalog={presets.data}
                    value={draft.workerPreset}
                    pending={pending}
                    onSelect={(preset) => {
                      changePreset(preset)
                      return Promise.resolve()
                    }}
                  />
                )}
                <CompactSelect
                  label={t(label)}
                  value={mode}
                  options={modeOptions}
                  disabled={pending}
                  onChange={next => handleModeChange(next as RoleOverrideMode)}
                />
                {mode === 'effort' && (
                  <CompactSelect
                    label={`${t(label)} effort`}
                    value={currentEffort}
                    options={effortOptions}
                    disabled={pending}
                    onChange={effort => changeRoleEntry(role, { provider: '', model: '', reasoningEffort: effort })}
                  />
                )}
                {mode === 'custom' && (
                  <ModelSelect
                    variant="outline"
                    catalog={catalogue}
                    value={entry}
                    pending={null}
                    disabled={pending}
                    loading={catalog.isFetching}
                    error={catalog.error?.message ?? null}
                    reasoningSlider={{ closeOnCommit: false }}
                    onReload={() => { void catalog.refetch() }}
                    onChange={selection => oneShotSelectHandler(entry, selection, sel => changeRoleEntry(role, sel))}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>

      <StickySaveBar
        dirty={dirty}
        pending={pending}
        submit
        onDiscard={discard}
      />
    </form>
  )
}
