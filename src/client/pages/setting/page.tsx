import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { RuntimeSettings } from '@/client/store/setting'
import type { InferredMode } from '@/types/admission'
import type { WorktreeHooksConfig } from '@/types/worktree-hooks'
import {
  IconAgentPresetOutlineRegular,
  IconBranchOutlineRegular,
  IconNewChatOutlineRegular,
  IconSettingsOutlineRegular,
  IconSlidersTwoOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { Case, Switch } from 'react-if-lite'
import { getApiSupermeshSetting, patchApiSupermeshSetting } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Project } from '@/client/pages/project/page'
import { Agents } from '@/client/pages/setting/components/agents'
import { General } from '@/client/pages/setting/components/general'
import { MainAgents } from '@/client/pages/setting/components/main-agents'
import { Runtime } from '@/client/pages/setting/components/runtime'
import { administratorSignature, GROUPS, LIMITS } from '@/client/store/setting'
import { DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS } from '@/types/worktree-hooks'

export type SettingNotice = 'saved' | 'refreshed'
type EditableSection = 'general' | 'runtime'

function toRuntime(value: {
  administrators: string[]
  inferred: InferredMode
  publicBaseUrl?: string | null
  reposBaseDir?: string | null
  maxWorkers: number
  humanReservedSlots: number
  backgroundLimitMinutes: number
  autoMerge: boolean
  autoMergeMaxLines: number
  uiVideoDemo: boolean
  autoArchiveWorkers: boolean
  deliveryMaxAttempts: number
  deliveryRetryCeilingSeconds: number
  memoryLimits?: { maxTotalChars: number, maxEntries: number, maxEntryChars: number }
  worktreeHooks?: WorktreeHooksConfig
}): RuntimeSettings {
  const { administrators, inferred, publicBaseUrl, reposBaseDir, maxWorkers, humanReservedSlots, backgroundLimitMinutes, autoMerge, autoMergeMaxLines, uiVideoDemo, autoArchiveWorkers, deliveryMaxAttempts, deliveryRetryCeilingSeconds, memoryLimits, worktreeHooks } = value
  return {
    administrators,
    inferred,
    publicBaseUrl: publicBaseUrl ?? '',
    reposBaseDir: reposBaseDir ?? '',
    maxWorkers,
    humanReservedSlots,
    backgroundLimitMinutes,
    autoMerge,
    autoMergeMaxLines,
    uiVideoDemo,
    autoArchiveWorkers,
    deliveryMaxAttempts,
    deliveryRetryCeilingSeconds,
    memoryMaxTotalChars: memoryLimits?.maxTotalChars ?? 8000,
    memoryMaxEntries: memoryLimits?.maxEntries ?? 40,
    memoryMaxEntryChars: memoryLimits?.maxEntryChars ?? 500,
    worktreeStartCommand: worktreeHooks?.start?.command ?? '',
    worktreeStartTimeoutSeconds: worktreeHooks?.start?.timeoutSeconds ?? DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
    worktreeEndCommand: worktreeHooks?.end?.command ?? '',
    worktreeEndTimeoutSeconds: worktreeHooks?.end?.timeoutSeconds ?? DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
    worktreeEndOnlyWhenChanged: worktreeHooks?.end?.onlyWhenChanged ?? true,
    worktreeEndOnFailure: worktreeHooks?.end?.onFailure ?? 'keep',
  }
}

function numbersValid(value: RuntimeSettings): boolean {
  return Object.entries(LIMITS).every(([key, limits]) => {
    const current = value[key as keyof typeof LIMITS]
    return Number.isInteger(current) && current >= limits.min && current <= limits.max
  })
}

export function Setting(): ReactNode {
  const { t } = useTranslation()
  const activeSection = useStore(state => state.setting.section)
  const { setSettingSection } = useActions()
  const setting = useQuery({ queryKey: keys.setting, queryFn: () => getApiSupermeshSetting() })
  const client = useQueryClient()
  const saveSetting = useMutation({
    mutationFn: (input: PatchApiSupermeshSettingBody) => patchApiSupermeshSetting(input),
    onSettled: (_, __, input) => Promise.all([
      client.invalidateQueries({ queryKey: keys.setting }),
      input.memoryLimits && client.invalidateQueries({ queryKey: keys.mainAgent }),
      (input.maxWorkers !== undefined || input.humanReservedSlots !== undefined || input.publicBaseUrl !== undefined) && client.invalidateQueries({ queryKey: keys.ticket }),
    ]),
  })
  const baseline = setting.data ? toRuntime(setting.data) : null
  const [changes, setChanges] = useState<Partial<Record<EditableSection, Partial<RuntimeSettings>>>>({})
  const draft = baseline && { ...baseline, ...changes.general, ...changes.runtime }
  const [notice, setNotice] = useState<SettingNotice | null>(null)
  const [failed, setFailed] = useState<EditableSection | null>(null)
  // keep:effect Clear the transient notice when the section changes.
  useEffect(() => {
    setNotice(null)
    setFailed(null)
  }, [activeSection])
  const change = (patch: Partial<RuntimeSettings>): void => {
    if (!baseline || !draft || (activeSection !== 'general' && activeSection !== 'runtime'))
      return
    setChanges((current) => {
      const next = { ...current[activeSection], ...patch }
      if (patch.autoMerge === false && !numbersValid({ ...draft, ...patch, autoMergeMaxLines: draft.autoMergeMaxLines }))
        delete next.autoMergeMaxLines
      if (next.administrators && administratorSignature(next.administrators) === administratorSignature(baseline.administrators))
        delete next.administrators
      for (const key of Object.keys(next) as (keyof RuntimeSettings)[]) {
        if (next[key] === baseline[key])
          delete next[key]
      }
      return { ...current, [activeSection]: next }
    })
    setNotice(null)
    setFailed(null)
  }
  const discard = (section: EditableSection): void => {
    setChanges(current => ({ ...current, [section]: undefined }))
    setNotice(null)
    setFailed(null)
  }
  const save = async (patch: PatchApiSupermeshSettingBody, section: EditableSection): Promise<void> => {
    setNotice(null)
    setFailed(null)
    try {
      await saveSetting.mutateAsync(patch)
      discard(section)
      setNotice('saved')
    }
    catch {
      setFailed(section)
    }
  }
  const generalDirty = draft !== null && baseline !== null && (
    administratorSignature(draft.administrators) !== administratorSignature(baseline.administrators)
    || draft.inferred !== baseline.inferred
    || draft.publicBaseUrl.trim() !== baseline.publicBaseUrl.trim()
    || draft.reposBaseDir.trim() !== baseline.reposBaseDir.trim()
    || draft.autoArchiveWorkers !== baseline.autoArchiveWorkers
  )
  const runtimeDirty = draft !== null && baseline !== null && GROUPS.runtime.some(key => draft[key] !== baseline[key])
  const id = useId()
  const notices = { saved: 'settingSaved', refreshed: 'settingRefreshed' } as const
  const sections = [
    { value: 'general', label: 'settingGeneral', icon: IconSettingsOutlineRegular },
    { value: 'mainAgents', label: 'settingMainAgents', icon: IconNewChatOutlineRegular },
    { value: 'projects', label: 'settingProjects', icon: IconBranchOutlineRegular },
    { value: 'agents', label: 'settingAgents', icon: IconAgentPresetOutlineRegular },
    { value: 'runtime', label: 'settingRuntime', icon: IconSlidersTwoOutlineRegular },
  ] as const
  const dirty = { general: generalDirty, mainAgents: false, projects: false, agents: false, runtime: runtimeDirty }

  let content: ReactNode
  if (activeSection === 'agents') {
    content = <Agents onNotice={() => setNotice('saved')} />
  }
  else if (activeSection === 'mainAgents') {
    content = <MainAgents onNotice={() => setNotice('saved')} />
  }
  else if (activeSection === 'projects') {
    content = <Project />
  }
  else if (setting.error) {
    content = <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{setting.error.message || t('settingSaveFailed')}</p>
  }
  else if (!draft || !baseline) {
    content = <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>
  }
  else {
    content = (
      <Switch value={activeSection}>
        <Case cond="general"><General value={draft} baseline={baseline} defaultReposBaseDir={setting.data?.defaultReposBaseDir} pending={saveSetting.isPending} failed={failed === 'general'} onChange={change} onDiscard={() => discard('general')} onSave={patch => save(patch, 'general')} /></Case>
        <Case cond="runtime"><Runtime value={draft} baseline={baseline} pending={saveSetting.isPending} failed={failed === 'runtime'} onChange={change} onDiscard={() => discard('runtime')} onSave={patch => save(patch, 'runtime')} /></Case>
      </Switch>
    )
  }

  return (
    <section className="@container flex min-w-0 flex-col gap-5 pb-10" aria-label={t('tabSettings')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-base font-medium text-(--dsw-alias-label-primary)">{t('tabSettings')}</h2>
          <p className="m-0 mt-1 text-[13px] leading-5 text-(--dsw-alias-label-secondary)">{t('settingDescription')}</p>
        </div>
      </header>
      <div className="grid min-w-0 gap-5 @min-[740px]:grid-cols-[172px_minmax(0,1fr)] @min-[940px]:gap-6">
        <aside className="self-start @min-[740px]:sticky @min-[740px]:top-4">
          <nav aria-label={t('settingNavigation')} className="flex flex-wrap gap-1 rounded-xl bg-(--dsw-alias-card-fill) p-1 @min-[740px]:flex-col @min-[740px]:bg-transparent @min-[740px]:p-0">
            {sections.map(section => (
              <button
                key={section.value}
                id={`${id}-${section.value}`}
                type="button"
                aria-current={activeSection === section.value ? 'page' : undefined}
                aria-controls={`${id}-content`}
                onClick={() => setSettingSection(section.value)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border-0 px-3 py-2 text-left font-[inherit] text-[13px] leading-5 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${activeSection === section.value ? 'bg-(--dsw-alias-card-fill) font-medium text-(--dsw-alias-label-primary)' : 'bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-card-fill)'}`}
              >
                <section.icon size={16} />
                <span className="truncate">{t(section.label)}</span>
                {dirty[section.value] && <span className="ml-auto size-1.5 rounded-full bg-(--dsw-alias-state-business-primary)" aria-label={t('settingUnsaved')} />}
              </button>
            ))}
          </nav>
        </aside>
        <div id={`${id}-content`} role="region" aria-labelledby={`${id}-${activeSection}`} className="flex min-w-0 flex-col gap-3">
          {content}
          {notice && !failed && (
            <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(notices[notice])}</p>
          )}
        </div>
      </div>
    </section>
  )
}
