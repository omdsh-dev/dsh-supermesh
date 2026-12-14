import type {} from '@deepseek-ai/dsh-agent-preset-registry/remote'
import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'
import type {} from '@deepseek-ai/dsh-api-gateway/client'
import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ClientContext } from '@/client/types/context'
import type { InternalRolePreset } from '@/client/ui/agent-preset/presets'
import type { SessionRole } from '@/client/ui/session-role/role'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { IconAgentPresetOutlineRegular, IconChevronDownOutlineRegular, IconWarningOutlineRegular, Menu, Tag, Toast } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getApiSupermeshSessionRole } from '@/client/apis'
import { AgentIcon, GitForkIcon, Layers2Icon, UsersRoundIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { fallbackPreset, isInternalPreset, reconcileBlankSessionPreset, resolveSeatPresentation, selectablePresets } from '@/client/ui/agent-preset/presets'
import { resolveSessionRole, sessionRoleCopy } from '@/client/ui/session-role/role'

const REFUSAL_HOLD_MS = 8000

const BUILT_IN_COPY = {
  standard: { name: 'presetStandardName', description: 'presetStandardDescription' },
  ptc: { name: 'presetPtcName', description: 'presetPtcDescription' },
  minimal: { name: 'presetMinimalName', description: 'presetMinimalDescription' },
  cordis: { name: 'presetCordisName', description: 'presetCordisDescription' },
} as const

type PresetCopyKey = 'presetStandardName' | 'presetStandardDescription' | 'presetPtcName' | 'presetPtcDescription' | 'presetMinimalName' | 'presetMinimalDescription' | 'presetCordisName' | 'presetCordisDescription'

function presetText(preset: AgentPresetRow, t: (key: PresetCopyKey) => string): { name: string, description?: string } {
  const copy: { name: PresetCopyKey, description: PresetCopyKey } | undefined = preset.name === undefined ? BUILT_IN_COPY[preset.id as keyof typeof BUILT_IN_COPY] : undefined
  if (copy !== undefined)
    return { name: t(copy.name), description: t(copy.description) }
  return { name: preset.name ?? preset.id, ...(preset.description === undefined ? {} : { description: preset.description }) }
}

function RoleGlyph({ role }: { role: SessionRole }) {
  if (role === 'orchestrator')
    return <GitForkIcon width={14} height={14} className="shrink-0" />
  if (role === 'manager')
    return <Layers2Icon width={14} height={14} className="shrink-0" />
  if (role === 'supervisor')
    return <UsersRoundIcon width={14} height={14} className="shrink-0" />
  return <AgentIcon width={14} height={14} className="shrink-0" />
}

export interface PresetSeatState {
  readonly options: readonly AgentPresetRow[]
  readonly current: string
  readonly lockedPreset: InternalRolePreset | null
  readonly busy: boolean
  readonly error: string | null
}

export interface PresetSeatInjected {
  hooks: {
    presetSeat: ObservableSnapshot<PresetSeatState>
  }
  load: () => Promise<void>
  select: (id: string) => void
  dismiss: () => void
}

export class PresetSeatController {
  readonly store = createSnapshotStore<PresetSeatState>({ options: [], current: '', lockedPreset: null, busy: false, error: null })
  private staged: string | undefined
  private generation = 0

  constructor(private readonly ctx: ClientContext, private readonly developerTools: ObservableSnapshot<boolean>) {}

  async load(): Promise<void> {
    const generation = ++this.generation
    const result = await this.ctx.remote.agentPresets.list()
    if (generation !== this.generation)
      return
    if (!result.ok) {
      this.set({ error: result.error.message })
      return
    }
    const options = selectablePresets(result.value.presets, this.developerTools.getSnapshot())
    if (this.staged !== undefined && !options.some(preset => preset.id === this.staged))
      this.staged = undefined
    const actual = presetOf(this.mainBlankSession())
    if (isInternalPreset(actual)) {
      this.staged = undefined
      this.set({ options, current: actual, lockedPreset: actual, error: null })
      return
    }
    this.set({ options, current: this.staged ?? actual ?? fallbackPreset(options), lockedPreset: null, error: null })
    this.reconcile()
  }

  select(id: string): void {
    if (this.store.getSnapshot().busy || isInternalPreset(presetOf(this.mainBlankSession())) || !this.store.getSnapshot().options.some(preset => preset.id === id))
      return
    this.staged = id
    this.set({ current: id, lockedPreset: null, error: null })
    void this.apply()
  }

  reconcile(): void {
    const state = this.store.getSnapshot()
    const session = this.mainBlankSession()
    const actual = presetOf(session)
    const decision = reconcileBlankSessionPreset({
      blank: Boolean(session?.blank),
      actual,
      options: state.options,
      staged: this.staged,
      current: state.current,
    })
    if (decision.kind === 'locked') {
      this.staged = undefined
      if (state.lockedPreset !== decision.preset || state.current !== decision.preset)
        this.set({ lockedPreset: decision.preset, current: decision.preset })
      return
    }
    if (decision.kind === 'apply') {
      if (state.lockedPreset !== null)
        this.set({ lockedPreset: null })
      void this.apply()
      return
    }
    if (decision.kind === 'reconcile') {
      if (state.lockedPreset !== null)
        this.set({ lockedPreset: null })
      this.select(decision.preset)
      return
    }
    if (decision.kind === 'sync') {
      this.set({ lockedPreset: null, current: decision.preset })
      return
    }
    if (state.lockedPreset !== null)
      this.set({ lockedPreset: null })
  }

  dismiss(): void {
    if (this.store.getSnapshot().error !== null)
      this.set({ error: null })
  }

  private set(patch: Partial<PresetSeatState>): void {
    this.store.set({ ...this.store.getSnapshot(), ...patch })
  }

  private mainBlankSession(): SessionSummary | undefined {
    return Object.values(this.ctx.sessions.list.getSnapshot().byId)
      .find(session => session.blank && (session.retainedBy.mainView ?? 0) > 0)
  }

  private async apply(): Promise<void> {
    const staged = this.staged
    if (staged === undefined || this.store.getSnapshot().busy)
      return
    const session = this.mainBlankSession()
    if (!session)
      return
    const actual = presetOf(session)
    if (isInternalPreset(actual)) {
      this.staged = undefined
      this.set({ lockedPreset: actual, current: actual })
      return
    }
    if (actual === staged) {
      this.staged = undefined
      return
    }
    this.set({ busy: true, error: null })
    const result = await this.ctx.remote.agentPresets.select(session.id, staged)
    if (result.ok) {
      this.staged = undefined
      this.set({ busy: false, current: result.value })
      return
    }
    this.staged = undefined
    this.set({ busy: false, error: result.error.message, current: presetOf(session) ?? fallbackPreset(this.store.getSnapshot().options) })
  }
}

export type PresetSeatProps = PropsRuntime<'conversation.hero.agentPreset'> & PropsLocale<'dshSupermesh'> & InjectFace<PresetSeatInjected>

export function PresetSeat({ sessionId, useSessions, useSessionRetainInfo, load, select, dismiss, usePresetSeat, t }: PresetSeatProps) {
  const main = useSessionRetainInfo(info => sessionId === undefined || (info?.retainedBy.mainView ?? 0) > 0)
  const sessionPreset = useSessions(snapshot => sessionId === undefined ? undefined : presetOf(snapshot.byId[sessionId]))
  const roles = useQuery({
    queryKey: keys.sessionRole,
    queryFn: () => getApiSupermeshSessionRole(),
    enabled: main && sessionId !== undefined,
  })
  const state = usePresetSeat(snapshot => snapshot)
  const [open, setOpen] = useState(false)

  // keep:effect Load the host agent preset roster when the hero seat becomes active in the main view.
  useEffect(() => {
    if (main)
      void load()
  }, [main, load])

  if (!main)
    return null

  const sessionRole = resolveSessionRole(sessionId, roles.data?.sessions, sessionPreset)
  const presentation = resolveSeatPresentation({
    sessionPreset,
    lockedPreset: state.lockedPreset,
    sessionRole,
    options: state.options,
    current: state.current,
  })

  if (presentation.kind === 'hidden')
    return null

  if (presentation.kind === 'readonly') {
    const copy = sessionRoleCopy(presentation.role)
    return (
      <span
        className="inline-flex min-h-7 max-w-60 min-w-0 items-center gap-1.5 px-1.5 text-[13px] leading-5 font-medium whitespace-nowrap text-(--dsw-alias-label-secondary)"
        title={t(copy.hintKey)}
      >
        <RoleGlyph role={presentation.role} />
        <Tag tone={copy.tone}>{t(copy.labelKey)}</Tag>
      </span>
    )
  }

  const chosenText = presetText(presentation.chosen, t)

  return (
    <>
      <Menu
        open={open && state.options.length > 0}
        onClose={() => { setOpen(false) }}
        items={state.options.map((option) => {
          const text = presetText(option, t)
          return {
            id: option.id,
            label: (
              <span className="flex max-w-70 flex-col gap-0.5">
                <span className="text-[13px] leading-5 text-(--dsw-alias-label-primary)">{text.name}</span>
                <span className="whitespace-normal text-xs leading-4 text-(--dsw-alias-label-caption)">{text.description ?? t('presetNoDescription')}</span>
              </span>
            ),
          }
        })}
        selectedId={state.current}
        onSelect={(id) => {
          setOpen(false)
          select(id)
        }}
        align="start"
        portal
        className="min-w-13.5 max-w-full"
        anchor={(
          <button
            type="button"
            className="inline-flex min-h-7 max-w-60 min-w-0 cursor-pointer items-center gap-1 rounded-(--dsw-radius-sm) border-0 bg-transparent px-2 text-[13px] leading-5 font-medium whitespace-nowrap text-(--dsw-alias-label-primary) hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-quaternary)"
            aria-haspopup="menu"
            aria-expanded={open && state.options.length > 0}
            title={state.error ?? t('presetHint')}
            disabled={state.busy || state.options.length === 0}
            onClick={() => { setOpen(value => !value) }}
          >
            <IconAgentPresetOutlineRegular size={16} className="shrink-0 text-(--dsw-alias-label-primary)" />
            <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{chosenText.name}</span>
            <IconChevronDownOutlineRegular size={14} className="shrink-0 text-(--dsw-alias-label-caption)" />
          </button>
        )}
      />
      {state.error !== null && (
        <Toast
          key={state.error}
          text={t('presetSwitchFailed', { reason: state.error })}
          icon={<IconWarningOutlineRegular size={16} />}
          holdMs={REFUSAL_HOLD_MS}
          anchor={document.querySelector<HTMLElement>('[data-composer-card]')}
          onDone={dismiss}
        />
      )}
    </>
  )
}

function presetOf(session: Pick<SessionSummary, 'projectionValues'> | undefined): string | undefined {
  const value = session?.projectionValues?.agentPreset
  return typeof value === 'string' ? value : undefined
}
