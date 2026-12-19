import type { ReactNode } from 'react'
import type { PutApiSupermeshMainAgentidMemoryBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import { Button, IconCloseOutlineRegular, Input, Modal, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { getApiSupermeshMainAgentIdMemory, putApiSupermeshMainAgentIdMemory } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'

type MemorySection = 'facts' | 'people' | 'groups' | 'decisions'

const MEMORY_SECTIONS: readonly { id: MemorySection, label: DshSupermeshKey }[] = [
  { id: 'facts', label: 'settingMainAgentMemorySectionFacts' },
  { id: 'people', label: 'settingMainAgentMemorySectionPeople' },
  { id: 'groups', label: 'settingMainAgentMemorySectionGroups' },
  { id: 'decisions', label: 'settingMainAgentMemorySectionDecisions' },
]

export function MainAgentMemorySummary({ mainAgentId, agentName }: {
  mainAgentId: string
  agentName: string
}): ReactNode {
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
    updateMemory.mutate(
      {
        limits: {
          maxTotalChars: Number(maxTotalDraft),
          maxEntries: Number(maxEntriesDraft),
          maxEntryChars: Number(maxEntryDraft),
        },
      },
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--dsw-alias-border-l3) pt-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingMainAgentMemoryTitle')}</span>
          <Tag tone="info">{t('settingAgentMaintainedBadge')}</Tag>
          {quota && (
            <span className="text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums">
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
        <Button type="button" size="sm" variant="ghost" onClick={openModal}>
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
                <div className="flex flex-col gap-2.5 border-y border-(--dsw-alias-border-l3) py-3">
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
