import type { ModelSelectionValue } from 'dsh-unified-model'
import type { ReactNode, SVGProps } from 'react'
import type { PatchApiSupermeshAgentModelBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { AgentSettingsDraft, RoleName } from '@/client/pages/setting/model'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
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
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { PresetSelect } from '@/client/pages/setting/components/preset-select'
import { copyAgentSettings, sameAgentSettings, sameRoleModel } from '@/client/pages/setting/model'

function ObserverIcon(props: SVGProps<SVGSVGElement>): ReactNode {
  return (
    <svg width={16} height={16} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

const ROLES: readonly {
  role: RoleName
  label: DshSupermeshKey
  description: DshSupermeshKey
  icon: typeof GitForkIcon
}[] = [
  { role: 'orchestrator', label: 'settingAgentsOrchestrator', description: 'settingAgentsOrchestratorDesc', icon: GitForkIcon },
  { role: 'manager', label: 'settingAgentsManager', description: 'settingAgentsManagerDesc', icon: Layers2Icon },
  { role: 'supervisor', label: 'settingAgentsSupervisor', description: 'settingAgentsSupervisorDesc', icon: UsersRoundIcon },
  { role: 'worker', label: 'settingAgentsWorker', description: 'settingAgentsWorkerDesc', icon: AgentIcon },
  { role: 'observer', label: 'settingAgentsObserver', description: 'settingAgentsObserverDesc', icon: ObserverIcon },
]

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
  const [failed, setFailed] = useState<RoleName | null>(null)
  const [presetFailed, setPresetFailed] = useState(false)
  const baseline: AgentSettingsDraft | null = models.data && presets.data
    ? { models: models.data, workerPreset: presets.data.selected }
    : null
  // keep:effect Follow the refreshed server baseline while the local draft is untouched.
  useEffect(() => {
    if (!baseline)
      return
    setDraft(current => current === null || sameAgentSettings(current, baseline) ? copyAgentSettings(baseline) : current)
  }, [baseline])
  const pending = saveModel.isPending || savePreset.isPending
  const dirty = draft !== null && baseline !== null && !sameAgentSettings(draft, baseline)

  const change = (role: RoleName, selection: ModelSelectionValue | null): void => {
    setDraft(current => current && { ...current, models: { ...current.models, [role]: selection } })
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
    let currentRole: RoleName = 'orchestrator'
    try {
      for (const { role } of ROLES) {
        currentRole = role
        if (sameRoleModel(draft.models[role], baseline.models[role]))
          continue
        const model = draft.models[role]
        if (!model) {
          if (role === 'observer')
            await saveModel.mutateAsync({ role: 'observer', provider: '', model: '' })
          continue
        }
        await saveModel.mutateAsync({
          role,
          provider: model.provider,
          model: model.model,
          ...(model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}),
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
      setFailed(currentRole)
    }
  }

  const error = (!models.data ? models.error : null) ?? (!catalog.data ? catalog.error : null) ?? (!presets.data ? presets.error : null)
  if (!draft || !baseline || !catalog.data || !presets.data) {
    if (error)
      return <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsCatalogError', { error: error.message })}</p>
    return <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAgentsLoading')}</p>
  }

  const catalogue = catalog.data
  const fallback = catalogue.default

  return (
    <form
      className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)"
      aria-labelledby="supermesh-agents"
      onSubmit={(event) => {
        event.preventDefault()
        if (dirty && !pending)
          void save()
      }}
    >
      <header className="px-5 py-4">
        <h3 id="supermesh-agents" className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingAgents')}</h3>
        <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAgentsHelp')}</p>
        {catalogue.groups.length === 0 && (
          <p role="status" className="m-0 mt-1.5 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)">{t('settingAgentsEmpty')}</p>
        )}
        {fallback.provider && fallback.model && catalogue.groups.length > 0 && (
          <p className="m-0 mt-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
            {t('settingAgentsDefault', { model: `${fallback.provider} / ${fallback.model}${fallback.reasoningEffort ? ` · ${fallback.reasoningEffort}` : ''}` })}
          </p>
        )}
      </header>
      {ROLES.map(({ role, label, description, icon: Icon }) => {
        const entry = draft.models[role]
        return (
          <div key={role} className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4">
            <div className="flex min-w-56 flex-1 items-start gap-2.5">
              <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-secondary)">
                <Icon width={14} height={14} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t(label)}</h4>
                  {role === 'observer' && entry === null && (
                    <Tag tone="quiet">{t('settingAgentsObserverInherited')}</Tag>
                  )}
                </div>
                <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(description)}</p>
                {failed === role && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsFailed')}</p>}
                {role === 'worker' && presetFailed && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingWorkerPresetFailed')}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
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
              {role === 'observer' && entry !== null && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => change('observer', null)}
                >
                  {t('settingAgentsObserverReset')}
                </Button>
              )}
              <ModelSelect
                variant="outline"
                catalog={catalogue}
                value={entry}
                pending={null}
                disabled={pending}
                loading={catalog.isFetching}
                error={catalog.error?.message ?? null}
                onReload={() => { void catalog.refetch() }}
                onChange={(selection) => {
                  change(role, selection)
                  return Promise.resolve(true)
                }}
              />
            </div>
          </div>
        )
      })}
      <footer className="flex items-center justify-end gap-2 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3">
        <Button type="button" size="sm" variant="ghost" disabled={pending || !dirty} onClick={discard}>{t('settingDiscard')}</Button>
        <Button type="submit" size="sm" variant="primary" disabled={pending || !dirty}>{t(pending ? 'channelSaving' : 'settingSave')}</Button>
      </footer>
    </form>
  )
}
