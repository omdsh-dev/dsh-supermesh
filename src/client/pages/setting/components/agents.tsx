import type { ReactNode } from 'react'
import type { PatchApiSupermeshAgentModelBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { ModelSelectionValue } from '@/client/pages/setting/components/model-select'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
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
import { ModelSelect } from '@/client/pages/setting/components/model-select'
import { PresetSelect } from '@/client/pages/setting/components/preset-select'

type Role = PatchApiSupermeshAgentModelBody['role']

const ROLES: readonly {
  role: Role
  label: DshSupermeshKey
  description: DshSupermeshKey
  icon: typeof GitForkIcon
}[] = [
  { role: 'main', label: 'settingAgentsMain', description: 'settingAgentsMainDesc', icon: GitForkIcon },
  { role: 'project', label: 'settingAgentsProject', description: 'settingAgentsProjectDesc', icon: Layers2Icon },
  { role: 'supervisor', label: 'settingAgentsSupervisor', description: 'settingAgentsSupervisorDesc', icon: UsersRoundIcon },
  { role: 'worker', label: 'settingAgentsWorker', description: 'settingAgentsWorkerDesc', icon: AgentIcon },
]

export function Agents(): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const models = useQuery({ queryKey: keys.agentModel, queryFn: () => getApiSupermeshAgentModel() })
  const catalog = useQuery({ queryKey: keys.agentModelCatalog, queryFn: () => getApiSupermeshAgentModelCatalog() })
  const presets = useQuery({ queryKey: keys.agentPreset, queryFn: () => getApiSupermeshAgentPreset() })
  const saveAgentModel = useMutation({
    mutationFn: (input: PatchApiSupermeshAgentModelBody) => patchApiSupermeshAgentModel(input),
    onSettled: () => client.invalidateQueries({ queryKey: keys.agentModel }),
  })
  const saveAgentPreset = useMutation({
    mutationFn: (preset: string | null) => patchApiSupermeshAgentPreset({ preset }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.agentPreset }),
  })
  const [pending, setPending] = useState<{ role: Role, selection: ModelSelectionValue } | null>(null)
  const [failed, setFailed] = useState<Role | null>(null)
  const [presetFailed, setPresetFailed] = useState(false)

  const submitModel = async (role: Role, selection: ModelSelectionValue): Promise<boolean> => {
    if (pending !== null)
      return false
    setPending({ role, selection })
    setFailed(null)
    try {
      await saveAgentModel.mutateAsync({
        role,
        provider: selection.provider,
        model: selection.model,
        ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}),
      })
      return true
    }
    catch {
      setFailed(role)
      return false
    }
    finally {
      setPending(null)
    }
  }

  const submitPreset = async (preset: string | null): Promise<void> => {
    setPresetFailed(false)
    try {
      await saveAgentPreset.mutateAsync(preset)
    }
    catch {
      setPresetFailed(true)
    }
  }

  const failedMessage = models.error?.message ?? catalog.error?.message
  const loading = models.isLoading || catalog.isLoading
  if (loading && !failedMessage)
    return <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAgentsLoading')}</p>
  if (!models.data || !catalog.data)
    return <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsCatalogError', { error: failedMessage ?? '' })}</p>

  const catalogue = catalog.data
  const current = models.data
  const fallback = catalogue.default

  return (
    <section className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-labelledby="supermesh-agents">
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
        {catalog.error && (
          <p role="alert" className="m-0 mt-1.5 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsCatalogError', { error: catalog.error.message })}</p>
        )}
      </header>
      {ROLES.map(({ role, label, description, icon: Icon }) => {
        const entry = current[role]
        return (
          <div key={role} className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-secondary)">
                <Icon width={14} height={14} />
              </span>
              <div className="min-w-0">
                <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t(label)}</h4>
                <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(description)}</p>
                {failed === role && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingAgentsFailed')}</p>}
                {role === 'worker' && presetFailed && <p role="alert" className="m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)">{t('settingWorkerPresetFailed')}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {role === 'worker' && presets.data && (
                <PresetSelect
                  catalog={presets.data}
                  pending={saveAgentPreset.isPending}
                  onSelect={submitPreset}
                />
              )}
              <ModelSelect
                catalog={catalogue}
                value={entry}
                pending={pending?.role === role ? pending.selection : null}
                disabled={pending !== null && pending.role !== role}
                loading={catalog.isFetching}
                error={catalog.error?.message ?? null}
                onReload={() => { void catalog.refetch() }}
                onSelect={selection => submitModel(role, selection)}
              />
            </div>
          </div>
        )
      })}
    </section>
  )
}
