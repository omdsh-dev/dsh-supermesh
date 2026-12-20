import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { RuntimeSettings } from '@/client/store/setting'
import type { AutoAcceptRule, InferredMode, SourceAdmissionConfigs } from '@/types/admission'
import {
  IconAgentPresetOutlineRegular,
  IconBranchOutlineRegular,
  IconContextInjectionOutlineRegular,
  IconNewChatOutlineRegular,
  IconSettingsOutlineRegular,
  IconSlidersTwoOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Case, Switch } from 'react-if-lite'
import { getApiSupermeshSetting, patchApiSupermeshSetting } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Admission } from '@/client/pages/setting/components/admission'
import { Agents } from '@/client/pages/setting/components/agents'
import { General } from '@/client/pages/setting/components/general'
import { MainAgents } from '@/client/pages/setting/components/main-agents'
import { Projects } from '@/client/pages/setting/components/projects'
import { Runtime } from '@/client/pages/setting/components/runtime'
import { administratorSignature, GROUPS, LIMITS } from '@/client/store/setting'

export type SettingNotice = 'saved' | 'refreshed' | 'project'
type Failed = 'general' | 'admission' | 'runtime'

const NUMERIC = ['maxWorkers', 'humanReservedSlots', 'backgroundLimitMinutes', 'autoMerge', 'autoMergeMaxLines', 'autoArchiveWorkers', 'deliveryMaxAttempts', 'deliveryRetryCeilingSeconds', 'memoryMaxTotalChars', 'memoryMaxEntries', 'memoryMaxEntryChars'] as const

function toRuntime(value: {
  administrators: string[]
  admission?: SourceAdmissionConfigs
  autoAcceptRules?: AutoAcceptRule[]
  inferred: InferredMode
  maxWorkers: number
  humanReservedSlots: number
  backgroundLimitMinutes: number
  autoMerge: boolean
  autoMergeMaxLines: number
  autoArchiveWorkers: boolean
  deliveryMaxAttempts: number
  deliveryRetryCeilingSeconds: number
  memoryLimits?: { maxTotalChars: number, maxEntries: number, maxEntryChars: number }
}): RuntimeSettings {
  const { administrators, admission, autoAcceptRules, inferred, maxWorkers, humanReservedSlots, backgroundLimitMinutes, autoMerge, autoMergeMaxLines, autoArchiveWorkers, deliveryMaxAttempts, deliveryRetryCeilingSeconds, memoryLimits } = value
  return {
    administrators,
    admission: admission ?? {},
    autoAcceptRules: autoAcceptRules ?? [],
    inferred,
    maxWorkers,
    humanReservedSlots,
    backgroundLimitMinutes,
    autoMerge,
    autoMergeMaxLines,
    autoArchiveWorkers,
    deliveryMaxAttempts,
    deliveryRetryCeilingSeconds,
    memoryMaxTotalChars: memoryLimits?.maxTotalChars ?? 8000,
    memoryMaxEntries: memoryLimits?.maxEntries ?? 40,
    memoryMaxEntryChars: memoryLimits?.maxEntryChars ?? 200,
  }
}

function sameSettings(left: RuntimeSettings, right: RuntimeSettings): boolean {
  return administratorSignature(left.administrators) === administratorSignature(right.administrators)
    && left.inferred === right.inferred
    && JSON.stringify(left.admission) === JSON.stringify(right.admission)
    && JSON.stringify(left.autoAcceptRules) === JSON.stringify(right.autoAcceptRules)
    && NUMERIC.every(key => left[key] === right[key])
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
    onSettled: () => client.invalidateQueries({ queryKey: keys.setting }),
  })
  const baseline = setting.data ? toRuntime(setting.data) : null
  const [draft, setDraft] = useState<RuntimeSettings | null>(null)
  const [notice, setNotice] = useState<SettingNotice | null>(null)
  const [failed, setFailed] = useState<Failed | null>(null)
  const previous = useRef<RuntimeSettings | null>(null)
  // keep:effect Follow the refreshed server baseline while the local draft is untouched.
  useEffect(() => {
    if (!baseline)
      return
    const before = previous.current
    previous.current = baseline
    setDraft(current => current === null || before === null || sameSettings(current, before) ? { ...baseline } : current)
  }, [baseline])
  // keep:effect Clear the transient notice when the section changes.
  useEffect(() => {
    setNotice(null)
    setFailed(null)
  }, [activeSection])
  const change = (patch: Partial<RuntimeSettings>): void => {
    setDraft(current => current && { ...current, ...patch, ...(patch.autoMerge === false && !numbersValid({ ...current, ...patch, autoMergeMaxLines: current.autoMergeMaxLines }) ? { autoMergeMaxLines: baseline?.autoMergeMaxLines ?? current.autoMergeMaxLines } : {}) })
    setNotice(null)
    setFailed(null)
  }
  const discard = (section: 'general' | 'admission' | 'runtime'): void => {
    if (!baseline)
      return
    setDraft(current => current && (section === 'general'
      ? { ...current, administrators: [...baseline.administrators], inferred: baseline.inferred, autoArchiveWorkers: baseline.autoArchiveWorkers }
      : section === 'admission'
        ? { ...current, admission: structuredClone(baseline.admission), autoAcceptRules: structuredClone(baseline.autoAcceptRules) }
        : { ...current, ...Object.fromEntries(GROUPS.runtime.map(key => [key, baseline[key]])) }))
    setNotice(null)
    setFailed(null)
  }
  const save = async (patch: PatchApiSupermeshSettingBody, section: Failed): Promise<void> => {
    setNotice(null)
    setFailed(null)
    try {
      await saveSetting.mutateAsync(patch)
      setNotice('saved')
    }
    catch {
      setFailed(section)
    }
  }
  const generalDirty = draft !== null && baseline !== null && (administratorSignature(draft.administrators) !== administratorSignature(baseline.administrators) || draft.inferred !== baseline.inferred || draft.autoArchiveWorkers !== baseline.autoArchiveWorkers)
  const admissionDirty = draft !== null && baseline !== null && (JSON.stringify(draft.admission) !== JSON.stringify(baseline.admission) || JSON.stringify(draft.autoAcceptRules) !== JSON.stringify(baseline.autoAcceptRules))
  const runtimeDirty = draft !== null && baseline !== null && GROUPS.runtime.some(key => draft[key] !== baseline[key])
  const id = useId()
  const notices = { saved: 'settingSaved', refreshed: 'settingRefreshed', project: 'settingProjectSaved' } as const
  const sections = [
    { value: 'general', label: 'settingGeneral', icon: IconSettingsOutlineRegular },
    { value: 'admission', label: 'settingAdmission', icon: IconContextInjectionOutlineRegular },
    { value: 'mainAgents', label: 'settingMainAgents', icon: IconNewChatOutlineRegular },
    { value: 'projects', label: 'settingProjects', icon: IconBranchOutlineRegular },
    { value: 'agents', label: 'settingAgents', icon: IconAgentPresetOutlineRegular },
    { value: 'runtime', label: 'settingRuntime', icon: IconSlidersTwoOutlineRegular },
  ] as const
  const dirty = { general: generalDirty, admission: admissionDirty, mainAgents: false, projects: false, agents: false, runtime: runtimeDirty }

  let content: ReactNode
  if (activeSection === 'projects') {
    content = <Projects onNotice={setNotice} />
  }
  else if (activeSection === 'agents') {
    content = <Agents onNotice={() => setNotice('saved')} />
  }
  else if (activeSection === 'mainAgents') {
    content = <MainAgents onNotice={() => setNotice('saved')} />
  }
  else if (setting.error) {
    content = <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{setting.error.message || '设置加载失败'}</p>
  }
  else if (!draft || !baseline) {
    content = <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">正在载入设置…</p>
  }
  else {
    content = (
      <Switch value={activeSection}>
        <Case cond="general"><General value={draft} baseline={baseline} pending={saveSetting.isPending} failed={failed === 'general'} onChange={change} onDiscard={() => discard('general')} onSave={patch => save(patch, 'general')} /></Case>
        <Case cond="admission"><Admission value={draft} baseline={baseline} pending={saveSetting.isPending} failed={failed === 'admission'} onChange={change} onDiscard={() => discard('admission')} onSave={patch => save(patch, 'admission')} /></Case>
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
