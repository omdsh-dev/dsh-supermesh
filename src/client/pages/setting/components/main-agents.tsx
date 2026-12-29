import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ModelSelectionValue } from 'dsh-unified-model'
import type { ReactNode } from 'react'
import type {
  GetApiSupermeshAgentModelCatalogResponse,
  GetApiSupermeshMainAgentidMemoryResponse,
  GetApiSupermeshMainAgentResponse,
  GetApiSupermeshProjectResponse,
  PatchApiSupermeshMainAgentidBody,
} from '@/client/apis/index.type'
import { Button, IconPlusOutlineRegular, Input, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ModelSelect } from 'dsh-unified-model'
import { useId, useState } from 'react'
import {
  deleteApiSupermeshMainAgentId,
  getApiSupermeshAgentModelCatalog,
  getApiSupermeshMainAgent,
  getApiSupermeshMainAgentIdMemory,
  getApiSupermeshProject,
  patchApiSupermeshMainAgentId,
  postApiSupermeshMainAgent,
  putApiSupermeshSessionOrchestrator,
} from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTranslation } from '@/client/hooks/use-translation'
import { MainAgentMemory } from '@/client/pages/setting/components/main-agent-memory'

type MainAgentItem = GetApiSupermeshMainAgentResponse[number]
type ProjectItem = GetApiSupermeshProjectResponse[number]

function VisibleProjectsSelector({
  projects,
  selectedIds,
  disabled,
  onChange,
}: {
  projects: readonly ProjectItem[]
  selectedIds: readonly string[]
  disabled: boolean
  onChange: (next: string[]) => void
}): ReactNode {
  const { t } = useTranslation()
  const selected = new Set(selectedIds)
  const toggle = (projectId: string): void => {
    const next = new Set(selected)
    if (next.has(projectId))
      next.delete(projectId)
    else
      next.add(projectId)
    onChange([...next])
  }
  return (
    <div className="flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-3">
      <div>
        <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentVisibleProjects')}</span>
        <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('settingMainAgentVisibleProjectsDesc')}</p>
      </div>
      {projects.length === 0
        ? <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">{t('settingMainAgentVisibleProjectsEmpty')}</p>
        : (
            <div className="flex flex-wrap gap-2">
              {projects.map((project) => {
                const checked = selected.has(project.id)
                return (
                  <label
                    key={project.id}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${checked ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-primary)' : 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) text-(--dsw-alias-label-secondary)'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggle(project.id)}
                    />
                    <span className="max-w-44 truncate">{project.name}</span>
                  </label>
                )
              })}
            </div>
          )}
    </div>
  )
}

function MainAgentBasicFields({
  name,
  description,
  persona,
  multilinePersona = true,
  onNameChange,
  onDescriptionChange,
  onPersonaChange,
}: {
  name: string
  description: string
  persona: string
  multilinePersona?: boolean
  onNameChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onPersonaChange: (value: string) => void
}): ReactNode {
  const { t } = useTranslation()
  return (
    <>
      <div className="grid gap-3 @min-[540px]:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentName')}</span>
          <Input value={name} maxLength={60} placeholder={t('settingMainAgentNamePlaceholder')} className="!text-xs" onChange={e => onNameChange(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentDescLabel')}</span>
          <Input value={description} maxLength={400} placeholder={t('settingMainAgentDescPlaceholder')} className="!text-xs" onChange={e => onDescriptionChange(e.target.value)} />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentPersonaLabel')}</span>
        {multilinePersona
          ? (
              <textarea
                rows={2}
                maxLength={2000}
                value={persona}
                placeholder={t('settingMainAgentPersonaPlaceholder')}
                onChange={e => onPersonaChange(e.target.value)}
                className="min-h-14 w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
              />
            )
          : <Input value={persona} maxLength={2000} placeholder={t('settingMainAgentPersonaPlaceholder')} className="!text-xs" onChange={e => onPersonaChange(e.target.value)} />}
      </div>
    </>
  )
}

function MainAgentCard({
  agent,
  projects,
  memory,
  memoryError,
  catalogue,
  catalogueFetching,
  catalogueError,
  onReloadCatalog,
  onSaved,
}: {
  agent: MainAgentItem
  projects: readonly ProjectItem[]
  memory?: GetApiSupermeshMainAgentidMemoryResponse
  memoryError?: string
  catalogue?: GetApiSupermeshAgentModelCatalogResponse
  catalogueFetching: boolean
  catalogueError: string | null
  onReloadCatalog: () => void
  onSaved: () => void
}): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const [memoryOpen, setMemoryOpen] = useState(false)
  const client = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [name, setName] = useState(agent.name)
  const [description, setDescription] = useState(agent.description)
  const [persona, setPersona] = useState(agent.persona)
  const [visibleProjectIds, setVisibleProjectIds] = useState<string[]>(agent.visibleProjectIds ?? [])
  const [receptionOverride, setReceptionOverride] = useState<ModelSelectionValue | null>(agent.modelOverrides?.reception ?? null)
  const [mainOverride, setMainOverride] = useState<ModelSelectionValue | null>(agent.modelOverrides?.orchestrator ?? null)
  const [error, setError] = useState<string | null>(null)
  const showError = (reason: unknown): void => setError(reason instanceof Error ? reason.message : t('settingSaveFailed'))

  const patchMutation = useMutation({
    mutationFn: (body: PatchApiSupermeshMainAgentidBody) =>
      patchApiSupermeshMainAgentId({ id: encodeURIComponent(agent.id) }, body),
    onMutate: () => setError(null),
    onError: showError,
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.mainAgent, exact: true }),
      client.invalidateQueries({ queryKey: keys.project }),
    ]),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteApiSupermeshMainAgentId({ id: encodeURIComponent(agent.id) }),
    onMutate: () => setError(null),
    onError: showError,
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.mainAgent, exact: true }),
      client.invalidateQueries({ queryKey: keys.channel }),
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.sessionRole }),
    ]),
  })

  const openSession = useMutation({
    mutationFn: async (role: 'reception' | 'orchestrator') => {
      const navigation = ctx.layout.beginNavigation()
      const res = await putApiSupermeshSessionOrchestrator({ mainAgentId: agent.id, role })
      if (!res?.sessionId)
        throw new Error(t('settingSaveFailed'))
      if (!navigation.aborted)
        ctx.uiWorkspace.openSession(res.sessionId as SessionId)
    },
    onMutate: () => setError(null),
    onError: showError,
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.mainAgent, exact: true }),
      client.invalidateQueries({ queryKey: keys.sessionRole }),
      client.invalidateQueries({ queryKey: keys.node }),
      client.invalidateQueries({ queryKey: keys.status }),
    ]),
  })

  const handleSave = (): void => {
    if (!name.trim() || patchMutation.isPending)
      return
    patchMutation.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        persona: persona.trim(),
        visibleProjectIds,
        modelOverrides: {
          reception: receptionOverride,
          orchestrator: mainOverride,
        },
      },
      {
        onSuccess: () => {
          setEditing(false)
          onSaved()
        },
      },
    )
  }

  return (
    <li className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{agent.name}</h4>
            {agent.isDefault && <Tag tone="info">{t('settingMainAgentDefaultTag')}</Tag>}
            <Tag tone="quiet">{t('settingMainAgentChannelsCount', { count: agent.channelIds.length })}</Tag>
            <Tag tone="quiet">{t('settingMainAgentVisibleProjectsCount', { count: (agent.visibleProjectIds ?? []).length })}</Tag>
          </div>
          {agent.description && (
            <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{agent.description}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setName(agent.name)
              setDescription(agent.description)
              setPersona(agent.persona)
              setVisibleProjectIds(agent.visibleProjectIds ?? [])
              setReceptionOverride(agent.modelOverrides?.reception ?? null)
              setMainOverride(agent.modelOverrides?.orchestrator ?? null)
              setEditing(prev => !prev)
              setError(null)
            }}
          >
            {t(editing ? 'settingCancel' : 'settingMainAgentEdit')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={openSession.isPending} onClick={() => openSession.mutate('reception')}>
            {t('openReceptionSession')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={openSession.isPending} onClick={() => openSession.mutate('orchestrator')}>
            {t('openOrchestratorSession')}
          </Button>
          {!agent.isDefault && (
            <Switch
              checked={agent.enabled}
              disabled={patchMutation.isPending}
              label={agent.name}
              onChange={enabled => patchMutation.mutate({ enabled })}
            />
          )}
          {!agent.isDefault && (
            confirmDelete
              ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-(--dsw-alias-state-error-primary)!"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate()}
                  >
                    {t('settingMainAgentDeleteConfirm')}
                  </Button>
                )
              : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-(--dsw-alias-state-error-primary)!"
                    disabled={deleteMutation.isPending}
                    onClick={() => setConfirmDelete(true)}
                  >
                    {t('settingMainAgentDelete')}
                  </Button>
                )
          )}
        </div>
      </div>

      {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}

      {editing && (
        <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-3.5">
          <MainAgentBasicFields
            name={name}
            description={description}
            persona={persona}
            onNameChange={setName}
            onDescriptionChange={setDescription}
            onPersonaChange={setPersona}
          />

          <VisibleProjectsSelector
            projects={projects}
            selectedIds={visibleProjectIds}
            disabled={patchMutation.isPending}
            onChange={setVisibleProjectIds}
          />

          {catalogue && (
            <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-3">
              <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingMainAgentModelOverrides')}</span>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-(--dsw-alias-label-primary)">{t('settingAgentsReception')}</span>
                  <ModelSelect
                    variant="outline"
                    catalog={catalogue}
                    value={receptionOverride}
                    pending={null}
                    disabled={patchMutation.isPending}
                    loading={catalogueFetching}
                    error={catalogueError}
                    reasoningSlider={{ closeOnCommit: false }}
                    onReload={onReloadCatalog}
                    onChange={(selection) => {
                      const changed = !receptionOverride || receptionOverride.provider !== selection.provider || receptionOverride.model !== selection.model
                      setReceptionOverride(selection)
                      return Promise.resolve(!changed)
                    }}
                  />
                  {receptionOverride && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setReceptionOverride(null)}>
                      {t('settingAgentsObserverReset')}
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-(--dsw-alias-label-primary)">{t('settingAgentsOrchestrator')}</span>
                  <ModelSelect
                    variant="outline"
                    catalog={catalogue}
                    value={mainOverride}
                    pending={null}
                    disabled={patchMutation.isPending}
                    loading={catalogueFetching}
                    error={catalogueError}
                    reasoningSlider={{ closeOnCommit: false }}
                    onReload={onReloadCatalog}
                    onChange={(selection) => {
                      const changed = !mainOverride || mainOverride.provider !== selection.provider || mainOverride.model !== selection.model
                      setMainOverride(selection)
                      return Promise.resolve(!changed)
                    }}
                  />
                  {mainOverride && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setMainOverride(null)}>
                      {t('settingAgentsObserverReset')}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>{t('settingCancel')}</Button>
            <Button type="button" size="sm" variant="primary" disabled={patchMutation.isPending || !name.trim()} onClick={handleSave}>
              {t(patchMutation.isPending ? 'channelSaving' : 'settingSave')}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--dsw-alias-border-l3) pt-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingMainAgentMemoryTitle')}</span>
          <Tag tone="info">{t('settingAgentMaintainedBadge')}</Tag>
          {memory && (
            <span className="text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums">
              {t('settingMainAgentMemoryQuota', {
                entries: memory.quota.entries,
                maxEntries: memory.quota.maxEntries,
                chars: memory.quota.totalChars,
                maxChars: memory.quota.maxTotalChars,
              })}
            </span>
          )}
          {memory?.limitsSource === 'override' && <Tag tone="quiet">{t('settingMainAgentMemoryLimitsOverride')}</Tag>}
          {memoryError && <span role="alert" className="text-xs text-(--dsw-alias-state-error-primary)">{memoryError}</span>}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-haspopup="dialog"
          onClick={() => {
            setMemoryOpen(true)
            void client.invalidateQueries({ queryKey: keys.mainAgentMemory(agent.id) })
          }}
        >
          {t('settingMainAgentMemoryManage')}
        </Button>
      </div>
      <MainAgentMemory open={memoryOpen} onClose={() => setMemoryOpen(false)} mainAgentId={agent.id} agentName={agent.name} memory={memory} memoryError={memoryError} />
    </li>
  )
}

export function MainAgents({ onNotice }: { onNotice: () => void }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const agents = useQuery({ queryKey: keys.mainAgent, queryFn: () => getApiSupermeshMainAgent() })
  const projectsQuery = useQuery({ queryKey: keys.project, queryFn: () => getApiSupermeshProject() })
  const allProjects = projectsQuery.data ?? []
  const memories = useQueries({
    queries: (agents.data ?? []).map(agent => ({
      queryKey: keys.mainAgentMemory(agent.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => getApiSupermeshMainAgentIdMemory({ id: encodeURIComponent(agent.id) }, { signal }),
    })),
  })
  const catalog = useQuery({ queryKey: keys.agentModelCatalog, queryFn: () => getApiSupermeshAgentModelCatalog() })
  const createMutation = useMutation({
    mutationFn: (body: { name: string, description?: string, persona?: string, visibleProjectIds?: string[] }) => postApiSupermeshMainAgent(body),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.mainAgent, exact: true }),
      client.invalidateQueries({ queryKey: keys.project }),
    ]),
  })

  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [persona, setPersona] = useState('')
  const [createVisibleProjectIds, setCreateVisibleProjectIds] = useState<string[]>([])
  const [createError, setCreateError] = useState<string | null>(null)

  const handleCreate = (): void => {
    if (!name.trim() || createMutation.isPending)
      return
    setCreateError(null)
    createMutation.mutate(
      {
        name: name.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(persona.trim() ? { persona: persona.trim() } : {}),
        ...(createVisibleProjectIds.length ? { visibleProjectIds: createVisibleProjectIds } : {}),
      },
      {
        onSuccess: () => {
          setName('')
          setDescription('')
          setPersona('')
          setCreateVisibleProjectIds([])
          setCreating(false)
          onNotice()
        },
        onError: (err: unknown) => setCreateError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-labelledby={id}>
      <header className="flex flex-none flex-wrap items-center justify-between gap-3 px-5 py-2">
        <div className="min-w-0 flex-1">
          <h3 id={id} className="mb-0 mt-1 text-[13px] font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgents')}</h3>
          <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingMainAgentsDesc')}</p>
        </div>
        <Button size="sm" variant="outline" icon={<IconPlusOutlineRegular size={14} />} onClick={() => setCreating(prev => !prev)}>
          {t(creating ? 'settingCancel' : 'settingMainAgentAdd')}
        </Button>
      </header>

      {creating && (
        <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-4">
          <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentCreateTitle')}</h4>
          <MainAgentBasicFields
            name={name}
            description={description}
            persona={persona}
            multilinePersona={false}
            onNameChange={setName}
            onDescriptionChange={setDescription}
            onPersonaChange={setPersona}
          />
          <VisibleProjectsSelector
            projects={allProjects}
            selectedIds={createVisibleProjectIds}
            disabled={createMutation.isPending}
            onChange={setCreateVisibleProjectIds}
          />
          {createError && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{createError}</p>}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>{t('settingCancel')}</Button>
            <Button type="button" size="sm" variant="primary" disabled={createMutation.isPending || !name.trim()} onClick={handleCreate}>
              {t(createMutation.isPending ? 'settingMainAgentCreating' : 'settingMainAgentCreate')}
            </Button>
          </div>
        </div>
      )}

      {agents.isLoading && (
        <p role="status" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>
      )}
      {agents.error && (
        <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs text-(--dsw-alias-state-error-primary)">{agents.error.message}</p>
      )}
      {agents.data && (
        <ul className="m-0 list-none p-0">
          {agents.data.map((agent, index) => (
            <MainAgentCard
              key={agent.id}
              agent={agent}
              projects={allProjects}
              memory={memories[index]?.data}
              memoryError={memories[index]?.error?.message}
              catalogue={catalog.data}
              catalogueFetching={catalog.isFetching}
              catalogueError={catalog.error?.message ?? null}
              onReloadCatalog={() => { void catalog.refetch() }}
              onSaved={onNotice}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
