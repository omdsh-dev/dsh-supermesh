import type { ReactNode } from 'react'
import type {
  ProjectWorktreeHookMode,
  ProjectWorktreeHooksOverride,
  WorktreeEndHookRule,
  WorktreeHookFailurePolicy,
  WorktreeHookRule,
  WorktreeHooksConfig,
} from '@/types/worktree-hooks'
import { Input, SegmentedControl, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { InlineChoiceMenu } from '@/client/components/inline-choice-menu'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
  MAX_WORKTREE_HOOK_COMMAND_LENGTH,
  MAX_WORKTREE_HOOK_TIMEOUT_SECONDS,
  MIN_WORKTREE_HOOK_TIMEOUT_SECONDS,
} from '@/types/worktree-hooks'

export interface WorktreeHooksDraft {
  startCommand: string
  startTimeoutSeconds: string
  endCommand: string
  endTimeoutSeconds: string
  endOnlyWhenChanged: boolean
  endOnFailure: WorktreeHookFailurePolicy
}

export function toWorktreeHooksDraft(config?: WorktreeHooksConfig | null): WorktreeHooksDraft {
  return {
    startCommand: config?.start?.command ?? '',
    startTimeoutSeconds: String(config?.start?.timeoutSeconds ?? DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS),
    endCommand: config?.end?.command ?? '',
    endTimeoutSeconds: String(config?.end?.timeoutSeconds ?? DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS),
    endOnlyWhenChanged: config?.end?.onlyWhenChanged ?? true,
    endOnFailure: config?.end?.onFailure ?? 'keep',
  }
}

export function isWorktreeHookTimeoutValid(raw: string, required: boolean): boolean {
  const trimmed = raw.trim()
  if (!trimmed)
    return !required
  if (!/^\d+$/.test(trimmed))
    return false
  const num = Number(trimmed)
  return Number.isInteger(num) && num >= MIN_WORKTREE_HOOK_TIMEOUT_SECONDS && num <= MAX_WORKTREE_HOOK_TIMEOUT_SECONDS
}

export function isWorktreeHooksDraftValid(draft: WorktreeHooksDraft): boolean {
  const startCmd = draft.startCommand.trim()
  const endCmd = draft.endCommand.trim()
  if (startCmd.length > MAX_WORKTREE_HOOK_COMMAND_LENGTH || endCmd.length > MAX_WORKTREE_HOOK_COMMAND_LENGTH)
    return false
  return isWorktreeHookTimeoutValid(draft.startTimeoutSeconds, Boolean(startCmd))
    && isWorktreeHookTimeoutValid(draft.endTimeoutSeconds, Boolean(endCmd))
}

export function fromWorktreeHooksDraft(draft: WorktreeHooksDraft): WorktreeHooksConfig {
  const startCmd = draft.startCommand.trim()
  const endCmd = draft.endCommand.trim()
  const start: WorktreeHookRule | null = startCmd
    ? {
        command: startCmd,
        timeoutSeconds: Number(draft.startTimeoutSeconds.trim()) || DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
      }
    : null
  const end: WorktreeEndHookRule | null = endCmd
    ? {
        command: endCmd,
        timeoutSeconds: Number(draft.endTimeoutSeconds.trim()) || DEFAULT_WORKTREE_HOOK_TIMEOUT_SECONDS,
        onlyWhenChanged: draft.endOnlyWhenChanged,
        onFailure: draft.endOnFailure,
      }
    : null
  return { start, end }
}

export function toProjectHooksDraft(override?: ProjectWorktreeHooksOverride | null): {
  mode: ProjectWorktreeHookMode
  hooks: WorktreeHooksDraft
} {
  if (!override || override.mode === 'inherit')
    return { mode: 'inherit', hooks: toWorktreeHooksDraft(null) }
  if (override.mode === 'disabled')
    return { mode: 'disabled', hooks: toWorktreeHooksDraft(null) }
  return {
    mode: 'override',
    hooks: toWorktreeHooksDraft({ start: override.start ?? null, end: override.end ?? null }),
  }
}

export function fromProjectHooksDraft(mode: ProjectWorktreeHookMode, hooks: WorktreeHooksDraft): ProjectWorktreeHooksOverride | null {
  if (mode === 'inherit')
    return null
  if (mode === 'disabled')
    return { mode: 'disabled' }
  const normalized = fromWorktreeHooksDraft(hooks)
  return {
    mode: 'override',
    start: normalized.start,
    end: normalized.end,
  }
}

export function WorktreeHooksFields({
  value,
  disabled,
  onChange,
}: {
  value: WorktreeHooksDraft
  disabled: boolean
  onChange: (patch: Partial<WorktreeHooksDraft>) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const startTimeoutInvalid = !isWorktreeHookTimeoutValid(value.startTimeoutSeconds, Boolean(value.startCommand.trim()))
  const endTimeoutInvalid = !isWorktreeHookTimeoutValid(value.endTimeoutSeconds, Boolean(value.endCommand.trim()))

  const failureOptions: readonly { id: WorktreeHookFailurePolicy, label: string }[] = [
    { id: 'keep', label: t('settingWorktreeHookFailureKeep') },
    { id: 'continue', label: t('settingWorktreeHookFailureContinue') },
  ]

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2.5 @min-[540px]:grid-cols-[minmax(0,1fr)_8rem]">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-start-cmd`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
            {t('settingWorktreeHookStartCommand')}
          </label>
          <Input
            id={`${id}-start-cmd`}
            value={value.startCommand}
            disabled={disabled}
            maxLength={MAX_WORKTREE_HOOK_COMMAND_LENGTH}
            placeholder={t('settingWorktreeHookStartPlaceholder')}
            className="font-mono !text-xs"
            onChange={event => onChange({ startCommand: event.currentTarget.value })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-start-timeout`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
            {t('settingWorktreeHookTimeout')}
          </label>
          <Input
            id={`${id}-start-timeout`}
            type="number"
            min={MIN_WORKTREE_HOOK_TIMEOUT_SECONDS}
            max={MAX_WORKTREE_HOOK_TIMEOUT_SECONDS}
            value={value.startTimeoutSeconds}
            disabled={disabled}
            aria-invalid={startTimeoutInvalid}
            className="tabular-nums !text-xs"
            onChange={event => onChange({ startTimeoutSeconds: event.currentTarget.value })}
          />
        </div>
      </div>

      <div className="grid gap-2.5 @min-[540px]:grid-cols-[minmax(0,1fr)_8rem]">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-end-cmd`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
            {t('settingWorktreeHookEndCommand')}
          </label>
          <Input
            id={`${id}-end-cmd`}
            value={value.endCommand}
            disabled={disabled}
            maxLength={MAX_WORKTREE_HOOK_COMMAND_LENGTH}
            placeholder={t('settingWorktreeHookEndPlaceholder')}
            className="font-mono !text-xs"
            onChange={event => onChange({ endCommand: event.currentTarget.value })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-end-timeout`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
            {t('settingWorktreeHookTimeout')}
          </label>
          <Input
            id={`${id}-end-timeout`}
            type="number"
            min={MIN_WORKTREE_HOOK_TIMEOUT_SECONDS}
            max={MAX_WORKTREE_HOOK_TIMEOUT_SECONDS}
            value={value.endTimeoutSeconds}
            disabled={disabled}
            aria-invalid={endTimeoutInvalid}
            className="tabular-nums !text-xs"
            onChange={event => onChange({ endTimeoutSeconds: event.currentTarget.value })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2">
        <span className="text-xs text-(--dsw-alias-label-primary)">{t('settingWorktreeHookOnlyWhenChanged')}</span>
        <Switch
          checked={value.endOnlyWhenChanged}
          disabled={disabled}
          label={t('settingWorktreeHookOnlyWhenChanged')}
          onChange={endOnlyWhenChanged => onChange({ endOnlyWhenChanged })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('settingWorktreeHookFailurePolicy')}</span>
        <div className="w-60">
          <InlineChoiceMenu
            label={t('settingWorktreeHookFailurePolicy')}
            value={value.endOnFailure}
            options={failureOptions}
            disabled={disabled}
            onChange={endOnFailure => onChange({ endOnFailure })}
          />
        </div>
      </div>
    </div>
  )
}

export function ProjectWorktreeHooksSection({
  mode,
  hooks,
  disabled,
  onModeChange,
  onHooksChange,
}: {
  mode: ProjectWorktreeHookMode
  hooks: WorktreeHooksDraft
  disabled: boolean
  onModeChange: (mode: ProjectWorktreeHookMode) => void
  onHooksChange: (patch: Partial<WorktreeHooksDraft>) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className="flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium">{t('projectWorktreeHooksTitle')}</span>
        <SegmentedControl
          id={`${id}-mode`}
          label={t('projectWorktreeHooksTitle')}
          value={mode}
          disabled={disabled}
          onChange={onModeChange}
          options={[
            { value: 'inherit', label: t('projectWorktreeHooksInherit') },
            { value: 'override', label: t('projectWorktreeHooksOverride') },
            { value: 'disabled', label: t('projectWorktreeHooksDisabled') },
          ]}
        />
      </div>
      {mode === 'override' && (
        <WorktreeHooksFields value={hooks} disabled={disabled} onChange={onHooksChange} />
      )}
    </div>
  )
}
