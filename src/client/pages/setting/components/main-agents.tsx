import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ModelSelectionValue } from 'dsh-unified-model'
import type { ReactNode } from 'react'
import type {
  GetApiSupermeshAgentModelCatalogResponse,
  GetApiSupermeshMainAgentResponse,
  PatchApiSupermeshMainAgentidBody,
  PutApiSupermeshMainAgentidMemoryBody,
} from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import {
  Button,
  IconCloseOutlineRegular,
  IconPlusOutlineRegular,
  Input,
  Modal,
  Switch,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ModelSelect } from 'dsh-unified-model'
import { useId, useState } from 'react'
import {
  deleteApiSupermeshMainAgentId,
  getApiSupermeshAgentModelCatalog,
  getApiSupermeshMainAgent,
  getApiSupermeshMainAgentIdMemory,
  patchApiSupermeshMainAgentId,
  postApiSupermeshMainAgent,
  putApiSupermeshMainAgentIdMemory,
  putApiSupermeshSessionOrchestrator,
} from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTranslation } from '@/client/hooks/use-translation'

type MainAgentItem = GetApiSupermeshMainAgentResponse[number]
type MemorySection = 'facts' | 'people' | 'groups' | 'decisions'

const MEMORY_SECTIONS: readonly { id: MemorySection, label: DshSupermeshKey }[] = [
  { id: 'facts', label: 'settingMainAgentMemorySectionFacts' },
  { id: 'people', label: 'settingMainAgentMemorySectionPeople' },
  { id: 'groups', label: 'settingMainAgentMemorySectionGroups' },
  { id: 'decisions', label: 'settingMainAgentMemorySectionDecisions' },
]

function MainAgentMemorySummary({ mainAgentId, agentName }: { mainAgentId: string, agentName: string }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const baseId = useId()
  const memory = useQuery({
    queryKey: keys.mainAgentMemory(mainAgentId),
    queryFn: ({ signal }) => getApiSupermeshMainAgentIdMemory({ id: encodeURIComponent(mainAgentId) }, { signal }),
    staleTime: 0,
  })
  const updateMemory = useMutation({
    mutationFn: (body: PutApiSupermeshMainAgentidMemoryBody) =>
      putApiSupermeshMainAgentIdMemory({ id: encodeURIComponent(mainAgentId) }, body),
    onSettled: () => client.invalidateQueries({ queryKey: keys.mainAgentMemory(mainAgentId) }),
  })

  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<MemorySection>('facts')
  const [content, setContent] = useState('')
  const [rawMode, setRawMode] = useState(false)
  const [rawDraft, setRawDraft] = useState<string | null>(null)
  const [limitsOpen, setLimitsOpen] = useState(false)
  const [maxTotalDraft, setMaxTotalDraft] = useState('')
  const [maxEntriesDraft, setMaxEntriesDraft] = useState('')
  const [maxEntryDraft, setMaxEntryDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const quota = memory.data?.quota
  const entries = memory.data?.entries ?? []
  const markdown = memory.data?.markdown ?? ''
  const limitsSource = memory.data?.limitsSource ?? 'global'
  const effectiveRaw = rawDraft ?? markdown

  const openModal = (): void => {
    setError(null)
    if (quota) {
      setMaxTotalDraft(String(quota.maxTotalChars))
      setMaxEntriesDraft(String(quota.maxEntries))
      setMaxEntryDraft(String(quota.maxEntryChars))
    }
    setOpen(true)
  }

  const handleAdd = (): void => {
    const trimmed = content.trim()
    if (!trimmed || updateMemory.isPending)
      return
    setError(null)
    updateMemory.mutate(
      { upsert: { section, content: trimmed } },
      {
        onSuccess: () => {
          setContent('')
          setRawDraft(null)
        },
        onError: (err: unknown) => setError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  const handleDelete = (entryId: string): void => {
    if (updateMemory.isPending)
      return
    setError(null)
    updateMemory.mutate(
      { deleteId: entryId },
      {
        onSuccess: () => setRawDraft(null),
        onError: (err: unknown) => setError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  const handleSaveRaw = (): void => {
    if (updateMemory.isPending)
      return
    setError(null)
    updateMemory.mutate(
      { markdown: effectiveRaw },
      {
        onSuccess: () => setRawDraft(null),
        onError: (err: unknown) => setError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  const handleSaveLimits = (): void => {
    if (updateMemory.isPending)
      return
    setError(null)
    const maxTotalChars = Number(maxTotalDraft)
    const maxEntries = Number(maxEntriesDraft)
    const maxEntryChars = Number(maxEntryDraft)
    updateMemory.mutate(
      { limits: { maxTotalChars, maxEntries, maxEntryChars } },
      {
        onSuccess: () => setLimitsOpen(false),
        onError: (err: unknown) => setError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  const handleResetLimits = (): void => {
    if (updateMemory.isPending)
      return
    setError(null)
    updateMemory.mutate(
      { limits: null },
      {
        onSuccess: (next) => {
          setMaxTotalDraft(String(next.quota.maxTotalChars))
          setMaxEntriesDraft(String(next.quota.maxEntries))
          setMaxEntryDraft(String(next.quota.maxEntryChars))
          setLimitsOpen(false)
        },
        onError: (err: unknown) => setError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentMemoryTitle')}</span>
          <Tag tone="info">{t('settingAgentMaintainedBadge')}</Tag>
          {quota && (
            <span className="text-[11px] text-(--dsw-alias-label-secondary) tabular-nums">
              {t('settingMainAgentMemoryQuota', {
                entries: quota.entries,
                maxEntries: quota.maxEntries,
                chars: quota.totalChars,
                maxChars: quota.maxTotalChars,
              })}
            </span>
          )}
          {limitsSource === 'override' && <Tag tone="quiet">{t('settingMainAgentMemoryLimitsOverride')}</Tag>}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={openModal}>
          {t('settingMainAgentMemoryManage')}
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${agentName} · ${t('settingMainAgentMemoryTitle')}`}
        closeLabel={t('modalDone')}
        footer={(
          <Button type="button" size="sm" variant="primary" onClick={() => setOpen(false)}>
            {t('modalDone')}
          </Button>
        )}
      >
        <div className="flex max-h-[65vh] min-w-0 flex-col gap-3 overflow-y-auto pr-1">
          {memory.isLoading && <p role="status" className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('channelLoading')}</p>}
          {memory.error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{memory.error.message}</p>}
          {quota && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag tone="quiet">
                    {t('settingMainAgentMemoryQuota', {
                      entries: quota.entries,
                      maxEntries: quota.maxEntries,
                      chars: quota.totalChars,
                      maxChars: quota.maxTotalChars,
                    })}
                  </Tag>
                  <Tag tone={limitsSource === 'override' ? 'info' : 'quiet'}>
                    {t(limitsSource === 'override' ? 'settingMainAgentMemoryLimitsOverride' : 'settingMainAgentMemoryLimitsGlobal')}
                  </Tag>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setMaxTotalDraft(String(quota.maxTotalChars))
                      setMaxEntriesDraft(String(quota.maxEntries))
                      setMaxEntryDraft(String(quota.maxEntryChars))
                      setLimitsOpen(prev => !prev)
                    }}
                  >
                    {t('settingMainAgentMemoryLimitsToggle')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRawMode(prev => !prev)
                      setRawDraft(null)
                      setError(null)
                    }}
                  >
                    {t(rawMode ? 'settingMainAgentMemoryStructured' : 'settingMainAgentMemoryRawEdit')}
                  </Button>
                </div>
              </div>

              {limitsOpen && (
                <div className="flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`${baseId}-max-total`} className="text-[11px] font-medium text-(--dsw-alias-label-primary)">{t('settingMemoryMaxTotalChars')}</label>
                      <Input id={`${baseId}-max-total`} type="number" min={1000} max={32000} value={maxTotalDraft} className="tabular-nums !text-xs" onChange={event => setMaxTotalDraft(event.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`${baseId}-max-entries`} className="text-[11px] font-medium text-(--dsw-alias-label-primary)">{t('settingMemoryMaxEntries')}</label>
                      <Input id={`${baseId}-max-entries`} type="number" min={5} max={200} value={maxEntriesDraft} className="tabular-nums !text-xs" onChange={event => setMaxEntriesDraft(event.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`${baseId}-max-entry`} className="text-[11px] font-medium text-(--dsw-alias-label-primary)">{t('settingMemoryMaxEntryChars')}</label>
                      <Input id={`${baseId}-max-entry`} type="number" min={50} max={500} value={maxEntryDraft} className="tabular-nums !text-xs" onChange={event => setMaxEntryDraft(event.target.value)} />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    {limitsSource === 'override' && (
                      <Button type="button" size="sm" variant="ghost" disabled={updateMemory.isPending} onClick={handleResetLimits}>
                        {t('settingMainAgentMemoryLimitsReset')}
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="outline" disabled={updateMemory.isPending} onClick={handleSaveLimits}>
                      {t('settingMainAgentMemoryLimitsSave')}
                    </Button>
                  </div>
                </div>
              )}

              {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}

              {rawMode
                ? (
                    <div className="flex flex-col gap-2">
                      <textarea
                        id={`${baseId}-raw`}
                        rows={10}
                        value={effectiveRaw}
                        disabled={updateMemory.isPending}
                        onChange={event => setRawDraft(event.target.value)}
                        className="min-h-40 w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2.5 py-2 font-mono text-xs leading-5 text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <Button type="button" size="sm" variant="ghost" disabled={updateMemory.isPending || rawDraft === null} onClick={() => setRawDraft(null)}>
                          {t('settingDiscard')}
                        </Button>
                        <Button type="button" size="sm" variant="primary" disabled={updateMemory.isPending || rawDraft === null} onClick={handleSaveRaw}>
                          {t(updateMemory.isPending ? 'channelSaving' : 'settingSave')}
                        </Button>
                      </div>
                    </div>
                  )
                : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {MEMORY_SECTIONS.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSection(item.id)}
                              className={`cursor-pointer rounded-md border px-2 py-1 font-[inherit] text-[11px] leading-4 transition-colors ${section === item.id ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) font-medium text-(--dsw-alias-label-primary)' : 'border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-card-fill)'}`}
                            >
                              {t(item.label)}
                            </button>
                          ))}
                        </div>
                        <div className="flex min-w-52 flex-1 items-center gap-2">
                          <Input
                            value={content}
                            disabled={updateMemory.isPending}
                            maxLength={quota.maxEntryChars}
                            placeholder={t('settingMainAgentMemoryAddPlaceholder')}
                            className="min-w-0 flex-1 !text-xs"
                            onChange={event => setContent(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault()
                                handleAdd()
                              }
                            }}
                          />
                          <Button type="button" size="sm" variant="outline" disabled={updateMemory.isPending || !content.trim()} onClick={handleAdd}>
                            {t('settingMainAgentMemoryAdd')}
                          </Button>
                        </div>
                      </div>

                      {entries.length === 0
                        ? <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">{t('settingMainAgentMemoryEmpty')}</p>
                        : (
                            <ul className="m-0 flex list-none flex-col divide-y divide-(--dsw-alias-border-l3) rounded-lg border border-(--dsw-alias-border-l3) p-0">
                              {entries.map((entry) => {
                                const sectionMeta = MEMORY_SECTIONS.find(s => s.id === entry.section)
                                return (
                                  <li key={entry.id} className="flex items-start justify-between gap-2 px-3 py-2">
                                    <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
                                      <Tag tone="quiet">{sectionMeta ? t(sectionMeta.label) : entry.section}</Tag>
                                      <span className="min-w-0 flex-1 text-xs leading-5 break-words text-(--dsw-alias-label-primary)">{entry.content}</span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={updateMemory.isPending}
                                      aria-label={t('settingAdministratorsRemove', { name: entry.id })}
                                      onClick={() => handleDelete(entry.id)}
                                      className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-(--dsw-alias-label-tertiary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-state-error-primary)"
                                    >
                                      <IconCloseOutlineRegular size={12} />
                                    </button>
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                    </>
                  )}
            </>
          )}
        </div>
      </Modal>
    </>
  )
}

function MainAgentCard({
  agent,
  catalogue,
  catalogueFetching,
  catalogueError,
  onReloadCatalog,
  onSaved,
}: {
  agent: MainAgentItem
  catalogue?: GetApiSupermeshAgentModelCatalogResponse
  catalogueFetching: boolean
  catalogueError: string | null
  onReloadCatalog: () => void
  onSaved: () => void
}): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const client = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [name, setName] = useState(agent.name)
  const [description, setDescription] = useState(agent.description)
  const [persona, setPersona] = useState(agent.persona)
  const [receptionOverride, setReceptionOverride] = useState<ModelSelectionValue | null>(agent.modelOverrides?.reception ?? null)
  const [mainOverride, setMainOverride] = useState<ModelSelectionValue | null>(agent.modelOverrides?.orchestrator ?? null)
  const [error, setError] = useState<string | null>(null)

  const patchMutation = useMutation({
    mutationFn: (body: PatchApiSupermeshMainAgentidBody) =>
      patchApiSupermeshMainAgentId({ id: encodeURIComponent(agent.id) }, body),
    onSettled: () => client.invalidateQueries({ queryKey: keys.mainAgent }),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteApiSupermeshMainAgentId({ id: encodeURIComponent(agent.id) }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.mainAgent })
      void client.invalidateQueries({ queryKey: keys.channel })
    },
  })

  const openSession = async (role: 'reception' | 'orchestrator'): Promise<void> => {
    setError(null)
    try {
      const navigation = ctx.layout.beginNavigation()
      const res = await putApiSupermeshSessionOrchestrator({ mainAgentId: agent.id, role })
      if (!res?.sessionId)
        throw new Error(t('settingSaveFailed'))
      void client.invalidateQueries({ queryKey: keys.sessionRole })
      if (!navigation.aborted)
        ctx.uiWorkspace.openSession(res.sessionId as SessionId)
    }
    catch (err) {
      setError(err instanceof Error ? err.message : t('settingSaveFailed'))
    }
  }

  const handleSave = (): void => {
    if (!name.trim() || patchMutation.isPending)
      return
    setError(null)
    patchMutation.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        persona: persona.trim(),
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
        onError: (err: unknown) => setError(err instanceof Error ? err.message : t('settingSaveFailed')),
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
          </div>
          {agent.description && (
            <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{agent.description}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => void openSession('reception')}>
            {t('openReceptionSession')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void openSession('orchestrator')}>
            {t('openOrchestratorSession')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setName(agent.name)
              setDescription(agent.description)
              setPersona(agent.persona)
              setReceptionOverride(agent.modelOverrides?.reception ?? null)
              setMainOverride(agent.modelOverrides?.orchestrator ?? null)
              setEditing(prev => !prev)
              setError(null)
            }}
          >
            {t(editing ? 'settingCancel' : 'settingMainAgentEdit')}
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
        <div className="flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5">
          <div className="grid gap-3 @min-[540px]:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentName')}</span>
              <Input value={name} maxLength={60} className="!text-xs" onChange={e => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentDescLabel')}</span>
              <Input value={description} maxLength={400} placeholder={t('settingMainAgentDescPlaceholder')} className="!text-xs" onChange={e => setDescription(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentPersonaLabel')}</span>
            <textarea
              rows={2}
              maxLength={2000}
              value={persona}
              placeholder={t('settingMainAgentPersonaPlaceholder')}
              onChange={e => setPersona(e.target.value)}
              className="min-h-14 w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
            />
          </div>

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

      <MainAgentMemorySummary mainAgentId={agent.id} agentName={agent.name} />
    </li>
  )
}

export function MainAgents({ onNotice }: { onNotice: () => void }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const agents = useQuery({ queryKey: keys.mainAgent, queryFn: () => getApiSupermeshMainAgent() })
  const catalog = useQuery({ queryKey: keys.agentModelCatalog, queryFn: () => getApiSupermeshAgentModelCatalog() })
  const createMutation = useMutation({
    mutationFn: (body: { name: string, description?: string, persona?: string }) => postApiSupermeshMainAgent(body),
    onSettled: () => client.invalidateQueries({ queryKey: keys.mainAgent }),
  })

  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [persona, setPersona] = useState('')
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
      },
      {
        onSuccess: () => {
          setName('')
          setDescription('')
          setPersona('')
          setCreating(false)
          onNotice()
        },
        onError: (err: unknown) => setCreateError(err instanceof Error ? err.message : t('settingSaveFailed')),
      },
    )
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-labelledby={id}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0 flex-1">
          <h3 id={id} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgents')}</h3>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingMainAgentsDesc')}</p>
        </div>
        <Button size="sm" variant="outline" icon={<IconPlusOutlineRegular size={14} />} onClick={() => setCreating(prev => !prev)}>
          {t(creating ? 'settingCancel' : 'settingMainAgentAdd')}
        </Button>
      </header>

      {creating && (
        <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-4">
          <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingMainAgentCreateTitle')}</h4>
          <div className="grid gap-3 @min-[540px]:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--dsw-alias-label-secondary)">{t('settingMainAgentName')}</span>
              <Input value={name} maxLength={60} placeholder={t('settingMainAgentNamePlaceholder')} className="!text-xs" onChange={e => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--dsw-alias-label-secondary)">{t('settingMainAgentDescLabel')}</span>
              <Input value={description} maxLength={400} placeholder={t('settingMainAgentDescPlaceholder')} className="!text-xs" onChange={e => setDescription(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-(--dsw-alias-label-secondary)">{t('settingMainAgentPersonaLabel')}</span>
            <Input value={persona} maxLength={2000} placeholder={t('settingMainAgentPersonaPlaceholder')} className="!text-xs" onChange={e => setPersona(e.target.value)} />
          </div>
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
          {agents.data.map(agent => (
            <MainAgentCard
              key={agent.id}
              agent={agent}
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
